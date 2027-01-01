import { useSyncExternalStore } from "react";
import { dictationPhase, startDictation, stopDictation, subscribeDictation } from "../dictation/dictation";
import { requestCaret } from "./caret";

/**
 * Dictation into the chapter or scratchpad page being written (Tools > Dictate),
 * as opposed to into a note. The speech engine is shared, so
 * this only records that the words it hears belong to the page.
 */

let on = false;
/** The chapter being written: words go into it, at its cursor. */
let chapter: () => string | null = () => null;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (on === next) return;
  on = next;
  for (const listener of listeners) listener();
}

// When the engine stops, for whatever reason (Stop, an error, the microphone unplugged), so does page dictation.
subscribeDictation(() => {
  if (on && dictationPhase() === "idle") set(false);
});

export function usePageDictation(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => on,
  );
}

export function pageDictating(): boolean {
  return on;
}

/** The page being written in the side-by-side window, if the cursor was last put there. */
let beside: string | null = null;
export function writeBeside(id: string | null): void {
  beside = id;
}

/** Where dictated words go. */
export const dictationAim = (): string | null => beside ?? chapter();

/** The writing page says which chapter is open, so words land in the right one. */
export function aimPageDictation(target: () => string | null): void {
  chapter = target;
}

function heard(text: string): void {
  const id = dictationAim();
  if (id) requestCaret(id, { kind: "dictate", text });
}

/** Wait for dictation elsewhere (the notes) to finish writing down its last words. */
async function idle(): Promise<void> {
  for (let tries = 0; dictationPhase() !== "idle" && tries < 100; tries++) await new Promise((done) => setTimeout(done, 50));
}

export async function startPageDictation(): Promise<void> {
  if (on) return;
  if (dictationPhase() !== "idle") {
    stopDictation();
    await idle();
  }
  set(true);
  await startDictation(heard, "page");
  if (dictationPhase() === "idle") set(false);
}

export function stopPageDictation(): void {
  if (!on) return;
  stopDictation();
  // Words already spoken still arrive; the flag drops when the engine is idle.
  if (dictationPhase() === "idle") set(false);
}

export function togglePageDictation(): void {
  if (on) stopPageDictation();
  else void startPageDictation();
}
