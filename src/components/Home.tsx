import { UpdateButton } from "./Updates";
import { useMemo, useRef, useState } from "react";
import { coverUrl, libraryStore, type LibraryProject } from "../storage/library";
import { DeletedButton } from "./DeletedBin";
import { CoverEditor, removeCover } from "./CoverEditor";
import { useDismiss } from "./useDismiss";
import { useStudio } from "../state/studio";
import { ArrowRightIcon, BulbIcon, ChartIcon, FolderIcon, ImageIcon, ListIcon, MoreIcon, PenIcon, PlusIcon, SearchIcon, SettingsIcon, SparkIcon, TrashIcon } from "./Icons";
import { SettingsDialog } from "./SettingsDialog";

const COVERS = ["#8a5a3c", "#3d6b7e", "#5b6e45", "#7a4a63", "#4b4f7c", "#86663a", "#3f6f62", "#7c4f3f"];

export function Home() {
  const studio = useStudio();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"recent" | "title">("recent");
  const [creating, setCreating] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);

  const books = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = studio.projects.filter((book) => !needle || book.title.toLowerCase().includes(needle));
    return [...list].sort((left, right) =>
      sort === "title" ? left.title.localeCompare(right.title) : (right.updatedAt ?? 0) - (left.updatedAt ?? 0),
    );
  }, [studio.projects, query, sort]);

  const recent = useMemo(
    () => [...studio.projects].sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0))[0],
    [studio.projects],
  );
  const hasBooks = studio.projects.length > 0;

  return (
    <div className="home">
      <header className="home-head">
        <span className="logo">
          <span className="logo-mark" aria-hidden="true">N</span>
          Novel Surgeon
        </span>
        <div className="home-actions">
          <UpdateButton className="ghost small" />
          <DeletedButton refreshKey={studio.projects} />
          <button type="button" className="ghost small" onClick={() => setAppearanceOpen(true)} title="Theme and accent color">
            <SettingsIcon size={16} /> Appearance
          </button>
        </div>
      </header>
      {appearanceOpen && <SettingsDialog onClose={() => setAppearanceOpen(false)} />}

      <main className="home-main">
        <section className="home-hero">
          <p className="eyebrow">{greeting()}</p>
          {hasBooks && recent ? (
            <>
              <h1>Pick up where you left off.</h1>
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
            </>
          ) : studio.projectsLoaded ? (
            <FirstBook />
          ) : (
            <h1 className="muted">Opening your shelf…</h1>
          )}
        </section>

        {studio.error && (
          <div className="banner" role="alert">
            <span>{studio.error}</span>
            <button type="button" className="ghost" onClick={studio.dismissError}>
              Dismiss
            </button>
          </div>
        )}

        {hasBooks && (
          <section className="shelf" aria-label="Your books">
            <div className="shelf-head">
              <h2>Your books</h2>
              <span className="muted">{studio.projects.length}</span>
              <div className="shelf-tools">
                {studio.projects.length > 4 && (
                  <label className="search">
                    <SearchIcon />
                    <input
                      aria-label="Search books"
                      placeholder="Search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                    />
                  </label>
                )}
                <div className="segmented" role="group" aria-label="Sort books">
                  <button type="button" className={sort === "recent" ? "on" : ""} onClick={() => setSort("recent")}>
                    Recent
                  </button>
                  <button type="button" className={sort === "title" ? "on" : ""} onClick={() => setSort("title")}>
                    A–Z
                  </button>
                </div>
              </div>
            </div>
            <div className="book-grid">
              {creating ? (
                <NewBookForm onDone={() => setCreating(false)} />
              ) : (
                <button type="button" className="book-card new-book" onClick={() => setCreating(true)}>
                  <span className="new-book-icon">
                    <PlusIcon size={26} />
                  </span>
                  <strong>New book</strong>
                  <span className="muted">Start with a title</span>
                </button>
              )}
              {books.map((book) => (
                <BookCard key={book.id} book={book} />
              ))}
              {books.length === 0 && <p className="muted shelf-empty">No books match “{query}”.</p>}
            </div>
          </section>
        )}

        <section className="home-more">
          <button type="button" className="link-button" onClick={() => void studio.openProject()}>
            <FolderIcon /> Open a book folder from somewhere else
          </button>
          <button type="button" className="link-button" onClick={studio.openSample}>
            <SparkIcon /> Explore a sample book
          </button>
        </section>
      </main>

      <footer className="home-foot muted">
        Books are plain Markdown files in {studio.projectsRoot || "your Novel Surgeon folder"}, so they are always yours.
      </footer>
    </div>
  );
}

function FirstBook() {
  const studio = useStudio();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="first-book">
      <h1>Every book starts with a title.</h1>
      <p className="lede">Name yours and start writing. You can change it any time.</p>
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
          placeholder="The title of your book"
          value={title}
          autoFocus
          onChange={(event) => setTitle(event.target.value)}
        />
        <button type="submit" className="primary" disabled={busy}>
          Start writing <ArrowRightIcon />
        </button>
      </form>
      <p className="muted">
        Just looking?{" "}
        <button type="button" className="inline-link" onClick={studio.openSample}>
          Open the sample book
        </button>{" "}
        to see how everything works.
      </p>
      <ol className="tour">
        <li>
          <PenIcon />
          <strong>Write</strong>
          <span>One calm page for every chapter.</span>
        </li>
        <li>
          <ListIcon />
          <strong>Outline</strong>
          <span>Drag chapters, add synopses and beats.</span>
        </li>
        <li>
          <BulbIcon />
          <strong>Idea board</strong>
          <span>Map characters, plots and pictures.</span>
        </li>
        <li>
          <ChartIcon />
          <strong>Insights</strong>
          <span>Spot crutch words and check your rhythm.</span>
        </li>
      </ol>
    </div>
  );
}

function NewBookForm({ onDone }: { onDone: () => void }) {
  const studio = useStudio();
  const [title, setTitle] = useState("");
  return (
    <form
      className="book-card new-book editing"
      onSubmit={(event) => {
        event.preventDefault();
        void studio.newProject(title || "Untitled");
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

function BookCard({ book }: { book: LibraryProject }) {
  const studio = useStudio();
  const [menu, setMenu] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useDismiss(menu, () => setMenu(false), menuRef);
  const store = useMemo(() => libraryStore(book), [book]);
  if (confirming) {
    return (
      <div className="book-card confirm" role="alertdialog" aria-label={`Delete ${book.title}?`}>
        <strong>Delete “{book.title}”?</strong>
        <span className="muted">It moves to Deleted (top right), where you can restore it until you erase it.</span>
        <div className="row">
          <button type="button" className="danger" onClick={() => void studio.deleteProject(book.id)}>
            Move to Deleted
          </button>
          <button type="button" className="ghost" autoFocus onClick={() => setConfirming(false)}>
            Keep it
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="book-card">
      <button type="button" className="book-open" onClick={() => void studio.openLibraryProject(book.id)}>
        <Cover book={book} />
        <strong className="book-title">{book.title}</strong>
        <span className="muted">{summary(book)}</span>
        {book.updatedAt ? <span className="muted small">Edited {relativeTime(book.updatedAt)}</span> : null}
      </button>
      <div className="book-menu" ref={menuRef}>
        <button type="button" className="icon-button" aria-label={`More for ${book.title}`} aria-expanded={menu} onClick={() => setMenu((open) => !open)}>
          <MoreIcon />
        </button>
        {menu && (
          <div className="popover-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => void studio.openLibraryProject(book.id)}>
              Open
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenu(false);
                setCoverOpen(true);
              }}
            >
              <ImageIcon size={16} /> {book.cover ? "Change or crop the cover…" : "Add a cover…"}
            </button>
            {book.cover ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  void removeCover(store).then(() => {
                    studio.refreshProjects();
                    studio.notify(`Removed the cover of ${book.title}`);
                  });
                }}
              >
                Remove the cover
              </button>
            ) : null}
            <button type="button" role="menuitem" className="danger-text" onClick={() => setConfirming(true)}>
              <TrashIcon size={16} /> Delete…
            </button>
          </div>
        )}
      </div>
      {coverOpen && (
        <CoverEditor title={book.title} store={store} onClose={() => setCoverOpen(false)} onSaved={studio.refreshProjects} />
      )}
    </div>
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
