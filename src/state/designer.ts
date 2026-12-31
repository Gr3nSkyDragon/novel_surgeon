import type { OwnBox } from "../model/types";
import { boxBytes } from "./ownArt";

/** The message design being added or adjusted. `use` puts a new one on the page. */
export type Draft = { box: OwnBox; bytes: Uint8Array; use?: (id: string) => void };
let draft: Draft | null = null;
const listeners = new Set<() => void>();
const set = (next: Draft | null) => {
  draft = next;
  for (const listener of listeners) listener();
};
export async function addDesign(file: File, use: (id: string) => void): Promise<void> {
  const { readBox } = await import("../model/ownBoxes");
  const { item, bytes } = await readBox(file);
  set({ box: item, bytes, use });
}
export function changeDesign(box: OwnBox): void {
  const bytes = boxBytes(box.id);
  if (bytes) set({ box, bytes });
}
export const closeDesigner = () => set(null);
export const designer = {
  get: () => draft,
  subscribe: (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener)),
};
