import { t } from "../i18n";
import { createId } from "./ids";
import { blockSpans, inlinesText, parseProse, standsAlone } from "./markdown";
import { chapterLines, plotting, setStop, type Plotline } from "./plotting";
import { manuscriptOrder } from "./project";
import { setScene } from "./scenes";
import type { Beat, Project } from "./types";
import { applyEdits, diffEdit, repin, type WordsChange } from "./words";
import { cachedWordCount } from "./wordcache";

/**
 * Every scene as a card. A beat stands for a scene by its place in the chapter
 * (see model/beats), so moving a card moves the beat, its details and the
 * scene's own words together, and every other beat stays beside its own scene.
 */

/** One scene. It has a beat, or words, or both; `index` is its place in the chapter. */
export type SceneCard = { chapterId: string; index: number; beat?: Beat; opening: string; words: number };

/** Where a scene goes: before the scene now at `index`, or at the end. */
export type SceneSpot = { chapterId: string; index: number };

/** The words of each scene, cut at the scene breaks. The rest of the text is exactly as it was. */
export function sceneTexts(prose: string): string[] {
  const text = prose.replace(/\r\n/g, "\n");
  const spans = blockSpans(text);
  const scenes: string[] = [];
  let from = 0;
  parseProse(text).forEach((block, index) => {
    if (block.type !== "scene") return;
    scenes.push(text.slice(from, spans[index].from).trim());
    from = spans[index].to;
  });
  return [...scenes, text.slice(from).trim()];
}

/** How far into its chapter a scene begins, 0 to 1, by its words. */
export const sceneStarts =
  (texts: Record<string, string>) =>
  (chapterId: string, scene: number): number => {
    const words = sceneTexts(texts[chapterId] ?? "").map((text) => (text ? cachedWordCount(text) : 0));
    const total = words.reduce((sum, count) => sum + count, 0);
    return total ? words.slice(0, scene).reduce((sum, count) => sum + count, 0) / total : 0;
  };

function joinScenes(scenes: string[]): string {
  let last = scenes.length;
  // A break with nothing after it says nothing.
  while (last > 1 && !scenes[last - 1]) last -= 1;
  return scenes
    .slice(0, last)
    .flatMap((scene, index) => [...(index ? ["---"] : []), ...(scene ? [scene] : [])])
    .join("\n\n");
}

/** The scenes of one chapter that there is anything to show for. */
export function chapterCards(project: Project, chapterId: string, prose: string): SceneCard[] {
  const beats = project.chapters.find((chapter) => chapter.id === chapterId)?.beats ?? [];
  const texts = sceneTexts(prose);
  return Array.from({ length: Math.max(beats.length, texts.length) }, (_, index): SceneCard => {
    const text = texts[index] ?? "";
    const first = text ? parseProse(text).find((block) => !standsAlone(block)) : undefined;
    const opening = first && "inlines" in first ? inlinesText(first.inlines).trim() : "";
    return { chapterId, index, beat: beats[index], opening: opening.length > 90 ? `${opening.slice(0, 90).replace(/\s+\S*$/, "")}…` : opening, words: text ? cachedWordCount(text) : 0 };
  }).filter((card) => card.beat || card.words);
}

/** The scene's beat, made if it has none yet, with empty ones holding the places before it. */
export function withBeat(project: Project, chapterId: string, index: number): { project: Project; beatId: string } {
  const chapter = project.chapters.find((item) => item.id === chapterId);
  const there = chapter?.beats[index];
  if (there) return { project, beatId: there.id };
  const beats = [...(chapter?.beats ?? [])];
  while (beats.length <= index) beats.push({ id: createId("beat"), text: "" });
  return { project: { ...project, chapters: project.chapters.map((item) => (item.id === chapterId ? { ...item, beats } : item)) }, beatId: beats[index].id };
}

type Piece = { beat?: Beat; text: string; /** Where its paragraphs were: the chapter, and the first block and how many. */ from: string; block: number; size: number };

function pieces(project: Project, chapterId: string, prose: string): Piece[] {
  const beats = project.chapters.find((chapter) => chapter.id === chapterId)?.beats ?? [];
  const texts = sceneTexts(prose);
  let block = 0;
  const all = Array.from({ length: Math.max(beats.length, texts.length) }, (_, index): Piece => {
    const text = texts[index] ?? "";
    const size = parseProse(text).length;
    const piece = { beat: beats[index], text, from: chapterId, block, size };
    block += size + 1;
    return piece;
  });
  // A chapter with nothing in it has no scenes to go before or after.
  return all.every((piece) => !piece.beat && !piece.text) ? [] : all;
}

export type SceneMove = { project: Project; /** Only the chapters whose words changed. */ chapters: Record<string, { text: string; back: ReturnType<typeof applyEdits>["back"] }>; change: WordsChange };

/** Moves a scene, words and all. Null when that would change nothing. */
export function moveScene(project: Project, texts: Record<string, string>, from: SceneSpot, to: SceneSpot): SceneMove | null {
  const same = from.chapterId === to.chapterId;
  const source = pieces(project, from.chapterId, texts[from.chapterId] ?? "");
  const moved = source[from.index];
  if (!moved || !project.chapters.some((chapter) => chapter.id === to.chapterId)) return null;
  if (same && (to.index === from.index || to.index === from.index + 1)) return null;
  source.splice(from.index, 1);
  const target = same ? source : pieces(project, to.chapterId, texts[to.chapterId] ?? "");
  const at = same && to.index > from.index ? to.index - 1 : to.index;
  target.splice(Math.max(0, Math.min(target.length, at)), 0, moved);

  const layouts = new Map([[from.chapterId, source], [to.chapterId, target]]);
  const chapters: SceneMove["chapters"] = {};
  /** Where each piece's paragraphs are now. */
  const homes = new Map<Piece, { chapterId: string; block: number }>();
  for (const [id, scenes] of layouts) {
    const before = texts[id] ?? "";
    const prose = joinScenes(scenes.map((scene) => scene.text));
    let block = 0;
    for (const scene of scenes) {
      homes.set(scene, { chapterId: id, block });
      block += scene.size + 1;
    }
    // Moving a scene nobody has written yet leaves the file alone, unless it takes a place among written ones.
    if (prose !== joinScenes(sceneTexts(before))) chapters[id] = applyEdits(before, [diffEdit(before, prose)]);
  }

  let next = repin(
    {
      ...project,
      chapters: project.chapters.map((chapter) => {
        const scenes = layouts.get(chapter.id);
        if (!scenes) return chapter;
        const last = lastWhere(scenes, (scene) => !!scene.beat);
        return { ...chapter, beats: scenes.slice(0, last + 1).map((scene) => scene.beat ?? { id: createId("beat"), text: "" }) };
      }),
    },
    (pin) => {
      for (const [piece, home] of homes) {
        if (piece.from === pin.chapterId && pin.block >= piece.block && pin.block < piece.block + piece.size) return { ...pin, chapterId: home.chapterId, block: home.block + pin.block - piece.block };
      }
      return pin;
    },
  );
  // A scene brings its plotlines to the chapter it is in now.
  if (!same) for (const lineId of ownLines(project, moved.beat).map((line) => line.id)) next = setStop(next, to.chapterId, lineId, true);
  return {
    project: next,
    chapters,
    change: { kind: "edits", chapters: Object.fromEntries(Object.entries(chapters).map(([id, { text, back }]) => [id, { after: text, back }])) },
  };
}

/* ---------- Plotlines ---------- */

function ownLines(project: Project, beat: Beat | undefined): Plotline[] {
  const ids = beat?.scene?.lines ?? [];
  return ids.length ? plotting(project).lines.filter((line) => ids.includes(line.id)) : [];
}

/** The plotlines a scene is part of: its own, or its chapter's when it names none. */
export function sceneLines(project: Project, chapterId: string, beat: Beat | undefined): Plotline[] {
  const own = ownLines(project, beat);
  return own.length ? own : chapterLines(project, chapterId);
}

/** Puts a scene on these plotlines, and its chapter with it, so the Plot Grid and Plotlines agree. */
export function setSceneLines(project: Project, chapterId: string, beatId: string, lines: string[]): Project {
  let next = setScene(project, chapterId, beatId, { lines });
  for (const line of lines) next = setStop(next, chapterId, line, true);
  return next;
}

/* ---------- Which cards show ---------- */

export type CardFilter = { line?: string; pov?: string; /** "none" is a scene with no status yet. */ status?: string };

export function cardShows(project: Project, card: SceneCard, filter: CardFilter): boolean {
  if (filter.line && !sceneLines(project, card.chapterId, card.beat).some((line) => line.id === filter.line)) return false;
  if (filter.pov && card.beat?.scene?.pov !== filter.pov) return false;
  return !filter.status || (card.beat?.scene?.status ?? "none") === filter.status;
}

/** The place of the last item that passes, or -1. */
export function lastWhere<T>(items: T[], passes: (item: T) => boolean): number {
  let index = items.length - 1;
  while (index >= 0 && !passes(items[index])) index -= 1;
  return index;
}

/** Every beat of the manuscript in reading order. */
export function bookBeats(project: Project): { chapterId: string; index: number; beat: Beat }[] {
  const byId = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  return manuscriptOrder(project).flatMap((chapterId) => (byId.get(chapterId)?.beats ?? []).map((beat, index) => ({ chapterId, index, beat })));
}

/** A scene's name in a list: its chapter, and its beat's words or its place there. */
export function sceneName(project: Project, { chapterId, index, beat }: { chapterId: string; index: number; beat: Beat }): string {
  const title = project.chapters.find((chapter) => chapter.id === chapterId)?.title.trim() || t("Untitled Chapter");
  const words = beat.text.trim();
  return `${title}: ${words ? (words.length > 50 ? `${words.slice(0, 50).trimEnd()}…` : words) : t("scene {index}", { index: index + 1 })}`;
}
