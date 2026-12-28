import { useSyncExternalStore } from "react";
import { outlineSourceFromHtml } from "../model/outlinePlan";
import { parseStructure, readStructure } from "../model/ownStructures";
import type { Structure } from "../model/structures";
import { keepSettings } from "./keptSettings";

/** The writer's own story structures, kept on this computer for every book. A book that uses one on its charts carries a copy. */
export const STRUCTURES_KEY = "novel-surgeon.structures";

let cache: Structure[] | null = null;
const listeners = new Set<() => void>();

function load(): Structure[] {
  if (cache) return cache;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STRUCTURES_KEY) ?? "[]");
    cache = (Array.isArray(saved) ? saved : []).flatMap((item) => parseStructure(item) ?? []);
  } catch {
    cache = [];
  }
  return cache;
}

function save(next: Structure[]): void {
  cache = next;
  try {
    if (next.length) localStorage.setItem(STRUCTURES_KEY, JSON.stringify(next));
    else localStorage.removeItem(STRUCTURES_KEY);
  } catch {
    // Storage refused: they still hold until the app closes.
  }
  keepSettings();
  for (const listener of listeners) listener();
}

export function useOwnStructures(): Structure[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load,
  );
}

/** Keeps a structure. A name that is taken gets a number, so nothing is written over. */
export function keepStructure(structure: Structure): Structure {
  const taken = new Set(load().map((item) => item.name.toLowerCase()));
  let name = structure.name;
  for (let count = 2; taken.has(name.toLowerCase()); count += 1) name = `${structure.name} ${count}`;
  const kept = { ...structure, name };
  save([...load(), kept]);
  return kept;
}

export function forgetStructure(id: string): void {
  save(load().filter((item) => item.id !== id));
}

/** A shared structure, or an outline in Markdown, plain text or Word. */
export async function readStructureFile(file: File): Promise<Structure | null> {
  if (/\.docx$/i.test(file.name)) {
    const mammoth = await import("mammoth");
    return readStructure(outlineSourceFromHtml((await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })).value), file.name);
  }
  return readStructure(await file.text(), file.name);
}
