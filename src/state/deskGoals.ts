import { useSyncExternalStore } from "react";
import { DEFAULT_DESK_GOALS, parseDeskGoals, type DeskGoals } from "../model/goals";
import { keepSettings } from "./keptSettings";

const KEY = "novel-surgeon.goals";

function load(): DeskGoals {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseDeskGoals(JSON.parse(raw)) : { ...DEFAULT_DESK_GOALS };
  } catch {
    return { ...DEFAULT_DESK_GOALS };
  }
}

let current = load();
const listeners = new Set<() => void>();

export function deskGoals(): DeskGoals {
  return current;
}

export function setDeskGoals(patch: Partial<DeskGoals>): void {
  current = parseDeskGoals({ ...current, ...patch });
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private windows can refuse storage; the choice still applies until reload.
  }
  keepSettings();
  for (const listener of listeners) listener();
}

export function useDeskGoals(): DeskGoals {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    deskGoals,
  );
}
