import { blockSpans } from "./markdown";
import { moveNotePins } from "./notePins";
import type { Project } from "./types";

/** Changing a chapter's words from outside its editor, in ways that can be taken back without losing what was typed since. */

export type Edit = { from: number; to: number; text: string };

/** Makes every change at once. `back` are the edits that undo it, counted in the new text. */
export function applyEdits(text: string, edits: Edit[]): { text: string; back: Edit[] } {
  const back: Edit[] = [];
  let out = "";
  let at = 0;
  for (const edit of [...edits].sort((left, right) => left.from - right.from)) {
    out += text.slice(at, edit.from);
    back.push({ from: out.length, to: out.length + edit.text.length, text: text.slice(edit.from, edit.to) });
    out += edit.text;
    at = edit.to;
  }
  return { text: out + text.slice(at), back };
}

/** The one stretch that differs between two texts: [start, its end in the old, its end in the new]. */
function changed(old: string, now: string): [number, number, number] {
  const shortest = Math.min(old.length, now.length);
  let start = 0;
  while (start < shortest && old[start] === now[start]) start += 1;
  let same = 0;
  while (same < shortest - start && old[old.length - 1 - same] === now[now.length - 1 - same]) same += 1;
  return [start, old.length - same, now.length - same];
}

export function diffEdit(old: string, now: string): Edit {
  const [from, to, end] = changed(old, now);
  return { from, to, text: now.slice(from, end) };
}

/** What a change did to the chapters' words, so undoing it can keep words typed since. */
export type WordsChange =
  /** Chapters cut out of `from`, in order, and the Markdown that stood between each and the one before it. */
  | { kind: "split"; from: string; added: string[]; glue: string[] }
  /** Chapters joined into one: where each began and ended in the joined text. */
  | { kind: "merge"; into: string; parts: { id: string; from: number; to: number }[]; whole: string; scenes: boolean }
  /** Chapters rewritten in place. */
  | { kind: "edits"; chapters: Record<string, { after: string; back: Edit[] }> };

export function joinProse(...parts: string[]): string {
  return parts.filter((part) => part.trim()).join("\n\n");
}

export function undoWords(change: WordsChange, texts: Record<string, string>, older: Record<string, string>): Record<string, string> {
  const next = { ...texts };
  if (change.kind === "split") {
    next[change.from] = joinProse(texts[change.from] ?? "", ...change.added.flatMap((id, index) => [change.glue[index], texts[id] ?? ""]));
    for (const id of change.added) delete next[id];
  } else if (change.kind === "merge") {
    const now = texts[change.into] ?? "";
    if (now === change.whole) {
      for (const { id } of change.parts) next[id] = older[id] ?? "";
      return next;
    }
    const [start, oldEnd, newEnd] = changed(change.whole, now);
    const place = (at: number) => (at <= start ? at : at >= oldEnd ? at + newEnd - oldEnd : newEnd);
    const starts = change.parts.map((part, index) => (index === 0 ? 0 : place(part.from)));
    change.parts.forEach(({ id }, index) => {
      const last = index === change.parts.length - 1;
      const text = now.slice(starts[index], last ? undefined : starts[index + 1]);
      next[id] = (change.scenes && !last ? text.replace(/\n\s*---\s*$/, "") : text).trim();
    });
  } else {
    for (const [id, { after, back }] of Object.entries(change.chapters)) {
      const now = texts[id];
      if (now === undefined) continue;
      if (now === after) {
        next[id] = older[id] ?? applyEdits(after, back).text;
        continue;
      }
      // Anything the writer has touched since stays as they left it.
      const [start, oldEnd, newEnd] = changed(after, now);
      const shift = newEnd - oldEnd;
      const safe = back.flatMap((edit) => (edit.to <= start ? [edit] : edit.from >= oldEnd ? [{ ...edit, from: edit.from + shift, to: edit.to + shift }] : []));
      next[id] = applyEdits(now, safe).text;
    }
  }
  return next;
}

/** Notes and cut passages hold their place in a chapter; this carries them across a change to its words. */
export function carryPins(project: Project, chapterId: string, before: string, after: string): Project {
  if (before === after) return project;
  const scratch = project.scratch && moveNotePins(project.scratch, chapterId, before, after);
  const passages = project.passages && moveNotePins(project.passages, chapterId, before, after);
  return scratch === project.scratch && passages === project.passages ? project : { ...project, scratch, passages };
}

/** Everything that holds a place in the manuscript, put through the same move. */
export function repin(project: Project, move: <T extends { chapterId: string; block: number; at: number }>(pin: T) => T): Project {
  return {
    ...project,
    ...(project.scratch ? { scratch: project.scratch.map((note) => (note.pin ? { ...note, pin: move(note.pin) } : note)) } : {}),
    ...(project.passages ? { passages: project.passages.map((passage) => ({ ...passage, pin: move(passage.pin) })) } : {}),
  };
}

/** Rewrites whole blocks of a chapter, leaving the rest of the file exactly as it was. */
export function editBlocks(prose: string, blocks: Map<number, string>): Edit[] {
  const spans = blockSpans(prose);
  return [...blocks].flatMap(([block, text]) => {
    const span = spans[block];
    if (!span) return [];
    if (text) return [{ from: span.from, to: span.to, text }];
    if (span.cell) return [{ from: span.from, to: span.to, text }];
    // A paragraph with nothing left in it goes, and so does the gap after it.
    const next = spans[block + 1];
    const to = next ? next.from : prose.length;
    // The line that closes a box, or opens the next, stays.
    const edge = prose.slice(span.to, to).search(/^[ \t]*:::/m);
    return [{ from: span.from, to: edge < 0 ? to : span.to + edge, text: "" }];
  });
}
