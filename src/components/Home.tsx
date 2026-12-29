import { UpdateButton, UpdateRing } from "./Updates";
import logo from "../assets/logo.svg";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { createId } from "../model/ids";
import { moveShelf, placeBook, placeInOrder, tidyOrder, tidyShelves, unshelvedIds, type Shelf } from "../model/shelves";
import { coverUrl, libraryStore, listShelfState, saveShelfState, type LibraryProject } from "../storage/library";
import { Apothecary } from "./Apothecary";
import { BackupsDialog } from "./Backups";
import { DeletedButton } from "./DeletedBin";
import { CoverEditor, removeCover, setCoverHideShelfTitle } from "./CoverEditor";
import { SpareCovers } from "./SpareCovers";
import { useDismiss } from "./useDismiss";
import { openSeries } from "../state/series";
import { placeAt, useDragSlide } from "./dragSlide";
import { useStudio } from "../state/studio";
import { ArrowRightIcon, BooksIcon, BulbIcon, ChartIcon, ChevronDownIcon, ImageIcon, InfoIcon, ListIcon, MortarIcon, PenIcon, PhoneIcon, PlusIcon, QuillIcon, SearchIcon, SettingsIcon, SparkIcon, TrashIcon, UploadIcon } from "./Icons";
import { Palette } from "./Palette";
import { SettingsDialog } from "./SettingsDialog";
import { NotesImportDialog } from "./NotesImportDialog";
import { ScrivenerDialog } from "./ScrivenerDialog";
import { openPhone, openScribe } from "./PhoneDialog";
import { DeleteBookDialog } from "./DeleteBookDialog";
import { Dialog } from "./Dialog";
import { FloatingMenu } from "./FloatingMenu";
import { HomeBackdrop } from "./HomeArt";
import { OmnibusDialog } from "./OmnibusDialog";
import { useAppearance } from "../state/appearance";
import { keepSettings } from "../state/keptSettings";
import { ScriptsHome } from "./script/ScriptsHome";
import "./script/script.css";

const COVERS = ["#8a5a3c", "#3d6b7e", "#5b6e45", "#7a4a63", "#4b4f7c", "#86663a", "#3f6f62", "#7c4f3f"];

type HomePage = "novels" | "screenplays";
const HOME_PAGE = "novel-surgeon.home-page";
const homePage = (): HomePage => (localStorage.getItem(HOME_PAGE) === "screenplays" ? "screenplays" : "novels");

/** The projects page: novels on one side, screenplays on the other. */
export function Home() {
  const studio = useStudio();
  const [page, setPage] = useState(homePage);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [apothecary, setApothecary] = useState(false);
  const [covers, setCovers] = useState(false);
  const novels = useMemo(() => studio.projects.filter((book) => book.kind !== "screenplay"), [studio.projects]);
  const scripts = useMemo(() => studio.projects.filter((book) => book.kind === "screenplay"), [studio.projects]);
  const turnTo = (next: HomePage) => {
    if (next === page) return;
    try {
      localStorage.setItem(HOME_PAGE, next);
      keepSettings();
    } catch {
      // It opens on the novels next time.
    }
    // One page slides out as the other slides in, the way the switch moved.
    document.documentElement.dataset.homeTurn = next === "novels" ? "back" : "on";
    if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPage(next);
    else document.startViewTransition(() => flushSync(() => setPage(next)));
  };
  /** The other end of the row with Import. */
  const rowEnd = (
    <div className="home-more-end">
      {page === "novels" && (
        <button type="button" className="link-button" title="Covers without a book" onClick={() => setCovers(true)}>
          <ImageIcon /> Spare Covers
        </button>
      )}
      <DeletedButton refreshKey={studio.projects} />
      <button type="button" className="link-button" onClick={() => setSettingsOpen(true)}>
        <SettingsIcon /> Settings
      </button>
    </div>
  );
  if (covers) return <SpareCovers onClose={() => setCovers(false)} />;
  if (apothecary) return <Apothecary onClose={() => setApothecary(false)} />;
  return (
    <div className="home">
      <HomeBackdrop />
      <header className="home-head">
        <span className="logo">
          <img className="logo-mark" src={logo} alt="" />
          Novel Surgeon
        </span>
        <div className="home-corner">
          <div className="home-actions">
            <UpdateRing />
            <UpdateButton className="ghost small" />
            <button type="button" className="ghost small" title="Send to or receive from the phone" onClick={openPhone}>
              <PhoneIcon size={16} /> Apprentice
            </button>
            <button type="button" className="ghost small" title="Read handwritten missives" onClick={openScribe}>
              <QuillIcon size={16} /> Scribe
            </button>
            <button type="button" className="ghost small" onClick={() => setApothecary(true)}>
              <MortarIcon size={16} /> Apothecary
            </button>
          </div>
          <div className="home-switch" role="tablist" aria-label="Projects" data-page={page}>
            <button type="button" role="tab" aria-selected={page === "novels"} onClick={() => turnTo("novels")}>Novels</button>
            <button type="button" role="tab" aria-selected={page === "screenplays"} onClick={() => turnTo("screenplays")}>Screenplays</button>
          </div>
        </div>
      </header>
      <main className="home-main" key={page}>
        {page === "screenplays" ? (
          <>
            {studio.error && <HomeError />}
            <ScriptsHome scripts={scripts} rowEnd={rowEnd} />
          </>
        ) : (
          <NovelsHome projects={novels} rowEnd={rowEnd} />
        )}
      </main>
      {settingsOpen && <SettingsDialog onClose={() => setSettingsOpen(false)} />}
      <Palette
        commands={[
          { name: "Novels", keys: "Page", run: () => turnTo("novels") },
          { name: "Screenplays", keys: "Page", run: () => turnTo("screenplays") },
          { name: "Apprentice", also: "phone send receive", run: openPhone },
          { name: "Scribe", also: "handwriting missives", run: openScribe },
          { name: "Apothecary", run: () => setApothecary(true) },
          { name: "Spare Covers", also: "art pictures unused premade", run: () => setCovers(true) },
          { name: "Settings", run: () => setSettingsOpen(true) },
        ]}
      />
    </div>
  );
}

function HomeError() {
  const studio = useStudio();
  return (
    <div className="banner" role="alert">
      <span>{studio.error}</span>
      <button type="button" className="ghost" onClick={studio.dismissError}>
        Dismiss
      </button>
    </div>
  );
}

function NovelsHome({ projects, rowEnd }: { projects: LibraryProject[]; rowEnd: ReactNode }) {
  const studio = useStudio();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"recent" | "title">("recent");
  const [creating, setCreating] = useState<string | null>(null);
  const [scrivener, setScrivener] = useState(false);
  const [notes, setNotes] = useState(false);
  /** A file that turned out to be a book already here. */
  const [twin, setTwin] = useState<{ file: File; title: string; id: string; phone: boolean } | null>(null);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [shelfName, setShelfName] = useState("");
  const [addingShelf, setAddingShelf] = useState(false);

  useEffect(() => {
    const ids = projects.map((book) => book.id);
    void listShelfState()
      .then((next) => {
        setShelves(tidyShelves(next.shelves, ids));
        setOrder(tidyOrder(next.order, ids));
      })
      .catch(() => {
        setShelves([]);
        setOrder([]);
      });
  }, [projects]);

  const persistShelves = (next: Shelf[], nextOrder = order) => {
    const ids = projects.map((book) => book.id);
    const tidy = tidyShelves(next, ids);
    const tidyIds = tidyOrder(nextOrder, ids);
    setShelves(tidy);
    setOrder(tidyIds);
    void saveShelfState({ shelves: tidy, order: tidyIds }).catch(() => undefined);
  };

  const books = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return projects.filter((book) => !needle || book.title.toLowerCase().includes(needle));
  }, [projects, query]);

  const applySort = (next: "recent" | "title") => {
    setSort(next);
    const ranked = [...projects].sort((left, right) =>
      next === "title" ? left.title.localeCompare(right.title) : (right.updatedAt ?? 0) - (left.updatedAt ?? 0),
    );
    const rank = new Map(ranked.map((book, index) => [book.id, index]));
    persistShelves(
      shelves.map((shelf) => ({ ...shelf, bookIds: [...shelf.bookIds].sort((left, right) => (rank.get(left) ?? 0) - (rank.get(right) ?? 0)) })),
      ranked.map((book) => book.id),
    );
  };

  const recent = useMemo(
    () => [...projects].sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0))[0],
    [projects],
  );
  const hasBooks = projects.length > 0;

  return (
    <>
      <section className="home-hero">
        <p className="eyebrow">{greeting()}</p>
        {hasBooks && recent ? (
          <button type="button" className="continue-card" onClick={() => void studio.openLibraryProject(recent.id)}>
            <Cover book={recent} size="large" />
            <span className="continue-text">
              <span className="continue-label">Continue writing</span>
              <strong>{recent.title}</strong>
              <span className="muted">
                {summary(recent)}
                {recent.updatedAt ? ` · edited ${relativeTime(recent.updatedAt)}` : ""}
              </span>
            </span>
            <span className="continue-go">
              Open <ArrowRightIcon />
            </span>
          </button>
        ) : studio.projectsLoaded ? (
          <FirstBook />
        ) : (
          <h1 className="muted">Opening your shelf…</h1>
        )}
      </section>

      {studio.error && <HomeError />}

      {hasBooks && (
        <Shelves
          books={books}
          query={query}
          sort={sort}
          creating={creating}
          shelves={shelves}
          order={order}
          addingShelf={addingShelf}
          shelfName={shelfName}
          onQuery={setQuery}
          onSort={applySort}
          onCreating={setCreating}
          onAddingShelf={setAddingShelf}
          onShelfName={setShelfName}
          onShelves={persistShelves}
          projectCount={projects.length}
        />
      )}

      <section className="home-more">
        <ImportMenu
          onProject={(file) => void studio.findCopy(file).then((found) => (found ? setTwin({ file, ...found }) : studio.importProject(file)))}
          onScrivener={() => setScrivener(true)}
          onNotes={() => setNotes(true)}
          onFolder={() => void studio.openProject()}
        />
        <button type="button" className="link-button" onClick={studio.openSample}>
          <SparkIcon /> Open sample book
        </button>
        {rowEnd}
      </section>
    {notes && <NotesImportDialog into="new" onClose={() => setNotes(false)} />}
    {scrivener && <ScrivenerDialog onClose={() => setScrivener(false)} />}
    {twin && (
      <Dialog title={`“${twin.title}” is already here`} onClose={() => setTwin(null)}>
        <div className="dialog-actions">
          <button type="button" onClick={() => (setTwin(null), void studio.importProject(twin.file))}>Add as a separate copy</button>
          {twin.phone ? (
            <button type="button" className="primary" onClick={() => (setTwin(null), void studio.importFromPhone(twin.file))}>Bring in the phone's changes</button>
          ) : (
            <button type="button" className="primary" onClick={() => (setTwin(null), void studio.openLibraryProject(twin.id))}>Open the one here</button>
          )}
        </div>
      </Dialog>
    )}
    </>
  );
}

/** Every way to bring a book in. */
function ImportMenu({ onProject, onScrivener, onNotes, onFolder }: { onProject: (file: File) => void; onScrivener: () => void; onNotes: () => void; onFolder: () => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  useDismiss(open, () => setOpen(false), wrap);
  const item = (label: string, run: () => void, title?: string) => (
    <button
      type="button"
      role="menuitem"
      title={title}
      onClick={() => {
        setOpen(false);
        run();
      }}
    >
      {label}
    </button>
  );
  return (
    <div className="popover-wrap" ref={wrap}>
      <button type="button" className="link-button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <UploadIcon /> Import <ChevronDownIcon size={14} />
      </button>
      {open && (
        <div className="popover-menu home-import" role="menu" aria-label="Import">
          {item("Novel Surgeon project", () => picker.current?.click(), "A .novelsurgeon file, or a zipped book folder")}
          {item("Scrivener project", onScrivener)}
          {item("Obsidian or Markdown folder", onNotes)}
          {item("Open a book folder", onFolder)}
          {item("Missives", openScribe)}
        </div>
      )}
      {/* Outside the menu, which closes as the file window opens. */}
      <input
        ref={picker}
        type="file"
        hidden
        aria-label="Novel Surgeon project"
        accept=".novelsurgeon,.zip"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onProject(file);
        }}
      />
    </div>
  );
}

/** How long a click on a book title waits to see whether a second click makes it a double-click. */
const DOUBLE_CLICK_MS = 250;

function FirstBook() {
  const studio = useStudio();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="first-book">
      <h1>Name your book.</h1>
      <form
        className="first-book-form"
        onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          void studio.newProject(title || "Untitled").finally(() => setBusy(false));
        }}
      >
        <input
          aria-label="Book title"
          placeholder="Untitled"
          value={title}
          autoFocus
          onChange={(event) => setTitle(event.target.value)}
        />
        <button type="submit" className="primary" disabled={busy}>
          Start writing <ArrowRightIcon />
        </button>
      </form>
      <p className="muted">
        Or{" "}
        <button type="button" className="inline-link" onClick={studio.openSample}>
          open the sample book
        </button>
        .
      </p>
      <ol className="tour">
        <li>
          <PenIcon />
          <strong>Write</strong>
        </li>
        <li>
          <ListIcon />
          <strong>Outline</strong>
        </li>
        <li>
          <BulbIcon />
          <strong>Board</strong>
        </li>
        <li>
          <ChartIcon />
          <strong>Insights</strong>
        </li>
      </ol>
    </div>
  );
}

function NewBookForm({ shelfId, onDone }: { shelfId?: string; onDone: () => void }) {
  const studio = useStudio();
  const [title, setTitle] = useState("");
  return (
    <form
      className="book-card new-book editing"
      onSubmit={(event) => {
        event.preventDefault();
        void studio.newProject(title || "Untitled", shelfId);
        onDone();
      }}
    >
      <label className="muted" htmlFor="new-book-title">
        Title
      </label>
      <input
        id="new-book-title"
        placeholder="Untitled"
        value={title}
        autoFocus
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onDone();
        }}
      />
      <div className="row">
        <button type="submit" className="primary">
          Create
        </button>
        <button type="button" className="ghost" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Shelves({
  books,
  query,
  sort,
  creating,
  shelves,
  order,
  addingShelf,
  shelfName,
  projectCount,
  onQuery,
  onSort,
  onCreating,
  onAddingShelf,
  onShelfName,
  onShelves,
}: {
  books: LibraryProject[];
  query: string;
  sort: "recent" | "title";
  creating: string | null;
  shelves: Shelf[];
  order: string[];
  addingShelf: boolean;
  shelfName: string;
  projectCount: number;
  onQuery: (value: string) => void;
  onSort: (value: "recent" | "title") => void;
  onCreating: (value: string | null) => void;
  onAddingShelf: (value: boolean) => void;
  onShelfName: (value: string) => void;
  onShelves: (shelves: Shelf[], order?: string[]) => void;
}) {
  const byId = new Map(books.map((book) => [book.id, book]));
  const loose = unshelvedIds(shelves, books.map((book) => book.id), order)
    .map((id) => byId.get(id))
    .filter((book): book is LibraryProject => !!book);
  const studio = useStudio();
  const [shelfMenu, setShelfMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [omnibus, setOmnibus] = useState<{ id: string; name: string; books: LibraryProject[] } | null>(null);
  const shelfMenuRef = useRef<HTMLDivElement>(null);
  useDismiss(!!shelfMenu, () => setShelfMenu(null), shelfMenuRef);
  const canDrag = !query.trim();
  const addShelf = () => {
    const name = shelfName.trim() || "New shelf";
    onShelves([...shelves, { id: createId("shelf"), name, bookIds: [] }]);
    onShelfName("");
    onAddingShelf(false);
  };
  const rows = shelves.length
    ? [
        ...shelves.map((shelf) => ({
          id: shelf.id,
          name: shelf.name,
          books: shelf.bookIds.map((id) => byId.get(id)).filter((book): book is LibraryProject => !!book),
        })),
        // Always here, so a book can be started on no shelf, or taken off one.
        { id: "", name: "Unshelved", books: loose },
      ]
    : [{ id: "", name: "Your books", books: tidyOrder(order, books.map((book) => book.id)).map((id) => byId.get(id)).filter((book): book is LibraryProject => !!book) }];

  const scope = useRef<HTMLElement>(null);
  const slide = useDragSlide<HomeSpot>(scope, (id, spot) => {
    if (spot.kind === "shelf") {
      const rest = shelves.filter((shelf) => shelf.id !== id);
      const next = rest[spot.index];
      onShelves(moveShelf(shelves, id, (next ?? rest[rest.length - 1]).id, !next));
      return;
    }
    const beforeId = rows.find((row) => row.id === spot.shelfId)?.books.filter((book) => book.id !== id)[spot.index]?.id ?? null;
    // Books the saved order has yet to hear of take their places in it as shown.
    const looseOrder = [...order.filter((item) => !loose.some((book) => book.id === item)), ...loose.map((book) => book.id)];
    if (!shelves.length) {
      onShelves(shelves, placeInOrder(tidyOrder(order, books.map((book) => book.id)), id, beforeId));
      return;
    }
    onShelves(placeBook(shelves, id, spot.shelfId || null, beforeId), spot.shelfId ? order.filter((item) => item !== id) : placeInOrder(looseOrder, id, beforeId));
  });
  const spot = slide.drag?.spot;

  return (
    <section
      ref={scope}
      className="shelf"
      aria-label="Your books"
      {...slide.area}
      onDragOver={(event) => {
        if (spot?.kind === "shelf") slide.over(event, { kind: "shelf", index: placeAt(event.currentTarget, ".shelf-row[data-shelf]", event) });
        else slide.area.onDragOver(event);
      }}
    >
      <div className="shelf-head">
        <h2>{shelves.length ? "Shelves" : "Your books"}</h2>
        <span className="muted">{projectCount}</span>
        {addingShelf ? (
          <form
            className="shelf-add"
            onSubmit={(event) => {
              event.preventDefault();
              addShelf();
            }}
          >
            <input aria-label="Shelf name" placeholder="Shelf name" value={shelfName} autoFocus onChange={(event) => onShelfName(event.target.value)} />
            <button type="submit" className="primary small">
              Add
            </button>
            <button type="button" className="ghost small" onClick={() => onAddingShelf(false)}>
              Cancel
            </button>
          </form>
        ) : (
          <button type="button" className="ghost small" data-tour="add-shelf" onClick={() => onAddingShelf(true)}>
            Add shelf
          </button>
        )}
        <div className="shelf-tools">
          {projectCount > 4 && (
            <label className="search">
              <SearchIcon />
              <input aria-label="Search books" placeholder="Search" value={query} onChange={(event) => onQuery(event.target.value)} />
            </label>
          )}
          <div className="segmented" role="group" aria-label="Sort books">
            <button type="button" className={sort === "recent" ? "on" : ""} onClick={() => onSort("recent")}>
              Recent
            </button>
            <button type="button" className={sort === "title" ? "on" : ""} onClick={() => onSort("title")}>
              A–Z
            </button>
          </div>
        </div>
      </div>
      {slide.fill(rows, (row) => row.id, spot?.kind === "shelf" ? spot.index : null, (row, rowIndex) => (
        <div
          key={row.id || "all"}
          data-slide=""
          data-shelf={row.id || undefined}
          className={`shelf-row${slide.away(row.id)}`}
          onDragOver={(event) => {
            if (spot?.kind === "book") slide.over(event, { kind: "book", shelfId: row.id, index: placeAt(event.currentTarget, ".book-card:not(.new-book)", event, "grid") });
          }}
        >
          {shelves.length > 0 && (
            <div
              className="shelf-row-head"
              draggable={!!row.id}
              onDragStart={(event) => {
                event.dataTransfer.setData("text/plain", row.name);
                slide.start(event, row.id, { kind: "shelf", index: rowIndex }, { element: event.currentTarget.parentElement!, image: event.currentTarget });
              }}
              onDragEnd={slide.cancel}
              onContextMenu={(event) => {
                if (!row.id) return;
                event.preventDefault();
                setShelfMenu({ x: event.clientX, y: event.clientY, id: row.id });
              }}
              title={row.id ? "Drag to reorder this shelf. Right-click for shelf options." : undefined}
            >
              <div className="shelf-row-line" style={{ "--books": row.books.length } as CSSProperties}>
                {row.id ? (
                  <input
                    className="shelf-name"
                    aria-label="Shelf name"
                    value={row.name}
                    onChange={(event) => onShelves(shelves.map((shelf) => (shelf.id === row.id ? { ...shelf, name: event.target.value } : shelf)))}
                    onMouseDown={(event) => event.stopPropagation()}
                  />
                ) : (
                  <h3>{row.name}</h3>
                )}
                {row.id && (shelves.find((shelf) => shelf.id === row.id)?.bookIds.length ?? 0) > 1 && (
                  <button type="button" className="ghost small shelf-series" title="One Story Bible and timeline for these books" onClick={() => openSeries({ shelfId: row.id })}>
                    <BooksIcon size={15} /> Series
                  </button>
                )}
              </div>
            </div>
          )}
          <div className="book-grid">
            {slide.fill(row.books, (book) => book.id, spot?.kind === "book" && spot.shelfId === row.id ? spot.index : null, (book, index) => (
              <BookCard
                key={book.id}
                book={book}
                draggable={canDrag}
                away={slide.away(book.id)}
                onDragStart={(event) => {
                  event.dataTransfer.setData("text/plain", book.title);
                  slide.start(event, book.id, { kind: "book", shelfId: row.id, index });
                }}
                onDragEnd={slide.cancel}
              />
            ))}
            {creating === (row.id || "all") ? (
              <NewBookForm shelfId={row.id || undefined} onDone={() => onCreating(null)} />
            ) : (
              <button type="button" className="book-card new-book" data-slide="" onClick={() => onCreating(row.id || "all")}>
                <span className="new-book-icon">
                  <PlusIcon size={26} />
                </span>
                <strong>New book</strong>
              </button>
            )}
            {row.books.length === 0 && query && <p className="muted shelf-empty">No books match “{query}”.</p>}
          </div>
        </div>
      ))}
      {shelfMenu && (
        <FloatingMenu at={shelfMenu} box={shelfMenuRef}>
          <button
            type="button"
            role="menuitem"
            disabled={(rows.find((row) => row.id === shelfMenu.id)?.books.length ?? 0) < 2}
            onClick={() => {
              const row = rows.find((item) => item.id === shelfMenu.id);
              setShelfMenu(null);
              if (row && row.books.length >= 2) setOmnibus({ id: row.id, name: row.name, books: row.books });
            }}
          >
            Make an omnibus
          </button>
          <button
            type="button"
            role="menuitem"
            className="danger-text"
            onClick={() => {
              onShelves(shelves.filter((shelf) => shelf.id !== shelfMenu.id));
              setShelfMenu(null);
            }}
          >
            Remove shelf
          </button>
        </FloatingMenu>
      )}
      {omnibus && (
        <OmnibusDialog
          shelfName={omnibus.name}
          books={omnibus.books}
          onClose={() => setOmnibus(null)}
          onBundle={async (title, ordered) => {
            await studio.bundleShelf(title, ordered.map((book) => book.id), omnibus.id);
            setOmnibus(null);
          }}
        />
      )}
    </section>
  );
}

type HomeSpot = { kind: "shelf"; index: number } | { kind: "book"; shelfId: string; index: number };

function BookCard({
  book,
  draggable,
  away = "",
  onDragStart,
  onDragEnd,
}: {
  book: LibraryProject;
  draggable?: boolean;
  away?: string;
  onDragStart?: (event: DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
}) {
  const studio = useStudio();
  const { bookInfo } = useAppearance();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [backupsOpen, setBackupsOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(book.title);
  /** A click on the title that will open the book, unless a second click makes it a rename. */
  const opening = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(opening.current), []);
  const menuRef = useRef<HTMLDivElement>(null);
  useDismiss(!!menu, () => setMenu(null), menuRef);
  const store = useMemo(() => libraryStore(book), [book]);
  const finishRename = () => {
    setRenaming(false);
    if (draft.trim() && draft.trim() !== book.title) void studio.renameProject(draft, book.id);
  };
  const picture = coverUrl(book);
  const showShelfTitle = !picture || !book.hideShelfTitle;
  const showTitleOverlay = showShelfTitle || renaming;
  return (
    <div
      className={`book-card${showShelfTitle ? "" : " hide-shelf-title"}${away}`}
      data-slide=""
      draggable={draggable && !renaming}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onContextMenu={(event) => {
        event.preventDefault();
        setMenu({ x: event.clientX, y: event.clientY });
      }}
    >
      <button type="button" className="book-open" aria-label={`Open ${book.title}`} onClick={() => void studio.openLibraryProject(book.id)}>
        <Cover book={book} />
      </button>
      {showTitleOverlay && (renaming ? (
        <input
          className="book-title book-title-edit"
          aria-label="Book title"
          value={draft}
          autoFocus
          onChange={(event) => setDraft(event.target.value)}
          onBlur={finishRename}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") {
              setDraft(book.title);
              setRenaming(false);
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="book-title book-title-rename"
          title="Double-click to rename"
          onClick={(event) => {
            event.stopPropagation();
            // One click opens the book, as the cover does; it waits a moment in case this is a double-click.
            window.clearTimeout(opening.current);
            if (event.detail > 1) return;
            opening.current = window.setTimeout(() => void studio.openLibraryProject(book.id), DOUBLE_CLICK_MS);
          }}
          onDoubleClick={(event) => {
            event.stopPropagation();
            window.clearTimeout(opening.current);
            setDraft(book.title);
            setRenaming(true);
          }}
        >
          {book.title}
        </button>
      ))}
      {bookInfo ? <BookInfo book={book} /> : null}
      {menu && (
        <FloatingMenu at={menu} box={menuRef}>
          <button type="button" role="menuitem" onClick={() => void studio.openLibraryProject(book.id)}>
            Open
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(null);
              setCoverOpen(true);
            }}
          >
            <ImageIcon size={16} /> {book.cover ? "Change or crop the cover" : "Add a cover"}
          </button>
          {book.cover ? (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(null);
                  const next = !book.hideShelfTitle;
                  void setCoverHideShelfTitle(store, next).then(() => {
                    studio.refreshProjects();
                    studio.notify(next ? `Hid the shelf title for ${book.title}` : `Showing the shelf title for ${book.title}`);
                  });
                }}
              >
                {book.hideShelfTitle ? "Show title on shelf" : "Hide title on shelf"}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(null);
                  void removeCover(store).then(() => {
                    studio.refreshProjects();
                    studio.notify(`Removed the cover of ${book.title}`);
                  });
                }}
              >
                Remove the cover
              </button>
            </>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(null);
              setDraft(book.title);
              setRenaming(true);
            }}
          >
            Rename
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(null);
              void studio.exportProject(book);
            }}
          >
            Export project
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenu(null);
              setBackupsOpen(true);
            }}
          >
            Backups
          </button>
          <button type="button" role="menuitem" className="danger-text" onClick={() => { setMenu(null); setConfirming(true); }}>
            <TrashIcon size={16} /> Delete
          </button>
        </FloatingMenu>
      )}
      {confirming && <DeleteBookDialog id={book.id} title={book.title} onClose={() => setConfirming(false)} />}
      {backupsOpen && createPortal(<BackupsDialog id={book.id} title={book.title} onClose={() => setBackupsOpen(false)} />, document.body)}
      {coverOpen && (
        <CoverEditor title={book.title} store={store} onClose={() => setCoverOpen(false)} onSaved={studio.refreshProjects} />
      )}
    </div>
  );
}

function BookInfo({ book }: { book: LibraryProject }) {
  const details = [summary(book), book.updatedAt ? `Edited ${relativeTime(book.updatedAt)}` : ""].filter(Boolean).join(" · ");
  return (
    <span className="book-info">
      <button
        type="button"
        className="icon-button book-info-button"
        aria-label={`Details for ${book.title}`}
        onClick={(event) => event.stopPropagation()}
      >
        <InfoIcon size={15} />
      </button>
      <span className="book-info-tip" role="tooltip">{details}</span>
    </span>
  );
}

function Cover({ book, size = "small" }: { book: LibraryProject; size?: "small" | "large" }) {
  const color = COVERS[hash(book.title) % COVERS.length];
  const initials = book.title
    .split(/\s+/)
    .filter((word) => word && !/^(the|a|an|of)$/i.test(word))
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");
  const picture = coverUrl(book);
  return (
    <span className={picture ? `cover ${size} has-picture` : `cover ${size}`} style={{ background: color }} aria-hidden="true">
      {picture ? <img src={picture} alt="" loading="lazy" draggable={false} /> : <span className="cover-initials">{initials || "B"}</span>}
      <span className="cover-spine" />
    </span>
  );
}

function summary(book: LibraryProject): string {
  const parts: string[] = [];
  if (book.words !== undefined) parts.push(`${book.words.toLocaleString()} words`);
  if (book.chapters !== undefined) parts.push(`${book.chapters} chapter${book.chapters === 1 ? "" : "s"}`);
  return parts.join(" · ") || "Book";
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return "Writing late";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function relativeTime(time: number): string {
  const seconds = Math.round((Date.now() - time) / 1000);
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric", year: days > 300 ? "numeric" : undefined });
}

function hash(text: string): number {
  let value = 0;
  for (let index = 0; index < text.length; index += 1) value = (value * 31 + text.charCodeAt(index)) >>> 0;
  return value;
}
