import { useSyncExternalStore } from "react";
import { keepSettings } from "./keptSettings";
import { DEFAULT_DESK_SPRINTS, parseDeskSprints, type DeskSprints, type SprintRecord } from "../model/sprints";

/**
 * The sprint that is running, if one is, and the desk's sprint settings. The
 * timer lives here, outside any page, so it keeps going whichever view or
 * panel is open. components/Sprints.tsx turns a finished sprint into a record
 * in the book.
 */

export type Running = {
  phase: "running" | "paused";
  id: string;
  startedAt: number;
  /** The length set, in milliseconds. */
  length: number;
  /** Time counted before the last pause, in milliseconds. */
  spent: number;
  /** When the timer last started counting again; null while paused. */
  since: number | null;
  /** The book's word count when the sprint began. */
  startWords: number;
  target: number;
  /** Which open book the sprint is for, so a sprint never counts another book's words. */
  book: unknown;
};

export type SprintState = {
  running: Running | null;
  /** The sprint just finished, for its summary, until the next one starts. */
  last: SprintRecord | null;
  /** The clock, moved on twice a second while a sprint runs. */
  now: number;
  desk: DeskSprints;
};

const KEY = "novel-surgeon.sprints";

function loadDesk(): DeskSprints {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseDeskSprints(JSON.parse(raw)) : { ...DEFAULT_DESK_SPRINTS };
  } catch {
    return { ...DEFAULT_DESK_SPRINTS };
  }
}

let state: SprintState = { running: null, last: null, now: Date.now(), desk: loadDesk() };
const listeners = new Set<() => void>();
let ticker = 0;

function set(patch: Partial<SprintState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
  const ticking = state.running?.phase === "running";
  if (ticking && !ticker) ticker = window.setInterval(() => set({ now: Date.now() }), 500);
  if (!ticking && ticker) {
    window.clearInterval(ticker);
    ticker = 0;
  }
}

export function sprintState(): SprintState {
  return state;
}

export function useSprint(): SprintState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    sprintState,
  );
}

export function setDeskSprints(patch: Partial<DeskSprints>): void {
  const desk = parseDeskSprints({ ...state.desk, ...patch });
  try {
    localStorage.setItem(KEY, JSON.stringify(desk));
  } catch {
    // Private windows can refuse storage; the choice still applies until reload.
  }
  keepSettings();
  set({ desk });
}

/** Milliseconds the sprint has run, pauses left out. */
export function spentOf(running: Running, now = Date.now()): number {
  return running.spent + (running.since === null ? 0 : Math.max(0, now - running.since));
}

export function remainingOf(running: Running, now = Date.now()): number {
  return Math.max(0, running.length - spentOf(running, now));
}

export function startSprint(minutes: number, target: number, startWords: number, book: unknown): void {
  const now = Date.now();
  set({
    running: { phase: "running", id: `sprint-${now.toString(36)}`, startedAt: now, length: minutes * 60_000, spent: 0, since: now, startWords, target, book },
    last: null,
    now,
  });
}

export function pauseSprint(): void {
  const { running } = state;
  if (running?.phase !== "running") return;
  const now = Date.now();
  set({ running: { ...running, phase: "paused", spent: spentOf(running, now), since: null }, now });
}

export function resumeSprint(): void {
  const { running } = state;
  if (running?.phase !== "paused") return;
  const now = Date.now();
  set({ running: { ...running, phase: "running", since: now }, now });
}

/** Stop the sprint and give back its record, with the words it added. Null if none was running. */
export function endSprint(bookWords: number, ended: SprintRecord["ended"]): SprintRecord | null {
  const { running } = state;
  if (!running) return null;
  const now = Date.now();
  const spent = Math.min(running.length, spentOf(running, now));
  const record: SprintRecord = {
    id: running.id,
    at: running.startedAt,
    minutes: Math.round(running.length / 60_000),
    seconds: Math.round(spent / 1000),
    words: bookWords - running.startWords,
    ...(running.target ? { target: running.target } : {}),
    ended,
  };
  set({ running: null, last: record, now });
  return record;
}

/** Throw the sprint away without keeping it. */
export function cancelSprint(): void {
  if (state.running) set({ running: null, now: Date.now() });
}

export function clearLastSprint(): void {
  if (state.last) set({ last: null });
}
