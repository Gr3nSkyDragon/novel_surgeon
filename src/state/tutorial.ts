import { useSyncExternalStore } from "react";
import { NEW_TUTORIAL, parseTutorial, type Tutorial } from "../model/tutorial";
import { keepSettings } from "./keptSettings";

const KEY = "novel-surgeon.tutorial";

function load(): Tutorial {
  try {
    return parseTutorial(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return NEW_TUTORIAL;
  }
}

let current = load();
const listeners = new Set<() => void>();

export const tutorial = () => current;

export function setTutorial(next: Tutorial): void {
  if (next === current) return;
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage refused: it holds until the app closes.
  }
  keepSettings();
  for (const listener of listeners) listener();
}

export const useTutorial = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
