import { chapterBreak } from "./blocks";
import { docToProse, inlinesText, parseProse, serializeProse, type EditorDoc } from "./markdown";
import { addChapter } from "./project";
import { mergeBases, splitBases } from "./revisions";
import { mergeVersions } from "./versions";
import { writtenScenes } from "./beats";
import type { Beat, Project } from "./types";
import { carryPins, joinProse, repin, undoWords, type WordsChange } from "./words";

/** A chapter's words on either side of one of its blocks. The scene break the writer was on becomes the chapter break. */
export function splitDoc(doc: EditorDoc, index: number): { before: string; after: string } {
  const top = doc.content.slice(0, index);
  while (top.length && (top[top.length - 1].type === "horizontalRule" || (top[top.length - 1].type !== "picture" && !top[top.length - 1].content?.length))) top.pop();
  return {
    before: docToProse({ type: "doc", content: top }),
    after: docToProse({ type: "doc", content: doc.content.slice(index) }),
  };
}

/** One chapter of a split. `glue` is what stood before it and became the chapter break: a scene break, a typed heading, or nothing. */
export type SplitPart = { title?: string; prose: string; glue: string };

/** Cuts a chapter before each of these blocks. A scene break or a typed "Chapter 5" at the cut is used up by it. */
export function cutAt(prose: string, cuts: number[]): { before: string; parts: SplitPart[] } {
  const blocks = parseProse(prose);
  const at = [...new Set(cuts)].filter((index) => index > 0 && index < blocks.length).sort((left, right) => left - right);
  return {
    before: serializeProse(blocks.slice(0, at[0] ?? blocks.length)),
    parts: at.map((start, index) => {
      const block = blocks[start];
      const heading = block.type === "paragraph" ? headingOf(inlinesText(block.inlines)) : null;
      const used = block.type === "scene" || heading !== null;
      return {
        prose: serializeProse(blocks.slice(start + (used ? 1 : 0), at[index + 1] ?? blocks.length)),
        glue: used ? serializeProse([block]) : "",
        ...(heading ? { title: heading } : {}),
      };
    }),
  };
}

/** A paragraph that is nothing but a chapter heading, such as "Chapter 5" or "**Epilogue**". */
export function headingOf(text: string): string | null {
  const heading = chapterBreak(text);
  return heading && !heading.body ? heading.title : null;
}

/** Puts new chapters right after `id`. Notes go with their words; `id` must hold all the parts joined. */
export function splitProject(project: Project, id: string, before: string, parts: SplitPart[]): { project: Project; change: Extract<WordsChange, { kind: "split" }> } {
  let next = project;
  const added: string[] = [];
  for (const part of parts) {
    const grown = addChapter(next, part.title);
    added.push(grown.id);
    const acts = grown.project.acts.map((act) => ({ ...act, chapterIds: act.chapterIds.filter((chapterId) => chapterId !== grown.id) }));
    const home = acts.find((act) => act.chapterIds.includes(id));
    if (home) home.chapterIds.splice(home.chapterIds.indexOf(id) + added.length, 0, grown.id);
    next = { ...grown.project, acts };
  }
  // Which blocks of the whole chapter each new one starts at.
  let block = parseProse(before).length;
  const starts = parts.map((part) => {
    const start = block + parseProse(part.glue).length;
    const size = parseProse(part.prose).length;
    const from = block;
    block = start + size;
    return { from, start, size };
  });
  next = repin(next, (pin) => {
    if (pin.chapterId !== id) return pin;
    let index = -1;
    starts.forEach((part, at) => {
      if (part.size > 0 && pin.block >= part.from) index = at;
    });
    return index < 0 ? pin : { ...pin, chapterId: added[index], block: Math.max(0, pin.block - starts[index].start) };
  });
  next = shareBeats(next, id, before, parts, added);
  next = splitBases(next, id, added, before, parts.map((part) => part.prose), starts, [...parseProse(before), ...parts.flatMap((part) => [...parseProse(part.glue), ...parseProse(part.prose)])]);
  return { project: next, change: { kind: "split", from: id, added, glue: parts.map((part) => part.glue) } };
}

/**
 * Each beat is a scene, so when a chapter is split at its scene breaks the
 * beats go with their scenes. Split in the middle of a scene, there is no
 * telling whose the beats are, and they stay in the first chapter.
 */
function shareBeats(project: Project, id: string, before: string, parts: SplitPart[], added: string[]): Project {
  const beats = project.chapters.find((chapter) => chapter.id === id)?.beats ?? [];
  if (!beats.length || !parts.every((part) => parseProse(part.glue)[0]?.type === "scene")) return project;
  const shares = new Map<string, Beat[]>();
  let from = 0;
  [before, ...parts.map((part) => part.prose)].forEach((prose, index) => {
    const last = index === parts.length;
    const to = last ? beats.length : from + writtenScenes(prose).length;
    shares.set(index === 0 ? id : added[index - 1], beats.slice(from, to));
    from = to;
  });
  return { ...project, chapters: project.chapters.map((chapter) => (shares.has(chapter.id) ? { ...chapter, beats: shares.get(chapter.id)! } : chapter)) };
}

/** Joins chapters into the first of them. The others go, and their outline cards, notes and tags come along. */
export function mergeProject(
  project: Project,
  ids: string[],
  texts: Record<string, string>,
  scenes: boolean,
): { project: Project; prose: string; change: WordsChange } {
  const [into] = ids;
  const gone = new Set(ids.slice(1));
  const chapters = ids.flatMap((id) => project.chapters.find((chapter) => chapter.id === id) ?? []);
  const parts: { id: string; from: number; to: number }[] = [];
  const firstBlock = new Map<string, number>();
  let prose = "";
  for (const { id } of chapters) {
    const text = (texts[id] ?? "").trim();
    if (text && prose) prose += scenes ? "\n\n---\n\n" : "\n\n";
    firstBlock.set(id, parseProse(prose).length);
    parts.push({ id, from: prose.length, to: prose.length + text.length });
    prose += text;
  }
  const merged = {
    ...chapters[0],
    synopsis: chapters.map((chapter) => chapter.synopsis.trim()).filter(Boolean).join("\n\n"),
    beats: chapters.flatMap((chapter) => chapter.beats),
    colorTagId: chapters.find((chapter) => chapter.colorTagId)?.colorTagId ?? null,
  };
  const next = repin(
    {
      ...project,
      chapters: project.chapters.filter((chapter) => !gone.has(chapter.id)).map((chapter) => (chapter.id === into ? merged : chapter)),
      acts: project.acts.map((act) => ({ ...act, chapterIds: act.chapterIds.filter((id) => !gone.has(id)) })),
    },
    (pin) => (gone.has(pin.chapterId) ? { ...pin, chapterId: into, block: pin.block + (firstBlock.get(pin.chapterId) ?? 0) } : pin),
  );
  return { project: mergeVersions(mergeBases(next, ids, texts, scenes), ids), prose, change: { kind: "merge", into, parts, whole: prose, scenes } };
}

/** Every chapter's words after undoing back to `older`. What was typed since stays, and a split or joined chapter is as it was. */
export function textsAfterUndo(
  older: { project: Project; texts: Record<string, string>; words?: WordsChange },
  texts: Record<string, string>,
): { project: Project; texts: Record<string, string> } {
  const restored = older.words ? undoWords(older.words, texts, older.texts) : { ...texts };
  let { project } = older;
  for (const chapter of older.project.chapters) {
    const was = older.texts[chapter.id] ?? "";
    // Only texts of chapters that were removed come back.
    restored[chapter.id] ??= was;
    // The notes come back pinned where they were, so carry them across what was typed since.
    project = carryPins(project, chapter.id, was, restored[chapter.id]);
  }
  return { project, texts: restored };
}

export { joinProse };
