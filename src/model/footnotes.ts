import { bareText, inlinesText, isCell, noteInlines, notesIn, parseProse, serializeProse, standsAlone, type ProseBlock } from "./markdown";
import { readPicture } from "./pictures";
import { blockTexts, makePin } from "./notePins";
import { addScratchNote } from "./scratch";
import type { NotePin, Project } from "./types";

/** Takes the footnotes out of a chapter and pins each to the sentence it was on. */
export function pinNotes(chapterId: string, markdown: string): { prose: string; pins: { text: string; pin: NotePin }[] } {
  const found: { text: string; block: number; at: number }[] = [];
  const blocks: ProseBlock[] = [];
  for (const block of parseProse(markdown)) {
    if (standsAlone(block)) {
      blocks.push(block);
      continue;
    }
    let at = 0;
    const here: typeof found = [];
    const inlines = block.inlines.filter((inline) => {
      if (inline.note === undefined || readPicture(inline.note)) {
        at += inline.text.length;
        return true;
      }
      const text = inlinesText(noteInlines(inline.note)).trim();
      if (text) here.push({ text, block: blocks.length, at });
      return false;
    });
    const empty = !isCell(block) && !bareText(inlinesText(inlines)).trim() && !inlines.some((inline) => inline.note);
    // A paragraph with nothing in it but a note goes, and the note stays with the words above it.
    found.push(...(empty ? here.map((note) => ({ ...note, block: Math.max(0, blocks.length - 1), at: blocks.length ? Infinity : 0 })) : here));
    if (!empty) blocks.push({ ...block, inlines });
  }
  const prose = serializeProse(blocks);
  const texts = blockTexts(prose);
  return { prose, pins: found.map(({ text, block, at }) => ({ text, pin: makePin(chapterId, texts, block, at) })) };
}

/** The same for every chapter named, with the notes added to the book's own. */
export function pinFootnotes(project: Project, texts: Record<string, string>, chapterIds: string[]): { project: Project; texts: Record<string, string> } {
  let next = project;
  const out = { ...texts };
  for (const id of chapterIds) {
    if (!notesIn(out[id] ?? "").length) continue;
    const { prose, pins } = pinNotes(id, out[id]);
    out[id] = prose;
    // The newest note is listed first, so they go in from the last.
    for (const { text, pin } of [...pins].reverse()) next = addScratchNote(next, text, { pin }).project;
  }
  return { project: next, texts: out };
}
