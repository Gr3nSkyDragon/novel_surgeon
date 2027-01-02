import { t } from "../../../src/i18n";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { useSyncExternalStore } from "react";
import { chapterLines, type Line } from "../../../src/voice/lines";

/**
 * Reads a book aloud, a line at a time, as the desktop does. The voices are
 * the ones on the phone (or computer) that need no network, so the writing
 * stays on it. The text is looked up again for every line, so changes made
 * while listening are heard.
 */
export type ReadingVoice = { id: string; lang: string };
export type Spot = { chapterId: string; block: number; at: number };
export type ReadingState = { phase: "idle" | "playing" | "paused"; chapterId: string | null; line: Line | null; error: string | null };
export type ReadingTaste = { voice: string; speed: number };
export type ReadingSource = { order: string[]; title: (id: string) => string; text: (id: string) => string };
type Place = { chapterId: string; line: Line };

type ReaderPlugin = {
  voices(): Promise<{ voices: ReadingVoice[] }>;
  speak(options: { text: string; speed: number; voice: string }): Promise<void>;
  stop(): Promise<void>;
  addListener(event: "interrupted", hear: () => void): Promise<unknown>;
};
const Reader = registerPlugin<ReaderPlugin>("Reader");
const native = Capacitor.isNativePlatform();
export const canRead = native || "speechSynthesis" in window;

const KEY = "novel-surgeon-mobile.reading";
let taste: ReadingTaste = { voice: "", speed: 1 };
try {
  const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<ReadingTaste>;
  taste = { voice: typeof kept.voice === "string" ? kept.voice : "", speed: Number(kept.speed) >= 0.5 && Number(kept.speed) <= 2 ? Number(kept.speed) : 1 };
} catch {
  // The usual voice will do.
}
let state: ReadingState = { phase: "idle", chapterId: null, line: null, error: null };
let source: ReadingSource = { order: [], title: () => "", text: () => "" };
let run: AbortController | null = null;
const watchers = new Set<() => void>();
const watch = (hear: () => void) => (watchers.add(hear), () => void watchers.delete(hear));

function set(patch: Partial<ReadingState>): void {
  state = { ...state, ...patch };
  watchers.forEach((hear) => hear());
}
export const useReading = () => useSyncExternalStore(watch, () => state);
export const useReadingTaste = () => useSyncExternalStore(watch, () => taste);
export const setReadingSource = (next: ReadingSource) => void (source = next);

/* ---------- The voices ---------- */

const spoken = (lang: string) => lang.slice(0, 2).toLowerCase();

/** The voices for the phone's language and for English, that language first. */
export async function readingVoices(): Promise<ReadingVoice[]> {
  const found = native ? (await Reader.voices()).voices : await browserVoices();
  const own = spoken(navigator.language);
  return found.filter((voice) => [own, "en"].includes(spoken(voice.lang))).sort((a, b) => Number(spoken(b.lang) === own) - Number(spoken(a.lang) === own) || a.lang.localeCompare(b.lang) || a.id.localeCompare(b.id));
}

function localVoices(): SpeechSynthesisVoice[] {
  return speechSynthesis.getVoices().filter((voice) => voice.localService);
}
async function browserVoices(): Promise<ReadingVoice[]> {
  // Browsers find their voices a moment after they are first asked.
  if (!speechSynthesis.getVoices().length) await new Promise((done) => (speechSynthesis.addEventListener("voiceschanged", done, { once: true }), setTimeout(done, 700)));
  return localVoices().map((voice) => ({ id: voice.voiceURI, lang: voice.lang }));
}

async function speak(line: Line, signal: AbortSignal): Promise<void> {
  if (native) {
    await Reader.speak({ text: line.text, ...taste });
  } else {
    const usable = await browserVoices();
    if (signal.aborted) return;
    const usual = usable.find(({ lang }) => lang === navigator.language) ?? usable.find(({ lang }) => spoken(lang) === spoken(navigator.language));
    const wanted = usable.find(({ id }) => id === taste.voice) ?? usual;
    const voice = localVoices().find((item) => item.voiceURI === wanted?.id);
    if (!voice) throw new Error(t("This browser has no voice. Try the phone app."));
    await new Promise<void>((done, fail) => {
      const words = new SpeechSynthesisUtterance(line.text);
      words.voice = voice;
      words.lang = voice.lang;
      words.rate = taste.speed;
      words.onend = () => done();
      words.onerror = () => (signal.aborted ? done() : fail(new Error(t("The voice stopped. Try another one."))));
      signal.addEventListener("abort", () => (speechSynthesis.cancel(), done()), { once: true });
      speechSynthesis.speak(words);
    });
  }
  if (!signal.aborted) await new Promise<void>((done) => {
    const timer = setTimeout(done, (line.pause / taste.speed) * 1000);
    signal.addEventListener("abort", () => (clearTimeout(timer), done()), { once: true });
  });
}

/* ---------- Finding the way ---------- */

const linesOf = (id: string) => chapterLines(source.title(id), source.text(id));
const after = (line: Line, spot: Spot) => line.block > spot.block || (line.block === spot.block && line.at > spot.at);

/** The line a spot is in or before. With nothing left to read there, the chapter from its top. */
export function lineAt(lines: Line[], spot: Spot): Line | undefined {
  return lines.find((line) => after(line, spot) || (line.block === spot.block && spot.at < line.at + line.length)) ?? lines[0];
}

function beside({ chapterId, line }: Place, step: 1 | -1): Place | null {
  const spot = { chapterId, block: line.block, at: line.at };
  const lines = linesOf(chapterId);
  const near = step === 1 ? lines.find((item) => after(item, spot)) : lines.findLast((item) => item !== line && !after(item, spot) && !(item.block === spot.block && item.at === spot.at));
  if (near) return { chapterId, line: near };
  for (let at = source.order.indexOf(chapterId) + step; at >= 0 && at < source.order.length; at += step) {
    const found = linesOf(source.order[at]).at(step === 1 ? 0 : -1);
    if (found) return { chapterId: source.order[at], line: found };
  }
  return null;
}

/* ---------- The controls ---------- */

async function readOn(start: Place): Promise<void> {
  run?.abort();
  const mine = new AbortController();
  run = mine;
  if (native) mine.signal.addEventListener("abort", () => void Reader.stop(), { once: true });
  try {
    for (let here: Place | null = start; here; here = beside(here, 1)) {
      set({ phase: "playing", ...here, error: null });
      await speak(here.line, mine.signal);
      if (mine.signal.aborted) return;
    }
    stopReading();
  } catch (reason) {
    if (mine.signal.aborted) return;
    run = null;
    set({ phase: "paused", error: reason instanceof Error && reason.message ? reason.message : t("Reading stopped.") });
  }
}

export function readFrom(spot: Spot): void {
  const line = lineAt(linesOf(spot.chapterId), spot);
  if (line) void readOn({ chapterId: spot.chapterId, line });
}
/** Voices do not hold reliably in mid-line, so the line is said again on carrying on. */
export function pauseReading(): void {
  if (state.phase !== "playing") return;
  run?.abort();
  run = null;
  set({ phase: "paused" });
}
export function resumeReading(): void {
  const { chapterId, line } = state;
  if (state.phase === "paused" && chapterId && line) readFrom({ chapterId, block: line.block, at: line.at });
}
export function stepReading(step: 1 | -1): void {
  const { chapterId, line, phase } = state;
  const to = chapterId && line && beside({ chapterId, line }, step);
  if (!to) return;
  if (phase === "playing") void readOn(to);
  else set({ ...to, error: null });
}
export function stopReading(): void {
  run?.abort();
  run = null;
  if (state.phase !== "idle") set({ phase: "idle", chapterId: null, line: null, error: null });
}
/** A new voice or speed starts with the line being read. */
export function setReadingTaste(patch: Partial<ReadingTaste>): void {
  taste = { ...taste, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(taste));
  } catch {
    // Only means it is not remembered.
  }
  set({});
  const { phase, chapterId, line } = state;
  if (phase === "playing" && chapterId && line) readFrom({ chapterId, block: line.block, at: line.at });
}

// A call, or another app taking the sound, pauses it. So does leaving the app.
if (native) void Reader.addListener("interrupted", pauseReading);
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && pauseReading());
