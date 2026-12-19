import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { dictationReady, startDictation, stopDictation, useDictation } from "../dictation/dictation";
import { stackCards } from "../model/notePins";
import { manuscriptOrder } from "../model/project";
import { addScratchNote, dictateIntoNote, groupNotes, notesFor, removeScratchNote, updateScratchNote } from "../model/scratch";
import type { NotePage, NotePin, ScratchNote } from "../model/types";
import { requestCaret } from "../state/caret";
import { currentPlace, pageScroller, pinRange, rangeTop, usePageMoves } from "../state/notePlaces";
import { notesPanel, setNotesPanel, useNotesPanel } from "../state/notesPanel";
import { useStudio, useStudioActions } from "../state/studio";
import { CloseIcon, MicIcon, PlusIcon } from "./Icons";
import { NoteCard, type CardActions } from "./NoteCard";
import { pinnedNotes } from "./NotePins";

const NONE: ScratchNote[] = [];
/** What the notes of each page are for, apart from the manuscript's. */
const PAGE_NOTES: Record<NotePage, { title: string; empty: string }> = {
  outline: { title: "Outline notes", empty: "Notes about the shape of the story: turns to add, threads to tie up, chapters to move. They stay with the Outline." },
  brainstorm: { title: "Idea board notes", empty: "Loose thoughts that don’t have a bubble yet. They stay with the Idea board." },
  mood: { title: "Mood board notes", empty: "Pictures to find, places to look up, words for a feeling. They stay with the Mood board." },
  analysis: { title: "Insights notes", empty: "What you want to fix or try after reading the numbers. They stay with Insights." },
};
/** Shortcuts already acted on. Outside the component, so reopening the sidebar does not repeat them. */
const carriedOut = { dictate: 0, add: 0 };

/**
 * Notes beside whatever the writer is doing, typed or dictated. On the
 * manuscript a new note is pinned to the place it is about, and shows up
 * whenever that place is on screen.
 */
export function NotesSidebar() {
  const studio = useStudio();
  const actions = useStudioActions();
  const panel = useNotesPanel();
  const dictation = useDictation();
  const project = studio.project;
  const onPage = studio.view === "manuscript" && !studio.bookPage;
  const follow = onPage && panel.mode === "follow";
  /** Each part of the desk keeps its own notes. The manuscript's are the ones that name no page. */
  const page = studio.view === "manuscript" ? undefined : studio.view;
  const notes = useMemo(() => notesFor(project?.scratch ?? NONE, page ?? "manuscript"), [project?.scratch, page]);
  const texts = useRef(studio.texts);
  texts.current = studio.texts;
  const chapterTitles = useMemo(() => new Map(project?.chapters.map((chapter) => [chapter.id, chapter.title]) ?? []), [project?.chapters]);
  /** New notes start in the color used last. */
  const color = useRef<string | undefined>(undefined);
  /** Notes on show beside the text right now. */
  const shown = useRef<string[]>([]);

  /** Where a new note goes. One without a place can only be seen in the full list. */
  const place = useCallback((): NotePin | undefined => {
    const pin = onPage ? currentPlace(texts.current) : undefined;
    if (!pin && onPage) setNotesPanel({ mode: "all" });
    return pin;
  }, [onPage]);

  const newNote = () => {
    let id = "";
    const pin = place();
    actions.changeProject(
      (current) => {
        const added = addScratchNote(current, "", { pin, page, color: color.current });
        id = added.id;
        return added.project;
      },
      { label: "new note" },
    );
    setNotesPanel({ chosen: id, focusId: id });
  };

  const dictate = () => {
    // Keep adding to the note the writer is on; from the page itself, start one at the cursor.
    const { chosen } = notesPanel();
    const writing = !!document.activeElement?.closest(".writing-surface");
    const here = notes.some((note) => note.id === chosen);
    let id = chosen && here && !writing && (!follow || shown.current.includes(chosen)) ? chosen : null;
    const pin = id ? undefined : place();
    setNotesPanel({ chosen: id });
    void startDictation((text) => {
      actions.changeProject(
        (current) => {
          const next = dictateIntoNote(current, id, text, { pin, page, color: color.current });
          id = next.id;
          return next.project;
        },
        { label: "dictation" },
      );
      setNotesPanel({ chosen: id });
    });
  };

  const busy = dictation.phase === "starting" || dictation.phase === "listening";
  const toggle = busy ? stopDictation : dictate;

  // The keyboard shortcuts land here, once each, also when they are what opened the sidebar.
  const run = useRef({ toggle, newNote });
  run.current = { toggle, newNote };
  useEffect(() => {
    if (panel.dictate === carriedOut.dictate) return;
    carriedOut.dictate = panel.dictate;
    run.current.toggle();
  }, [panel.dictate]);
  useEffect(() => {
    if (panel.add === carriedOut.add) return;
    carriedOut.add = panel.add;
    run.current.newNote();
  }, [panel.add]);

  useEffect(() => () => setNotesPanel({ hovered: null }), []);

  const activeId = studio.activeChapterId;
  const card = useMemo<CardActions>(
    () => ({
      edit: (id, text) => actions.changeProject((current) => updateScratchNote(current, id, { text }), { label: "a note", coalesce: `note:${id}` }),
      paint: (id, hex) => {
        color.current = hex;
        actions.changeProject((current) => updateScratchNote(current, id, { color: hex }), { label: "a note's color" });
      },
      remove: (id) => {
        actions.changeProject((current) => removeScratchNote(current, id), { label: "deleting a note" });
        setNotesPanel({ hovered: null });
        actions.notify("Note deleted", { action: { label: "Undo", run: actions.undo } });
      },
      togglePin: (note) => {
        const pin = note.pin ? undefined : currentPlace(texts.current);
        if (!note.pin && !pin) return;
        actions.changeProject((current) => updateScratchNote(current, note.id, { pin }), { label: pin ? "pinning a note" : "unpinning a note" });
        if (!pin) actions.notify("Unpinned. The note is under All", { action: { label: "Undo", run: actions.undo } });
      },
      visit: (note) => {
        if (!note.pin) return;
        actions.selectChapter(note.pin.chapterId);
        actions.setView("manuscript");
        requestCaret(note.pin.chapterId, { kind: "place", pin: note.pin });
        setNotesPanel({ mode: "follow", chosen: note.id });
      },
      insert: (note) => {
        if (!activeId) return;
        actions.selectChapter(activeId);
        actions.setView("manuscript");
        requestCaret(activeId, { kind: "insert", text: note.text });
      },
    }),
    [actions, activeId],
  );

  const show = (note: ScratchNote) => (
    <NoteCard
      key={note.id}
      note={note}
      chosen={note.id === panel.chosen}
      focus={note.id === panel.focusId}
      place={note.pin ? (chapterTitles.get(note.pin.chapterId) ?? "A deleted chapter") : null}
      reachable={!!note.pin && chapterTitles.has(note.pin.chapterId)}
      canPin={onPage}
      target={activeId ? (chapterTitles.get(activeId) ?? null) : null}
      actions={card}
    />
  );

  return (
    <aside className="notes-sidebar" aria-label="Notes">
      <header className="notes-head">
        <h2>{page ? PAGE_NOTES[page].title : "Notes"}</h2>
        {onPage && (
          <div className="segmented" role="group" aria-label="Which notes">
            <button type="button" className={follow ? "on" : ""} aria-pressed={follow} onClick={() => setNotesPanel({ mode: "follow" })} title="Notes for the text on screen, as you scroll">
              On this page
            </button>
            <button type="button" className={follow ? "" : "on"} aria-pressed={!follow} onClick={() => setNotesPanel({ mode: "all" })} title="Every note, chapter by chapter">
              All {notes.length > 0 && <span className="count">{notes.length}</span>}
            </button>
          </div>
        )}
        <button type="button" className="icon-button" aria-label="Close notes" title="Close" onClick={() => setNotesPanel({ open: false })}>
          <CloseIcon />
        </button>
      </header>

      <div className="notes-actions">
        {/* Holding on to the page's cursor, which is where the note goes. */}
        <button
          type="button"
          className="primary"
          onMouseDown={(event) => event.preventDefault()}
          onClick={newNote}
          title={onPage ? "Pinned to your cursor, or to the text on screen (Ctrl+Shift+L)" : "Ctrl+Shift+L"}
        >
          <PlusIcon size={16} /> New note
        </button>
        <button
          type="button"
          className={busy ? "dictate on" : "dictate"}
          onMouseDown={(event) => event.preventDefault()}
          onClick={toggle}
          disabled={dictation.phase === "finishing"}
          title={busy ? "Stop dictating (Ctrl+Shift+D)" : "Dictate a note (Ctrl+Shift+D)"}
        >
          <span className="dictate-level" style={{ transform: `scaleX(${dictation.phase === "listening" ? dictation.level : 0})` }} aria-hidden="true" />
          <MicIcon size={17} />
          <span>{busy ? "Stop" : dictation.phase === "finishing" ? "Writing…" : "Dictate"}</span>
        </button>
      </div>

      <div className="notes-status small" role="status" aria-live="polite">
        {dictation.error ? (
          <span className="danger-text">{dictation.error}</span>
        ) : dictation.phase === "starting" ? (
          dictation.download === null ? (
            <span className="muted">Getting ready…</span>
          ) : (
            <>
              <span className="muted">Downloading the speech model, {Math.round(dictation.download * 100)}%. This happens once.</span>
              <progress value={dictation.download} max={1} aria-label="Speech model download" />
            </>
          )
        ) : dictation.phase === "listening" ? (
          <span className="muted">
            {dictation.waiting > 0 ? "Writing it down… keep talking." : "Listening. Words appear when you pause."} Say “new paragraph”, “open quote” or “close quote”.
          </span>
        ) : dictationReady() ? null : (
          <span className="muted">Dictation understands English and works on this computer, so your voice never leaves it. The first time, it downloads an 80 MB speech model.</span>
        )}
      </div>

      {follow ? (
        <FollowingNotes notes={notes} keep={busy || dictation.phase === "finishing" ? panel.chosen : null} shown={shown} show={show} />
      ) : (
        <AllNotes notes={notes} empty={page && PAGE_NOTES[page].empty} order={project ? [...manuscriptOrder(project), ...(project.cut ?? [])] : []} cut={project?.cut ?? []} titles={chapterTitles} show={show} />
      )}
    </aside>
  );
}

/** Notes whose lines are on screen, each beside its own line, moving with the page. */
function FollowingNotes({
  notes,
  keep,
  shown,
  show,
}: {
  notes: ScratchNote[];
  /** Being dictated into: stays even if the writer scrolls away. */
  keep: string | null;
  shown: { current: string[] };
  show: (note: ScratchNote) => React.ReactNode;
}) {
  const column = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLDivElement>());
  const pinned = useMemo(() => pinnedNotes(notes), [notes]);
  const [visible, setVisible] = useState<string[]>([]);
  const wanted = useRef(new Map<string, number>());

  /** Moves the cards without React, so they keep up with scrolling. */
  const arrange = () => {
    const box = column.current;
    if (!box) return;
    const here = shown.current.flatMap((id) => {
      const element = cards.current.get(id);
      return element ? [{ element, top: wanted.current.get(id) ?? 0 }] : [];
    });
    const edge = box.getBoundingClientRect().top;
    const tops = stackCards(
      here.map((card) => card.top - edge),
      here.map((card) => card.element.offsetHeight),
      box.clientHeight,
    );
    here.forEach(({ element }, index) => {
      element.style.transform = `translateY(${Math.round(tops[index])}px)`;
      element.style.visibility = "visible";
    });
  };

  usePageMoves(() => {
    const page = pageScroller()?.getBoundingClientRect();
    const next: { id: string; top: number }[] = [];
    if (page) {
      const opening = notesPanel().focusId;
      const held = document.activeElement?.closest("[data-note-card]")?.getAttribute("data-note-card");
      for (const note of pinned) {
        const range = pinRange(note.pin!);
        const top = range ? rangeTop(range) : null;
        if (top !== null && top > page.top - 12 && top < page.bottom - 12) next.push({ id: note.id, top });
        // The note being written stays at the edge rather than vanishing mid-word.
        else if (note.id === held || note.id === keep || note.id === opening) next.push({ id: note.id, top: top !== null && top <= page.top ? page.top : page.bottom });
      }
      next.sort((left, right) => left.top - right.top);
    }
    wanted.current = new Map(next.map((item) => [item.id, item.top]));
    const ids = next.map((item) => item.id);
    shown.current = ids;
    setVisible((old) => (old.join() === ids.join() ? old : ids));
    arrange();
  });
  useLayoutEffect(arrange);

  // Cards grow as the writer types in them.
  const latest = useRef(arrange);
  latest.current = arrange;
  const sizes = useRef<ResizeObserver | null>(null);
  const watchCard = useCallback((id: string, element: HTMLDivElement | null) => {
    if (!element) return;
    sizes.current ??= new ResizeObserver(() => latest.current());
    cards.current.set(id, element);
    sizes.current.observe(element);
    return () => {
      if (cards.current.get(id) === element) cards.current.delete(id);
      sizes.current?.unobserve(element);
    };
  }, []);
  useEffect(
    () => () => {
      shown.current = [];
    },
    [shown],
  );

  const byId = new Map(pinned.map((note) => [note.id, note]));
  return (
    <div
      ref={column}
      className="notes-follow"
      // The notes belong to the page, so the wheel scrolls the page.
      onWheel={(event) => {
        const box = event.currentTarget;
        const field = event.target instanceof HTMLTextAreaElement ? event.target : null;
        if (box.scrollHeight > box.clientHeight + 1 || (field && field.scrollHeight > field.clientHeight + 1)) return;
        pageScroller()?.scrollBy({ top: event.deltaY });
      }}
    >
      {visible.length === 0 && (
        <p className="muted notes-empty">
          {pinned.length === 0
            ? "A new note is pinned to your cursor. It shows here, beside the text, whenever that part of the book is on screen."
            : "No notes for this part of the book. Scroll to one, or look under All."}
        </p>
      )}
      {visible.map((id) => {
        const note = byId.get(id);
        return (
          note && (
            <div key={id} className="notes-slot" ref={(element) => watchCard(id, element)}>
              {show(note)}
            </div>
          )
        );
      })}
    </div>
  );
}

/** Every note: loose ones, then a pile for each chapter in reading order. */
function AllNotes({
  notes,
  empty,
  order,
  cut,
  titles,
  show,
}: {
  notes: ScratchNote[];
  /** Said when there are none, on the pages where notes have no place in the text. */
  empty?: string;
  order: string[];
  cut: string[];
  titles: Map<string, string>;
  show: (note: ScratchNote) => React.ReactNode;
}) {
  return (
    <div className="notes-all">
      {notes.length === 0 && <p className="muted notes-empty">{empty ?? "A place for ideas, reminders and things to fix later. Notes made while you write are pinned to that spot in the book."}</p>}
      {groupNotes(notes, order).map((group) => (
        <section key={group.chapterId ?? "loose"}>
          <h3 hidden={!!empty}>
            {group.chapterId ? titles.get(group.chapterId) || "Untitled chapter" : "Not pinned"}
            {group.chapterId && cut.includes(group.chapterId) && " · Cut Content"}
            <span className="count">{group.notes.length}</span>
          </h3>
          {group.notes.map(show)}
        </section>
      ))}
    </div>
  );
}
