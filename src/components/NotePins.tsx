import { t } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { byPlace } from "../model/scratch";
import type { ScratchNote } from "../model/types";
import { pinRange, rangeTop, usePageMoves } from "../state/notePlaces";
import { setNotesPanel, useNotesPanel } from "../state/notesPanel";

type Mark = { id: string; top: number };
/** How far apart flags on the same line are kept. */
const SPACING = 18;

/** Small colored flags in the page's margin, one beside each pinned note's line. */
export function NotePins({ notes }: { notes: ScratchNote[] }) {
  const panel = useNotesPanel();
  const layer = useRef<HTMLDivElement>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const lit = panel.hovered ?? (panel.open ? panel.chosen : null);

  usePageMoves(() => {
    const paper = layer.current?.getBoundingClientRect();
    if (!paper) return;
    // Inside a zoomed page the flags are placed in the page's own, unzoomed, measure.
    const zoom = (layer.current as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom || 1;
    const next: Mark[] = [];
    let words: Range | null = null;
    for (const note of notes) {
      const range = note.pin && pinRange(note.pin);
      if (!range) continue;
      next.push({ id: note.id, top: Math.round((rangeTop(range) - paper.top) / zoom) });
      if (note.id === lit) words = range;
    }
    next.sort((left, right) => left.top - right.top);
    for (let index = 1; index < next.length; index += 1) next[index].top = Math.max(next[index].top, next[index - 1].top + SPACING);
    setMarks((old) => (old.length === next.length && old.every((mark, index) => mark.id === next[index].id && mark.top === next[index].top) ? old : next));
    lightUp(words);
  });
  useEffect(
    () => () => {
      lightUp(null);
      setNotesPanel({ hovered: null });
    },
    [],
  );

  const byId = new Map(notes.map((note) => [note.id, note]));
  return (
    <div ref={layer} className="note-pins">
      {marks.map((mark) => {
        const note = byId.get(mark.id);
        if (!note) return null;
        return (
          <button
            key={mark.id}
            type="button"
            className={mark.id === lit ? "note-pin on" : "note-pin"}
            style={{ top: mark.top, ["--note" as string]: note.color ?? "var(--accent)" }}
            title={note.text.slice(0, 200) || t("Empty note")}
            aria-label={t("Note: {text}", { text: note.text.slice(0, 60) || t("empty") })}
            onMouseEnter={() => setNotesPanel({ hovered: mark.id })}
            onMouseLeave={() => setNotesPanel({ hovered: null })}
            onClick={() => setNotesPanel({ open: true, tab: "notes", mode: "follow", chosen: mark.id, focusId: mark.id })}
          />
        );
      })}
    </div>
  );
}

/** Marks words on the page without touching the text itself. */
function lightUp(range: Range | null): void {
  if (typeof Highlight === "undefined" || !CSS.highlights) return;
  if (range && !range.collapsed) CSS.highlights.set("note-words", new Highlight(range));
  else CSS.highlights.delete("note-words");
}

export function pinnedNotes(notes: ScratchNote[] | undefined): ScratchNote[] {
  return (notes ?? []).filter((note) => note.pin).sort(byPlace);
}
