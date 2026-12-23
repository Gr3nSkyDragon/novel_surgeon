import { Capacitor, registerPlugin } from "@capacitor/core";
import { useSyncExternalStore } from "react";
import { FRAME, SAMPLE_RATE, Segmenter, loudness } from "../../../src/dictation/segmenter";
import { speechToText } from "../../../src/dictation/speech";
import { listen } from "./capture";
import { mendParagraphs } from "./mend";
import { toBase64, toPcm, toWav } from "./wav";

/**
 * Speech to text. In the Android app the speech model runs on the phone and
 * nothing leaves it. The browser preview has no model, so it borrows the
 * preview page's own dictation where there is one.
 */
type SpeechPlugin = { prepare(): Promise<void>; transcribe(options: { pcm: string }): Promise<{ text: string }> };
const Speech = registerPlugin<SpeechPlugin>("Speech");

type Heard = { text: string };
type PageDictation = {
  start(): Promise<unknown>;
  stop(): Promise<unknown>;
  onPartial(hear: (heard: Heard) => void): void;
  onFinal(hear: (heard: Heard) => void): void;
  onState(hear: (state: { state: string; reason?: string }) => void): void;
};
declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> };
  }
}

export type Sound = { audio: Blob; seconds: number };
export type DictationState = {
  /** Where the words come from. "none" means this browser has no dictation; null is not known yet. */
  source: "phone" | "page" | "none" | null;
  phase: "idle" | "starting" | "listening" | "finishing";
  level: number;
  seconds: number;
  partial: string;
  error: string | null;
};
type Session = { onText: (text: string) => void; onEnd: (sound: Sound | null) => void; segmenter: Segmenter; sound: Int16Array<ArrayBuffer>[] | null; quit: () => void; waiting: number; done: () => void; ended: Promise<void> };

const native = Capacitor.isNativePlatform();
let state: DictationState = { source: native ? "phone" : null, phase: "idle", level: 0, seconds: 0, partial: "", error: null };
let session: Session | null = null;
let page: PageDictation | null = null;
let queue: Promise<unknown> = Promise.resolve();
const watchers = new Set<() => void>();

function set(patch: Partial<DictationState>): void {
  state = { ...state, ...patch };
  watchers.forEach((watch) => watch());
}
export const useDictation = () =>
  useSyncExternalStore(
    (watch) => (watchers.add(watch), () => watchers.delete(watch)),
    () => state,
  );

if (!native) {
  void (window.claude?.use("dictation") ?? Promise.resolve(null))
    .catch(() => null)
    .then((found) => {
      page = found as PageDictation | null;
      page?.onPartial(({ text }) => session && set({ partial: text }));
      page?.onFinal(({ text }) => {
        set({ partial: "" });
        say(session, text);
      });
      page?.onState(({ state: now }) => {
        if (now === "listening" && session && state.phase === "starting") set({ phase: "listening" });
        if (now === "idle" && session && state.phase !== "starting") finish(session);
      });
      set({ source: page ? "page" : "none" });
    });
}

function say(to: Session | null, heard: string): void {
  const text = speechToText(mendParagraphs(heard));
  if (text) to?.onText(text);
}

function finish(ending: Session, error: string | null = state.error): void {
  if (session !== ending) return;
  session = null;
  ending.quit();
  const seconds = ((ending.sound?.length ?? 0) * FRAME) / SAMPLE_RATE;
  set({ phase: "idle", level: 0, seconds: 0, partial: "", error });
  ending.onEnd(ending.sound && seconds >= 0.5 ? { audio: toWav(ending.sound), seconds } : null);
  ending.done();
}

/** Write down one phrase, after any before it. */
function transcribe(phrase: Float32Array | null, from: Session): void {
  if (!phrase) return;
  from.waiting += 1;
  queue = queue
    .then(async () => Speech.transcribe({ pcm: await toBase64(new Blob([toPcm(phrase)])) }))
    .then(({ text }) => say(from, text))
    .catch(() => set({ error: "Some words could not be written down." }))
    .then(() => {
      from.waiting -= 1;
      if (from.waiting === 0 && state.phase === "finishing") finish(from);
    });
}

/**
 * Start listening. Each phrase goes to onText as soon as it is written down.
 * With `sound`, onEnd is also given everything the microphone heard.
 */
export async function startDictation(options: { onText: (text: string) => void; onEnd: (sound: Sound | null) => void; sound: boolean }): Promise<void> {
  if (state.phase !== "idle" || session) return;
  let done = () => {};
  const ended = new Promise<void>((resolve) => (done = resolve));
  const mine: Session = { onText: options.onText, onEnd: options.onEnd, segmenter: new Segmenter(), sound: options.sound ? [] : null, quit: () => {}, waiting: 0, done, ended };
  session = mine;
  set({ phase: "starting", error: null, seconds: 0, partial: "" });
  let frames = 0;
  const onFrame = (frame: Float32Array) => {
    if (session !== mine || state.phase === "finishing") return;
    frames += 1;
    mine.sound?.push(toPcm(frame));
    set({ level: Math.min(1, loudness(frame) * 8), seconds: (frames * FRAME) / SAMPLE_RATE });
    if (native) transcribe(mine.segmenter.push(frame), mine);
  };
  const open = async () => {
    const quit = await listen(onFrame, () => void stopDictation());
    if (session === mine) mine.quit = quit;
    else quit();
  };
  try {
    if (native) {
      // Listening starts at once; words said while the model wakes up are written down when it has.
      await open();
      if (session === mine) set({ phase: "listening" });
      await Speech.prepare().catch(() => {
        throw new Error("The speech model could not start.");
      });
    } else {
      // Asked for first, straight from the tap, as the page requires.
      const started = page!.start();
      if (options.sound) open().catch(() => ((mine.sound = null), set({ error: "This preview can't record sound here, so only the words are kept." })));
      await started;
      if (session === mine) set({ phase: "listening" });
    }
  } catch (reason) {
    const said = reason instanceof Error && native ? reason.message : "Dictation isn't allowed here.";
    finish(mine, said);
  }
}

/** Stop listening. Settles once the last words are written down. */
export async function stopDictation(): Promise<void> {
  const ending = session;
  if (!ending) return;
  if (state.phase === "listening" || state.phase === "starting") {
    set({ phase: "finishing", level: 0 });
    ending.quit();
    if (native) {
      transcribe(ending.segmenter.flush(), ending);
      if (ending.waiting === 0) finish(ending);
    } else {
      await page!.stop().catch(() => {});
      finish(ending);
    }
  }
  await ending.ended;
}

// The microphone goes quiet when the app leaves the screen, so finish tidily.
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && void stopDictation());
