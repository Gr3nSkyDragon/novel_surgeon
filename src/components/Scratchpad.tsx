import { useEffect, useMemo, useRef, type RefObject } from "react";
import { startDictation, stopDictation, useDictation, useLiveWords } from "../dictation/dictation";
import { useLiveText } from "../dictation/liveText";
import { wordCount } from "../model/markdown";
import { joinSpoken } from "../model/scratch";
import { useAppearance } from "../state/appearance";
import { requestCaret } from "../state/caret";
import { carriedOut, notesPanel, setNotesPanel, useNotesPanel } from "../state/notesPanel";
import { VIEWS, useStudio, type View } from "../state/studio";
import { ChevronLeftIcon, FitIcon, PlusIcon, ShrinkIcon } from "./Icons";
import { DictateButton, DictationStatus, PanelHead } from "./NotesPanelParts";

/** Where the full page goes back to: wherever the writer was when they opened it. */
let cameFrom: View = "manuscript";

/** Ctrl+Shift+K: the scratchpad in the notes panel, or, on its full page, back to where the writer was. */
export function toggleScratchpad(onPage: boolean): void {
  if (onPage) {
    document.querySelector<HTMLButtonElement>(".scratchpad-back")?.click();
    return;
  }
  const { open, tab } = notesPanel();
  setNotesPanel({ open: !(open && tab === "pad"), tab: "pad" });
}

/** Tools > Scratchpad: open it in the notes panel, unless its full page is already showing. */
export function openScratchpad(view: View): void {
  if (view !== "scratchpad") setNotesPanel({ open: true, tab: "pad" });
}

/** The ways on and off the full page. */
function usePadPlaces() {
  const studio = useStudio();
  const goBack = () => {
    const to = cameFrom;
    studio.setView(to);
    // Back on the manuscript, the chapter the writer was in is put back on screen.
    if (to === "manuscript" && studio.activeChapterId) studio.selectChapter(studio.activeChapterId, { scroll: true });
  };
  return {
    fullPage: () => {
      if (studio.view !== "scratchpad") cameFrom = studio.view;
      setNotesPanel({ open: false, tab: "notes" });
      studio.setView("scratchpad");
    },
    back: goBack,
    toPanel: () => {
      goBack();
      setNotesPanel({ open: true, tab: "pad" });
    },
    backLabel: cameFrom === "manuscript" ? "Back to the manuscript" : `Back to ${VIEWS.find((item) => item.id === cameFrom)?.label ?? "the manuscript"}`,
  };
}

/** Loose writing kept with the book but never part of it, as a full page. */
export function ScratchpadPage() {
  const field = useRef<HTMLTextAreaElement>(null);
  const pad = usePad(field, "padDictate");
  const places = usePadPlaces();
  const { spellcheck } = useAppearance();
  // Leaving the page turns the microphone off: the words were for the pad.
  useEffect(() => stopDictation, []);
  const back = useRef(places.back);
  back.current = places.back;
  useEffect(() => {
    // Escape goes back, unless it is closing something open on top.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector(".modal-back, .popover-menu, .find-bar")) return;
      event.preventDefault();
      back.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="page-scroll">
      <nav className="scratchpad-page-nav" aria-label="Scratchpad">
        <button type="button" className="ghost scratchpad-back" title={`${places.backLabel} (Esc)`} onClick={places.back}>
          <ChevronLeftIcon size={16} /> {places.backLabel}
        </button>
        <button type="button" className="ghost" title="Put the scratchpad back in the notes panel" onClick={places.toPanel}>
          <ShrinkIcon size={15} /> Back to the panel
        </button>
      </nav>
      <section className="paper scratchpad-page" aria-label="Scratchpad">
        <header className="scratchpad-page-head">
          <div>
            <h2>Scratchpad</h2>
            <p className="muted small">Saved with the book, but not part of it.</p>
          </div>
          <div className="scratchpad-page-tools">
            <NewPage pad={pad} />
            <DictateButton onToggle={pad.toggle} what="to the scratchpad" />
          </div>
        </header>
        <DictationStatus />
        <textarea
          ref={field}
          className="scratchpad-page-text writing-surface"
          aria-label="Scratchpad"
          placeholder="Anything you like."
          spellCheck={spellcheck}
          value={pad.live.value}
          onChange={(event) => pad.live.onChange(event.target.value)}
        />
        <PadFoot pad={pad} field={field} />
      </section>
    </div>
  );
}

/** The scratchpad as a tab of the notes panel, where it opens. */
export function Scratchpad() {
  const field = useRef<HTMLTextAreaElement>(null);
  const pad = usePad(field, "dictate");
  const places = usePadPlaces();
  return (
    <aside className="notes-sidebar" aria-label="Scratchpad">
      <PanelHead />
      <div className="notes-actions">
        <DictateButton onToggle={pad.toggle} what="to the scratchpad" />
        <NewPage pad={pad} />
        <button type="button" className="pad-full" title="Open the scratchpad as a full page" onMouseDown={(event) => event.preventDefault()} onClick={places.fullPage}>
          <FitIcon size={16} /> Full page
        </button>
      </div>
      <DictationStatus />
      <textarea
        ref={field}
        className="scratchpad"
        aria-label="Scratchpad"
        placeholder="Anything you like. It stays out of the book."
        value={pad.live.value}
        onChange={(event) => pad.live.onChange(event.target.value)}
      />
      <PadFoot pad={pad} field={field} />
    </aside>
  );
}

type Pad = ReturnType<typeof usePad>;

/** A clean page. The one that was here goes to Loose Pages, in the sidebar. */
function NewPage({ pad }: { pad: Pad }) {
  const studio = useStudio();
  return (
    <button
      type="button"
      className="pad-new"
      disabled={!pad.text.trim()}
      title="Start a new page. This one goes to Loose Pages."
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        const id = studio.newPadPage();
        if (!id) return;
        const open = () => {
          studio.setView("manuscript");
          studio.selectChapter(id, { scroll: true });
        };
        studio.notify("The last page is in Loose Pages", { action: { label: "Open", run: open } });
      }}
    >
      <PlusIcon size={16} /> New page
    </button>
  );
}

/** What both scratchpads do: keep the words, and take dictation at the cursor. */
function usePad(field: RefObject<HTMLTextAreaElement | null>, shortcut: "dictate" | "padDictate") {
  const studio = useStudio();
  const panel = useNotesPanel();
  const { phase } = useDictation();
  const text = studio.project?.pad ?? "";
  const latest = useRef(text);
  latest.current = text;

  const write = (next: string, label: string) => studio.changeProject((project) => ({ ...project, pad: next || undefined }), { label, coalesce: "pad" });

  const live = useLiveText(field, text, useLiveWords("pad"), (next) => {
    latest.current = next;
    write(next, "the scratchpad");
  });
  const place = useRef(live.spot);
  place.current = live.spot;

  const dictate = () => {
    void startDictation((spoken) => {
      const box = field.current;
      const now = latest.current;
      const { from, to } = place.current();
      const before = joinSpoken(now.slice(0, from), spoken);
      const after = now.slice(to);
      const next = before + (/^\S/.test(after) && /\S$/.test(before) ? " " : "") + after;
      latest.current = next;
      write(next, "dictation");
      requestAnimationFrame(() => {
        box?.setSelectionRange(before.length, before.length);
        if (box && !after.trim()) box.scrollTop = box.scrollHeight;
      });
    }, "pad");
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
  return { text, live, write, toggle };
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
        title="Copy the selection, or all of it"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => void navigator.clipboard.writeText(chosen()).then(() => studio.notify("Copied"))}
      >
        Copy
      </button>
      <button
        type="button"
        className="small"
        disabled={!text.trim()}
        title="Make a chapter from the selection, or all of it"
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
