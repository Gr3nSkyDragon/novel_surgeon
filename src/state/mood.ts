import { t } from "../i18n";
import { useSyncExternalStore } from "react";
import { writingDay } from "../model/goals";
import { parseMoodLog, type MoodEntry, type MoodLog } from "../model/mood";
import { loadMoodLog, saveMoodLog } from "../storage/library";
import { deskGoals } from "./deskGoals";

/**
 * The mood log, kept in one file beside the books rather than inside any of
 * them, so it never goes out with an exported project.
 */
type Mood = {
  /** null until it has been read. */
  log: MoodLog | null;
  /** The day to ask about, while the question is on screen. */
  asking: string | null;
  error: string | null;
};

const ASKED_KEY = "novel-surgeon.mood-asked";
let state: Mood = { log: null, asking: null, error: null };
const listeners = new Set<() => void>();

function set(patch: Partial<Mood>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function useMood(): Mood {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

export function today(): string {
  return writingDay(new Date(), deskGoals().dayEndsAt);
}

export async function readMoods(): Promise<MoodLog | null> {
  if (state.log) return state.log;
  try {
    const log = parseMoodLog(await loadMoodLog());
    set({ log, error: null });
    return log;
  } catch {
    set({ error: t("Couldn't read the mood log.") });
    return null;
  }
}

/** Asks how the writer is, unless today has been asked or written down already. Skipping counts. */
export async function askMood(): Promise<void> {
  const day = today();
  if (askedOn() === day) return;
  const log = await readMoods();
  if (!log || log[day]) return;
  set({ asking: day });
}

export function doneAsking(): void {
  if (state.asking) {
    try {
      localStorage.setItem(ASKED_KEY, state.asking);
    } catch {
      // Without storage it may ask again after a restart.
    }
  }
  set({ asking: null });
}

function askedOn(): string | null {
  try {
    return localStorage.getItem(ASKED_KEY);
  } catch {
    return null;
  }
}

/** Writes one day down, or takes it out. The file is changed first, so what is on screen is what is saved. */
export async function setMood(day: string, entry: MoodEntry | null): Promise<boolean> {
  const log = await readMoods();
  if (!log) return false;
  const next = { ...log };
  if (entry) next[day] = entry;
  else delete next[day];
  try {
    await saveMoodLog(next);
    set({ log: next, error: null });
    return true;
  } catch {
    set({ error: t("Couldn't save the mood log.") });
    return false;
  }
}
