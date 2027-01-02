import { t } from "../i18n";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { startDictation, stopDictation, useDictation, useLiveWords } from "../dictation/dictation";
import { stackCards } from "../model/notePins";
import { manuscriptOrder } from "../model/project";
import { addScratchNote, dictateIntoNote, groupNotes, notesFor, removeScratchNote, updateScratchNote } from "../model/scratch";
import type { NotePage, NotePin, ScratchNote } from "../model/types";
import { requestCaret } from "../state/caret";
import { currentPlace, pageScroller, pinRange, rangeTop, usePageMoves } from "../state/notePlaces";
import { carriedOut, notesPanel, setNotesPanel, useNotesPanel } from "../state/notesPanel";
import { useStudio, useStudioActions } from "../state/studio";
import { Dashboard } from "./Sprints";
import { CloseIcon, PlusIcon } from "./Icons";
import { DictateButton, DictationStatus } from "./NotesPanelParts";
import { PAD } from "../model/phone";
import { PanelGrip } from "./PanelGrip";
import { NoteCard, type CardActions } from "./NoteCard";
import { pinnedNotes } from "./NotePins";

const NONE: ScratchNote[] = [];
/** What the notes of each page are for, apart from the manuscript's. */
const PAGE_NOTES: Record<NotePage, { title: string; empty: string }> = {
  outline: { title: t("Outline notes"), empty: t("No outline notes yet.") },
  brainstorm: { title: t("Board notes"), empty: t("No Board notes yet.") },
  analysis: { title: t("Insights notes"), empty: t("No Insights notes yet.") },
  plotgrid: { title: t("Plot Grid notes"), empty: t("No Plot Grid notes yet.") },
  storygraph: { title: t("Story Graph notes"), empty: t("No Story Graph notes yet.") },
  plotlines: { title: t("Plotlines notes"), empty: t("No Plotlines notes yet.") },
  timeline: { title: t("Timeline notes"), empty: t("No timeline notes yet.") },
  research: { title: t("Research notes"), empty: t("No Research notes yet.") },
  bible: { title: t("Story Bible notes"), empty: t("No Story Bible notes yet.") },
};

/**
 * Notes beside whatever the writer is doing, typed or dictated. On the
 * manuscript a new note is pinned to the place it is about, and shows up
 * whenever that place is on screen.
 */
type Into = { id: string | null; pin: NotePin | undefined; page: ScratchNote["page"]; made: boolean };

export function NotesSidebar() {
  const studio = useStudio();
  const actions = useStudioActions();
  const panel = useNotesPanel();
  const dictation = useDictation();
  const project = studio.project;
  const onPage = (studio.view === "manuscript" && !studio.bookPage) || (studio.view === "scratchpad" && studio.padPageId !== PAD);
  const follow = onPage && panel.mode === "follow";
  /** Each part of the desk keeps its own notes. The manuscript's are the ones that name no page. */
  // The scratchpad has no notes of its own: the manuscript's are shown there, and can be pinned in its loose pages.
  const page = studio.view === "manuscript" || studio.view === "scratchpad" ? undefined : studio.view;
  const notes = useMemo(() => notesFor(project?.scratch ?? NONE, page ?? "manuscript"), [project?.scratch, page]);
  const notesRef = useRef(notes);
  notesRef.current = notes;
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
      { label: t("new note") },
    );
    setNotesPanel({ chosen: id, focusId: id });
  };

  /** The note being dictated into. There is none until something is said. */
  const into = useRef<Into | null>(null);
  const live = useLiveWords("note");
  useEffect(() => {
    const now = into.current;
    if (!live || !now || (now.id && notesRef.current.some((note) => note.id === now.id))) return;
    // The first words need a note to show in.
    actions.changeProject(
      (current) => {
        const added = addScratchNote(current, "", { pin: now.pin, page: now.page, color: color.current });
        now.id = added.id;
        return added.project;
      },
      { label: "dictation" },
    );
    now.made = true;
    setNotesPanel({ chosen: now.id });
  }, [live, actions]);
  useEffect(() => {
    const now = into.current;
    if (dictation.phase !== "idle" || !now) return;
    into.current = null;
    // It turned out to be a cough.
    if (now.made && notesRef.current.find((note) => note.id === now.id)?.text === "") actions.changeProject((current) => removeScratchNote(current, now.id!), { label: "dictation" });
  }, [dictation.phase, actions]);

  const dictate = () => {
    // Keep adding to the note the writer is on; from the page itself, start one at the cursor.
    const { chosen } = notesPanel();
    const writing = !!document.activeElement?.closest(".writing-surface");
    const here = notes.some((note) => note.id === chosen);
    const id = chosen && here && !writing && (!follow || shown.current.includes(chosen)) ? chosen : null;
    const pin = id ? undefined : place();
    setNotesPanel({ chosen: id });
    const now: Into = { id, pin, page, made: false };
    into.current = now;
    void startDictation((text) => {
      let { id } = now;
      actions.changeProject(
        (current) => {
          const next = dictateIntoNote(current, id, text, { pin, page, color: color.current });
          id = next.id;
          return next.project;
        },
        { label: "dictation" },
      );
      now.id = id;
      setNotesPanel({ chosen: id });
    }, "note");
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
      edit: (id, text) => actions.changeProject((current) => updateScratchNote(current, id, { text }), { label: t("a note"), coalesce: `note:${id}` }),
      paint: (id, hex) => {
        color.current = hex;
        actions.changeProject((current) => updateScratchNote(current, id, { color: hex }), { label: t("a note's color") });
      },
      remove: (id) => {
        actions.changeProject((current) => removeScratchNote(current, id), { label: t("deleting a note") });
        setNotesPanel({ hovered: null });
        actions.notify(t("Note deleted"), { action: { label: t("Undo"), run: actions.undo } });
      },
      togglePin: (note) => {
        const pin = note.pin ? undefined : currentPlace(texts.current);
        if (!note.pin && !pin) return;
        actions.changeProject((current) => updateScratchNote(current, note.id, { pin }), { label: pin ? t("pinning a note") : t("unpinning a note") });
        if (!pin) actions.notify(t("Unpinned. The note is under All"), { action: { label: t("Undo"), run: actions.undo } });
      },
      visit: (note) => {
        if (!note.pin) return;
        actions.openPage(note.pin.chapterId);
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
      live={note.id === into.current?.id ? live : ""}
      actions={card}
    />
  );

  return (
    <aside className="notes-sidebar" aria-label={t("Notes")}>
      <PanelGrip kind="notes" />
      <div className="notes-which">
        <h2>{page ? PAGE_NOTES[page].title : t("Notes")}</h2>
        {onPage && (
          <div className="segmented" role="group" aria-label={t("Which notes")}>
            <button type="button" className={follow ? "on" : ""} aria-pressed={follow} onClick={() => setNotesPanel({ mode: "follow" })} title={t("Notes for the text on screen")}>
              {t("On this page")}
            </button>
            <button type="button" className={follow ? "" : "on"} aria-pressed={!follow} onClick={() => setNotesPanel({ mode: "all" })} title={t("Every note")}>
              {t("All")}{" "}{notes.length > 0 && <span className="count">{notes.length}</span>}
            </button>
          </div>
        )}
        <button type="button" className="icon-button" aria-label={t("Close the notes")} title={t("Close")} onClick={() => setNotesPanel({ open: false })}>
          <CloseIcon />
        </button>
      </div>
      <Dashboard />

      <div className="notes-actions">
        {/* Holding on to the page's cursor, which is where the note goes. */}
        <button
          type="button"
          className="primary"
          onMouseDown={(event) => event.preventDefault()}
          onClick={newNote}
          title={t("Ctrl+Shift+L")}
        >
          <PlusIcon size={16} />{" "}{t("New note")}
        </button>
        <DictateButton onToggle={toggle} what={t("a note")} />
      </div>

      <DictationStatus />

      {follow ? (
        <FollowingNotes notes={notes} keep={busy || dictation.phase === "finishing" ? panel.chosen : null} shown={shown} show={show} />
      ) : (
        <AllNotes notes={notes} empty={page && PAGE_NOTES[page].empty} order={project ? [...manuscriptOrder(project), ...(project.cut ?? [])] : []} cut={(project?.cut ?? []).filter((id) => !project?.loose?.includes(id))} titles={chapterTitles} show={show} />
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
            ? t("New notes pin to your cursor.")
            : t("No notes for this part of the book.")}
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
      {notes.length === 0 && <p className="muted notes-empty">{empty ?? t("No notes yet.")}</p>}
      {groupNotes(notes, order).map((group) => (
        <section key={group.chapterId ?? "loose"}>
          <h3 hidden={!!empty}>
            {group.chapterId ? titles.get(group.chapterId) || t("Untitled chapter") : t("Not pinned")}
            {group.chapterId && cut.includes(group.chapterId) && t(" · Cut Content")}
            <span className="count">{group.notes.length}</span>
          </h3>
          {group.notes.map(show)}
        </section>
      ))}
    </div>
  );
}
