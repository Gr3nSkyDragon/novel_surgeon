import { t } from "../i18n";
import { sceneTexts } from "./corkboard";
import { createId } from "./ids";
import { settled, type Clash, type Side } from "./clashes";
import { blockMarkdown, isCell, parseProse, serializeProse, type ProseBlock } from "./markdown";
import { mergeProse } from "./mergeText";
import type { Project } from "./types";

/**
 * Other versions of a scene or a chapter, kept beside the one on the page and
 * swapped with it. Each group has one version that is on the page: it is only
 * a name here, since its words are the chapter's own. Swapping puts another
 * version's words on the page and keeps the ones that were there in its place.
 */
export type Version = {
  id: string;
  /** The chapter, or for a scene the chapter it was in when the version was made. */
  chapterId: string;
  /** For a version of one scene: its beat, which goes where the scene goes. */
  beatId?: string;
  name: string;
  /** When it was made, or last swapped out, in milliseconds since the epoch. */
  at: number;
  /** Markdown. Empty for the one on the page. */
  prose: string;
  onPage?: true;
  /** The words it was started from, which tell its changes from the page's when it is merged. */
  base?: string;
};

/** A whole chapter, or one scene of it by its beat. */
export type VersionSpot = { chapterId: string; beatId?: string };

const isIn = (version: Version, { chapterId, beatId }: VersionSpot) => (beatId ? version.beatId === beatId : !version.beatId && version.chapterId === chapterId);

/** The versions of one chapter or scene, the one on the page first. */
export function versionsOf(project: Project, spot: VersionSpot): Version[] {
  return (project.versions ?? []).filter((version) => isIn(version, spot)).sort((left, right) => Number(!!right.onPage) - Number(!!left.onPage) || left.at - right.at);
}

const withVersions = (project: Project, versions: Version[]): Project => {
  const { versions: _old, ...rest } = project;
  return versions.length ? { ...rest, versions } : rest;
};

/** A scene's versions are of one scene, so a scene break in one would push every scene after it out of place. */
const tidy = (prose: string, scene: boolean) => serializeProse(parseProse(prose).filter((block) => !scene || block.type !== "scene"));

/** Another version, starting from these words. The one on the page gets a name too, the first time. */
export function addVersion(project: Project, spot: VersionSpot, name: string, prose: string, at = Date.now()): { project: Project; id: string } {
  const there = versionsOf(project, spot);
  const id = createId("ver");
  const where = { chapterId: spot.chapterId, ...(spot.beatId ? { beatId: spot.beatId } : {}) };
  const first: Version[] = there.some((version) => version.onPage) ? [] : [{ id: createId("ver"), ...where, name: t("First version"), at, prose: "", onPage: true }];
  const count = there.length + first.length + 1;
  return { project: withVersions(project, [...(project.versions ?? []), ...first, { id, ...where, name: name.trim() || t("Version {count}", { count }), at, prose: tidy(prose, !!spot.beatId), ...(prose.trim() ? { base: tidy(prose, !!spot.beatId) } : {}) }]), id };
}

export function updateVersion(project: Project, id: string, patch: { name?: string; prose?: string }): Project {
  return withVersions(project, (project.versions ?? []).map((version) => (version.id === id ? { ...version, ...patch } : version)));
}

/** Takes a version away. The one on the page stays, unless it is the last. */
export function removeVersion(project: Project, id: string): Project {
  const gone = project.versions?.find((version) => version.id === id);
  if (!gone || gone.onPage) return project;
  const left = project.versions!.filter((version) => version.id !== id);
  const group = left.filter((version) => isIn(version, gone));
  return withVersions(project, group.some((version) => !version.onPage) ? left : left.filter((version) => !group.includes(version)));
}

/** Where a scene's words are now: its chapter, and which scene of it. Null when its beat is gone. */
export function sceneOf(project: Project, beatId: string): { chapterId: string; index: number } | null {
  for (const chapter of project.chapters) {
    const index = chapter.beats.findIndex((beat) => beat.id === beatId);
    if (index >= 0) return { chapterId: chapter.id, index };
  }
  return null;
}

/** The words on the page now, for a chapter or one of its scenes. */
export function pageWords(project: Project, texts: Record<string, string>, spot: VersionSpot): string {
  if (!spot.beatId) return texts[spot.chapterId] ?? "";
  const home = sceneOf(project, spot.beatId);
  return home ? (sceneTexts(texts[home.chapterId] ?? "")[home.index] ?? "") : "";
}

/** A chapter with these words in place of one scene's, or of its own when `index` is -1. */
function withWords(chapter: string, index: number, words: string): string {
  if (index < 0) return tidy(words, false);
  const scenes = sceneTexts(chapter);
  while (scenes.length <= index) scenes.push("");
  scenes[index] = tidy(words, true);
  let last = scenes.length;
  while (last > 1 && !scenes[last - 1]) last -= 1;
  return scenes.slice(0, last).flatMap((scene, at) => [...(at ? ["---"] : []), ...(scene ? [scene] : [])]).join("\n\n");
}

/** The chapter a version belongs to, with these words where the version's would go. */
export function putWords(project: Project, texts: Record<string, string>, { chapterId, beatId }: VersionSpot, words: string): { chapterId: string; prose: string } | null {
  const home = beatId ? sceneOf(project, beatId) : { chapterId, index: -1 };
  return home && texts[home.chapterId] !== undefined ? { chapterId: home.chapterId, prose: withWords(texts[home.chapterId], home.index, words) } : null;
}

/** A version's own changes put into the words on the page. Where both changed the same paragraph the page's stays, and the two are handed back to choose from. */
export type VersionMerge = { words: string; clashes: Clash[] };
export function mergeVersion(project: Project, texts: Record<string, string>, version: Version): VersionMerge | null {
  if (version.onPage || version.base === undefined) return null;
  const { blocks, clashes } = mergeProse(parseProse(version.base), parseProse(pageWords(project, texts, version)), parseProse(version.prose));
  const words = (block: ProseBlock | null) => (!block ? "" : isCell(block) ? blockMarkdown(block) : serializeProse([block]));
  return { words: serializeProse(blocks), clashes: clashes.map(({ block, mine, theirs }, index) => ({ id: String(index), chapterId: version.chapterId, block, mine: words(mine), theirs: words(theirs) })) };
}

/** The merged words with every choice made, the last first so the places of the others hold. */
export const settleMerge = ({ words, clashes }: VersionMerge, sides: Record<string, Side>): string => [...clashes].reverse().reduce((text, clash) => settled(text, clash, sides[clash.id] ?? "mine"), words);

/** Puts a version on the page, and the words that were there in its place. Null when there is nowhere to put it. */
export function swapVersion(project: Project, texts: Record<string, string>, id: string, at = Date.now()): { project: Project; chapterId: string; prose: string } | null {
  const coming = project.versions?.find((version) => version.id === id);
  if (!coming || coming.onPage) return null;
  const spot: VersionSpot = { chapterId: coming.chapterId, beatId: coming.beatId };
  const home = coming.beatId ? sceneOf(project, coming.beatId) : { chapterId: coming.chapterId, index: -1 };
  if (!home || texts[home.chapterId] === undefined) return null;
  const now = pageWords(project, texts, spot);
  const prose = withWords(texts[home.chapterId], home.index, coming.prose);
  const versions = project.versions!.map((version): Version => {
    if (version.id === id) {
      const { base: _base, ...rest } = version;
      return { ...rest, prose: "", onPage: true };
    }
    if (!version.onPage || !isIn(version, spot)) return version;
    const { onPage: _onPage, ...rest } = version;
    // Both grew from the same words, so they can still be merged the other way.
    return { ...rest, prose: now, at, ...(coming.base !== undefined ? { base: coming.base } : {}) };
  });
  return { project: withVersions(project, versions), chapterId: home.chapterId, prose };
}

/** When chapters are joined, the versions of those that went are kept as versions of the one that stays. */
export function mergeVersions(project: Project, ids: string[]): Project {
  const [into, ...gone] = ids;
  if (!project.versions?.some((version) => gone.includes(version.chapterId))) return project;
  let named = project.versions.some((version) => version.onPage && !version.beatId && version.chapterId === into);
  return withVersions(
    project,
    project.versions.flatMap((version): Version[] => {
      if (!gone.includes(version.chapterId)) return [version];
      if (version.beatId || !version.onPage) return [{ ...version, chapterId: into }];
      if (named) return [];
      named = true;
      return [{ ...version, chapterId: into }];
    }),
  );
}

export function parseVersions(value: unknown): Version[] | undefined {
  const versions = (Array.isArray(value) ? value : []).flatMap((item): Version[] => {
    if (!item || typeof item.id !== "string" || typeof item.chapterId !== "string") return [];
    return [
      {
        id: item.id,
        chapterId: item.chapterId,
        ...(typeof item.beatId === "string" && item.beatId ? { beatId: item.beatId } : {}),
        name: typeof item.name === "string" ? item.name.slice(0, 200) : "",
        at: typeof item.at === "number" ? item.at : 0,
        prose: typeof item.prose === "string" ? item.prose : "",
        ...(item.onPage === true ? { onPage: true as const } : typeof item.base === "string" ? { base: item.base } : {}),
      },
    ];
  });
  return versions.length ? versions : undefined;
}
