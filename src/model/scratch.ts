import { t } from "../i18n";
import { createId } from "./ids";
import type { NotePage, NotePin, Project, ScratchNote } from "./types";

/** The notes sidebar: typed or dictated, kept with the book but never part of it. */

export const NOTE_COLORS: { name: string; hex: string }[] = [
  { name: t("Yellow"), hex: "#e0b83a" },
  { name: t("Orange"), hex: "#dd7a35" },
  { name: t("Pink"), hex: "#d6608c" },
  { name: t("Purple"), hex: "#9368c9" },
  { name: t("Blue"), hex: "#4a8cc7" },
  { name: t("Green"), hex: "#5a9f62" },
];

type NoteExtras = Pick<ScratchNote, "pin" | "color" | "page">;

const NOTE_PAGES: NotePage[] = ["outline", "brainstorm", "analysis", "plotgrid", "timeline", "storygraph", "plotlines", "bible", "research"];

/** The notes that belong to one part of the desk. Every view but the manuscript is named in the note itself. */
export function notesFor(notes: ScratchNote[], view: NotePage | "manuscript"): ScratchNote[] {
  return notes.filter((note) => (note.page ?? "manuscript") === view);
}

export function addScratchNote(project: Project, text = "", extras: NoteExtras = {}, now = Date.now()): { project: Project; id: string } {
  const note: ScratchNote = { id: createId("scratch"), text, createdAt: now, ...extras };
  return { project: { ...project, scratch: [note, ...(project.scratch ?? [])] }, id: note.id };
}

export function updateScratchNote(project: Project, id: string, patch: Partial<Pick<ScratchNote, "text" | "pin" | "color">>): Project {
  const note = project.scratch?.find((item) => item.id === id);
  if (!note || (Object.keys(patch) as (keyof typeof patch)[]).every((key) => note[key] === patch[key])) return project;
  return { ...project, scratch: project.scratch!.map((item) => (item === note ? { ...note, ...patch } : item)) };
}

export function removeScratchNote(project: Project, id: string): Project {
  return { ...project, scratch: (project.scratch ?? []).filter((note) => note.id !== id) };
}

/** Add dictated words to the end of a note, or to a new one if there is none (or it was deleted). */
export function dictateIntoNote(project: Project, id: string | null, spoken: string, extras: NoteExtras = {}): { project: Project; id: string } {
  const note = project.scratch?.find((item) => item.id === id);
  if (!note) return addScratchNote(project, spoken.trimStart(), extras);
  return { project: updateScratchNote(project, note.id, { text: joinSpoken(note.text, spoken) }), id: note.id };
}

export function joinSpoken(text: string, spoken: string): string {
  if (!spoken) return text;
  if (!text.trim()) return spoken.trimStart();
  if (/^\n/.test(spoken)) return text.trimEnd() + spoken;
  // No space after an opening quotation mark or before a closing one.
  const tight = /\s$/.test(text) || /(^|\s)"$/.test(text) || /^"(\s|$)/.test(spoken);
  return tight ? text + spoken : `${text} ${spoken}`;
}

export type NoteGroup = { chapterId: string | null; notes: ScratchNote[] };

/** Notes in reading order: loose ones first (newest on top), then a pile for each chapter. */
export function groupNotes(notes: ScratchNote[], chapterOrder: string[]): NoteGroup[] {
  const known = new Set(chapterOrder);
  const groups: NoteGroup[] = [{ chapterId: null, notes: notes.filter((note) => !note.pin || !known.has(note.pin.chapterId)) }];
  for (const chapterId of chapterOrder) {
    groups.push({ chapterId, notes: notes.filter((note) => note.pin?.chapterId === chapterId).sort(byPlace) });
  }
  return groups.filter((group) => group.notes.length > 0);
}

export function byPlace(left: ScratchNote, right: ScratchNote): number {
  return (left.pin?.block ?? 0) - (right.pin?.block ?? 0) || (left.pin?.at ?? 0) - (right.pin?.at ?? 0) || left.createdAt - right.createdAt;
}

export function parseScratch(value: unknown): ScratchNote[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((note): note is ScratchNote => !!note && typeof note.id === "string" && typeof note.text === "string")
    .map((note) => {
      const pin = parsePin(note.pin);
      // The Mood Board was once a page of its own. Its notes are on the Board now.
      const page = (note.page as string) === "mood" ? "brainstorm" : note.page;
      return {
        id: note.id,
        text: note.text,
        createdAt: typeof note.createdAt === "number" ? note.createdAt : 0,
        ...(typeof note.color === "string" && /^#[0-9a-f]{6}$/i.test(note.color) ? { color: note.color } : {}),
        ...(pin ? { pin } : {}),
        ...(!pin && page && NOTE_PAGES.includes(page) ? { page } : {}),
      };
    });
}

export function parsePin(value: unknown): NotePin | null {
  const pin = value as Partial<NotePin> | null | undefined;
  if (!pin || typeof pin.chapterId !== "string") return null;
  const count = (number: unknown) => (typeof number === "number" && Number.isFinite(number) ? Math.max(0, Math.floor(number)) : 0);
  return { chapterId: pin.chapterId, block: count(pin.block), at: count(pin.at), length: count(pin.length), quote: typeof pin.quote === "string" ? pin.quote : "" };
}
