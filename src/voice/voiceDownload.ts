import { useSyncExternalStore } from "react";
import { addressOf, KEPT, voiceFile } from "./voiceFiles";
import { VOICE_GROUPS } from "./voices";

/** Which voices are on this computer, and fetching the rest together. */
const EVERY = VOICE_GROUPS.flatMap((group) => group.voices.map((voice) => voice.id));

async function lacking(): Promise<string[]> {
  const kept = await caches.open(KEPT);
  const have = new Set((await kept.keys()).map((request) => request.url));
  return EVERY.filter((voice) => !have.has(addressOf(voice)));
}

/** missing: null until it has been looked up. done: how much of a download has arrived (0 to 1). */
export type VoiceFiles = { missing: string[] | null; done: number | null; error: string | null };
let files: VoiceFiles = { missing: null, done: null, error: null };
const listeners = new Set<() => void>();
function set(patch: Partial<VoiceFiles>): void {
  files = { ...files, ...patch };
  for (const listener of listeners) listener();
}
export const useVoiceFiles = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => files,
  );

/** The voices not on this computer yet. */
export async function missingVoices(): Promise<string[]> {
  const missing = await lacking().catch(() => []);
  if (files.done === null) set({ missing });
  return missing;
}

let running: Promise<void> | null = null;
/** Downloads every voice not here yet, a few at a time. */
export function downloadVoices(): Promise<void> {
  running ??= (async () => {
    set({ done: 0, error: null });
    let error: string | null = null;
    const wanted = await lacking().catch(() => [] as string[]);
    const queue = [...wanted];
    let arrived = 0;
    const fetchSome = async () => {
      for (let voice = queue.shift(); voice; voice = queue.shift()) {
        try {
          await voiceFile(voice);
          set({ done: (arrived += 1) / wanted.length });
        } catch (reason) {
          error = (reason as Error).message;
        }
      }
    };
    await Promise.all([fetchSome(), fetchSome(), fetchSome(), fetchSome()]);
    set({ done: null, error, missing: await lacking().catch(() => []) });
    running = null;
  })();
  return running;
}
