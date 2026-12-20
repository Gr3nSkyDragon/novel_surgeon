import { useSyncExternalStore } from "react";

/** Ctrl+Shift+P asks the manuscript to drop a [DERF] placeholder. The count goes up once per press. */
let tick = 0;
const listeners = new Set<() => void>();

export function requestPlaceholder(): void {
  tick += 1;
  for (const listener of listeners) listener();
}

export function placeholderTick(): number {
  return tick;
}

export function usePlaceholderTick(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    placeholderTick,
  );
}
