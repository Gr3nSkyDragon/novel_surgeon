import { t } from "../i18n";
import { useSyncExternalStore } from "react";
import type { Speech } from "../model/speakers";
import { id3, join, type Mp3Label } from "../voice/id3";
import { chapterLines, PAUSE, type Line } from "../voice/lines";
import type { Mp3Request } from "../voice/mp3Worker";
import type { Respelling } from "../voice/pronounce";
import { loadVoice, say } from "../voice/voice";

/**
 * Makes MP3s of the manuscript. A whole novel takes a while, so it goes on in
 * the background, and each finished chapter is kept: after a stop, or a change
 * to one chapter, only what is missing is read again.
 */
export type AudioChapter = { id: string; title: string; prose: string };
export type AudioOrder = {
  /** Tells this book's kept chapters from another's. */
  bookKey: string;
  title: string;
  author: string;
  cover: Mp3Label["cover"];
  chapters: AudioChapter[];
  voice: string;
  speed: number;
  own: Respelling[];
  /** A table read: whose each speech is, by chapter, and their voices. */
  cast?: { speeches: Record<string, Speech[]>; voices: Record<string, string> };
  /** One file for the book, or one for each chapter (in a zip). */
  split: "book" | "chapters";
  /** Every chapter is in it, so older readings of this book can go afterwards. */
  whole: boolean;
  /** Begin with the book's title and author. */
  announce: boolean;
};
export type AudioJob = {
  phase: "idle" | "working" | "done" | "failed";
  bookKey: string | null;
  /** How far along, 0 to 1. */
  done: number;
  chapter: string;
  /** Seconds to go, once there is enough to judge by. */
  left: number | null;
  error: string | null;
  file: { name: string; blob: Blob; seconds: number } | null;
};

const IDLE: AudioJob = { phase: "idle", bookKey: null, done: 0, chapter: "", left: null, error: null, file: null };
/** Change this when the voice, the pauses or the encoding change, so old chapters are not mixed in. */
const RECIPE = 1;
/** Lines asked for ahead of time, so the voice never waits. */
const AHEAD = 4;
/** About how much is read in a second, pauses included. */
export const LETTERS_PER_SECOND = 16.5;

let job = IDLE;
let stop: AbortController | null = null;
const listeners = new Set<() => void>();

function set(patch: Partial<AudioJob>): void {
  job = { ...job, ...patch };
  for (const listener of listeners) listener();
}

export function useAudiobook(): AudioJob {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => job,
  );
}

export function stopAudiobook(): void {
  stop?.abort();
  stop = null;
  set(IDLE);
}

/** Put the finished file away. */
export const closeAudiobook = () => job.phase !== "working" && set(IDLE);

/** Which chapters are already read, so the dialog can say how much is left. */
export async function keptChapters(order: AudioOrder): Promise<boolean[]> {
  const keys = await Promise.all(order.chapters.map((_, at) => keyOf(order, at)));
  const kept = new Set(await transact("readonly", (store) => store.getAllKeys()).catch(() => [] as IDBValidKey[]));
  return keys.map((key) => kept.has(key));
}

export async function makeAudiobook(order: AudioOrder): Promise<AudioJob["file"]> {
  stop?.abort();
  const mine = new AbortController();
  stop = mine;
  set({ ...IDLE, phase: "working", bookKey: order.bookKey, chapter: order.chapters[0]?.title ?? "" });
  // Screens may sleep, but the computer should not while it is reading.
  void stayAwake(true);
  const encoder = new Worker(new URL("../voice/mp3Worker.ts", import.meta.url), { type: "module" });
  try {
    const keys = await Promise.all(order.chapters.map((_, at) => keyOf(order, at)));
    const scripts = order.chapters.map((_, at) => scriptOf(order, at));
    const size = (lines: Line[]) => lines.reduce((sum, line) => sum + line.text.length + 8, 0);
    const total = scripts.reduce((sum, lines) => sum + size(lines), 0) || 1;
    let read = 0;
    let fresh = 0;
    let began = 0;
    const tell = (title: string) => {
      const pace = fresh > 1500 ? (performance.now() - began) / fresh : null;
      set({ done: read / total, chapter: title, left: pace === null ? null : ((total - read) * pace) / 1000 });
    };
    const finished: { title: string; bytes: Uint8Array; seconds: number }[] = [];
    for (const [at, chapter] of order.chapters.entries()) {
      tell(chapter.title);
      const kept = await transact("readonly", (store) => store.get(keys[at]) as IDBRequest<Kept | undefined>).catch(() => undefined);
      if (mine.signal.aborted) throw new DOMException("Stopped", "AbortError");
      if (kept) {
        read += size(scripts[at]);
        finished.push({ title: chapter.title, bytes: kept.bytes, seconds: kept.seconds });
        continue;
      }
      await loadVoice();
      began ||= performance.now();
      const lines = scripts[at];
      const sounds: Promise<Float32Array>[] = [];
      const ask = (index: number) => {
        if (index >= lines.length) return;
        sounds[index] = say({ text: lines[index].text, voice: voiceFor(order, lines[index]), speed: order.speed, own: order.own }, { signal: mine.signal });
        sounds[index].catch(() => {});
      };
      for (let index = 0; index < Math.min(AHEAD, lines.length); index += 1) ask(index);
      for (const [index, line] of lines.entries()) {
        const samples = await sounds[index];
        delete sounds[index];
        ask(index + AHEAD);
        const request: Mp3Request = { type: "add", samples, pause: line.pause / order.speed };
        encoder.postMessage(request, [samples.buffer]);
        read += line.text.length + 8;
        fresh += line.text.length + 8;
        tell(chapter.title);
      }
      const made = await new Promise<{ bytes: Uint8Array; seconds: number }>((resolve, reject) => {
        encoder.onmessage = ({ data }: MessageEvent<{ bytes: Uint8Array; seconds: number } | { error: string }>) => ("error" in data ? reject(new Error(data.error)) : resolve(data));
        encoder.onerror = () => reject(new Error(t("The MP3 could not be written.")));
        const request: Mp3Request = { type: "finish" };
        encoder.postMessage(request);
      });
      if (mine.signal.aborted) throw new DOMException("Stopped", "AbortError");
      finished.push({ title: chapter.title, ...made });
      // Without room to keep it, it is still in the file being made.
      await transact("readwrite", (store) => store.put({ key: keys[at], book: order.bookKey, ...made } satisfies Kept)).catch(() => undefined);
    }
    const file = await pack(order, finished);
    if (mine.signal.aborted) return null;
    void tidy(order, keys);
    set({ phase: "done", done: 1, left: 0, file });
    return file;
  } catch (reason) {
    if (mine.signal.aborted || stop !== mine) return null;
    set({ phase: "failed", error: reason instanceof Error ? reason.message : t("The MP3 could not be made.") });
    return null;
  } finally {
    encoder.terminate();
    if (stop === mine || stop === null) void stayAwake(false);
    if (stop === mine) stop = null;
  }
}

const voiceFor = (order: AudioOrder, line: Line) => (line.who && order.cast?.voices[line.who]) || order.voice;

/** Everything said in a chapter's file. */
function scriptOf(order: AudioOrder, at: number): Line[] {
  const { id, title, prose } = order.chapters[at];
  const lines = chapterLines(title, prose, order.cast?.speeches[id]?.filter((speech) => speech.who && order.cast!.voices[speech.who]));
  if (at > 0 || !order.announce) return lines;
  const opening = order.author ? t("{title}, by {author}.", { title: order.title, author: order.author }) : `${order.title}.`;
  return [{ block: -1, at: 0, length: 0, text: opening, pause: PAUSE.chapter }, ...lines];
}

/** Names one reading of a chapter: the words, the voice, the speed, and how any of its names are said. */
async function keyOf(order: AudioOrder, at: number): Promise<string> {
  const lines = scriptOf(order, at).map((line) => (line.who ? [line.text, line.pause, voiceFor(order, line)] : [line.text, line.pause]));
  const words = order.chapters[at].prose.toLowerCase();
  const own = order.own.filter((item) => words.includes(item.word.toLowerCase()) || order.chapters[at].title.toLowerCase().includes(item.word.toLowerCase()));
  const bytes = new TextEncoder().encode(JSON.stringify([RECIPE, order.voice, order.speed, own, lines]));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return `${order.bookKey}/${[...digest.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

async function pack(order: AudioOrder, finished: { title: string; bytes: Uint8Array; seconds: number }[]): Promise<NonNullable<AudioJob["file"]>> {
  const about = { album: order.title, artist: order.author || undefined, cover: order.cover };
  const name = fileWords(order.title);
  const seconds = finished.reduce((sum, chapter) => sum + chapter.seconds, 0);
  if (finished.length === 1) {
    const [only] = finished;
    return { name: `${name} - ${fileWords(only.title)}.mp3`, blob: mp3({ ...about, title: only.title }, [only.bytes]), seconds };
  }
  if (order.split === "book") {
    let start = 0;
    const chapters = finished.map((chapter) => ({ title: chapter.title, start, end: (start += chapter.seconds) }));
    return { name: `${name}.mp3`, blob: mp3({ ...about, title: order.title, chapters }, finished.map((chapter) => chapter.bytes)), seconds };
  }
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  finished.forEach((chapter, at) => {
    const number = String(at + 1).padStart(String(finished.length).length, "0");
    zip.file(`${number} - ${fileWords(chapter.title)}.mp3`, join([id3({ ...about, title: chapter.title, track: [at + 1, finished.length] }), chapter.bytes]));
  });
  // MP3s are already as small as they get.
  return { name: `${name} - audiobook.zip`, blob: await zip.generateAsync({ type: "blob", compression: "STORE" }), seconds };
}

const mp3 = (label: Mp3Label, parts: Uint8Array[]) => new Blob([id3(label), ...parts] as BlobPart[], { type: "audio/mpeg" });
const fileWords = (title: string) => title.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().replace(/\.+$/, "").slice(0, 80) || t("Untitled");

/** The desktop app keeps the computer from sleeping; a browser has no say in that. */
async function stayAwake(on: boolean): Promise<void> {
  if (location.protocol === "app:") await fetch(`/api/awake/${on ? "on" : "off"}`, { method: "POST" }).catch(() => undefined);
}

/* ---------- Finished chapters, kept on this computer ---------- */

type Kept = { key: string; book: string; bytes: Uint8Array; seconds: number };

function transact<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open("novel-surgeon-audio", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("chapters", { keyPath: "key" });
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const database = open.result;
      const transaction = database.transaction("chapters", mode);
      const request = work(transaction.objectStore("chapters"));
      transaction.oncomplete = () => {
        database.close();
        done(request.result);
      };
      transaction.onabort = transaction.onerror = () => {
        database.close();
        fail(transaction.error ?? request.error);
      };
    };
  });
}

/** Once the whole book is read, its older readings only take up room. */
async function tidy(order: AudioOrder, keys: string[]): Promise<void> {
  if (!order.whole) return;
  const all = await transact("readonly", (store) => store.getAllKeys()).catch(() => []);
  for (const key of all) if (String(key).startsWith(`${order.bookKey}/`) && !keys.includes(String(key))) await transact("readwrite", (store) => store.delete(key)).catch(() => undefined);
}
