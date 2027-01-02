import { t } from "../i18n";
import { useSyncExternalStore } from "react";
import type { Respelling } from "./pronounce";
import { downloadVoices } from "./voiceDownload";
import type { Engine, VoiceReply, VoiceRequest } from "./worker";

/**
 * The one voice everything shares: reading aloud, trying voices out and making
 * MP3s. Lines are handed over one at a time, so whoever is listening right now
 * always goes before an export that runs in the background.
 */
export type VoiceState = {
  phase: "off" | "starting" | "ready";
  /** How much of the voice has been downloaded (0 to 1), while it is being fetched. */
  download: number | null;
  engine: Engine | null;
};
export type Saying = { text: string; voice: string; speed: number; own: Respelling[] };

const READY_KEY = "novel-surgeon.voice-ready";
/** The model takes over a gigabyte of memory; let it go after a while unused. */
const REST_AFTER = 3 * 60 * 1000;

let state: VoiceState = { phase: "off", download: null, engine: null };
const listeners = new Set<() => void>();

function set(patch: Partial<VoiceState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function useVoice(): VoiceState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

/** Which engine read last time, or null if the voice was never downloaded to this computer. */
function lastEngine(): Engine | null {
  try {
    const value = localStorage.getItem(READY_KEY);
    return value === "gpu" || value === "cpu" ? value : null;
  } catch {
    return null;
  }
}
export const voiceReady = () => lastEngine() !== null;

type Job = Saying & { id: number; urgent: boolean; resolve: (samples: Float32Array) => void; reject: (reason: Error) => void; signal?: AbortSignal };

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let restTimer = 0;
let nextId = 0;
let waiting: Job[] = [];
/** With the worker now. Two at once, so it never has to wait for this window to wake up. */
const sent = new Map<number, Job>();
const AT_ONCE = 2;

/** Get the voice ready, downloading it the first time. */
export function loadVoice(): Promise<void> {
  window.clearTimeout(restTimer);
  if (ready) return ready;
  const known = lastEngine();
  set({ phase: "starting", download: null });
  const created = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker = created;
  ready = new Promise<void>((resolve, reject) => {
    const failed = (message: string) => {
      if (worker !== created) return;
      rest(new Error(message));
      reject(new Error(message));
    };
    created.addEventListener("error", () => failed(t("The voice stopped. Try again.")));
    created.addEventListener("message", ({ data: reply }: MessageEvent<VoiceReply>) => {
      if (reply.type === "progress") set({ download: reply.done });
      else if (reply.type === "ready") {
        try {
          localStorage.setItem(READY_KEY, reply.engine);
        } catch {
          // Only means it is timed again next time.
        }
        // The other voices come along with the first, so that none has to be fetched in the middle of a book.
        if (!known) void downloadVoices();
        set({ phase: "ready", download: null, engine: reply.engine });
        resolve();
      } else if (reply.type === "failed") {
        failed(known ? t("The voice could not start ({message}).", { message: reply.message }) : t("Couldn't download the voice. Check your internet connection and try again. ({message})", { message: reply.message }));
      } else if (reply.type !== "unsure") {
        const job = sent.get(reply.id);
        sent.delete(reply.id);
        if (reply.type === "said") job?.resolve(reply.samples);
        else job?.reject(new Error(reply.message));
        next();
      }
    });
  });
  const request: VoiceRequest = { type: "load", pages: pages(), engine: known };
  created.postMessage(request);
  ready.catch(() => {});
  return ready;
}

/** One line as sound. */
export function say(saying: Saying, { urgent = false, signal }: { urgent?: boolean; signal?: AbortSignal } = {}): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    const stopped = () => reject(new DOMException("Stopped", "AbortError"));
    if (signal?.aborted) return stopped();
    signal?.addEventListener("abort", stopped, { once: true });
    waiting.push({ ...saying, id: ++nextId, urgent, resolve, reject, signal });
    loadVoice().then(next, reject);
  });
}

function next(): void {
  waiting = waiting.filter((job) => !job.signal?.aborted);
  while (worker && state.phase === "ready" && sent.size < AT_ONCE && waiting.length > 0) {
    const at = Math.max(0, waiting.findIndex((job) => job.urgent));
    const [job] = waiting.splice(at, 1);
    sent.set(job.id, job);
    const request: VoiceRequest = { type: "say", id: job.id, text: job.text, voice: job.voice, speed: job.speed, own: job.own };
    worker.postMessage(request);
  }
  window.clearTimeout(restTimer);
  if (sent.size === 0 && waiting.length === 0) restTimer = window.setTimeout(() => rest(new Error(t("Stopped"))), REST_AFTER);
}

function rest(why: Error): void {
  worker?.terminate();
  worker = null;
  ready = null;
  const lost = [...sent.values(), ...waiting];
  sent.clear();
  waiting = [];
  set({ phase: "off", download: null });
  for (const job of lost) job.reject(why);
}

const pages = () => new URL(import.meta.env.BASE_URL, location.href).href;

/** The book's words that are in no dictionary, the most used first. Needs no download. */
export function unsureWords(text: string, voice: string): Promise<string[]> {
  return new Promise((resolve) => {
    const helper = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const end = (words: string[]) => {
      helper.terminate();
      resolve(words);
    };
    helper.onerror = () => end([]);
    helper.onmessage = ({ data }: MessageEvent<VoiceReply>) => end(data.type === "unsure" ? data.words : []);
    helper.postMessage({ type: "unsure", pages: pages(), id: 0, text, voice } satisfies VoiceRequest);
  });
}

/** Stop a download the writer thought better of. What has arrived is kept. */
export function cancelVoice(): void {
  if (state.phase === "starting") rest(new DOMException("Stopped", "AbortError"));
}
