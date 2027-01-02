import { t } from "../i18n";
import { bible } from "./bible";
import { bookBeats } from "./corkboard";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

/** The structural questions to ask of a finished draft, before the sentences are worth fixing. */
export const STRUCTURE_QUESTIONS = [
  { key: "filler", name: t("Filler"), ask: t("Could a scene go without anything after it changing?") },
  { key: "repeats", name: t("Repeated beats"), ask: t("Do two scenes do the same job?") },
  { key: "links", name: t("Weak scene links"), ask: t("Does each scene happen because of the one before?") },
  { key: "themes", name: t("Theme drift"), ask: t("Does any stretch lose sight of what the book is about?") },
] as const;

export type StructureKey = (typeof STRUCTURE_QUESTIONS)[number]["key"];
export type StructureAnswer = { done?: boolean; note?: string };

/** Ticks a question or notes something under it. An answer with nothing in it is not kept. */
export function answerStructure(project: Project, key: StructureKey, patch: StructureAnswer): Project {
  return { ...project, structure: parseStructurePass({ ...project.structure, [key]: { ...project.structure?.[key], ...patch } }) };
}

export function parseStructurePass(value: unknown): Project["structure"] {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, StructureAnswer | null | undefined>;
  const kept = STRUCTURE_QUESTIONS.flatMap(({ key }): [StructureKey, StructureAnswer][] => {
    const done = raw[key]?.done === true;
    const note = typeof raw[key]?.note === "string" ? raw[key].note : "";
    return done || note ? [[key, { ...(done ? { done } : {}), ...(note ? { note } : {}) }]] : [];
  });
  return kept.length ? Object.fromEntries(kept) : undefined;
}

/**
 * The chapters to start with, by what the writer has filled in: scenes that
 * follow with "And then", and chapters no theme is strongest in. Filler and
 * repeated beats are for the writer to judge.
 */
export function chaptersToCheck(project: Project, key: StructureKey): string[] {
  if (key === "links") return [...new Set(bookBeats(project).filter(({ beat }) => beat.scene?.link === "then").map(({ chapterId }) => chapterId))];
  if (key !== "themes") return [];
  const strong = new Set(bible(project).themes.flatMap((theme) => theme.chapterIds));
  // With no theme placed anywhere, every chapter would be on the list.
  return strong.size ? manuscriptOrder(project).filter((id) => !strong.has(id)) : [];
}
