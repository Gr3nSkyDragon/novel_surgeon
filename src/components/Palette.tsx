import { t } from "../i18n";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { findNames, findWords, nameScore, type Hit } from "../model/searchAll";
import { searchLibrary, type LibraryProject } from "../storage/library";
import { bibleAtTab, requestEntry } from "../state/bibleNav";
import { requestBoard } from "../state/boardNav";
import { requestCaret } from "../state/caret";
import { setNotesPanel } from "../state/notesPanel";
import { showBeside } from "../state/reference";
import { useStudio, type StudioValue } from "../state/studio";
import { SearchIcon } from "./Icons";
import { bookKey } from "./ReferencePane";

/** Something the app can do, by name. `keys` are its shortcut. */
export type Command = { name: string; keys?: string; /** Other words it may be looked for by. */ also?: string; /** Only found by looking for it. */ quiet?: true; run: () => void };
type Row = { key: string; title: string; what: string; context?: Hit["context"]; run: () => void };
type Group = { name: string; rows: Row[] };

const openers = new Set<() => void>();
export const openPalette = () => [...openers].at(-1)?.();

/** Ctrl+P: goes to anything by name, does anything by name, and finds words in every book. */
export function Palette({ commands }: { commands: Command[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    openers.add(show);
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "p") return;
      event.preventDefault();
      if (!document.querySelector(".modal-back")) setOpen((now) => !now);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      openers.delete(show);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  return open ? createPortal(<PaletteBox commands={commands} onClose={() => setOpen(false)} />, document.body) : null;
}

/** What was last gone to, for an empty search. Kept until the app closes. */
let recent: { book: string; hit: Hit }[] = [];

export function goTo(studio: Pick<StudioValue, "project" | "libraryId" | "selectChapter" | "setView">, hit: Hit): void {
  const { place } = hit;
  const { project } = studio;
  if (!project) return;
  if (place.kind === "chapter") {
    studio.selectChapter(place.id, { scroll: true });
    if (place.block !== undefined) requestCaret(place.id, { kind: "match", block: place.block, at: place.at!, length: place.length! });
  } else if (place.kind === "outline") {
    studio.selectChapter(place.id);
    studio.setView("outline");
  } else if (place.kind === "entry") {
    requestEntry(place.id);
    studio.setView("bible");
  } else if (place.kind === "overview") {
    bibleAtTab("overview");
    studio.setView("bible");
  } else if (place.kind === "language") {
    bibleAtTab("languages");
    studio.setView("bible");
  } else if (place.kind === "board") {
    requestBoard(place.id);
    studio.setView("brainstorm");
  } else if (place.kind === "item") showBeside(bookKey(studio.libraryId, project), { kind: "item", id: place.id });
  else if (place.kind === "view") studio.setView(place.view);
  else {
    const note = project.scratch?.find((item) => item.id === place.id);
    studio.setView(note?.page ?? "manuscript");
    if (note?.pin) studio.selectChapter(note.pin.chapterId, { scroll: true });
    setNotesPanel({ open: true, tab: "notes", mode: "all", chosen: place.id });
  }
}

function PaletteBox({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const studio = useStudio();
  const latest = useRef(studio);
  latest.current = studio;
  const { project, texts, projects, libraryId } = studio;
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const [others, setOthers] = useState<{ query: string; books: Awaited<ReturnType<typeof searchLibrary>> }>({ query: "", books: [] });
  const list = useRef<HTMLDivElement>(null);
  const before = useRef(document.activeElement);
  const book = project ? bookKey(libraryId, project) : "";
  const sought = query.trim();

  useEffect(() => {
    if (sought.length < 2) return;
    const stop = new AbortController();
    const timer = window.setTimeout(() => void searchLibrary(sought, libraryId, stop.signal).then((books) => setOthers({ query: sought, books }), () => undefined), 220);
    return () => {
      window.clearTimeout(timer);
      stop.abort();
    };
  }, [sought, libraryId]);

  const go = (hit: Hit) => {
    recent = [{ book, hit: { ...hit, context: undefined } }, ...recent.filter((item) => item.book !== book || JSON.stringify(item.hit.place) !== JSON.stringify(hit.place))].slice(0, 30);
    goTo(studio, hit);
  };
  const openBook = (id: string, then?: Hit) => void studio.openLibraryProject(id).then(() => {
    // The state of the book just opened comes with the next drawing.
    if (then) window.setTimeout(() => latest.current.libraryId === id && goTo(latest.current, then), 60);
  });

  const groups = useMemo((): Group[] => {
    const row = (hit: Hit): Row => ({ key: JSON.stringify([hit.place, hit.context?.found]), title: hit.title.trim() || t("Untitled"), what: hit.what, context: hit.context, run: () => go(hit) });
    const command = (item: Command): Row => ({ key: `do:${item.name}`, title: item.name, what: item.keys ?? "", run: item.run });
    const shelf = (item: LibraryProject): Row => ({ key: `book:${item.id}`, title: item.title, what: item.kind === "screenplay" ? t("Screenplay") : t("Book"), run: () => openBook(item.id) });
    if (!sought) {
      const plain = commands.filter((item) => !item.quiet);
      const last = recent.filter((item) => item.book === book).slice(0, 6).map((item) => row(item.hit));
      return [{ name: t("Recent"), rows: last }, project ? { name: t("Commands"), rows: plain.map(command) } : { name: t("Books"), rows: projects.map(shelf) }, ...(project ? [] : [{ name: t("Commands"), rows: plain.map(command) }])];
    }
    const named = [
      ...(project ? findNames(project, sought).map((hit) => ({ score: hit.score, row: row(hit) })) : []),
      ...commands.map((item) => ({ score: Math.max(nameScore(item.name, sought) - 2, nameScore(item.also ?? "", sought) - 20), row: command(item) })),
      ...projects.filter((item) => item.id !== libraryId).map((item) => ({ score: nameScore(item.title, sought) - 4, row: shelf(item) })),
    ];
    const best = named.filter((item) => item.score > 30).sort((left, right) => right.score - left.score).slice(0, 9).map((item) => item.row);
    return [
      { name: "", rows: best },
      { name: project ? (project.kind === "screenplay" ? t("In This Script") : t("In This Book")) : "", rows: project ? findWords(project, texts, sought, 30).map(row) : [] },
      // What the last word found stays until the next is looked for, unless it can't be right.
      ...(others.query === sought ? others.books : []).map((other) => ({ name: other.title, rows: other.hits.map((hit) => ({ ...row(hit), key: `${other.id}:${JSON.stringify(hit.place)}`, run: () => openBook(other.id, hit) })) })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sought, project, texts, projects, others, commands]);
  const shown = groups.filter((group) => group.rows.length);
  const rows = shown.flatMap((group) => group.rows);
  const chosen = Math.min(at, rows.length - 1);

  useEffect(() => setAt(0), [sought]);
  useEffect(() => void list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }), [chosen]);
  const close = () => {
    onClose();
    const last = before.current;
    if (last instanceof HTMLElement && last.isConnected) last.focus({ preventScroll: true });
  };
  const pick = (row: Row | undefined) => {
    if (!row) return;
    close();
    // After the page has its keyboard back, so that what this opens can take it.
    window.setTimeout(row.run);
  };
  let index = -1;
  return (
    <div className="modal-back palette-back" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label={t("Go to Anything")}>
        <label className="palette-field">
          <SearchIcon size={18} />
          <input
            autoFocus
            value={query}
            placeholder={t("Go to, do, or find anything")}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={rows.length ? `palette-${chosen}` : undefined}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                close();
              } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                if (rows.length) setAt((chosen + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length);
              } else if (event.key === "Enter") {
                event.preventDefault();
                pick(rows[chosen]);
              } else if (event.key === "Tab") event.preventDefault();
            }}
          />
        </label>
        <div ref={list} id="palette-list" className="palette-list" role="listbox" aria-label={t("Results")}>
          {shown.map((group, place) => (
            <div key={`${group.name}:${place}`} role="group" aria-label={group.name || t("Names")}>
              {group.name && <p className="menu-label">{group.name}</p>}
              {group.rows.map((row): ReactNode => {
                index += 1;
                const mine = index;
                return (
                  <div key={`${row.key}:${mine}`} id={`palette-${mine}`} role="option" aria-selected={mine === chosen} className="palette-row" onMouseMove={() => mine !== chosen && setAt(mine)} onClick={() => pick(row)}>
                    <span className="palette-title">
                      {row.title}
                      {row.context && (
                        <span className="palette-context">
                          {row.context.before}
                          <mark>{row.context.found}</mark>
                          {row.context.after}
                        </span>
                      )}
                    </span>
                    <span className="palette-what">{row.what}</span>
                  </div>
                );
              })}
            </div>
          ))}
          {sought && !rows.length && <p className="muted palette-none">{t("Nothing found.")}</p>}
        </div>
      </div>
    </div>
  );
}
