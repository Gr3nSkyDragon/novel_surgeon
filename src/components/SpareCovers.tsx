import { useEffect, useState } from "react";
import { decodePicture, mimeFor } from "../state/coverPicture";
import { useStudio } from "../state/studio";
import { addSpareCover, deleteSpareCover, listSpareCovers, renameSpareCover, restoreFromBin, spareCoverTitle, spareCoverUrl, type SpareCover } from "../storage/library";
import { wearSpareCover } from "./CoverEditor";
import { Dialog } from "./Dialog";
import { BooksIcon, ChevronLeftIcon, ImageIcon, SearchIcon } from "./Icons";

const KINDS = ".jpg,.jpeg,.png,.webp,.gif";
const many = (count: number, one = "cover") => (count === 1 ? `1 ${one}` : `${count} ${one}s`);

/** Covers that wait for a book, in place of the projects. The files are kept as they came (see server/covers.ts). */
export function SpareCovers({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const [covers, setCovers] = useState<SpareCover[] | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<SpareCover | null>(null);
  const [progress, setProgress] = useState("");
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);

  const load = () =>
    listSpareCovers().then(setCovers, () => {
      setCovers((now) => now ?? []);
      setProblem("The covers could not be read.");
    });
  useEffect(() => void load(), []);

  const add = async (files: File[]) => {
    if (!files.length || progress) return;
    setProblem("");
    let [added, known] = [0, 0];
    const failed: string[] = [];
    for (const [at, file] of files.entries()) {
      setProgress(files.length === 1 ? "Adding…" : `Adding ${at + 1} of ${files.length}`);
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        // Better to hear now than years from now that a picture is damaged.
        URL.revokeObjectURL((await decodePicture(bytes, mimeFor(file.name), true)).url);
        if ((await addSpareCover(file.name, bytes)).known) known += 1;
        else added += 1;
      } catch {
        failed.push(file.name);
      }
    }
    setProgress("");
    if (failed.length) setProblem(`Couldn’t add ${failed.slice(0, 5).join(", ")}${failed.length > 5 ? ` and ${failed.length - 5} more` : ""}. Use JPEG, PNG, WebP or GIF.`);
    if (added || known) studio.notify([added && `Added ${many(added)}`, known && `${known} already here`].filter(Boolean).join(", "));
    await load();
  };

  const remove = async (cover: SpareCover) => {
    setOpen(null);
    try {
      const entry = await deleteSpareCover(cover.name);
      studio.notify(`Deleted ${spareCoverTitle(cover)}`, { action: { label: "Undo", run: () => void restoreFromBin([entry]).then(load) } });
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : "That cover could not be deleted.");
    }
    await load();
  };

  const needle = query.trim().toLowerCase();
  const shown = (covers ?? []).filter((cover) => !needle || `${cover.name} ${cover.book ?? ""}`.toLowerCase().includes(needle));
  const [spare, used] = [shown.filter((cover) => !cover.book), shown.filter((cover) => cover.book)];
  const picker = <input type="file" accept={KINDS} multiple disabled={!!progress} aria-label="Add covers" onChange={(event) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    void add(files);
  }} />;
  const grid = (list: SpareCover[]) => (
    <div className="spare-grid">
      {list.map((cover) => (
        <button key={cover.name} type="button" className="spare-cover" onClick={() => setOpen(cover)}>
          <img src={spareCoverUrl(cover)} alt="" loading="lazy" decoding="async" draggable={false} />
          <span>{spareCoverTitle(cover)}</span>
          {cover.book && <span className="muted">{cover.book}</span>}
        </button>
      ))}
    </div>
  );

  return (
    <div
      className="apothecary-page"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        void add([...event.dataTransfer.files]);
      }}
    >
      <header className="series-head">
        <button type="button" className="back-link" autoFocus onClick={onClose}>
          <ChevronLeftIcon size={16} /> <BooksIcon size={16} /> Library
        </button>
      </header>
      <main className={over ? "spare-page over" : "spare-page"}>
        <header>
          <h1>Spare Covers</h1>
          {covers && covers.length > 8 && (
            <label className="search">
              <SearchIcon />
              <input aria-label="Search covers" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
          )}
          {!!covers?.length && <label className="button-label primary file-button">{progress || "Add covers"}{picker}</label>}
        </header>
        {problem && <p className="cover-problem" role="alert">{problem}</p>}
        {covers?.length === 0 && (
          <label className="cover-drop">
            <ImageIcon size={34} />
            <strong>{progress || "Choose covers, or drop them here"}</strong>
            {picker}
          </label>
        )}
        {spare.length > 0 && grid(spare)}
        {used.length > 0 && (
          <>
            <h2>On a book</h2>
            {grid(used)}
          </>
        )}
        {needle && !shown.length && <p className="muted">No covers match “{query.trim()}”.</p>}
      </main>
      {open && <CoverLook key={open.name} cover={open} onClose={() => setOpen(null)} onChanged={load} onDelete={() => void remove(open)} />}
    </div>
  );
}

/** One cover, whole: to name it, delete it or start its book. */
function CoverLook({ cover, onClose, onChanged, onDelete }: { cover: SpareCover; onClose: () => void; onChanged: () => Promise<void>; onDelete: () => void }) {
  const studio = useStudio();
  const [name, setName] = useState(spareCoverTitle(cover));
  const [size, setSize] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const settle = async (): Promise<SpareCover> => {
    if (!name.trim() || name.trim() === spareCoverTitle(cover)) return cover;
    const next = { ...cover, name: await renameSpareCover(cover.name, name.trim()) };
    await onChanged();
    return next;
  };
  const fail = (reason: unknown) => {
    setBusy(false);
    setProblem(reason instanceof Error ? reason.message : "That didn’t work. Try again.");
  };
  const close = () => {
    if (!busy) settle().then(onClose, fail);
  };
  const start = async () => {
    setBusy(true);
    try {
      const named = await settle();
      await studio.newProject(spareCoverTitle(named), undefined, (store) => wearSpareCover(store, named).catch(() => studio.notify("The cover couldn’t be added to the book")));
      setBusy(false);
    } catch (reason) {
      fail(reason);
    }
  };
  return (
    <Dialog title={spareCoverTitle(cover)} className="spare-dialog" onClose={close}>
      <div className="spare-look">
        <img src={spareCoverUrl(cover)} alt="" onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => setSize(`${naturalWidth.toLocaleString()} × ${naturalHeight.toLocaleString()}`)} />
        <form
          onSubmit={(event) => {
            event.preventDefault();
            close();
          }}
        >
          <label>
            Name
            <input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
          </label>
          <span className="muted small">{cover.book ? `${size} · On “${cover.book}”` : size}</span>
          {problem && <p className="danger-text" role="alert">{problem}</p>}
          <div className="dialog-actions">
            <button type="button" className="ghost danger-text" disabled={busy} onClick={onDelete}>Delete</button>
            <button type="button" className="primary" disabled={busy} onClick={() => void start()}>Start a book</button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
