import { useSyncExternalStore } from "react";

/** Choices about the app itself, kept on this phone. */
export type Settings = { /** The outline's row of places a new point can go. */ addRow: boolean };

const KEY = "novel-surgeon-mobile.settings";
let settings: Settings = { addRow: false };
try {
  settings = { addRow: (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>).addRow === true };
} catch {
  // The usual ones will do.
}
const watchers = new Set<() => void>();
const watch = (hear: () => void) => (watchers.add(hear), () => void watchers.delete(hear));

export const useSettings = (): Settings => useSyncExternalStore(watch, () => settings);
export function setSettings(patch: Partial<Settings>): void {
  settings = { ...settings, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Only means it is not remembered.
  }
  watchers.forEach((hear) => hear());
}
