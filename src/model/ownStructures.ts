import { t } from "../i18n";
import { createId } from "./ids";
import { parseOutline } from "./outlinePlan";
import { turningPoints, pacingStructure } from "./pacing";
import { manuscriptOrder } from "./project";
import type { Structure } from "./structures";
import type { Project } from "./types";

/** Story structures of the writer's own: made from a book's outline, or read from a file. */

const LIMIT = { name: 120, about: 2000, acts: 40, beats: 200, turns: 60 };
export const STRUCTURE_FILE = ".structure.json";

/** "Chapter 3: The Storm" is a beat called "The Storm". A chapter with only a number goes by its first scene, when that has words. */
function beatName(title: string, firstBeat: string): string {
  const name = title.replace(/^(?:chapter|ch\.?)\s+[\w-]+(?:\s*[:.–—-]\s*|$)/i, "").trim();
  return (name || firstBeat.trim() || title.trim() || "Untitled").slice(0, LIMIT.name);
}

/** A name used twice gets a number, since turning points find their beat by name. */
function told(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const count = (seen.get(name.toLowerCase()) ?? 0) + 1;
    seen.set(name.toLowerCase(), count);
    return count > 1 ? `${name} (${count})` : name;
  });
}

/** Where a new act begins, and the middle of the book: the turning points of a structure nobody has given any. */
function usualTurns(acts: Structure["acts"], at: (index: number) => number): Structure["turns"] {
  const beats = acts.flatMap((act) => act.beats.map(([name]) => name));
  const turns = new Map<number, number>();
  let index = 0;
  for (const act of acts) {
    if (index > 0 && act.beats.length) turns.set(index, at(index));
    index += act.beats.length;
  }
  if (beats.length > 4) {
    const middle = beats.findIndex((_, position) => at(position) >= 50);
    if (middle > 0 && ![...turns.values()].some((share) => Math.abs(share - 50) < 6)) turns.set(middle, at(middle));
  }
  return [...turns].sort((a, b) => a[0] - b[0]).map(([position, share]) => [beats[position], share]);
}

/** The book's own outline as a structure for the next book: a beat for each chapter, and its turning points where this book has them. */
export function structureFromBook(project: Project, words: (chapterId: string) => number, name = t("{title}’s structure", { title: project.title.trim() || t("Untitled") })): Structure | null {
  const order = manuscriptOrder(project);
  const byId = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  const names = told(order.map((id) => beatName(byId.get(id)!.title, byId.get(id)!.beats[0]?.text ?? "")));
  const nameOf = new Map(order.map((id, index) => [id, names[index]]));
  const acts = project.acts
    .map((act) => ({ title: act.title.trim() || t("Untitled"), beats: act.chapterIds.filter((id) => nameOf.has(id)).map((id): [string, string] => [nameOf.get(id)!, byId.get(id)!.synopsis.trim().slice(0, LIMIT.about)]) }))
    .filter((act) => act.beats.length);
  if (!acts.length) return null;
  // A plan with nothing written yet is measured by its chapters.
  const written = order.some((id) => words(id) > 0);
  const weights = order.map((id) => (written ? words(id) : 1));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const at = (index: number) => Math.round((weights.slice(0, index).reduce((sum, weight) => sum + weight, 0) / total) * 100);
  const shape = pacingStructure(project);
  const own = shape ? turningPoints(shape, project, order.map((id, index) => ({ id, words: weights[index] }))).filter((turn) => turn.own) : [];
  const turns = own.length ? own.map((turn): [string, number] => [turn.name, Math.round(turn.own!.at)]) : usualTurns(acts, at);
  return { id: createId("structure"), name: name.slice(0, LIMIT.name), group: "Yours", acts, turns: turns.sort((a, b) => a[1] - b[1]) };
}

/** An outline from a file, as a structure. Null when it has no chapters in it. */
export function structureFromText(text: string, name: string): Structure | null {
  const outline = parseOutline(text).filter((act) => act.chapters.length);
  if (!outline.length) return null;
  const names = told(outline.flatMap((act) => act.chapters.map((chapter) => beatName(chapter.title, chapter.beats[0] ?? ""))));
  let next = 0;
  const acts = outline.map((act, index) => ({
    title: act.title?.trim() || (outline.length > 1 ? t("Act {index}", { index: index + 1 }) : t("The Story")),
    beats: act.chapters.map((chapter): [string, string] => [names[next++], [chapter.synopsis, ...chapter.beats].filter(Boolean).join("\n").slice(0, LIMIT.about)]),
  }));
  return { id: createId("structure"), name: name.trim().slice(0, LIMIT.name) || t("Structure"), group: "Yours", acts, turns: usualTurns(acts, (index) => Math.round((index / names.length) * 100)) };
}

const pair = (value: unknown): value is [string, unknown] => Array.isArray(value) && typeof value[0] === "string" && !!value[0].trim();

/** A structure read back from a file, a book or the desk's settings. Null for anything else. */
export function parseStructure(value: unknown): Structure | null {
  const raw = value as Record<string, unknown> | null;
  if (!raw || typeof raw !== "object" || typeof raw.name !== "string" || !Array.isArray(raw.acts)) return null;
  const acts = raw.acts.slice(0, LIMIT.acts).flatMap((item: unknown): Structure["acts"] => {
    const act = item as { title?: unknown; beats?: unknown } | null;
    const beats = (Array.isArray(act?.beats) ? act.beats : []).filter(pair).slice(0, LIMIT.beats).map(([name, about]): [string, string] => [name.trim().slice(0, LIMIT.name), typeof about === "string" ? about.slice(0, LIMIT.about) : ""]);
    return beats.length ? [{ title: typeof act?.title === "string" && act.title.trim() ? act.title.trim().slice(0, LIMIT.name) : t("Untitled"), beats }] : [];
  });
  if (!acts.length) return null;
  const seen = new Set<string>();
  const turns = (Array.isArray(raw.turns) ? raw.turns : [])
    .filter(pair)
    .flatMap(([name, at]): Structure["turns"] => {
      const share = Number(at);
      if (!Number.isFinite(share) || share < 0 || share > 100 || seen.has(name.trim())) return [];
      seen.add(name.trim());
      return [[name.trim().slice(0, LIMIT.name), Math.round(share)]];
    })
    .slice(0, LIMIT.turns);
  // Its id may not be one of the built-in ones, which would hide it.
  const id = typeof raw.id === "string" && raw.id.startsWith("structure") ? raw.id : createId("structure");
  return { id, name: raw.name.trim().slice(0, LIMIT.name) || t("Structure"), ...(typeof raw.by === "string" && raw.by.trim() ? { by: raw.by.trim().slice(0, LIMIT.name) } : {}), group: "Yours", acts, turns };
}

export function structureFile(structure: Structure): string {
  const { name, by, acts, turns } = structure;
  return `${JSON.stringify({ kind: "novel-surgeon-structure", name, by, acts, turns }, null, 2)}\n`;
}

/** A shared structure, or any outline: named after itself, or after the file. */
export function readStructure(text: string, fileName: string): Structure | null {
  if (text.trimStart().startsWith("{")) {
    try {
      // Always one of its own, so importing the same file twice never makes two with one id.
      const read = parseStructure(JSON.parse(text));
      return read && { ...read, id: createId("structure") };
    } catch {
      return null;
    }
  }
  return structureFromText(text, fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
}
