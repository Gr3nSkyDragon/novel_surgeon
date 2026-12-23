import { useSyncExternalStore } from "react";
import { currentAppearance } from "../state/appearance";
import { Phrases } from "./phrases";
import { FRAME, SAMPLE_RATE, loudness } from "./segmenter";
import type { DictationReply, DictationRequest } from "./worker";

export type DictationTarget = "page" | "pad" | "note";
export type DictationState = {
  /** starting: asking for the microphone and getting the model ready. finishing: mic off, last words on their way. */
  phase: "idle" | "starting" | "listening" | "finishing";
  /** How much of the speech model has been downloaded (0 to 1), while it is being fetched. */
  download: number | null;
  /** How loud the microphone is (0 to 1), so the writer can see it hears them. */
  level: number;
  /** Phrases heard but not written down yet. */
  waiting: number;
  /** The words being said right now, as far as they can be told. They may still change. */
  live: string;
  /** Where the words are going. */
  target: DictationTarget | null;
  error: string | null;
};

const READY_KEY = "novel-surgeon.dictation-ready";
/** The model uses a few hundred megabytes of memory; let it go after a while unused. */
const REST_AFTER = 3 * 60 * 1000;

const IDLE: DictationState = { phase: "idle", download: null, level: 0, waiting: 0, live: "", target: null, error: null };
let state = IDLE;
const listeners = new Set<() => void>();

function set(patch: Partial<DictationState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

/** Hear about every change, outside React. Returns a way to stop listening. */
export function subscribeDictation(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function dictationPhase(): DictationState["phase"] {
  return state.phase;
}

/** The words being said right now, if they are going to `target`. */
export function liveWords(target: DictationTarget): string {
  return state.target === target ? state.live : "";
}

export function useLiveWords(target: DictationTarget): string {
  return useSyncExternalStore(subscribeDictation, () => liveWords(target));
}

export function useDictation(): DictationState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

/** Whether the speech model has been downloaded to this computer before. */
export function dictationReady(): boolean {
  try {
    return localStorage.getItem(READY_KEY) === "yes";
  } catch {
    return false;
  }
}

type Session = { stopMic: () => void; phrases: Phrases };

let session: Session | null = null;
/** Goes up whenever dictation starts or stops, so a slow start knows it was called off. */
let turn = 0;
let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let restTimer = 0;
let phraseId = 0;
/** Phrases the worker is writing down. */
const asked = new Map<number, { resolve: (text: string) => void; reject: (reason: Error) => void }>();

function send(message: DictationRequest, transfer: Transferable[] = []): void {
  worker?.postMessage(message, transfer);
}

function loadModel(): Promise<void> {
  if (ready) return ready;
  const created = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker = created;
  const loading = new Promise<void>((resolve, reject) => {
    const stopped = (message: string) => {
      if (worker !== created) return;
      rest();
      reject(new Error(message));
      if (state.phase !== "starting") end(message);
    };
    created.addEventListener("error", () => stopped("Dictation stopped unexpectedly. Please try again."));
    created.addEventListener("message", (event: MessageEvent<DictationReply>) => {
      const reply = event.data;
      if (reply.type === "progress") {
        if (state.phase === "starting" && !dictationReady()) set({ download: reply.done });
      } else if (reply.type === "ready") {
        try {
          localStorage.setItem(READY_KEY, "yes");
        } catch {
          // Only means the download note shows again.
        }
        resolve();
      } else if (reply.type === "failed") {
        stopped(
          dictationReady()
            ? `The speech model could not start (${reply.message}).`
            : "The speech model could not be downloaded. Check your internet connection and try again.",
        );
      } else {
        const wanted = asked.get(reply.id);
        asked.delete(reply.id);
        if (reply.error) wanted?.reject(new Error(reply.error));
        else wanted?.resolve(reply.text);
      }
    });
  });
  ready = loading;
  send({ type: "load" });
  return loading;
}

function rest(): void {
  worker?.terminate();
  worker = null;
  ready = null;
  asked.clear();
}

function end(error: string | null = null): void {
  turn += 1;
  session?.stopMic();
  session = null;
  set({ ...IDLE, error });
  window.clearTimeout(restTimer);
  restTimer = window.setTimeout(rest, REST_AFTER);
}

/** Start listening; each phrase is handed to onText as soon as it is written down. */
export async function startDictation(onText: (text: string) => void, target: DictationTarget): Promise<void> {
  if (state.phase !== "idle") return;
  const mine = ++turn;
  window.clearTimeout(restTimer);
  set({ ...IDLE, phase: "starting" });
  let stopMic = () => {};
  try {
    // The microphone first: if it is missing or refused, do not download anything.
    const stream = await openMicrophone();
    stopMic = () => stream.getTracks().forEach((track) => track.stop());
    if (turn !== mine) return stopMic();
    await loadModel();
    if (turn !== mine) return stopMic();
    const phrases = new Phrases(
      write,
      {
        live: (live) => session?.phrases === phrases && set({ live }),
        text: (text) => session?.phrases === phrases && onText(text),
        waiting: (waiting) => {
          if (session?.phrases !== phrases) return;
          set({ waiting });
          if (state.phase === "finishing" && waiting === 0) end(state.error);
        },
        failed: () => session?.phrases === phrases && set({ error: "Some words could not be written down." }),
      },
      currentAppearance().liveWords,
    );
    const stopFrames = await readFrames(stream, (frame) => {
      if (session?.phrases !== phrases) return;
      set({ level: Math.min(1, loudness(frame) * 8) });
      phrases.hear(frame);
    });
    stopMic = () => {
      stopFrames();
      stream.getTracks().forEach((track) => track.stop());
    };
    if (turn !== mine) return stopMic();
    session = { stopMic, phrases };
    // Unplugging the microphone ends dictation like pressing Stop.
    stream.getAudioTracks()[0]?.addEventListener("ended", stopDictation);
    set({ phase: "listening", download: null, target });
  } catch (reason) {
    stopMic();
    if (turn === mine) end(reason instanceof Error ? reason.message : "Dictation could not start.");
  }
}

/** Stop listening. Words already spoken are still written down. */
export function stopDictation(): void {
  if (state.phase === "starting") return end();
  if (state.phase !== "listening" || !session) return;
  session.stopMic();
  session.phrases.end();
  if (state.waiting === 0) end(state.error);
  else set({ phase: "finishing", level: 0 });
}

function write(sound: Float32Array): Promise<string> {
  return new Promise((resolve, reject) => {
    asked.set(++phraseId, { resolve, reject });
    send({ type: "phrase", id: phraseId, samples: sound }, [sound.buffer]);
  });
}

async function openMicrophone(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This window cannot use a microphone.");
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (reason) {
    const name = reason instanceof DOMException ? reason.name : "";
    if (name === "NotFoundError") throw new Error("No microphone was found. Plug one in and try again.");
    if (name === "NotAllowedError") throw new Error("Novel Surgeon is not allowed to use the microphone. Allow it in your system's privacy settings and try again.");
    throw new Error("The microphone could not be opened. Another app may be using it.");
  }
}

/** Gathers the audio thread's tiny blocks into frames. */
const FRAME_READER = `registerProcessor("frames", class extends AudioWorkletProcessor {
  constructor() { super(); this.frame = new Float32Array(${FRAME}); this.at = 0; }
  process(inputs) {
    const input = inputs[0][0];
    if (!input) return true;
    for (let i = 0; i < input.length; i += 1) {
      this.frame[this.at++] = input[i];
      if (this.at === ${FRAME}) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = new Float32Array(${FRAME});
        this.at = 0;
      }
    }
    return true;
  }
});`;

async function readFrames(stream: MediaStream, onFrame: (frame: Float32Array) => void): Promise<() => void> {
  const context = new AudioContext({ sampleRate: SAMPLE_RATE });
  const url = URL.createObjectURL(new Blob([FRAME_READER], { type: "text/javascript" }));
  try {
    await context.audioWorklet.addModule(url);
  } catch (reason) {
    void context.close();
    throw reason;
  } finally {
    URL.revokeObjectURL(url);
  }
  const reader = new AudioWorkletNode(context, "frames", { numberOfOutputs: 0 });
  reader.port.onmessage = (event: MessageEvent<Float32Array>) => onFrame(event.data);
  context.createMediaStreamSource(stream).connect(reader);
  await context.resume();
  return () => {
    reader.port.onmessage = null;
    if (context.state !== "closed") void context.close();
  };
}
