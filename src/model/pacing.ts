import { t } from "../i18n";
import { manuscriptOrder } from "./project";
import { STRUCTURES, structureById, type Structure } from "./structures";
import type { Project, TurnPin } from "./types";

/**
 * A story structure laid over the book as it stands: where each turning point
 * would fall, going by its share of the words, and where the book has it:
 * where the writer pinned it, or else a chapter or scene that goes by its name.
 */
export type TurningPoint = {
  name: string;
  /** About how far into the book it usually falls, in percent of the words. */
  at: number;
  /** The word it falls on. */
  word: number;
  /** The chapter there, and how far into it, 0 to 1. */
  chapterId: string;
  index: number;
  into: number;
  /** Where this book has it, when it is pinned or a chapter or scene is named for it. */
  own?: { chapterId: string; beatId?: string; at: number; index: number; into: number; pinned: boolean };
};

const plain = (text: string) => text.toLowerCase().replace(/^the\s+/, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The chapter a pin is in now. A scene may have been moved to another since. */
const pinHome = (project: Project, pin: TurnPin): string => (pin.beatId && project.chapters.find((chapter) => chapter.beats.some((beat) => beat.id === pin.beatId))?.id) || pin.chapterId;

/**
 * @param sceneAt How far into its chapter a scene begins, 0 to 1. Without it, scenes are taken to be equally long.
 */
export function turningPoints(structure: Structure, project: Project, chapters: { id: string; words: number }[], sceneAt?: (chapterId: string, scene: number) => number): TurningPoint[] {
  const total = chapters.reduce((sum, chapter) => sum + chapter.words, 0);
  if (!total) return [];
  const starts: number[] = [];
  chapters.reduce((sum, chapter) => (starts.push(sum), sum + chapter.words), 0);
  const pins = project.turnPins?.[structure.id] ?? {};
  const byId = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  const pinned = (name: string): TurningPoint["own"] => {
    const pin = pins[name];
    const chapterId = pin && pinHome(project, pin);
    const index = chapters.findIndex((chapter) => chapter.id === chapterId);
    if (!pin || !chapterId || index < 0) return undefined;
    const beats = byId.get(chapterId)?.beats ?? [];
    const scene = pin.beatId ? beats.findIndex((beat) => beat.id === pin.beatId) : -1;
    const into = scene > 0 ? Math.min(1, sceneAt?.(chapterId, scene) ?? scene / beats.length) : 0;
    return { chapterId, ...(scene >= 0 ? { beatId: pin.beatId } : {}), index, into, at: ((starts[index] + into * chapters[index].words) / total) * 100, pinned: true };
  };
  return structure.turns.map(([name, at]) => {
    const word = Math.round((total * at) / 100);
    // The last chapter that begins at or before it, passing over ones with nothing written.
    const index = Math.max(0, starts.reduce((found, start, i) => (start <= word && chapters[i].words > 0 ? i : found), -1));
    const named = chapters.findIndex(({ id }) => {
      const chapter = byId.get(id);
      return !!chapter && [chapter.title.replace(/^[^:]*:\s*/, ""), chapter.title, ...chapter.beats.map((beat) => beat.text)].some((text) => plain(text) === plain(name));
    });
    const own = pinned(name) ?? (named >= 0 && chapters[named].words ? { chapterId: chapters[named].id, at: (starts[named] / total) * 100, index: named, into: 0, pinned: false } : undefined);
    return {
      name,
      at,
      word,
      chapterId: chapters[index].id,
      index,
      into: Math.min(1, (word - starts[index]) / Math.max(1, chapters[index].words)),
      ...(own ? { own } : {}),
    };
  });
}

/** How many words the book gives a pinned turning point, by its scene or else its chapter, next to its usual one. */
export type TurnRoom = { of: "scene" | "chapter"; words: number; usual: number; short: boolean };

/** Less than this much of the usual, and a big moment may be going by too fast. */
const TIGHT = 0.6;

export function turnRooms(turns: TurningPoint[], project: Project, chapters: { id: string; words: number }[], sceneAt: (chapterId: string, scene: number) => number): Map<string, TurnRoom> {
  const words = new Map(chapters.map((chapter) => [chapter.id, chapter.words]));
  const scenes = new Map<string, number>();
  for (const { id, beats } of project.chapters) {
    beats.forEach((beat, index) => scenes.set(beat.id, Math.round((words.get(id) ?? 0) * ((index + 1 < beats.length ? sceneAt(id, index + 1) : 1) - sceneAt(id, index)))));
  }
  const middle = (list: number[]) => list.filter(Boolean).sort((a, b) => a - b)[Math.floor(list.filter(Boolean).length / 2)] ?? 0;
  const usual = { scene: middle([...scenes.values()]), chapter: middle([...words.values()]) };
  return new Map(
    turns.flatMap(({ name, own }): [string, TurnRoom][] => {
      if (!own?.pinned) return [];
      const of = own.beatId ? "scene" : "chapter";
      const size = (own.beatId ? scenes.get(own.beatId) : words.get(own.chapterId)) ?? 0;
      return size ? [[name, { of, words: size, usual: usual[of], short: size < usual[of] * TIGHT }]] : [];
    }),
  );
}

/** Puts a turning point on a chapter or scene, or takes it off again. */
export function pinTurn(project: Project, structureId: string, name: string, pin: TurnPin | null): Project {
  const { [name]: _old, ...rest } = project.turnPins?.[structureId] ?? {};
  const { [structureId]: _pins, ...others } = project.turnPins ?? {};
  const next = pin ? { ...rest, [name]: pin } : rest;
  return { ...project, turnPins: Object.keys(next).length ? { ...others, [structureId]: next } : others };
}

/** Draws this structure's turning points on the charts. One of the writer's own is kept with the book. */
export function chooseStructure(project: Project, structure: Structure | undefined): Project {
  return { ...project, pacing: structure?.id, ownStructure: structure?.group === "Yours" ? structure : undefined };
}

/**
 * Lays a structure over the chapters the book already has: each turning point
 * is pinned where it usually falls, for the writer to move. Ones the book has
 * already, by a pin or by name, stay where they are.
 */
export function overlayStructure(project: Project, structure: Structure, words: (chapterId: string) => number): Project {
  const order = manuscriptOrder(project);
  const written = order.some((id) => words(id) > 0);
  const chosen = chooseStructure(project, structure);
  const turns = turningPoints(structure, chosen, order.map((id) => ({ id, words: written ? words(id) : 1 })));
  return turns.reduce((next, turn) => (turn.own ? (turn.own.pinned ? next : pinTurn(next, structure.id, turn.name, { chapterId: turn.own.chapterId })) : pinTurn(next, structure.id, turn.name, { chapterId: turn.chapterId })), chosen);
}

/** The turning points pinned to each chapter, for the outline. */
export function chapterTurns(project: Project): Map<string, string[]> {
  const structure = pacingStructure(project);
  const by = new Map<string, string[]>();
  for (const [name] of structure?.turns ?? []) {
    const pin = project.turnPins?.[structure!.id]?.[name];
    if (pin) by.set(pinHome(project, pin), [...(by.get(pinHome(project, pin)) ?? []), name]);
  }
  return by;
}

export type ActShare = { id: string; title: string; words: number; /** 0 to 1. */ share: number; /** How far into the book it begins, in percent. */ from: number };

/** Each act's part of the words. Acts with no chapters are left out. */
export function actShares(project: Project, words: Map<string, number>): ActShare[] {
  const inBook = new Set(manuscriptOrder(project));
  const acts = project.acts
    .map((act) => ({ act, ids: act.chapterIds.filter((id) => inBook.has(id)) }))
    .filter(({ ids }) => ids.length)
    .map(({ act, ids }) => ({ id: act.id, title: act.title.trim() || t("Untitled section"), words: ids.reduce((sum, id) => sum + (words.get(id) ?? 0), 0) }));
  const total = acts.reduce((sum, act) => sum + act.words, 0) || 1;
  let before = 0;
  return acts.map((act) => {
    const from = (before / total) * 100;
    before += act.words;
    return { ...act, share: act.words / total, from };
  });
}

/** The structure chosen for this book's charts. */
export const pacingStructure = (project: Project): Structure | undefined => (project.pacing && project.ownStructure?.id === project.pacing ? project.ownStructure : structureById(project.pacing ?? ""));

export const parsePacing = (value: unknown, own: Structure | null = null): string | undefined => (typeof value === "string" && own?.id === value ? value : STRUCTURES.find((structure) => structure.id === value)?.id);

export function parseTurnPins(value: unknown): Project["turnPins"] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const out: NonNullable<Project["turnPins"]> = {};
  for (const [structureId, pins] of Object.entries(value as Record<string, unknown>)) {
    const kept = Object.entries((pins && typeof pins === "object" ? pins : {}) as Record<string, TurnPin | null>).flatMap(([name, pin]): [string, TurnPin][] =>
      pin && typeof pin.chapterId === "string" ? [[name, { chapterId: pin.chapterId, ...(typeof pin.beatId === "string" ? { beatId: pin.beatId } : {}) }]] : [],
    );
    if (kept.length) out[structureId] = Object.fromEntries(kept);
  }
  return Object.keys(out).length ? out : undefined;
}
