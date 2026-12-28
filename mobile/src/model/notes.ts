import { createId } from "../../../src/model/ids";
import { joinSpoken } from "../../../src/model/scratch";
import type { NotePin } from "../../../src/model/types";

/** The sound a note was dictated from. The audio itself is in the phone's audio store under this id. */
export type Recording = { id: string; seconds: number; createdAt: number };
/** Like the desktop's sidebar notes, with any recordings the writer chose to keep. Newest first. */
export type Note = { id: string; text: string; createdAt: number; recordings: Recording[]; color?: string; /** Its place in the book. */ pin?: NotePin };

export function addNote(notes: Note[], text = "", now = Date.now()): { notes: Note[]; id: string } {
  const note: Note = { id: createId("note"), text, createdAt: now, recordings: [] };
  return { notes: [note, ...notes], id: note.id };
}

export const patchNote = (notes: Note[], id: string, patch: (note: Note) => Partial<Note>): Note[] => notes.map((note) => (note.id === id ? { ...note, ...patch(note) } : note));

/** Spoken words go on the end of the note being dictated, or start one. */
export function speakIntoNote(notes: Note[], id: string | null, spoken: string): { notes: Note[]; id: string } {
  if (!id || !notes.some((note) => note.id === id)) return addNote(notes, spoken.trimStart());
  return { notes: patchNote(notes, id, (note) => ({ text: joinSpoken(note.text, spoken) })), id };
}

/** Keeps a recording with its note. A recording nobody could make words of still gets a note. */
export function keepRecording(notes: Note[], id: string | null, recording: Recording): Note[] {
  const at = id && notes.some((note) => note.id === id) ? { notes, id } : addNote(notes);
  return patchNote(at.notes, at.id, (note) => ({ recordings: [...note.recordings, recording] }));
}

/** Puts a note just above another, or at the end. */
export function moveNote(notes: Note[], id: string, above: string | null): Note[] {
  const note = notes.find((item) => item.id === id);
  if (!note || id === above) return notes;
  const rest = notes.filter((item) => item !== note);
  const at = above === null ? rest.length : rest.findIndex((item) => item.id === above);
  return at < 0 ? notes : [...rest.slice(0, at), note, ...rest.slice(at)];
}

/** An empty note with nothing recorded is not worth keeping. */
export const dropEmpty = (notes: Note[], id: string): Note[] => notes.filter((note) => note.id !== id || note.text.trim() || note.recordings.length > 0);

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
