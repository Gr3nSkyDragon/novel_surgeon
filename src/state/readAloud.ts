import { t } from "../i18n";
import { useSyncExternalStore } from "react";
import type { Speech } from "../model/speakers";
import { bareText } from "../model/markdown";
import { blockTexts } from "../model/notePins";
import { chapterLines, type Line } from "../voice/lines";
import type { Respelling } from "../voice/pronounce";
import { VOICE_RATE } from "../voice/sound";
import { cancelVoice, say, voiceReady } from "../voice/voice";
import { missingVoices } from "../voice/voiceDownload";
import { FIRST_VOICE, voiceById } from "../voice/voices";
import { keepSettings } from "./keptSettings";
import { caretSpot, readingPlace } from "./notePlaces";

/**
 * Reads the manuscript aloud, a line at a time, from wherever the writer is.
 * The text is looked up again for every line, so changes made while listening
 * are heard.
 */
export type Spot = { chapterId: string; block: number; at: number };
export type Reading = {
  open: boolean;
  /** choosing: nothing is downloaded yet, so the writer picks which voices to use. missing: a table read, and some of its voices are not downloaded. waiting: the next line is being made. */
  phase: "idle" | "choosing" | "missing" | "waiting" | "playing" | "paused";
  chapterId: string | null;
  line: Line | null;
  error: string | null;
};
/** What to read. The desk keeps this current. */
/** A table read: each chapter's speeches, and the voice for whoever says them. */
export type ReadingCast = { speeches: (chapterId: string) => Speech[]; voices: Record<string, string> };
export type ReadingSource = { /** For a screenplay, which is cut into lines its own way. */ lines?: (chapterId: string) => Line[]; cast?: ReadingCast; order: string[]; title: (id: string) => string; text: (id: string) => string; own: Respelling[] };
export type ReadingTaste = { voice: string; speed: number };

const TASTE_KEY = "novel-surgeon.reading";
/** Voices that came with the computer: "system:" and their name. */
export const SYSTEM = "system:";
const AHEAD = 2;

let reading: Reading = { open: false, phase: "idle", chapterId: null, line: null, error: null };
let taste: ReadingTaste = loadTaste();
let source: ReadingSource = { order: [], title: () => "", text: () => "", own: [] };
const listeners = new Set<() => void>();

function changed(): void {
  for (const listener of listeners) listener();
}
function set(patch: Partial<Reading>): void {
  reading = { ...reading, ...patch };
  changed();
}
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useReading = () => useSyncExternalStore(subscribe, () => reading);
export const useReadingTaste = () => useSyncExternalStore(subscribe, () => taste);
export const readingNow = () => reading;

function loadTaste(): ReadingTaste {
  const usual = { voice: FIRST_VOICE, speed: 1 };
  try {
    const kept = JSON.parse(localStorage.getItem(TASTE_KEY) ?? "{}") as Partial<ReadingTaste>;
    const voice = typeof kept.voice === "string" && (kept.voice.startsWith(SYSTEM) || voiceById(kept.voice)) ? kept.voice : usual.voice;
    return { voice, speed: typeof kept.speed === "number" && kept.speed >= 0.5 && kept.speed <= 2 ? kept.speed : usual.speed };
  } catch {
    return usual;
  }
}

/** A new voice or speed starts with the line being read. */
export function setReadingTaste(patch: Partial<ReadingTaste>): void {
  taste = { ...taste, ...patch };
  try {
    localStorage.setItem(TASTE_KEY, JSON.stringify(taste));
  } catch {
    // Only means it is not remembered.
  }
  keepSettings();
  changed();
  const { phase, chapterId, line } = reading;
  if (chapterId && line && (phase === "playing" || phase === "waiting")) void readFrom({ chapterId, block: line.block, at: line.at });
}

export function setReadingSource(next: ReadingSource): void {
  source = next;
}

/* ---------- Finding the way ---------- */

const cut = new Map<string, { title: string; text: string; speeches?: Speech[]; lines: Line[] }>();
function linesOf(chapterId: string): Line[] {
  if (source.lines) return source.lines(chapterId);
  const [title, text] = [source.title(chapterId), source.text(chapterId)];
  // The computer's own voices read everything themselves.
  const speeches = taste.voice.startsWith(SYSTEM) ? undefined : source.cast?.speeches(chapterId);
  const before = cut.get(chapterId);
  if (before && before.title === title && before.text === text && before.speeches === speeches) return before.lines;
  // Only those with a voice of their own are set apart; everyone else is the narrator's.
  const lines = chapterLines(title, text, speeches?.filter((speech) => speech.who && source.cast!.voices[speech.who]));
  cut.set(chapterId, { title, text, speeches, lines });
  return lines;
}

const isAfter = (line: Line, spot: Spot) => line.block > spot.block || (line.block === spot.block && line.at > spot.at);

/** The line a spot is in, or the first one after it. */
function lineAt(spot: Spot): { chapterId: string; line: Line } | null {
  const lines = linesOf(spot.chapterId);
  const holding = [...lines].reverse().find((line) => !isAfter(line, spot));
  const line = holding && holding.block === spot.block && spot.at < holding.at + Math.max(1, holding.length) ? holding : lines.find((item) => isAfter(item, spot));
  return line ? { chapterId: spot.chapterId, line: line === holding ? startingAt(line, spot) : line } : firstOf(source.order.indexOf(spot.chapterId) + 1, 1);
}

/** Short sentences share a line; one begun at the cursor leaves out those before it. */
function startingAt(line: Line, spot: Spot): Line {
  if (line.block < 0 || spot.at <= line.at || source.lines) return line;
  const rest = (blockTexts(source.text(spot.chapterId))[line.block] ?? "").slice(spot.at, line.at + line.length);
  return /[\p{L}\p{N}]/u.test(rest) ? { ...line, at: spot.at, length: rest.length, text: bareText(rest) } : line;
}

function firstOf(from: number, step: 1 | -1): { chapterId: string; line: Line } | null {
  if (from < 0) return null;
  for (let at = from; at >= 0 && at < source.order.length; at += step) {
    const lines = linesOf(source.order[at]);
    const line = step === 1 ? lines[0] : lines.at(-1);
    if (line) return { chapterId: source.order[at], line };
  }
  return null;
}

function lineAfter(spot: Spot): { chapterId: string; line: Line } | null {
  const line = linesOf(spot.chapterId).find((item) => isAfter(item, spot));
  // A chapter set aside as Cut Content is read on its own.
  const place = source.order.indexOf(spot.chapterId);
  return line ? { chapterId: spot.chapterId, line } : place < 0 ? null : firstOf(place + 1, 1);
}

function lineBefore(spot: Spot): { chapterId: string; line: Line } | null {
  const line = [...linesOf(spot.chapterId)].reverse().find((item) => item.block < spot.block || (item.block === spot.block && item.at < spot.at));
  return line ? { chapterId: spot.chapterId, line } : firstOf(source.order.indexOf(spot.chapterId) - 1, -1);
}

/* ---------- Making and playing the sound ---------- */

let run: AbortController | null = null;
let speaker: AudioContext | null = null;
/** The last few lines made, so going back is instant. */
const made = new Map<string, Promise<Float32Array>>();

function prepare(line: Line): Promise<Float32Array> {
  const { speed } = taste;
  const voice = (line.who && source.cast?.voices[line.who]) || taste.voice;
  const key = JSON.stringify([voice, speed, line.text, source.own]);
  let sound = made.get(key);
  if (!sound) {
    sound = say({ text: line.text, voice, speed, own: source.own }, { urgent: true });
    made.set(key, sound);
    sound.catch(() => made.delete(key));
    for (const old of made.keys()) {
      if (made.size <= 12) break;
      made.delete(old);
    }
  }
  return sound;
}

async function play(samples: Float32Array, pause: number, signal: AbortSignal): Promise<void> {
  speaker ??= new AudioContext();
  if (speaker.state === "suspended" && reading.phase !== "paused") await speaker.resume();
  if (signal.aborted) return;
  const buffer = speaker.createBuffer(1, samples.length + Math.max(1, Math.round((pause / taste.speed) * VOICE_RATE)), VOICE_RATE);
  buffer.getChannelData(0).set(samples);
  const node = speaker.createBufferSource();
  node.buffer = buffer;
  node.connect(speaker.destination);
  await new Promise<void>((done) => {
    node.onended = () => done();
    signal.addEventListener("abort", () => {
      node.onended = null;
      node.stop();
      done();
    }, { once: true });
    node.start();
  });
}

function playSystem(line: Line, signal: AbortSignal): Promise<void> {
  return new Promise((done, fail) => {
    const words = new SpeechSynthesisUtterance(line.text);
    const voice = speechSynthesis.getVoices().find((item) => SYSTEM + item.voiceURI === taste.voice);
    if (voice) words.voice = voice;
    words.rate = taste.speed;
    const silent = () => fail(new Error(t("That voice didn't answer. Try another.")));
    let timer = 0;
    let started = false;
    words.onstart = () => (started = true);
    words.onend = () => {
      // A voice that never began would otherwise race silently through the book.
      if (!started && !signal.aborted) return silent();
      timer = window.setTimeout(done, (line.pause / taste.speed) * 1000);
    };
    words.onerror = (event) => (signal.aborted || event.error === "canceled" || event.error === "interrupted" ? done() : silent());
    signal.addEventListener("abort", () => {
      window.clearTimeout(timer);
      speechSynthesis.cancel();
      done();
    }, { once: true });
    speechSynthesis.speak(words);
  });
}

/* ---------- The controls ---------- */

/** Start (or jump to) a place. The first time, the writer chooses between voices first. */
export async function readFrom(spot: Spot): Promise<void> {
  run?.abort();
  const mine = new AbortController();
  run = mine;
  let here = lineAt(spot);
  if (!here) {
    run = null;
    set({ open: true, phase: "idle", line: null, error: t("Nothing to read here yet.") });
    return;
  }
  if (!taste.voice.startsWith(SYSTEM) && !voiceReady()) {
    run = null;
    set({ open: true, phase: "choosing", chapterId: here.chapterId, line: here.line, error: null });
    return;
  }
  if (!taste.voice.startsWith(SYSTEM) && source.cast) {
    const missing = await missingVoices();
    if (mine.signal.aborted) return;
    if ([taste.voice, ...Object.values(source.cast.voices)].some((voice) => missing.includes(voice))) {
      run = null;
      set({ open: true, phase: "missing", chapterId: here.chapterId, line: here.line, error: null });
      return;
    }
  }
  await readOn(here, mine);
}

async function readOn(start: { chapterId: string; line: Line }, mine: AbortController): Promise<void> {
  let here: { chapterId: string; line: Line } | null = start;
  if (speaker?.state === "suspended") await speaker.resume();
  speechSynthesis.resume();
  try {
    while (here && !mine.signal.aborted) {
      const { chapterId, line }: { chapterId: string; line: Line } = here;
      const spot = { chapterId, block: line.block, at: line.at };
      if (taste.voice.startsWith(SYSTEM)) {
        set({ open: true, phase: "playing", chapterId, line, error: null });
        await playSystem(line, mine.signal);
      } else {
        set({ open: true, phase: "waiting", chapterId, line, error: null });
        const sound = prepare(line);
        let next = lineAfter(spot);
        for (let ahead = 0; next && ahead < AHEAD; ahead += 1) {
          prepare(next.line).catch(() => {});
          next = lineAfter({ chapterId: next.chapterId, block: next.line.block, at: next.line.at });
        }
        const samples = await sound;
        if (mine.signal.aborted) return;
        // Paused while the line was being made: it waits, silent, in the speaker.
        if (readingNow().phase !== "paused") set({ phase: "playing" });
        await play(samples, line.pause, mine.signal);
      }
      if (mine.signal.aborted) return;
      here = lineAfter(spot);
    }
    if (run === mine) {
      run = null;
      set({ phase: "idle", line: null });
    }
  } catch (reason) {
    if (mine.signal.aborted || run !== mine) return;
    run = null;
    const stopped = reason instanceof DOMException && reason.name === "AbortError";
    set({ phase: "idle", error: stopped ? null : reason instanceof Error ? reason.message : t("Reading stopped.") });
  }
}

/** Carry on from the line that was waiting for its voices. Asks again if any it needs did not come. */
export function readWaiting(): void {
  const { chapterId, line, phase } = reading;
  if (phase !== "missing" || !chapterId || !line) return;
  void readFrom({ chapterId, block: line.block, at: line.at });
}

/** The writer agreed to the download: get the voice and begin. */
export function chooseVoices(voice: string): void {
  const { chapterId, line } = reading;
  set({ phase: "idle" });
  setReadingTaste({ voice });
  if (!chapterId || !line) return;
  const mine = new AbortController();
  run = mine;
  void readOn({ chapterId, line }, mine);
}

let pausedWith: string | null = null;
export function pauseReading(): void {
  if (reading.phase !== "playing" && reading.phase !== "waiting") return;
  pausedWith = caretSpot();
  set({ phase: "paused" });
  if (taste.voice.startsWith(SYSTEM)) {
    // Computer voices do not reliably hold in mid-line, so stop, and say the line again on resuming.
    run?.abort();
    run = null;
  } else void speaker?.suspend();
}

export function resumeReading(): void {
  if (reading.phase !== "paused") return;
  // The writer has since put the cursor somewhere else: read from there.
  const spot = caretSpot() === pausedWith ? null : readingPlace();
  if (spot) {
    void readFrom(spot);
    return;
  }
  const { chapterId, line } = reading;
  if (!run && chapterId && line) {
    void readFrom({ chapterId, block: line.block, at: line.at });
    return;
  }
  set({ phase: "playing" });
  void speaker?.resume();
}

/** To the next line, or the one before. */
export function stepReading(step: 1 | -1): void {
  const { chapterId, line, phase } = reading;
  if (!chapterId || !line || phase === "choosing" || phase === "missing") return;
  const spot = { chapterId, block: line.block, at: line.at };
  const to = step === 1 ? lineAfter(spot) : lineBefore(spot);
  if (to) void readFrom({ chapterId: to.chapterId, block: to.line.block, at: to.line.at });
}

export function stopReading(): void {
  run?.abort();
  run = null;
  if (reading.phase === "waiting") cancelVoice();
  void speaker?.suspend();
  set({ open: false, phase: "idle", line: null, chapterId: null, error: null });
}

let sample: AbortController | null = null;
/** Say a few words in some voice, over whatever is being read. */
export async function trySaying(text: string, voice: string, own: Respelling[], speed = taste.speed): Promise<void> {
  sample?.abort();
  pauseReading();
  const mine = new AbortController();
  sample = mine;
  if (voice.startsWith(SYSTEM)) {
    speechSynthesis.cancel();
    speechSynthesis.resume();
    const words = new SpeechSynthesisUtterance(text);
    const found = speechSynthesis.getVoices().find((item) => SYSTEM + item.voiceURI === voice);
    if (found) words.voice = found;
    words.rate = speed;
    speechSynthesis.speak(words);
    return;
  }
  const samples = await say({ text, voice, speed, own }, { urgent: true, signal: mine.signal });
  if (mine.signal.aborted) return;
  const context = new AudioContext();
  const buffer = context.createBuffer(1, Math.max(1, samples.length), VOICE_RATE);
  buffer.getChannelData(0).set(samples);
  const node = context.createBufferSource();
  node.buffer = buffer;
  node.connect(context.destination);
  const end = () => void (context.state !== "closed" && context.close());
  node.onended = end;
  mine.signal.addEventListener("abort", end, { once: true });
  node.start();
}
