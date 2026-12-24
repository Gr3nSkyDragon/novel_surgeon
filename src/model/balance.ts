import { chapterCards } from "./corkboard";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

/**
 * How the book is shared out among its people, from the scene details: how
 * much of it each point of view carries, where it passes from one to the
 * next, and who is ever in a scene with whom.
 */
export type BalanceScene = { chapterId: string; /** Which scene of its chapter, from 0. */ index: number; beatId?: string; pov?: string; /** Everyone there, whoever sees it included. */ people: string[]; words: number };

/** Every scene in reading order. */
export function balanceScenes(project: Project, texts: Record<string, string>): BalanceScene[] {
  const known = new Set((project.bible?.entries ?? []).map((entry) => entry.id));
  const people = new Set((project.bible?.entries ?? []).filter((entry) => entry.kind === "character").map((entry) => entry.id));
  return manuscriptOrder(project).flatMap((chapterId) =>
    chapterCards(project, chapterId, texts[chapterId] ?? "").map(({ index, beat, words }): BalanceScene => {
      const pov = beat?.scene?.pov && known.has(beat.scene.pov) ? beat.scene.pov : undefined;
      return { chapterId, index, beatId: beat?.id, pov, people: [...new Set([...(pov ? [pov] : []), ...(beat?.scene?.cast ?? []).filter((id) => people.has(id))])], words };
    }),
  );
}

export type PovShare = { id: string; words: number; scenes: number; chapters: number; /** Of the words whose point of view is known, 0 to 1. */ share: number; /** The most words in a row told by someone else, between two of its scenes. */ away: number };
export type PovRun = { pov?: string; words: number; from: BalanceScene; scenes: number };
export type PovSwitch = { at: BalanceScene; from: string; to: string; /** In the middle of a chapter, not at its start. */ within: boolean };
export type PovReport = { shares: PovShare[]; runs: PovRun[]; switches: PovSwitch[]; /** Scenes with words and no point of view set. */ unset: { scenes: number; words: number }; words: number };

export function povReport(scenes: BalanceScene[]): PovReport {
  const written = scenes.filter((scene) => scene.words > 0);
  const known = written.filter((scene) => scene.pov);
  const words = known.reduce((sum, scene) => sum + scene.words, 0);
  const runs: PovRun[] = [];
  const switches: PovSwitch[] = [];
  let last: BalanceScene | undefined;
  for (const scene of written) {
    const run = runs.at(-1);
    if (run && run.pov === scene.pov) {
      run.words += scene.words;
      run.scenes += 1;
    } else runs.push({ pov: scene.pov, words: scene.words, from: scene, scenes: 1 });
    if (!scene.pov) continue;
    // A scene nobody has filled in says nothing about whose it is, so the switch is counted where it is next known.
    if (last && last.pov !== scene.pov) switches.push({ at: scene, from: last.pov!, to: scene.pov, within: last.chapterId === scene.chapterId });
    last = scene;
  }
  const shares = [...new Set(known.map((scene) => scene.pov!))].map((id): PovShare => {
    const own = known.filter((scene) => scene.pov === id);
    let [away, gap] = [0, 0];
    let begun = false;
    for (const scene of written) {
      if (scene.pov === id) {
        if (begun) away = Math.max(away, gap);
        begun = true;
        gap = 0;
      } else gap += scene.words;
    }
    const total = own.reduce((sum, scene) => sum + scene.words, 0);
    return { id, words: total, scenes: own.length, chapters: new Set(own.map((scene) => scene.chapterId)).size, share: total / words, away };
  });
  shares.sort((left, right) => right.words - left.words);
  const unset = written.filter((scene) => !scene.pov);
  return { shares, runs, switches, unset: { scenes: unset.length, words: unset.reduce((sum, scene) => sum + scene.words, 0) }, words };
}

export type CastMember = { id: string; scenes: number; words: number; /** How many others they share a scene with. */ meets: number };
export type CastPair = { a: string; b: string; scenes: BalanceScene[] };
export type CastReport = { people: CastMember[]; pairs: CastPair[]; scenes: number };

/** Who is in how many scenes, and with whom. Scenes still to be written count: a plan can be out of balance too. */
export function castReport(scenes: BalanceScene[]): CastReport {
  const cast = scenes.filter((scene) => scene.people.length);
  const pairs = new Map<string, CastPair>();
  const people = new Map<string, CastMember>();
  for (const scene of cast) {
    scene.people.forEach((id, at) => {
      const member = people.get(id) ?? { id, scenes: 0, words: 0, meets: 0 };
      people.set(id, { ...member, scenes: member.scenes + 1, words: member.words + scene.words });
      for (const other of scene.people.slice(at + 1)) {
        const [a, b] = [id, other].sort();
        const pair = pairs.get(`${a} ${b}`) ?? { a, b, scenes: [] };
        pair.scenes.push(scene);
        pairs.set(`${a} ${b}`, pair);
      }
    });
  }
  for (const { a, b } of pairs.values()) for (const id of [a, b]) people.get(id)!.meets += 1;
  return {
    people: [...people.values()].sort((left, right) => right.scenes - left.scenes || right.words - left.words),
    pairs: [...pairs.values()].sort((left, right) => right.scenes.length - left.scenes.length),
    scenes: cast.length,
  };
}

export const pairOf = (report: CastReport, one: string, two: string) => report.pairs.find((pair) => (pair.a === one && pair.b === two) || (pair.a === two && pair.b === one));
