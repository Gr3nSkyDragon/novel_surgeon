import { useEffect, useMemo, useRef, type RefObject } from "react";
import { startDictation, stopDictation, useDictation } from "../dictation/dictation";
import { wordCount } from "../model/markdown";
import { joinSpoken } from "../model/scratch";
import { currentAppearance, useAppearance } from "../state/appearance";
import { requestCaret } from "../state/caret";
import { carriedOut, notesPanel, setNotesPanel, useNotesPanel } from "../state/notesPanel";
import { useStudio, type StudioActions } from "../state/studio";
import { DictateButton, DictationStatus, PanelHead } from "./NotesPanelParts";

/**
 * Open or close the scratchpad, from Tools or Ctrl+Shift+K: its own page, or
 * the notes panel's tab for writers who chose to keep it there.
 */
export function toggleScratchpad(actions: Pick<StudioActions, "setView">, view: string): void {
  if (currentAppearance().padInSidebar) {
    const { open, tab } = notesPanel();
    setNotesPanel({ open: !(open && tab === "pad"), tab: "pad" });
    return;
  }
  actions.setView(view === "scratchpad" ? "manuscript" : "scratchpad");
}

/** Open the scratchpad wherever the writer keeps it. */
export function openScratchpad(actions: Pick<StudioActions, "setView">): void {
  if (currentAppearance().padInSidebar) setNotesPanel({ open: true, tab: "pad" });
  else actions.setView("scratchpad");
}

/** Loose writing kept with the book but never part of it, on a page of its own. */
export function ScratchpadPage() {
  const field = useRef<HTMLTextAreaElement>(null);
  const pad = usePad(field, "padDictate");
  const { spellcheck } = useAppearance();
  // Leaving the page turns the microphone off: the words were for the pad.
  useEffect(() => stopDictation, []);
  return (
    <div className="page-scroll">
      <section className="paper scratchpad-page" aria-label="Scratchpad">
        <header className="scratchpad-page-head">
          <div>
            <h2>Scratchpad</h2>
            <p className="muted small">Kept with the book, and never part of it until you put it there.</p>
          </div>
          <DictateButton onToggle={pad.toggle} what="to the scratchpad" />
        </header>
        <DictationStatus />
        <textarea
          ref={field}
          className="scratchpad-page-text writing-surface"
          aria-label="Scratchpad"
          placeholder="Anything you like."
          spellCheck={spellcheck}
          value={pad.text}
          onChange={(event) => pad.write(event.target.value, "the scratchpad")}
        />
        <PadFoot pad={pad} field={field} />
      </section>
    </div>
  );
}

/** The scratchpad as a tab of the notes panel, for writers who keep it there. */
export function Scratchpad() {
  const field = useRef<HTMLTextAreaElement>(null);
  const pad = usePad(field, "dictate");
  return (
    <aside className="notes-sidebar" aria-label="Scratchpad">
      <PanelHead />
      <div className="notes-actions">
        <DictateButton onToggle={pad.toggle} what="to the scratchpad" />
      </div>
      <DictationStatus />
      <textarea
        ref={field}
        className="scratchpad"
        aria-label="Scratchpad"
        placeholder="Anything you like. None of it goes in the book until you put it there."
        value={pad.text}
        onChange={(event) => pad.write(event.target.value, "the scratchpad")}
      />
      <PadFoot pad={pad} field={field} />
    </aside>
  );
}

type Pad = ReturnType<typeof usePad>;

/** What both scratchpads do: keep the words, and take dictation at the cursor. */
function usePad(field: RefObject<HTMLTextAreaElement | null>, shortcut: "dictate" | "padDictate") {
  const studio = useStudio();
  const panel = useNotesPanel();
  const { phase } = useDictation();
  const text = studio.project?.pad ?? "";
  const latest = useRef(text);
  latest.current = text;

  const write = (next: string, label: string) => studio.changeProject((project) => ({ ...project, pad: next || undefined }), { label, coalesce: "pad" });

  const dictate = () => {
    void startDictation((spoken) => {
      const box = field.current;
      const now = latest.current;
      const before = joinSpoken(now.slice(0, box?.selectionStart), spoken);
      const after = box ? now.slice(box.selectionEnd) : "";
      const next = before + (/^\S/.test(after) && /\S$/.test(before) ? " " : "") + after;
      latest.current = next;
      write(next, "dictation");
      requestAnimationFrame(() => {
        box?.setSelectionRange(before.length, before.length);
        if (box && !after.trim()) box.scrollTop = box.scrollHeight;
      });
    });
  };
  const busy = phase === "starting" || phase === "listening";
  const toggle = busy ? stopDictation : dictate;
  const run = useRef(toggle);
  run.current = toggle;
  const asked = panel[shortcut];
  useEffect(() => {
    if (asked === carriedOut[shortcut]) return;
    carriedOut[shortcut] = asked;
    run.current();
  }, [asked, shortcut]);
  useEffect(() => {
    // Opening it puts the cursor at the end, ready to go on.
    const box = field.current;
    box?.focus();
    box?.setSelectionRange(box.value.length, box.value.length);
  }, [field]);
  return { text, write, toggle };
}

function PadFoot({ pad, field }: { pad: Pad; field: RefObject<HTMLTextAreaElement | null> }) {
  const studio = useStudio();
  const { text, write } = pad;
  const words = useMemo(() => wordCount(text), [text]);
  const active = studio.project?.chapters.find((chapter) => chapter.id === studio.activeChapterId);

  /** The selected part, or all of it when nothing is selected. */
  const chosen = () => {
    const box = field.current;
    const part = box ? text.slice(box.selectionStart, box.selectionEnd) : "";
    return part.trim() ? part : text;
  };

  return (
    <footer className="scratchpad-foot">
      <span className="muted small">
        {words.toLocaleString()} word{words === 1 ? "" : "s"}
      </span>
      <button
        type="button"
        className="small"
        disabled={!text.trim() || !active}
        title={active ? `The selected words, or all of it, into “${active.title}”` : undefined}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          const part = chosen().trim();
          studio.setView("manuscript");
          studio.selectChapter(active!.id);
          requestCaret(active!.id, { kind: "insert", text: part });
        }}
      >
        Insert at cursor
      </button>
      <button
        type="button"
        className="small"
        disabled={!text.trim()}
        title="Copy the selected words, or all of it"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => void navigator.clipboard.writeText(chosen()).then(() => studio.notify("Copied"))}
      >
        Copy
      </button>
      <button
        type="button"
        className="small"
        disabled={!text.trim()}
        title="Make a chapter from the selected words, or all of it"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          const box = field.current;
          const selected = box ? text.slice(box.selectionStart, box.selectionEnd) : "";
          const useSelection = !!selected.trim();
          const part = (useSelection ? selected : text).trim();
          if (!part) return;
          const id = studio.createChapterFromText(part, studio.activeChapterId ?? undefined);
          if (!id) return;
          const next = useSelection && box ? `${text.slice(0, box.selectionStart)}${text.slice(box.selectionEnd)}` : "";
          write(next.replace(/^\n+|\n+$/g, ""), "making a chapter from the scratchpad");
          studio.setView("manuscript");
          studio.selectChapter(id, { scroll: true });
        }}
      >
        Make a chapter
      </button>
    </footer>
  );
}
