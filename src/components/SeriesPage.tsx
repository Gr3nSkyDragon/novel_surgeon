import { t, tn, tx } from "../i18n";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useDragScroll } from "./dragScroll";
import { placeAt, useDragSlide } from "./dragSlide";
import { moved } from "./TimelineView";
import { entryAppearance, LONG_GAP, type Appearance } from "../model/appearances";
import { entriesOf, ENTRY_KINDS, FULL_SHEET, KIND_FIELDS, TIERS, type EntryKind } from "../model/bible";
import { bookText, entryMentions, entryNames } from "../model/bibleMentions";
import { addEvent, LINE_COLORS, plotting, removeEvent, setLabel, setWhen, updateEvent } from "../model/plotting";
import { lineAppearance } from "../model/appearances";
import { choiceLabel, choiceOf, relationsOf } from "../model/relations";
import {
  bindSeries,
  bringEntry,
  compareFields,
  fillGaps,
  fromSeriesId,
  holdTogether,
  joinEntries,
  moveInSeries,
  orderByDates,
  partEntry,
  seriesCalendar,
  seriesChecks,
  seriesId,
  seriesOrder,
  setEverywhere,
  sharedEntries,
  tieOf,
  writeField,
  type FieldState,
  type SeriesBook,
  type SeriesChange,
  type SharedEntry,
} from "../model/series";
import { TWIST, payoffOf, setupKind, setupName, twistsFor, updateSetup } from "../model/setups";
import { bookBeats, sceneName } from "../model/corkboard";
import type { Shelf } from "../model/shelves";
import type { Project } from "../model/types";
import { BookDesk, closeSeries, patchShelf, settleSeries, shelfOf, type BookChange, type SeriesPlace } from "../state/series";
import { useStudio } from "../state/studio";
import { AppearancesGrid, ROWS, type Line, type Rows } from "./BibleAppearances";
import { Card } from "./cards";
import { Toggle } from "./controls";
import { focusSoon } from "./focusSoon";
import { BooksIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, MoreIcon, PlusIcon, SearchIcon, UndoIcon } from "./Icons";
import { payoffFrom } from "./SceneDetails";
import { renameIn, RenamePlaces } from "./RenameDialog";
import { TimeLabelPick } from "./TimeLabelPick";
import { WhenInput } from "./WhenInput";
import { useDismiss } from "./useDismiss";

type Tab = "bible" | "timeline" | "appearances" | "continuity";
const TABS: { id: Tab; label: string }[] = [
  { id: "bible", label: t("Story Bible") },
  { id: "timeline", label: t("Timeline") },
  { id: "appearances", label: t("Appearances") },
  { id: "continuity", label: t("Continuity") },
];

const color = (books: SeriesBook[], id: string) => LINE_COLORS[Math.max(0, books.findIndex((book) => book.id === id)) % LINE_COLORS.length];

/** What every tab works with: the books, and one way to change them. */
type Desk = {
  shelf: Shelf;
  books: SeriesBook[];
  change: (changes: SeriesChange, label: string, key?: string) => void;
  rename: (changes: Map<string, BookChange>) => void;
  setStory: (story: string[] | undefined, changes: SeriesChange, label: string) => void;
  hide: (keys: string[]) => void;
  openBook: (bookId: string, chapterId?: string) => void;
  pictureUrl: (bookId: string, path: string) => string | undefined;
};

/** A shelf as one story: its books' Story Bibles, timelines and appearances together, and what contradicts itself between them. */
export function SeriesPage({ place }: { place: SeriesPlace }) {
  const studio = useStudio();
  const [tab, setTab] = useState<Tab>("bible");
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [failed, setFailed] = useState("");
  const [, again] = useState(0);
  const desk = useRef<BookDesk | null>(null);
  const { notify } = studio;
  useEffect(() => {
    const next = new BookDesk(
      () => again((count) => count + 1),
      (message) => notify(message, { tone: "error" }),
    );
    desk.current = next;
    let gone = false;
    void settleSeries()
      .then(() => shelfOf((item) => item.id === place.shelfId))
      .then(async (found) => {
        if (!found?.books.length) throw new Error(t("There are no books on that shelf."));
        await next.load(found.books);
        if (!gone) setShelf(found.shelf);
      })
      .catch((reason: unknown) => !gone && setFailed(reason instanceof Error ? reason.message : t("The books on that shelf could not be read.")));
    return () => {
      gone = true;
      void next.flush().finally(() => next.dispose());
    };
  }, [place.shelfId, notify]);

  const save = (patch: Partial<Shelf>) => {
    setShelf((current) => current && { ...current, ...patch });
    void patchShelf(place.shelfId, patch).catch(() => notify(t("The shelf could not be saved."), { tone: "error" }));
  };
  const undo = () => {
    const step = desk.current?.undo();
    if (!step) return;
    if (step.story !== undefined) save({ story: step.story ?? undefined });
    notify(t("Undid {label}", { label: step.label }));
  };
  const leave = async (then?: () => Promise<void> | void) => {
    await desk.current?.flush().catch(() => undefined);
    await then?.();
    closeSeries();
    studio.refreshProjects();
  };
  const openBook = (id: string, chapterId?: string) =>
    void leave(async () => {
      await studio.openLibraryProject(id);
      if (chapterId) studio.selectChapter(chapterId, { scroll: true });
    });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== "z") return;
      event.preventDefault();
      undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const books = desk.current?.books ?? [];
  const undoLabel = desk.current?.undoLabel;
  const tools: Desk | null = shelf && {
    shelf,
    books,
    change: (changes, label, key) => void desk.current!.change(lift(changes), label, { key }),
    rename: (changes) => {
      if (desk.current!.change(changes, t("the new name"), { backup: "asked" })) notify(t("Renamed through the series"), { action: { label: t("Undo"), run: undo } });
    },
    setStory: (story, changes, label) => {
      desk.current!.change(lift(changes), label, { story: shelf.story ?? null });
      save({ story });
    },
    hide: (keys) => save({ hidden: keys.length ? keys : undefined }),
    openBook,
    pictureUrl: (id, path) => desk.current!.pictureUrl(id, path),
  };
  return (
    <div className="series-page">
      <header className="series-head">
        <button type="button" className="back-link" onClick={() => (place.from ? openBook(place.from.id) : void leave())}>
          <ChevronLeftIcon size={16} /> {place.from ? place.from.title : <><BooksIcon size={16} />{" "}{t("Library")}</>}
        </button>
        <h1>{shelf?.name ?? t("Series")}</h1>
        {books.map((book) => (
          <button key={book.id} type="button" className="series-book" style={{ "--plot": color(books, book.id) } as CSSProperties} title={t("Open {title}", { title: book.title })} onClick={() => openBook(book.id)}>
            {book.title}
          </button>
        ))}
        <span className="series-head-end">
          <button type="button" className="ghost icon-button" disabled={!undoLabel} aria-label={undoLabel ? t("Undo {undoLabel}", { undoLabel }) : t("Undo")} title={undoLabel ? t("Undo {undoLabel} (Ctrl+Z)", { undoLabel }) : t("Undo (Ctrl+Z)")} onClick={undo}>
            <UndoIcon size={17} />
          </button>
          {shelf && <Toggle checked={!!shelf.synced} onChange={(synced) => save({ synced: synced || undefined })} label={t("Keep entries the same in every book")} />}
        </span>
      </header>
      <div className="outline-tools bible-tabs" role="tablist" aria-label={t("Series")}>
        {TABS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? "on" : ""} onClick={() => setTab(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className="series-body">
        {failed ? (
          <p className="muted bible-hint bible-entry-empty">{failed}</p>
        ) : !tools ? (
          <div className="view-loading">{t("Reading the books…")}</div>
        ) : tab === "bible" ? (
          <SeriesBible desk={tools} start={place.entry} />
        ) : tab === "timeline" ? (
          <SeriesTimeline desk={tools} />
        ) : tab === "appearances" ? (
          <SeriesAppearances desk={tools} />
        ) : (
          <SeriesContinuity desk={tools} />
        )}
      </div>
    </div>
  );
}

const lift = (changes: SeriesChange): Map<string, BookChange> => new Map([...changes].map(([id, recipe]) => [id, (book) => ({ project: recipe(book.project), texts: book.texts })]));

/* ---------- Story Bible ---------- */

const SHOWN = [
  { id: "all", label: t("All") },
  { id: "shared", label: t("Shared") },
  { id: "differs", label: t("Differ") },
] as const;

function SeriesBible({ desk, start }: { desk: Desk; start?: SeriesPlace["entry"] }) {
  const { books } = desk;
  const shared = useMemo(() => sharedEntries(books), [books]);
  /** Held by an entry's own place, since a group's key can change as books are tied. */
  const [chosen, setChosen] = useState(start ?? null);
  const [shown, setShown] = useState<(typeof SHOWN)[number]["id"]>("all");
  const [query, setQuery] = useState("");
  /** One book's own Story Bible, or null for the whole series. */
  const [only, setOnly] = useState<string | null>(null);
  const book = books.find((item) => item.id === only);
  const placeIn = (group: SharedEntry) => group.places.find((item) => item.bookId === book?.id) ?? group.places[0];
  const differs = useMemo(() => new Set(shared.filter((group) => group.places.length > 1 && compareFields(group).some((field) => field.state === "differs")).map((group) => group.key)), [shared]);
  const gaps = useMemo(() => shared.filter((group) => group.places.length > 1 && compareFields(group).some((field) => field.state === "gaps")), [shared]);
  const needle = query.trim().toLowerCase();
  const list = shared
    .filter((group) => !book || group.places.some((item) => item.bookId === book.id))
    .filter((group) => (shown === "all" || (shown === "shared" ? group.places.length > 1 : differs.has(group.key))) && (!needle || group.places.some(({ entry }) => [entry.name, ...entry.aliases, entry.summary].some((text) => text.toLowerCase().includes(needle)))))
    .sort((a, b) => a.name.localeCompare(b.name));
  const current = shared.find((group) => group.places.some((item) => item.bookId === chosen?.bookId && item.entry.id === chosen.entryId)) ?? list[0];
  const inView = current && (!book || current.places.some((item) => item.bookId === book.id)) ? current : list[0];
  // One book's lists are as they are in the book: characters by tier, everything in its own order.
  const sections = ENTRY_KINDS.flatMap((kind) => {
    const here = list.filter((group) => group.kind === kind.id);
    if (!book) return [{ title: kind.plural, groups: here }];
    const own = entriesOf(book.project, kind.id).flatMap((entry) => here.find((group) => placeIn(group).entry.id === entry.id) ?? []);
    return kind.id !== "character" ? [{ title: kind.plural, groups: own }] : TIERS.map((tier) => ({ title: t("{label} characters", { label: tier.label }), groups: own.filter((group) => (placeIn(group).entry.tier ?? "side") === tier.id) }));
  });
  return (
    <div className="bible-entries">
      <aside className="bible-list" aria-label={t("Everyone and everything")}>
        <div className="bible-list-tools">
          <label className="bible-search">
            <SearchIcon size={15} />
            <input value={query} placeholder={t("Find")} aria-label={t("Find by name")} onChange={(event) => setQuery(event.target.value)} />
          </label>
        </div>
        <select className="series-which" aria-label={t("Which book")} value={book?.id ?? ""} onChange={(event) => setOnly(event.target.value || null)}>
          <option value="">{t("Every book")}</option>
          {books.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
        <div className="segmented series-shown" role="group" aria-label={t("Which entries")}>
          {SHOWN.map((item) => (
            <button key={item.id} type="button" className={shown === item.id ? "on" : ""} aria-pressed={shown === item.id} onClick={() => setShown(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        {!book && gaps.length > 0 && (
          <button
            type="button"
            className="link-button small series-fill"
            title={t("Nothing already written is changed")}
            onClick={() => {
              const changes: SeriesChange = new Map();
              for (const group of gaps) for (const [id, recipe] of fillGaps(group)) changes.set(id, ((before) => (project: Project) => recipe(before ? before(project) : project))(changes.get(id)));
              desk.change(changes, t("filling the gaps"));
            }}
          >
            {tn(gaps.length, "Fill in what a book is missing, for {gaps} entry", "Fill in what a book is missing, for {gaps} entries", { gaps: gaps.length })}
          </button>
        )}
        {sections.map(({ title, groups: here }) => {
          return here.length ? (
            <div key={title} className="bible-list-group">
              <h3>{title}</h3>
              {here.map((group) => (
                <button key={group.key} type="button" className={`bible-list-item${group === inView ? " on" : ""}`} aria-current={group === inView} onClick={() => setChosen({ bookId: group.places[0].bookId, entryId: group.places[0].entry.id })}>
                  <span className="bible-list-name">
                    {placeIn(group).entry.name.trim() || group.name}
                    <span className="bible-list-count series-dots" aria-label={t("In {places} of {books} books", { places: group.places.length, books: books.length })}>
                      {differs.has(group.key) && <span title={t("The books say different things")}>≠</span>}
                      {books.map((book) => (
                        <i key={book.id} title={book.title} className={group.places.some((item) => item.bookId === book.id) ? "on" : ""} style={{ "--plot": color(books, book.id) } as CSSProperties} />
                      ))}
                    </span>
                  </span>
                  {placeIn(group).entry.summary && <span className="bible-list-line">{placeIn(group).entry.summary}</span>}
                </button>
              ))}
            </div>
          ) : null;
        })}
        {!list.length && <p className="muted bible-hint bible-list-empty">{shared.length ? t("Nothing here.") : t("The books’ Story Bibles are empty.")}</p>}
      </aside>
      <div className="bible-entry-pane">{inView && <SeriesEntry key={`${only}/${inView.places[0].bookId}/${inView.places[0].entry.id}`} desk={desk} group={inView} shared={shared} only={book?.id} />}</div>
    </div>
  );
}

/** `only`: as one book has it, and changed in that book alone. */
function SeriesEntry({ desk, group: whole, shared, only }: { desk: Desk; group: SharedEntry; shared: SharedEntry[]; only?: string }) {
  const mine = only ? whole.places.filter((item) => item.bookId === only) : whole.places;
  const group: SharedEntry = only ? { ...whole, places: mine, name: mine[0].entry.name.trim() || whole.name } : whole;
  const { books } = desk;
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);
  /** Details asked for that no book has yet. */
  const [added, setAdded] = useState<string[]>([]);
  const menuRef = useRef<HTMLSpanElement>(null);
  useDismiss(menu, () => setMenu(false), menuRef);
  const title = (id: string) => books.find((book) => book.id === id)?.title ?? "";
  const fields = compareFields(group);
  const absent = books.filter((book) => !whole.places.some((item) => item.bookId === book.id));
  const defs = (group.kind === "character" ? FULL_SHEET.flatMap((section) => section.fields) : KIND_FIELDS[group.kind]).map((field) => ({ key: `value:${field.key}`, label: field.label, long: true }));
  const options = [{ key: "summary", label: t("In one line"), long: true }, ...defs, { key: "page", label: t("Notes"), long: true }].filter((field) => !fields.some((item) => item.key === field.key) && !added.includes(field.key));
  const blank = added.filter((key) => !fields.some((field) => field.key === key)).flatMap((key): FieldState[] => {
    const field = [{ key: "summary", label: t("In one line"), long: true }, ...defs, { key: "page", label: t("Notes"), long: true }].find((item) => item.key === key);
    return field ? [{ ...field, values: group.places.map(() => ""), state: "same" }] : [];
  });
  const others = only ? [] : shared.filter((other) => other.kind === group.kind && other !== whole && joinEntries(group, other));
  const ties = group.places.flatMap(({ bookId, entry }) => {
    const { project } = books.find((book) => book.id === bookId)!;
    return relationsOf(project, entry.id).map((relation) => ({ bookId, kind: choiceOf(relation, entry.id), name: project.bible!.entries.find((item) => item.id === (relation.from === entry.id ? relation.to : relation.from))?.name.trim() || t("Unnamed") }));
  });
  const lines = [...new Set(ties.map((tie) => `${tie.kind}|${tie.name}`))].map((key) => ({ ...ties.find((tie) => `${tie.kind}|${tie.name}` === key)!, where: ties.filter((tie) => `${tie.kind}|${tie.name}` === key).map((tie) => title(tie.bookId)) }));
  const several = group.places.length > 1;
  return (
    <article className="bible-entry series-entry">
      <header className="bible-entry-head">
        <h2>{group.name}</h2>
        {!only && (
          <button type="button" className="ghost small" onClick={() => setRenaming(true)}>
            {t("Rename everywhere")}
          </button>
        )}
        {!only && <span className="popover-wrap" ref={menuRef}>
          <button type="button" className="ghost icon-button" aria-label={t("More")} title={t("More")} aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <MoreIcon size={16} />
          </button>
          {menu && (
            <div className="popover-menu right" role="menu" onClick={() => setMenu(false)}>
              {several && (
                <button type="button" role="menuitem" onClick={() => desk.change(fillGaps(group), t("filling the gaps"))}>
                  {t("Fill in what a book is missing")}
                </button>
              )}
              {absent.map((book) => {
                const from = group.places[group.places.length - 1];
                const tie = tieOf(group);
                return (
                  <button
                    key={book.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const source = books.find((item) => item.id === from.bookId)!.project;
                      const changes = holdTogether(group, tie);
                      changes.set(book.id, (project) => bringEntry(project, source, from.entry, tie).project);
                      desk.change(changes, t("adding to {title}", { title: book.title }));
                    }}
                  >
                    {t("Add to {title}", { title: book.title })}
                  </button>
                );
              })}
              {several &&
                group.places.map(({ bookId }) => (
                  <button key={bookId} type="button" role="menuitem" onClick={() => desk.change(partEntry(group, bookId), t("telling two apart"))}>
                    {tx("The one in {title} is someone or something else", { title: title(bookId) })}
                  </button>
                ))}
            </div>
          )}
        </span>}
      </header>
      <p className="series-places">
        {whole.places.map(({ bookId }) => (
          <span key={bookId} className="series-book" style={{ "--plot": color(books, bookId) } as CSSProperties}>
            {title(bookId)}
          </span>
        ))}
        {absent.length > 0 && <span className="muted small">{t("Not in")}{" "}{absent.map((book) => book.title).join(", ")}</span>}
      </p>
      {[...fields.filter((field) => field.key !== "name" || field.state === "differs"), ...blank].map((field) => (
        <SeriesFieldRow key={field.key} desk={desk} group={group} field={field} only={only} />
      ))}
      {lines.length > 0 && (
        <div className="bible-field">
          <span>{t("Who they know")}</span>
          <ul className="series-ties">
            {lines.map((tie) => (
              <li key={`${tie.kind}|${tie.name}`}>
                {choiceLabel(tie.kind)}: {tie.name}
                {tie.where.length < group.places.length && <span className="muted small">{t("in {where}", { where: tie.where.join(", ") })}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="row series-more">
        {options.length > 0 && (
          <select value="" aria-label={t("Add a detail")} onChange={(event) => { setAdded([...added, event.target.value]); focusSoon(`[data-series-field="${event.target.value}"]`); }}>
            <option value="">{t("Add a detail")}</option>
            {options.map((field) => (
              <option key={field.key} value={field.key}>
                {field.label}
              </option>
            ))}
          </select>
        )}
        {others.length > 0 && (
          <select
            value=""
            aria-label={t("The same as")}
            onChange={(event) => {
              const other = others.find((item) => item.key === event.target.value);
              const changes = other && joinEntries(group, other);
              if (changes) desk.change(changes, t("joining two entries"));
            }}
          >
            <option value="">{t("The same as…")}</option>
            {others.map((other) => (
              <option key={other.key} value={other.key}>
                {other.name} ({other.places.map((item) => title(item.bookId)).join(", ")})
              </option>
            ))}
          </select>
        )}
      </div>
      {renaming && (
        <RenamePlaces
          places={group.places.map(({ bookId, entry }) => ({ book: books.find((book) => book.id === bookId)!, entry }))}
          onClose={() => setRenaming(false)}
          onRename={(pairs, skipped) => {
            setRenaming(false);
            desk.rename(new Map(group.places.map(({ bookId, entry }) => [bookId, renameIn(entry, pairs, skipped.get(bookId) ?? new Set())])));
          }}
        >
          <p className="muted small">{t("A backup of each book is made first.")}</p>
        </RenamePlaces>
      )}
    </article>
  );
}

/** One detail of an entry: a single box when the books agree, one for each when they don't. */
function SeriesFieldRow({ desk, group, field, only }: { desk: Desk; group: SharedEntry; field: FieldState; only?: string }) {
  const title = (id: string) => desk.books.find((book) => book.id === id)?.title ?? "";
  const everywhere = (value: string, key?: string) => {
    const changes: SeriesChange = only ? new Map([[only, (project: Project) => writeField(project, group.places[0].entry.id, field.key, value, field.label)]]) : setEverywhere(group, field, value);
    desk.change(changes, field.label.toLowerCase(), key);
  };
  if (field.picture) {
    const pictures = group.places.map((item, index) => ({ ...item, path: field.values[index] })).filter((item) => item.path);
    return (
      <div className="bible-field">
        <span>{field.label}</span>
        <div className="series-pictures">
          {(field.state === "differs" ? pictures : pictures.slice(0, 1)).map((item) => (
            <figure key={item.bookId}>
              <img src={desk.pictureUrl(item.bookId, item.path)} alt={t("{name}, in {title}", { name: group.name, title: title(item.bookId) })} />
              {field.state !== "same" && (
                <button type="button" className="link-button small" onClick={() => everywhere(item.path)}>
                  {t("Use in every book")}
                </button>
              )}
            </figure>
          ))}
        </div>
      </div>
    );
  }
  if (field.state !== "differs") {
    const value = field.values.find((item) => item.trim()) ?? "";
    const without = field.values.flatMap((item, index) => (value && !item.trim() ? [title(group.places[index].bookId)] : []));
    return (
      <div className="bible-field">
        <label>
          <span>{field.label}</span>
          <textarea rows={1} data-series-field={field.key} value={value} onChange={(event) => everywhere(event.target.value, `series:${only ?? ""}:${group.key}:${field.key}`)} />
        </label>
        {without.length > 0 && (
          <span className="muted small">
            {t("Not in {without}.", { without: without.join(", ") })}{" "}
            <button type="button" className="link-button" onClick={() => everywhere(value)}>
              {t("Add it there")}
            </button>
          </span>
        )}
      </div>
    );
  }
  return (
    <div className="bible-field series-differs" role="group" aria-label={t("{label}, which differs", { label: field.label })}>
      <span>{field.label}</span>
      {group.places.map(({ bookId, entry }, index) => (
        <div key={bookId} className="series-version" style={{ "--plot": color(desk.books, bookId) } as CSSProperties}>
          <span className="series-version-head">
            <span className="muted small">{title(bookId)}</span>
            {field.key !== "name" && field.values[index].trim() && (
              <button type="button" className="link-button small" onClick={() => everywhere(field.values[index])}>
                {t("Use in every book")}
              </button>
            )}
          </span>
          <textarea
            rows={1}
            aria-label={t("{label} in {title}", { label: field.label, title: title(bookId) })}
            value={field.values[index]}
            onChange={(event) => {
              const { value } = event.target;
              desk.change(new Map([[bookId, (project: Project) => writeField(project, entry.id, field.key, value, field.label)]]), field.label.toLowerCase(), `series:${bookId}:${entry.id}:${field.key}`);
            }}
          />
        </div>
      ))}
    </div>
  );
}

/* ---------- Timeline ---------- */

function SeriesTimeline({ desk }: { desk: Desk }) {
  const { books, shelf } = desk;
  const [lanes, setLanes] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const slide = useDragSlide<number>(grid, (id, column) => move(id, column));
  useDragScroll(scroller, !!slide.drag, { axis: "x" });
  const [adding, setAdding] = useState(false);
  const addRef = useRef<HTMLSpanElement>(null);
  useDismiss(adding, () => setAdding(false), addRef);
  const order = seriesOrder(books, shelf.story);
  const byDate = orderByDates(books);
  const plain = seriesOrder(books);
  const same = (other: string[]) => other.join("\n") === order.join("\n");
  const move = (id: string, to: number) => {
    const { order: next, change } = moveInSeries(books, order, id, to);
    if (!same(next)) desk.setStory(next, change, t("the story order"));
  };
  const placed = slide.drag ? moved(order, slide.drag.id, slide.drag.spot) : order;
  const card = (item: string, column: number) => {
    const { bookId, id } = fromSeriesId(item);
    const book = books.find((one) => one.id === bookId)!;
    const { when, events, labels = {} } = plotting(book.project);
    const event = events.find((one) => one.id === id);
    const chapter = book.project.chapters.find((one) => one.id === id);
    const change = (recipe: (project: Project) => Project, label: string, key?: string) => desk.change(new Map([[bookId, recipe]]), label, key);
    return (
      <div
        className={["story-card", event ? "story-event" : "", slide.drag?.id === item ? "dragging" : ""].filter(Boolean).join(" ")}
        style={{ "--plot": color(books, bookId) } as CSSProperties}
        draggable
        onDragStart={(drag) => {
          drag.dataTransfer.setData("text/plain", "");
          slide.start(drag, item, order.indexOf(item));
        }}
        onDragEnd={slide.cancel}
        data-slide=""
      >
        <div className="story-card-top">
          <span className="story-badge">{event ? t("Event") : book.title}</span>
          <span className="story-arrows">
            <button type="button" className="ghost icon-button" disabled={column === 0} aria-label={t("Earlier in the story")} title={t("Earlier in the story")} onClick={() => move(item, column - 1)}>
              <ChevronLeftIcon size={14} />
            </button>
            <button type="button" className="ghost icon-button" disabled={column === order.length - 1} aria-label={t("Later in the story")} title={t("Later in the story")} onClick={() => move(item, column + 1)}>
              <ChevronRightIcon size={14} />
            </button>
          </span>
          {event && (
            <button type="button" className="ghost icon-button" aria-label={t("Remove event")} title={t("Remove event")} onClick={() => change((project) => removeEvent(project, id), t("removing an event"))}>
              <CloseIcon size={14} />
            </button>
          )}
        </div>
        {event ? (
          <textarea className="story-title-input" data-event-title={id} rows={1} value={event.title} placeholder={t("What happens")} aria-label={t("What happens")} onChange={(input) => change((project) => updateEvent(project, id, { title: input.target.value }), t("the event"), `event:${item}`)} />
        ) : (
          <button type="button" className="story-title" title={chapter?.synopsis || t("Open in {title}", { title: book.title })} onClick={() => desk.openBook(bookId, id)}>
            {chapter?.title || t("Untitled")}
          </button>
        )}
        <WhenInput
          calendar={seriesCalendar(books, bookId)}
          className="story-when"
          value={(event ? event.when : when[id]) ?? ""}
          placeholder={t("When")}
          aria-label={t("When {x} happens", { x: (event ? event.title : chapter?.title) || t("this") })}
          onChange={(when) => change((project) => (event ? updateEvent(project, id, { when: when || undefined }) : setWhen(project, id, when)), t("when it happens"), `when:${item}`)}
        />
        {chapter && <TimeLabelPick project={book.project} value={labels[id]} of={chapter.title || t("this chapter")} onChange={(label) => change((project) => setLabel(project, id, label), t("the time label"))} />}
      </div>
    );
  };
  const rows = lanes ? books : [null];
  return (
    <div className="timeline-page">
      <div className="outline-tools">
        <div className="segmented" role="group" aria-label={t("Lanes")}>
          <button type="button" className={lanes ? "on" : ""} aria-pressed={lanes} onClick={() => setLanes(true)}>
            {t("By book")}
          </button>
          <button type="button" className={lanes ? "" : "on"} aria-pressed={!lanes} onClick={() => setLanes(false)}>
            {t("One line")}
          </button>
        </div>
        <span className="popover-wrap" ref={addRef}>
          <button type="button" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            <PlusIcon size={15} />{" "}{t("Add event")}
          </button>
          {adding && (
            <div className="popover-menu" role="menu">
              {books.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAdding(false);
                    const made = addEvent(book.project, { title: "" });
                    desk.change(new Map([[book.id, () => made.project]]), t("an event"));
                    focusSoon(`[data-event-title="${made.id}"]`, { scroll: true });
                  }}
                >
                  {t("In {title}", { title: book.title })}
                </button>
              ))}
            </div>
          )}
        </span>
        {!same(byDate) && (
          <button type="button" title={t("Each book keeps its own order")} onClick={() => desk.setStory(byDate, new Map(), t("the story order"))}>
            {t("Put in date order")}
          </button>
        )}
        {!same(plain) && (
          <button type="button" onClick={() => desk.setStory(undefined, new Map(), t("the story order"))}>
            {t("One book after another")}
          </button>
        )}
      </div>
      <div ref={scroller} className="timeline-scroll">
        <div ref={grid} {...slide.area} onDragOver={(event) => slide.over(event, placeAt(event.currentTarget, ".timeline-slot[data-step]", event, "across"))} className={lanes ? "timeline" : "timeline one-line"} style={{ "--story-columns": order.length } as CSSProperties}>
          <div className="timeline-corner" style={{ gridColumn: 1, gridRow: 1 }} />
          {order.map((id, column) => (
            <div key={id} style={{ gridColumn: column + 2, gridRow: 1 }} className={["timeline-tick", column === 0 ? "first" : "", column === order.length - 1 ? "last" : ""].filter(Boolean).join(" ")}>
              <span className="timeline-dot" />
              <span className="timeline-number">{column + 1}</span>
            </div>
          ))}
          {rows.map((book, row) => (
            <div key={book?.id ?? "all"} className="timeline-lane" style={book ? ({ "--plot": color(books, book.id) } as CSSProperties) : undefined}>
              <div className={book ? "timeline-lane-name" : "timeline-lane-name blank"} style={{ gridColumn: 1, gridRow: row + 2 }} title={book?.title}>
                {book?.title}
              </div>
              {order.map((id, column) => (
                <div key={id} style={{ gridColumn: placed.indexOf(id) + 2, gridRow: row + 2 }} className="timeline-slot" data-step={row === 0 && slide.drag?.id !== id ? "" : undefined}>
                  {(!book || fromSeriesId(id).bookId === book.id) && card(id, column)}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------- Appearances ---------- */

function SeriesAppearances({ desk }: { desk: Desk }) {
  const { books } = desk;
  const [rows, setRows] = useState<Rows>("characters");
  const [byBook, setByBook] = useState(false);
  const bound = useMemo(() => bindSeries(books), [books]);
  const order = useMemo(() => bound.project.acts.flatMap((act) => act.chapterIds), [bound]);
  const lines = useMemo<Line[]>(() => {
    const { project } = bound;
    if (rows === "lines") return plotting(project).lines.map((line) => ({ name: line.name || t("Untitled"), terms: [], appearance: lineAppearance(project, order, line.id) }));
    const text = bookText(project, bound.texts);
    const kinds = ENTRY_KINDS.map((kind) => kind.id).filter((kind: EntryKind) => (kind === "character") === (rows === "characters"));
    return kinds
      .flatMap((kind) => entriesOf(project, kind))
      .filter((entry) => entry.name.trim())
      .map((entry) => ({ name: entry.name.trim(), terms: entryNames(entry), appearance: entryAppearance(project, order, entry, entryMentions(text, entry)) }));
  }, [bound, order, rows]);
  const titles = new Map(books.flatMap((book) => book.project.chapters.map((chapter) => [seriesId(book.id, chapter.id), chapter.title || t("Untitled chapter")] as const)));
  const [seen, setSeen] = useState<string | null>(null);
  const group = bound.shared.find((item) => item.key === seen);
  if (group) {
    return (
      <div className="series-seen">
        <button type="button" className="back-link" onClick={() => setSeen(null)}>
          <ChevronLeftIcon size={16} />{" "}{t("Appearances")}
        </button>
        <SeriesEntry desk={desk} group={group} shared={bound.shared} />
      </div>
    );
  }
  return (
    <div className="appearances">
      <div className="appearances-tools">
        <div className="segmented" role="group" aria-label={t("Rows")}>
          {ROWS.map((item) => (
            <button key={item.id} type="button" className={rows === item.id ? "on" : ""} aria-pressed={rows === item.id} onClick={() => setRows(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label={t("Columns")}>
          <button type="button" className={byBook ? "" : "on"} aria-pressed={!byBook} onClick={() => setByBook(false)}>
            {t("By chapter")}
          </button>
          <button type="button" className={byBook ? "on" : ""} aria-pressed={byBook} onClick={() => setByBook(true)}>
            {t("By book")}
          </button>
        </div>
        {!byBook && lines.length > 0 && (
          <span className="appearances-key muted small">
            <i className="gap" />{" "}{tx("Missing for {LONGGAP} chapters or more", { LONGGAP: LONG_GAP })}
          </span>
        )}
      </div>
      {!lines.length ? (
        <p className="muted bible-hint bible-entry-empty">{rows === "lines" ? t("Nothing in these books’ Plot Grids yet.") : t("Nothing in these books’ Story Bibles yet.")}</p>
      ) : byBook ? (
        <ByBook books={books} lines={lines} named={rows === "lines"} onOpen={setSeen} onBook={desk.openBook} />
      ) : (
        <AppearancesGrid
          lines={lines}
          order={order}
          titles={titles}
          named={rows === "lines"}
          groups={bound.project.acts.map((act) => ({ title: act.title, count: act.chapterIds.length }))}
          onOpen={setSeen}
          onGo={(_, cell) => {
            const { bookId, id } = fromSeriesId(cell.chapterId);
            desk.openBook(bookId, id);
          }}
        />
      )}
    </div>
  );
}

/** Each book as one column: in how many of its chapters, and how often named. */
function ByBook({ books, lines, named, onOpen, onBook }: { books: SeriesBook[]; lines: Line[]; named: boolean; onOpen: (key: string) => void; onBook: (id: string) => void }) {
  const inBook = ({ cells }: Appearance, id: string) => {
    const here = cells.filter((cell) => fromSeriesId(cell.chapterId).bookId === id);
    return { of: here.length, chapters: here.filter((cell) => cell.count > 0 || cell.planned).length, times: here.reduce((sum, cell) => sum + cell.count, 0) };
  };
  return (
    <div className="appearances-scroll">
      <table className="series-counts">
        <thead>
          <tr>
            <th scope="col" aria-label={t("Name")} />
            {books.map((book) => (
              <th key={book.id} scope="col">
                <button type="button" className="series-book" style={{ "--plot": color(books, book.id) } as CSSProperties} onClick={() => onBook(book.id)}>
                  {book.title}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.appearance.id}>
              <th scope="row">
                {named ? line.name : (
                  <button type="button" className="appearances-name" onClick={() => onOpen(line.appearance.id)}>
                    {line.name}
                  </button>
                )}
              </th>
              {books.map((book) => {
                const { of, chapters, times } = inBook(line.appearance, book.id);
                return (
                  <td key={book.id} className={chapters ? "" : "muted"} style={{ "--share": of ? chapters / of : 0, "--plot": color(books, book.id) } as CSSProperties}>
                    {chapters ? (
                      <>
                        {tx("{chapters} of {of} chapters", { chapters, of })}{!named && <span className="muted small">{t("· named {times}×", { times: times.toLocaleString() })}</span>}
                      </>
                    ) : (
                      t("Not here")
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Continuity ---------- */

function SeriesContinuity({ desk }: { desk: Desk }) {
  const { books, shelf } = desk;
  const found = useMemo(() => seriesChecks(books, bindSeries(books, shelf.story)), [books, shelf.story]);
  const hidden = new Set(shelf.hidden ?? []);
  const checks = found.filter((check) => !hidden.has(check.key));
  const away = found.length - checks.length;
  const name = (value: string) => {
    const { bookId, id } = fromSeriesId(value);
    const book = books.find((item) => item.id === bookId);
    return `${book?.project.chapters.find((chapter) => chapter.id === id)?.title || t("Untitled chapter")}, ${book?.title}`;
  };
  return (
    <div className="insights-body series-checks">
      <Card title={t("Between the books")} subtitle={t("Slips inside one book are in its Insights.")} wide>
        {!checks.length ? (
          <p className="muted">{t("The books don’t contradict each other.")}</p>
        ) : (
          <ul className="callouts">
            {checks.map((check) => (
              <li key={check.key}>
                <div>
                  <p>{check.text.split("**").map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part))}</p>
                  <p className="muted small">{check.detail}</p>
                </div>
                <div className="row">
                  {check.chapterIds.slice(0, 3).map((id) => (
                    <button key={id} type="button" className="ghost small" title={t("Open this chapter")} onClick={() => desk.openBook(fromSeriesId(id).bookId, fromSeriesId(id).id)}>
                      {name(id)}
                    </button>
                  ))}
                  <button type="button" className="icon-button small callout-dismiss" aria-label={t("It’s meant to be that way: hide it")} title={t("It’s meant to be that way: hide it")} onClick={() => desk.hide([...hidden, check.key])}>
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {away > 0 && (
          <p className="muted small callout-hidden">
            {tx("{away} hidden ·", { away })}{" "}
            <button type="button" className="link-button" onClick={() => desk.hide([])}>
              {t("Bring back")}
            </button>
          </p>
        )}
      </Card>
      <SeriesSetups desk={desk} />
    </div>
  );
}

/** Every setup of every book, with the scene that answers it in any of them. */
function SeriesSetups({ desk }: { desk: Desk }) {
  const { books } = desk;
  const rows = books.flatMap((book) => {
    const scenes = new Map(bookBeats(book.project).map((scene) => [scene.beat.id, scene]));
    return (book.project.setups ?? []).flatMap((setup) => (scenes.has(setup.from) ? [{ book, setup, from: scenes.get(setup.from)! }] : []));
  });
  const all = new Set(books.flatMap((book) => bookBeats(book.project).map((scene) => seriesId(book.id, scene.beat.id))));
  if (!rows.length) return null;
  return (
    <Card title={t("Setups and payoffs")} wide>
      <ul className="setup-list">
        {rows.map(({ book, setup, from }) => {
          const payoff = payoffOf(setup, book.project.setups!);
          const paid = payoff.to ? seriesId(payoff.toBook ?? book.id, payoff.to) : "";
          const twists = twistsFor(book.project, setup);
          const own = setup.kind === "twist" && !setup.to;
          return (
            <li key={seriesId(book.id, setup.id)}>
              <div className="setup-row">
                <strong>{setupName(setup)}</strong>
                <select
                  aria-label={t("Where {setupName} is paid off", { setupName: setupName(setup) })}
                  className={all.has(paid) ? undefined : "setup-open"}
                  value={setup.twist ? `${TWIST}${setup.twist}` : all.has(paid) && !own ? paid : ""}
                  onChange={(event) => {
                    const { to, toBook, twist } = payoffFrom(event.target.value);
                    desk.change(new Map([[book.id, (project: Project) => updateSetup(project, setup.id, { to, twist, toBook: toBook === book.id ? undefined : toBook })]]), t("a payoff"));
                  }}
                >
                  <option value="">{setupKind(setup).waiting}</option>
                  {twists.length > 0 && (
                    <optgroup label={t("Twists")}>
                      {twists.map((twist) => (
                        <option key={twist.id} value={`${TWIST}${twist.id}`}>
                          {setupName(twist)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {books.map((other) => (
                    <optgroup key={other.id} label={other.title}>
                      {bookBeats(other.project)
                        .filter((scene) => other !== book || scene.beat.id !== setup.from)
                        .map((scene) => (
                          <option key={scene.beat.id} value={seriesId(other.id, scene.beat.id)}>
                            {sceneName(other.project, scene)}
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <span className="muted small">
                {setup.kind ? t("{label} in ", { label: setupKind(setup).label }) : t("Set up in ")}
                {sceneName(book.project, from)}, {book.title}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
