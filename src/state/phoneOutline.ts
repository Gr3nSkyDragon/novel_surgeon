import { useSyncExternalStore } from "react";
import type { Outline } from "../model/outlinePlan";

/** An outline that has come from the phone and is waiting to be looked over on the Outline page. */
let waiting: Outline | null = null;
let count = 0;
const listeners = new Set<() => void>();

export function setPhoneOutline(outline: Outline | null): void {
  waiting = outline;
  if (outline) count += 1;
  for (const listener of listeners) listener();
}

export const phoneOutlineCount = () => count;

export function usePhoneOutline(): Outline | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => waiting,
  );
}
