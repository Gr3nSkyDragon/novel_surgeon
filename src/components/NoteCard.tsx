import { t } from "../i18n";
import { memo, useEffect, useRef, useState } from "react";
import { typedAround, withLive } from "../dictation/liveText";
import { NOTE_COLORS } from "../model/scratch";
import type { ScratchNote } from "../model/types";
import { setNotesPanel } from "../state/notesPanel";
import { PinIcon, TrashIcon } from "./Icons";
import { useDismiss } from "./useDismiss";

export type CardActions = {
  edit: (id: string, text: string) => void;
  paint: (id: string, hex: string | undefined) => void;
  remove: (id: string) => void;
  togglePin: (note: ScratchNote) => void;
  visit: (note: ScratchNote) => void;
  insert: (note: ScratchNote) => void;
};

export const NoteCard = memo(function NoteCard({
  note,
  chosen,
  focus,
  place,
  reachable,
  canPin,
  target,
  live,
  actions,
}: {
  note: ScratchNote;
  chosen: boolean;
  focus: boolean;
  /** The title of the chapter it is pinned in. */
  place: string | null;
  reachable: boolean;
  canPin: boolean;
  /** The open chapter's title, for "Put in chapter". */
  target: string | null;
  /** Words being said into it right now. */
  live: string;
  actions: CardActions;
}) {
  const shown = live ? withLive(note.text, live) : null;
  const field = useRef<HTMLTextAreaElement>(null);
  const [picking, setPicking] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  useDismiss(picking, () => setPicking(false), picker);
  useEffect(() => {
    if (!focus) return;
    // Beside the page, cards are put in place by hand; scrolling to one would shift the column.
    field.current?.focus({ preventScroll: !field.current.closest(".notes-all") });
    setNotesPanel({ focusId: null });
  }, [focus]);
  return (
    <article
      data-note-card={note.id}
      className={`book-note${chosen ? " chosen" : ""}`}
      style={note.color ? { ["--note" as string]: note.color } : undefined}
      onMouseEnter={() => setNotesPanel({ hovered: note.id })}
      onMouseLeave={() => setNotesPanel({ hovered: null })}
    >
      {place !== null && (
        <button
          type="button"
          className="note-place"
          disabled={!reachable}
          onClick={() => actions.visit(note)}
          title={reachable ? t("Go to this place in “{place}”", { place }) : t("This note's chapter was deleted")}
        >
          <PinIcon size={13} />
          <span>{note.pin?.quote || place}</span>
        </button>
      )}
      <textarea
        ref={field}
        aria-label={t("Note")}
        value={shown?.value ?? note.text}
        placeholder={t("Write or dictate…")}
        onFocus={() => setNotesPanel({ chosen: note.id })}
        onChange={(event) => {
          const text = shown ? typedAround(shown, event.target.value)?.text : event.target.value;
          if (text !== undefined) actions.edit(note.id, text);
        }}
      />
      <div ref={picker}>
        <footer>
          <button type="button" className="icon-button" aria-label={t("Note Color")} title={t("Color")} aria-expanded={picking} onClick={() => setPicking((open) => !open)}>
            <span className="note-color-dot" />
          </button>
          {(note.pin || canPin) && (
            <button
              type="button"
              className={note.pin ? "icon-button on" : "icon-button"}
              aria-pressed={!!note.pin}
              aria-label={note.pin ? t("Unpin from the Text") : t("Pin to the Text")}
              title={note.pin ? t("Unpin from the Text") : t("Pin to the Text")}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => actions.togglePin(note)}
            >
              <PinIcon size={15} />
            </button>
          )}
          <span className="spacer" />
          <button
            type="button"
            className="ghost small"
            disabled={!target || !note.text.trim()}
            // Keep the cursor where it is in the chapter.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => actions.insert(note)}
            title={target ? t("Put a Copy in “{target}”", { target }) : t("Open a chapter first")}
          >
            {t("Put in Chapter")}
          </button>
          <button type="button" className="icon-button" aria-label={t("Delete Note")} title={t("Delete")} onClick={() => actions.remove(note.id)}>
            <TrashIcon size={15} />
          </button>
        </footer>
        {picking && (
          <div className="note-colors" role="group" aria-label={t("Note Color")}>
            {[{ name: t("No Color"), hex: undefined }, ...NOTE_COLORS].map((choice) => (
              <button
                key={choice.name}
                type="button"
                className={`note-swatch${note.color === choice.hex ? " on" : ""}`}
                style={choice.hex ? { background: choice.hex } : undefined}
                aria-label={choice.name}
                aria-pressed={note.color === choice.hex}
                title={choice.name}
                onClick={() => {
                  actions.paint(note.id, choice.hex);
                  setPicking(false);
                }}
              />
            ))}
          </div>
        )}
      </div>
    </article>
  );
});
