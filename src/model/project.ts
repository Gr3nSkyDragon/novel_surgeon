import { t } from "../i18n";
import { parseStructurePass } from "./structuralPass";
import { parseOpening } from "./openings";
import { parseScriptInfo } from "./screenplay";
import { parseBoards, parseDefaultBoards } from "./board";
import { parseClashes } from "./clashes";
import { parsePhone } from "./phone";
import { parseSprints } from "./sprints";
import { parsePlotting } from "./plotting";
import { parseStoryGraph } from "./storyGraph";
import { parsePacing, parseTurnPins } from "./pacing";
import { parseArt, parseBoxes } from "./boxArt";
import { parseStructure } from "./ownStructures";
import { parseTableRead } from "./speakers";
import { parseSerial } from "./serial";
import { parseSubmission } from "./submission";
import { parseQuotes } from "./bookLanguage";
import { parseEbook } from "./ebook";
import { parseBible } from "./bible";
import { parseScene } from "./scenes";
import { parseCalendar } from "./calendar";
import { parseResearch } from "./research";
import { parseSetups } from "./setups";
import { nextChapterTitle } from "./chapterNumbers";
import { parsePassages } from "./passages";
import { parseRevision } from "./revisions";
import { parseVersions } from "./versions";
import { parseScratch } from "./scratch";
import { parseBack } from "./backPages";
import { parseFront } from "./frontPages";
import { parsePaperback } from "./paperback";
import { PAGE_HEADERS, SHEET_SIZES, TRIM_SIZES } from "./exportPrint";
import { KDP_PAPERS } from "./kdpCover";
import { parseBookGoals } from "./goals";
import { createId } from "./ids";
import type { ImportPiece } from "./importPlan";
import type { NumberedDraft } from "./numbers";
import { chapterFilename } from "./slug";
import {
  CHAPTERS_DIR,
  DEFAULT_TAG_DEFS,
  defaultTheme,
  type Act,
  type Beat,
  type Chapter,
  type ColorTag,
  type Project,
  type Rename,
  type ThemeSettings,
} from "./types";

/** Chapters outside the manuscript, in order (only ones that still exist): Cut Content and loose pages. */
export function cutOrder(project: Project): string[] {
  const ids = new Set(project.chapters.map((chapter) => chapter.id));
  return [...new Set(project.cut ?? [])].filter((id) => ids.has(id));
}

export function looseOrder(project: Project): string[] {
  const loose = new Set(project.loose ?? []);
  return cutOrder(project).filter((id) => loose.has(id));
}

export function isLoose(project: Project, chapterId: string): boolean {
  return isCut(project, chapterId) && (project.loose ?? []).includes(chapterId);
}

export function isCut(project: Project, chapterId: string): boolean {
  return (project.cut ?? []).includes(chapterId);
}

export function manuscriptOrder(project: Pick<Project, "chapters" | "acts" | "cut">): string[] {
  const seen = new Set<string>(project.cut ?? []);
  const known = new Set(project.chapters.map((chapter) => chapter.id));
  const order: string[] = [];
  for (const act of project.acts) {
    for (const id of act.chapterIds) {
      if (seen.has(id) || !known.has(id)) continue;
      seen.add(id);
      order.push(id);
    }
  }
  for (const chapter of project.chapters) {
    if (!seen.has(chapter.id)) order.push(chapter.id);
  }
  return order;
}

export function chapterById(project: Project, id: string): Chapter | undefined {
  return project.chapters.find((chapter) => chapter.id === id);
}

export function withFilenames(project: Project): { project: Project; renames: Rename[] } {
  const order = manuscriptOrder(project);
  const byId = new Map(project.chapters.map((chapter) => [chapter.id, { ...chapter, beats: chapter.beats.map((beat) => ({ ...beat })) }]));
  const used = new Set<string>();
  const renames: Rename[] = [];
  const cut = cutOrder(project);
  const place = (id: string, base: string) => {
    const chapter = byId.get(id);
    if (!chapter) return;
    let filename = base;
    if (used.has(filename)) filename = filename.replace(/\.md$/, `-${chapter.id.slice(-4)}.md`);
    used.add(filename);
    if (chapter.filename && chapter.filename !== filename) {
      renames.push({
        from: `${CHAPTERS_DIR}/${chapter.filename}`,
        to: `${CHAPTERS_DIR}/${filename}`,
      });
    }
    chapter.filename = filename;
  };
  order.forEach((id, index) => place(id, chapterFilename(index + 1, byId.get(id)?.title ?? "")));
  // Cut Content lives in its own folder, so it never counts as part of the book on disk either.
  cut.forEach((id, index) => place(id, `cut/${chapterFilename(index + 1, byId.get(id)?.title ?? "")}`));
  const chapters = [...order, ...cut].map((id) => byId.get(id)).filter((chapter): chapter is Chapter => Boolean(chapter));
  return { project: { ...project, chapters }, renames };
}

export function filenameRenames(before: Project, after: Project): Rename[] {
  const renames: Rename[] = [];
  for (const chapter of after.chapters) {
    const previous = before.chapters.find((item) => item.id === chapter.id);
    if (previous && previous.filename !== chapter.filename) {
      renames.push({
        from: `${CHAPTERS_DIR}/${previous.filename}`,
        to: `${CHAPTERS_DIR}/${chapter.filename}`,
      });
    }
  }
  return renames;
}

export function createEmptyProject(title: string): { project: Project; texts: Record<string, string> } {
  const colorTags: ColorTag[] = DEFAULT_TAG_DEFS.map((tag) => ({ ...tag, id: createId("tag") }));
  const chapterId = createId("ch");
  const project: Project = {
    version: 1,
    title: title.trim() || t("Untitled"),
    autoNumber: true,
    createdAt: Date.now(),
    chapters: [
      {
        id: chapterId,
        title: t("Chapter One"),
        filename: "001-chapter-one.md",
        colorTagId: null,
        synopsis: "",
        beats: [],
      },
    ],
    acts: [{ id: createId("act"), title: t("Draft"), chapterIds: [chapterId] }],
    colorTags,
    boards: [],
    theme: defaultTheme(),
  };
  return { project, texts: { [chapterId]: "" } };
}

export function projectFromChapters(
  title: string,
  imported: { title: string; filename: string; markdown: string }[],
  theme: ThemeSettings = defaultTheme(),
): { project: Project; texts: Record<string, string> } {
  const colorTags: ColorTag[] = DEFAULT_TAG_DEFS.map((tag) => ({ ...tag, id: createId("tag") }));
  const texts: Record<string, string> = {};
  const chapters: Chapter[] = imported.map((chapter) => {
    const id = createId("ch");
    texts[id] = chapter.markdown;
    return {
      id,
      title: chapter.title,
      filename: chapter.filename,
      colorTagId: null,
      synopsis: "",
      beats: [],
    };
  });
  const project: Project = {
    version: 1,
    title: title.trim() || t("Untitled"),
    chapters,
    acts: [{ id: createId("act"), title: t("Imported"), chapterIds: chapters.map((chapter) => chapter.id) }],
    colorTags,
    boards: [],
    theme,
  };
  return withTexts(withFilenames(project).project, texts);
}

function withTexts(project: Project, texts: Record<string, string>): { project: Project; texts: Record<string, string> } {
  return { project, texts };
}

export function moveChapter(project: Project, chapterId: string, direction: -1 | 1): Project {
  const acts = project.acts.map((act) => ({ ...act, chapterIds: [...act.chapterIds] }));
  let actIndex = acts.findIndex((act) => act.chapterIds.includes(chapterId));
  if (actIndex < 0) return project;
  const index = acts[actIndex].chapterIds.indexOf(chapterId);
  const nextIndex = index + direction;
  if (nextIndex >= 0 && nextIndex < acts[actIndex].chapterIds.length) {
    const ids = acts[actIndex].chapterIds;
    [ids[index], ids[nextIndex]] = [ids[nextIndex], ids[index]];
  } else if (direction < 0 && actIndex > 0) {
    acts[actIndex].chapterIds.splice(index, 1);
    actIndex -= 1;
    acts[actIndex].chapterIds.push(chapterId);
  } else if (direction > 0 && actIndex < acts.length - 1) {
    acts[actIndex].chapterIds.splice(index, 1);
    actIndex += 1;
    acts[actIndex].chapterIds.unshift(chapterId);
  } else {
    return project;
  }
  return withFilenames({ ...project, acts }).project;
}

export function placeChapter(project: Project, chapterId: string, targetActId: string, targetIndex: number): Project {
  const acts = project.acts.map((act) => ({ ...act, chapterIds: act.chapterIds.filter((id) => id !== chapterId) }));
  const target = acts.find((act) => act.id === targetActId);
  if (!target || !project.chapters.some((chapter) => chapter.id === chapterId)) return project;
  const index = Math.max(0, Math.min(targetIndex, target.chapterIds.length));
  target.chapterIds.splice(index, 0, chapterId);
  return withFilenames({ ...project, acts }).project;
}

/**
 * Moves a chapter to a place in reading order: the place the chapter there now
 * holds, which shifts one along. It joins that chapter's act, so moving across
 * an act's edge moves it into the next act or the one before.
 */
export function placeInReading(project: Project, chapterId: string, to: number): Project {
  const order = manuscriptOrder(project);
  const from = order.indexOf(chapterId);
  const targetId = order[Math.max(0, Math.min(to, order.length - 1))];
  if (from < 0 || !targetId || targetId === chapterId) return project;
  const act = project.acts.find((item) => item.chapterIds.includes(targetId));
  if (!act) return project;
  const at = act.chapterIds.filter((id) => id !== chapterId).indexOf(targetId);
  return placeChapter(project, chapterId, act.id, at + (to > from ? 1 : 0));
}

export function placeChapterAt(project: Project, chapterId: string, targetActId: string, insertBefore: number): Project {
  const source = project.acts.find((act) => act.chapterIds.includes(chapterId));
  const sourceIndex = source?.chapterIds.indexOf(chapterId) ?? -1;
  if (source?.id === targetActId && (insertBefore === sourceIndex || insertBefore === sourceIndex + 1)) return project;
  const index = source?.id === targetActId && sourceIndex >= 0 && sourceIndex < insertBefore ? insertBefore - 1 : insertBefore;
  return placeChapter(project, chapterId, targetActId, index);
}

export function moveAct(project: Project, actId: string, direction: -1 | 1): Project {
  const index = project.acts.findIndex((act) => act.id === actId);
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= project.acts.length) return project;
  const acts = [...project.acts];
  [acts[index], acts[nextIndex]] = [acts[nextIndex], acts[index]];
  return withFilenames({ ...project, acts }).project;
}

export function placeAct(project: Project, actId: string, targetIndex: number): Project {
  const index = project.acts.findIndex((act) => act.id === actId);
  if (index < 0) return project;
  const acts = project.acts.filter((act) => act.id !== actId);
  const nextIndex = Math.max(0, Math.min(targetIndex, acts.length));
  acts.splice(nextIndex, 0, project.acts[index]);
  return withFilenames({ ...project, acts }).project;
}

export function placeActAt(project: Project, actId: string, insertBefore: number): Project {
  const index = project.acts.findIndex((act) => act.id === actId);
  if (index < 0 || insertBefore === index || insertBefore === index + 1) return project;
  return placeAct(project, actId, index < insertBefore ? insertBefore - 1 : insertBefore);
}

export function renameChapter(project: Project, chapterId: string, title: string): Project {
  const chapters = project.chapters.map((chapter) =>
    chapter.id === chapterId ? { ...chapter, title: title.trim() || chapter.title } : chapter,
  );
  return withFilenames({ ...project, chapters }).project;
}

export function setChapterColor(project: Project, chapterId: string, colorTagId: string | null): Project {
  return {
    ...project,
    chapters: project.chapters.map((chapter) => (chapter.id === chapterId ? { ...chapter, colorTagId } : chapter)),
  };
}

export function setSynopsis(project: Project, chapterId: string, synopsis: string): Project {
  return {
    ...project,
    chapters: project.chapters.map((chapter) => (chapter.id === chapterId ? { ...chapter, synopsis } : chapter)),
  };
}

export function addBeat(project: Project, chapterId: string): Project {
  return {
    ...project,
    chapters: project.chapters.map((chapter) =>
      chapter.id === chapterId ? { ...chapter, beats: [...chapter.beats, { id: createId("beat"), text: "" }] } : chapter,
    ),
  };
}

export function updateBeat(project: Project, chapterId: string, beatId: string, text: string): Project {
  return {
    ...project,
    chapters: project.chapters.map((chapter) =>
      chapter.id === chapterId
        ? { ...chapter, beats: chapter.beats.map((beat) => (beat.id === beatId ? { ...beat, text } : beat)) }
        : chapter,
    ),
  };
}

export function showBeat(project: Project, chapterId: string, beatId: string, show: boolean): Project {
  return {
    ...project,
    chapters: project.chapters.map((chapter) =>
      chapter.id === chapterId
        ? { ...chapter, beats: chapter.beats.map((beat) => (beat.id === beatId ? setShown(beat, show) : beat)) }
        : chapter,
    ),
  };
}

/** The beat with its switch on or off, and everything else about it kept. */
export function setShown(beat: Beat, show: boolean): Beat {
  const { show: _, ...rest } = beat;
  return show ? { ...rest, show: true } : rest;
}

export function removeBeat(project: Project, chapterId: string, beatId: string): Project {
  return {
    ...project,
    chapters: project.chapters.map((chapter) =>
      chapter.id === chapterId ? { ...chapter, beats: chapter.beats.filter((beat) => beat.id !== beatId) } : chapter,
    ),
  };
}

/** A new chapter at the end of `actId`, or of the last act when that act is not given or not found. */
export function addChapter(project: Project, title?: string, actId?: string): { project: Project; id: string } {
  const id = createId("ch");
  const chapter: Chapter = {
    id,
    title: title?.trim() || nextChapterTitle(project),
    filename: "",
    colorTagId: null,
    synopsis: "",
    beats: [],
  };
  const target = project.acts.find((act) => act.id === actId) ?? project.acts[project.acts.length - 1];
  const acts = project.acts.length
    ? project.acts.map((act) => (act === target ? { ...act, chapterIds: [...act.chapterIds, id] } : act))
    : [{ id: createId("act"), title: t("Draft"), chapterIds: [id] }];
  return { project: withFilenames({ ...project, chapters: [...project.chapters, chapter], acts }).project, id };
}

/** Move a chapter out of the manuscript into Cut Content (at `index`, default the end). */
export function cutChapter(project: Project, chapterId: string, index?: number): Project {
  return setAside(project, chapterId, "cut", index);
}

/** Take a chapter out of the manuscript, or a page out of Cut Content, to be a loose page (at `index`, default the end). */
export function loosenChapter(project: Project, chapterId: string, index?: number): Project {
  return setAside(project, chapterId, "loose", index);
}

/** A new loose page. A title that is taken gets a number. */
export function addLoosePage(project: Project, title: string): { project: Project; id: string } {
  const base = title.trim() || t("Loose Page");
  const taken = new Set(project.chapters.map((chapter) => chapter.title));
  let name = base;
  for (let count = 2; taken.has(name); count++) name = `${base} ${count}`;
  const added = addChapter(project, name);
  return { project: loosenChapter(added.project, added.id), id: added.id };
}

function setAside(project: Project, chapterId: string, where: "cut" | "loose", index?: number): Project {
  if (!project.chapters.some((chapter) => chapter.id === chapterId)) return project;
  const loose = looseOrder(project).filter((id) => id !== chapterId);
  const cut = cutOrder(project).filter((id) => id !== chapterId && !loose.includes(id));
  const list = where === "cut" ? cut : loose;
  list.splice(Math.max(0, Math.min(index ?? list.length, list.length)), 0, chapterId);
  return withFilenames({
    ...project,
    cut: [...cut, ...loose],
    loose,
    acts: project.acts.map((act) => ({ ...act, chapterIds: act.chapterIds.filter((id) => id !== chapterId) })),
  }).project;
}

/** Put a cut chapter back in the manuscript: into `actId` at `index`, or the end of the last act. */
export function restoreChapter(project: Project, chapterId: string, actId?: string, index?: number): Project {
  if (!project.chapters.some((chapter) => chapter.id === chapterId)) return project;
  const next = { ...project, cut: cutOrder(project).filter((id) => id !== chapterId), loose: looseOrder(project).filter((id) => id !== chapterId) };
  const target = (actId && next.acts.find((act) => act.id === actId)) ?? next.acts[next.acts.length - 1];
  if (!target) {
    return withFilenames({ ...next, acts: [{ id: createId("act"), title: t("Draft"), chapterIds: [chapterId] }] }).project;
  }
  return placeChapter(next, chapterId, target.id, index ?? Number.MAX_SAFE_INTEGER);
}

/** Where a dragged chapter can land: a spot in an act, in Cut Content, or among the loose pages. */
export type ChapterSpot = { kind: "act"; actId: string; index: number } | { kind: "cut"; index: number } | { kind: "loose"; index: number };

/**
 * Drop a chapter at a spot, given as "insert before index" in the list it is
 * dropped on. Handles moves within and between
 * acts and Cut Content.
 */
export function dropChapter(project: Project, chapterId: string, spot: ChapterSpot): Project {
  const wasCut = isCut(project, chapterId);
  if (spot.kind !== "act") {
    const loose = looseOrder(project);
    const from = (spot.kind === "loose" ? loose : cutOrder(project).filter((id) => !loose.includes(id))).indexOf(chapterId);
    if (from >= 0 && (spot.index === from || spot.index === from + 1)) return project;
    return setAside(project, chapterId, spot.kind, from >= 0 && from < spot.index ? spot.index - 1 : spot.index);
  }
  if (wasCut) return restoreChapter(project, chapterId, spot.actId, spot.index);
  return placeChapterAt(project, chapterId, spot.actId, spot.index);
}

export function removeChapter(project: Project, chapterId: string): Project {
  return withFilenames({
    ...project,
    cut: (project.cut ?? []).filter((id) => id !== chapterId),
    loose: project.loose?.filter((id) => id !== chapterId),
    chapters: project.chapters.filter((chapter) => chapter.id !== chapterId),
    acts: project.acts.map((act) => ({ ...act, chapterIds: act.chapterIds.filter((id) => id !== chapterId) })),
  }).project;
}

export function addAct(project: Project, title: string): Project {
  const act: Act = { id: createId("act"), title: title.trim() || t("New Act"), chapterIds: [] };
  return { ...project, acts: [...project.acts, act] };
}

/** Begin a new act at a chapter: it and the rest of its act move into the new one, which goes right after. */
export function startActAt(project: Project, chapterId: string, title: string): { project: Project; id: string | null } {
  const from = project.acts.findIndex((act) => act.chapterIds.includes(chapterId));
  if (from < 0) return { project, id: null };
  const source = project.acts[from];
  const at = source.chapterIds.indexOf(chapterId);
  const act: Act = { id: createId("act"), title: title.trim() || t("New Act"), chapterIds: source.chapterIds.slice(at) };
  const acts = [...project.acts];
  acts.splice(from, 1, { ...source, chapterIds: source.chapterIds.slice(0, at) }, act);
  return { project: { ...project, acts }, id: act.id };
}

/** The book with only these chapters in it, for exporting part of it. Its front and back pages go along only if asked for. */
export function onlyChapters(project: Project, ids: string[], pages: boolean): Project {
  const kept = new Set(ids);
  return {
    ...project,
    chapters: project.chapters.filter((chapter) => kept.has(chapter.id)),
    acts: project.acts.map((act) => ({ ...act, chapterIds: act.chapterIds.filter((id) => kept.has(id)) })).filter((act) => act.chapterIds.length > 0),
    cut: undefined,
    ...(pages ? {} : { front: undefined, back: undefined }),
  };
}

export function removeAct(project: Project, actId: string): Project {
  if (project.acts.length <= 1) return project;
  const index = project.acts.findIndex((act) => act.id === actId);
  if (index < 0) return project;
  const removed = project.acts[index];
  const acts = project.acts
    .filter((act) => act.id !== actId)
    .map((act) => ({ ...act, chapterIds: [...act.chapterIds] }));
  const target = acts[index > 0 ? index - 1 : 0];
  target.chapterIds = index > 0 ? [...target.chapterIds, ...removed.chapterIds] : [...removed.chapterIds, ...target.chapterIds];
  return withFilenames({ ...project, acts }).project;
}

export function renameAct(project: Project, actId: string, title: string): Project {
  return {
    ...project,
    acts: project.acts.map((act) => (act.id === actId ? { ...act, title: title.trim() || act.title } : act)),
  };
}

/** One group of chapters in the outline's tag view. */
export type TagGroup = { id: string; title: string; chapterIds: string[]; hex?: string };

/**
 * The chapters under each tag, in the book's order, with the untagged ones
 * last. It only reads the book: the acts are left as they are.
 */
export function tagGroups(project: Project): TagGroup[] {
  const known = new Set(project.colorTags.map((tag) => tag.id));
  const byTag = new Map<string, string[]>();
  for (const id of manuscriptOrder(project)) {
    const tagId = chapterById(project, id)?.colorTagId;
    const key = tagId && known.has(tagId) ? tagId : "";
    byTag.set(key, [...(byTag.get(key) ?? []), id]);
  }
  const groups: TagGroup[] = project.colorTags
    .filter((tag) => byTag.has(tag.id))
    .map((tag) => ({ id: `tag:${tag.id}`, title: tag.name, chapterIds: byTag.get(tag.id)!, hex: tag.hex }));
  if (byTag.has("")) groups.push({ id: "tag:", title: t("Untagged"), chapterIds: byTag.get("")! });
  return groups;
}

export function addColorTag(project: Project, name: string, hex: string): Project {
  const tag: ColorTag = { id: createId("tag"), name: name.trim() || t("New Tag"), hex: normalizeHex(hex) };
  return { ...project, colorTags: [...project.colorTags, tag] };
}

export function updateColorTag(project: Project, tagId: string, patch: { name?: string; hex?: string }): Project {
  return {
    ...project,
    colorTags: project.colorTags.map((tag) =>
      tag.id === tagId
        ? {
            ...tag,
            name: patch.name !== undefined ? patch.name : tag.name,
            hex: patch.hex !== undefined ? normalizeHex(patch.hex) : tag.hex,
          }
        : tag,
    ),
  };
}

export function removeColorTag(project: Project, tagId: string): Project {
  return {
    ...project,
    colorTags: project.colorTags.filter((tag) => tag.id !== tagId),
    chapters: project.chapters.map((chapter) =>
      chapter.colorTagId === tagId ? { ...chapter, colorTagId: null } : chapter,
    ),
  };
}

export function normalizeHex(hex: string): string {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  return match ? `#${match[1].toLowerCase()}` : "#888888";
}

export function setTheme(project: Project, theme: ThemeSettings): Project {
  return { ...project, theme };
}

export function importIntoProject(
  project: Project,
  drafts: NumberedDraft[],
  texts: Record<string, string>,
  replace: boolean,
): { project: Project; texts: Record<string, string> } {
  // Each part of the book is an act of its own.
  if (drafts.some((draft) => draft.act)) return importPiecesIntoProject(project, actPieces(drafts), texts, replace);
  if (replace) {
    const built = projectFromChapters(project.title, drafts, project.theme);
    return {
      project: { ...project, chapters: built.project.chapters, acts: built.project.acts, cut: [] },
      texts: built.texts,
    };
  }
  let next = project;
  const nextTexts = { ...texts };
  for (const draft of drafts) {
    const added = addChapter(next, draft.title);
    next = added.project;
    nextTexts[added.id] = draft.markdown;
  }
  return { project: next, texts: nextTexts };
}

/** Chapters sorted into the parts they came from. What stood before the first part stays on its own. */
function actPieces(drafts: NumberedDraft[]): ImportPiece[] {
  const parts = [...new Set(drafts.map((draft) => draft.act?.at ?? -1))].sort((left, right) => left - right);
  return parts.flatMap((at): ImportPiece[] => {
    const chapters = drafts.filter((draft) => (draft.act?.at ?? -1) === at);
    if (at < 0) return chapters.map((draft) => ({ kind: "chapter", source: "", title: draft.title, markdown: draft.markdown }));
    return [{ kind: "act", source: "", title: chapters[0].act!.title, chapters }];
  });
}

/**
 * Add several imported files in order. Single chapters go to the end of the
 * act being filled; a file that holds its own chapters becomes a new act. With
 * `replace`, the book's chapters are replaced (boards, tags and theme stay).
 */
export function importPiecesIntoProject(
  project: Project,
  pieces: ImportPiece[],
  texts: Record<string, string>,
  replace: boolean,
): { project: Project; texts: Record<string, string>; chapters: number; acts: number } {
  let next: Project = replace ? { ...project, chapters: [], acts: [], cut: [] } : project;
  const nextTexts = replace ? {} : { ...texts };
  let chapters = 0;
  let acts = 0;
  const all = pieces.flatMap((piece) => (piece.kind === "act" && new Set(piece.chapters.map((draft) => draft.act?.at)).size > 1 ? actPieces(piece.chapters) : [piece]));
  for (const piece of all) {
    if (piece.kind === "act") {
      next = addAct(next, piece.title);
      acts += 1;
      for (const draft of piece.chapters) {
        const added = addChapter(next, draft.title);
        next = added.project;
        nextTexts[added.id] = draft.markdown;
        chapters += 1;
      }
    } else {
      const added = addChapter(next, piece.title);
      next = added.project;
      nextTexts[added.id] = piece.markdown;
      chapters += 1;
    }
  }
  return { project: withFilenames(next).project, texts: nextTexts, chapters, acts };
}

/** How every chapter id the desk makes reads (see createId, and studio:id in markdown.ts). Ids end up in the printed pages' HTML. */
const CHAPTER_ID = /^[A-Za-z0-9_-]+$/;

export function parseProject(raw: string): Project {
  const data = JSON.parse(raw) as Project;
  if (!data || data.version !== 1 || !Array.isArray(data.chapters) || !Array.isArray(data.acts)) {
    throw new Error(t("This project.json is not a Novel Surgeon project."));
  }
  if (!data.chapters.every((chapter) => typeof chapter?.id === "string" && CHAPTER_ID.test(chapter.id))) {
    throw new Error(t("This book has a chapter Novel Surgeon did not make, so it was not opened."));
  }
  return {
    ...data,
    title: data.title || t("Untitled"),
    colorTags: Array.isArray(data.colorTags) ? data.colorTags : [],
    boards: parseBoards(data.boards),
    theme: data.theme ?? defaultTheme(),
    dismissedNotes: Array.isArray(data.dismissedNotes) ? data.dismissedNotes.filter((key) => typeof key === "string") : [],
    createdAt: typeof data.createdAt === "number" ? data.createdAt : undefined,
    dismissedCallouts: Array.isArray(data.dismissedCallouts) ? data.dismissedCallouts.filter((key) => typeof key === "string") : [],
    front: parseFront(data.front),
    goals: parseBookGoals(data.goals),
    sprints: parseSprints(data.sprints),
    print: parsePrint(data.print),
    coverInExports: data.coverInExports === false ? false : undefined,
    paperback: parsePaperback(data.paperback),
    back: parseBack(data.back),
    scratch: parseScratch(data.scratch),
    passages: parsePassages(data.passages),
    revision: parseRevision(data.revision, data.chapters.map((chapter) => chapter.id)),
    versions: parseVersions(data.versions),
    pad: typeof data.pad === "string" ? data.pad : undefined,
    autoNumber: typeof data.autoNumber === "boolean" ? data.autoNumber : undefined,
    dictionary: Array.isArray(data.dictionary) && data.dictionary.length ? data.dictionary.filter((word) => typeof word === "string" && !!word.trim()) : undefined,
    sayings: Array.isArray(data.sayings) ? data.sayings.filter((item) => typeof item?.word === "string" && typeof item?.as === "string") : undefined,
    phone: parsePhone(data.phone),
    clashes: parseClashes(data.clashes, new Set(data.chapters.map((chapter) => chapter.id))),
    submission: parseSubmission(data.submission),
    ebook: parseEbook(data.ebook),
    quotes: parseQuotes(data.quotes),
    serial: parseSerial(data.serial, new Set(data.chapters.map((chapter) => chapter.id))),
    kind: data.kind === "screenplay" ? "screenplay" : undefined,
    script: data.kind === "screenplay" ? parseScriptInfo(data.script, String(data.title ?? "")) : undefined,
    tableRead: parseTableRead(data.tableRead, new Set(data.chapters.map((chapter) => chapter.id))),
    own: data.own && { ...data.own, boxes: parseBoxes(data.own.boxes), art: parseArt(data.own.art) },
    pacing: parsePacing(data.pacing, parseStructure(data.ownStructure)),
    ownStructure: parseStructure(data.ownStructure) ?? undefined,
    turnPins: parseTurnPins(data.turnPins),
    structure: parseStructurePass(data.structure),
    analysisGenre: typeof data.analysisGenre === "string" ? data.analysisGenre : undefined,
    cut: Array.isArray(data.cut)
      ? data.cut.filter((id) => typeof id === "string" && data.chapters.some((chapter) => chapter.id === id) && !data.acts.some((act) => act.chapterIds.includes(id)))
      : [],
    loose: Array.isArray(data.loose) ? data.loose.filter((id) => typeof id === "string") : undefined,
    defaultBoardIds: parseDefaultBoards(data.defaultBoardIds),
    plotting: parsePlotting(data.plotting, data.chapters.map((chapter) => chapter.id)),
    calendar: parseCalendar(data.calendar),
    research: parseResearch(data.research),
    setups: parseSetups(data.setups, new Set(data.chapters.flatMap((chapter) => (Array.isArray(chapter.beats) ? chapter.beats : []).map((beat) => String(beat.id))))),
    storyGraph: parseStoryGraph(
      data.storyGraph,
      data.chapters.map((chapter) => chapter.id),
      data.chapters.flatMap((chapter) => (Array.isArray(chapter.beats) ? chapter.beats : []).map((beat) => String(beat.id))),
    ),
    bible: parseBible(data.bible, data.chapters.map((chapter) => chapter.id)),
    chapters: data.chapters.map(({ subtitle, epigraph, omitFromContents, ...chapter }) => ({
      ...chapter,
      ...parseOpening({ subtitle, epigraph, omitFromContents }),
      synopsis: chapter.synopsis ?? "",
      beats: (Array.isArray(chapter.beats) ? chapter.beats : []).map((beat) => {
        const scene = parseScene(beat.scene);
        return {
          id: String(beat.id),
          text: typeof beat.text === "string" ? beat.text : "",
          ...(beat.show === true ? { show: true } : {}),
          ...(scene ? { scene } : {}),
        };
      }),
      colorTagId: chapter.colorTagId ?? null,
    })),
  };
}

function parsePrint(raw: unknown): Project["print"] {
  const data = (raw ?? {}) as { pageOne?: unknown; laterPrologues?: unknown; trim?: unknown; paper?: unknown; headers?: unknown; sheet?: unknown };
  const print: NonNullable<Project["print"]> = {};
  if (data.pageOne === "prologue" || data.pageOne === "chapter1") print.pageOne = data.pageOne;
  if (data.laterPrologues === "pages" || data.laterPrologues === "carry") print.laterPrologues = data.laterPrologues;
  const trim = TRIM_SIZES.find((item) => item.id === data.trim)?.id;
  const paper = KDP_PAPERS.find((item) => item.id === data.paper)?.id;
  if (trim) print.trim = trim;
  if (paper) print.paper = paper;
  const headers = PAGE_HEADERS.find((item) => item.id === data.headers)?.id;
  if (headers) print.headers = headers;
  const sheet = SHEET_SIZES.find((item) => item.id === data.sheet)?.id;
  if (sheet) print.sheet = sheet;
  return Object.keys(print).length ? print : undefined;
}
