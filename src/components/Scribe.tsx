import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createId } from "../model/ids";
import { Crop } from "../scribe/Crop";
import { everyWay, linesOf, WAYS, type Lines, type Read } from "../scribe/lines";
import { cut, jpegOf, KEPT, openPhoto, rowsOf, snap, turn, type Found } from "../scribe/photo";
import { dropPage, getModel, keepPage, keepWords, listPages, lookAtReader, PAGES_CAME, photoOf, readPage, removeModel, Stopped, stopReader, useReader, type ModelId, type Page } from "../scribe/reader";
import { turned, wholeOf } from "../scribe/shape";
import { applyFix, nameFixes, tidy } from "../scribe/tidy";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { OutlineDialog } from "./OutlineDialog";
import { PlusIcon } from "./Icons";

let open = false;
const listeners = new Set<() => void>();
/** An outline from a page, on its way into the book. */
let outline = "";
const layOut = (text: string) => {
  outline = text;
  show(false);
};
const show = (next: boolean) => {
  open = next;
  listeners.forEach((listener) => listener());
};
/** Tools > Scribe, and the phone's window once pages have come in: handwritten pages, turned into words. */
export const openScribe = () => show(true);

export function Scribe() {
  const shown = useSyncExternalStore((listener) => (listeners.add(listener), () => void listeners.delete(listener)), () => outline || open);
  if (outline) return <OutlineDialog text={outline} onClose={() => layOut("")} />;
  return shown ? <Desk onClose={() => show(false)} /> : null;
}

const KEY = "novel-surgeon.scribe";
type Taste = { lines: Lines; model: ModelId };
function savedTaste(): Taste {
  try {
    const { lines, model } = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Taste>;
    return { lines: linesOf(lines), model: model === "careful" ? "careful" : "quick" };
  } catch {
    return { lines: "joined", model: "quick" };
  }
}

const why = (reason: unknown) => (reason instanceof Stopped ? "" : reason instanceof Error ? reason.message : "Something went wrong. Try again.");
const gigabytes = (bytes: number) => `${(bytes / 1e9).toFixed(1)} GB`;
/** A photo being cut out: a new one, or a kept page again. */
type Cutting = Found & { photo: HTMLCanvasElement; id?: string };

function Desk({ onClose }: { onClose: () => void }) {
  const [pages, setPages] = useState<Page[] | null>(null);
  const [chosen, setChosen] = useState("");
  const [waiting, setWaiting] = useState<File[]>([]);
  const [cutting, setCutting] = useState<Cutting | null>(null);
  const [trouble, setTrouble] = useState("");
  const [busy, setBusy] = useState(false);
  const fail = (reason: unknown) => setTrouble(why(reason));
  const look = async (then?: string) => {
    const found = await listPages();
    setPages(found);
    setChosen((now) => (then && found.some((page) => page.id === then) ? then : found.some((page) => page.id === now) ? now : (found.at(-1)?.id ?? "")));
  };
  const page = pages?.find((item) => item.id === chosen);

  useEffect(() => {
    look().catch(fail);
    lookAtReader().catch(fail);
    const came = () => void look().catch(fail);
    window.addEventListener(PAGES_CAME, came);
    return () => window.removeEventListener(PAGES_CAME, came);
  }, []);

  /** Chosen photos are cut out one after another. */
  const next = (files: File[]) => {
    setWaiting(files.slice(1));
    setCutting(null);
    if (files[0]) openPhoto(files[0]).then((photo) => setCutting({ photo, ...snap(photo) }), (reason) => (fail(reason), next(files.slice(1))));
  };
  const run = (act: () => Promise<unknown>) => {
    setBusy(true);
    setTrouble("");
    act().catch(fail).finally(() => setBusy(false));
  };
  const bytesOf = async (jpeg: Blob) => new Uint8Array(await jpeg.arrayBuffer());
  const photoAgain = async (from: Page) => openPhoto(await (await fetch(photoOf(from))).blob());
  const keepCut = () =>
    run(async () => {
      const id = cutting!.id ?? createId("page");
      await keepPage(id, await bytesOf(await cut(cutting!, KEPT)));
      await look(id);
      next(waiting);
    });

  return (
    <Dialog title="Scribe" className="scribe" onClose={onClose}>
      {cutting ? (
        <>
          <Crop photo={cutting.photo} corners={cutting.corners} still={busy} onMove={(corners) => setCutting({ ...cutting, corners })} />
          <div className="dialog-actions">
            <span className="muted small">{waiting.length > 0 && `${waiting.length} more`}</span>
            <button type="button" disabled={busy} onClick={() => next(waiting)}>{waiting.length ? "Skip" : "Cancel"}</button>
            <button type="button" disabled={busy} onClick={() => setCutting({ ...cutting, photo: turn(cutting.photo), corners: turned(cutting.corners, cutting.photo.height) })}>Rotate</button>
            <button type="button" className="primary" disabled={busy} onClick={keepCut}>{cutting.id ? "Crop" : "Add page"}</button>
          </div>
        </>
      ) : (
        <div className="scribe-desk">
          <nav className="scribe-pages" aria-label="Pages">
            <label className="scribe-add">
              <PlusIcon size={16} /> Add photos
              <input type="file" accept="image/*" multiple aria-label="Add photos" onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = "";
                setTrouble("");
                next(files);
              }} />
            </label>
            {pages?.map((item) => (
              <button key={item.id} type="button" aria-label={`Page from ${new Date(item.at).toLocaleString()}${item.words ? ", read" : ""}`} aria-current={item.id === chosen || undefined} onClick={() => (setTrouble(""), setChosen(item.id))}>
                <img src={photoOf(item)} alt="" />
                {item.words && <small>Read</small>}
              </button>
            ))}
          </nav>
          {page ? (
            <>
              <div className="scribe-photo">
                <div className="scribe-tools">
                  <button type="button" className="ghost small" disabled={busy} onClick={() => run(async () => (await keepPage(page.id, await bytesOf(await jpegOf(turn(await photoAgain(page))))), look()))}>Rotate</button>
                  <button type="button" className="ghost small" disabled={busy} onClick={() => run(async () => { const photo = await photoAgain(page); setCutting({ photo, corners: wholeOf(photo.width, photo.height), id: page.id }); })}>Crop</button>
                  <DeletePage key={page.id} disabled={busy} onDelete={() => run(async () => (await dropPage(page.id), look()))} />
                </div>
                <Photo key={page.id} address={photoOf(page)} />
              </div>
              <Words key={`words ${page.id}`} page={page} still={busy} onTrouble={setTrouble} onWords={(words) => setPages((all) => all?.map((item) => (item.id === page.id ? { ...item, words } : item)) ?? null)} />
            </>
          ) : (
            pages && <p className="muted scribe-empty">Add photos, or send them from Apprentice.</p>
          )}
        </div>
      )}
      {trouble && <p className="danger-text small" role="alert">{trouble}</p>}
    </Dialog>
  );
}

function Photo({ address }: { address: string }) {
  const [near, setNear] = useState(false);
  return (
    <div className={near ? "scribe-page near" : "scribe-page"}>
      <button type="button" aria-label={near ? "See the whole width" : "See it larger"} onClick={() => setNear(!near)}>
        <img src={address} alt="The page" />
      </button>
    </div>
  );
}

/** Nothing brings a page back, so it takes a second click. */
function DeletePage({ disabled, onDelete }: { disabled: boolean; onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  return <button type="button" className={sure ? "ghost small danger-text" : "ghost small"} disabled={disabled} onBlur={() => setSure(false)} onClick={() => (sure ? onDelete() : setSure(true))}>{sure ? "Click to delete" : "Delete"}</button>;
}

const MODELS: Record<ModelId, { name: string; about: string }> = {
  quick: { name: "Quick", about: "Same as the phone" },
  careful: { name: "Careful", about: "Slower, more accurate" },
};

function Words({ page, still, onWords, onTrouble }: { page: Page; still: boolean; onWords: (words: Read) => void; onTrouble: (said: string) => void }) {
  const studio = useStudio();
  const reader = useReader();
  const [taste, setTaste] = useState(savedTaste);
  const [again, setAgain] = useState(false);
  const [since, setSince] = useState(0);
  const [now, setNow] = useState(0);
  const { words } = page;
  const { lines } = taste;
  const choose = (patch: Partial<Taste>) => {
    const next = { ...taste, ...patch };
    setTaste(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Only means it is not remembered.
    }
  };

  // Typing is saved after a pause, and at once when the page is left.
  const unsaved = useRef<Read | null>(null);
  const timer = useRef(0);
  const save = () => {
    clearTimeout(timer.current);
    const next = unsaved.current;
    unsaved.current = null;
    if (next) keepWords(page.id, next).catch((reason) => onTrouble(why(reason)));
  };
  const change = (next: Read) => {
    onWords(next);
    unsaved.current = next;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(save, 600);
  };
  const here = useRef(true);
  const reading = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      save();
      if (reading.current) stopReader();
    };
  }, []);
  useEffect(() => {
    if (!since) return;
    const tick = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, [since]);

  const read = async () => {
    onTrouble("");
    setSince(Date.now());
    setNow(Date.now());
    reading.current = true;
    try {
      const jpeg = await (await fetch(photoOf(page))).blob();
      const text = tidy(await readPage(taste.model, jpeg));
      if (!text) throw new Error("No words found on that page.");
      if (!here.current) return;
      change(everyWay(text, await rowsOf(jpeg).catch(() => [])));
      setAgain(false);
    } catch (reason) {
      if (here.current) onTrouble(why(reason));
    } finally {
      reading.current = false;
      if (here.current) setSince(0);
    }
  };

  if (since) {
    return (
      <div className="scribe-words">
        <p role="status">Reading… {Math.max(0, Math.round((now - since) / 1000))} s</p>
        <button type="button" onClick={stopReader}>Stop</button>
      </div>
    );
  }
  if (!words || again) {
    const model = reader.models.find((item) => item.id === taste.model) ?? reader.models[0];
    const { getting } = reader;
    if (reader.able === false) return <div className="scribe-words"><p className="muted">{"novelSurgeonDesk" in window ? "This computer can't read pages." : "Reading needs the installed app."}</p></div>;
    if (!model) return <div className="scribe-words" />;
    return (
      <div className="scribe-words">
        {reader.models.length > 1 && (
          <div className="scribe-models" role="radiogroup" aria-label="Reader">
            {reader.models.map((item) => (
              <button key={item.id} type="button" role="radio" aria-checked={item.id === model.id} disabled={!!getting} onClick={() => choose({ model: item.id })}>
                <strong>{MODELS[item.id].name}</strong>
                <span className="muted small">{MODELS[item.id].about}</span>
              </button>
            ))}
          </div>
        )}
        {!model.ready && reader.memory < model.memory && <p className="muted small">May be slow on this computer.</p>}
        {getting ? (
          <>
            <progress aria-label="Download" max={getting.total} value={getting.checking ? undefined : getting.done} />
            <p className="muted small" role="status">{getting.checking ? "Checking the download…" : `${gigabytes(getting.done)} of ${gigabytes(getting.total)}`}</p>
          </>
        ) : null}
        <div className="dialog-actions">
          {again && !getting && <button type="button" onClick={() => setAgain(false)}>Cancel</button>}
          {model.ready && !getting && <button type="button" onClick={() => void removeModel(model.id).catch((reason) => onTrouble(why(reason)))}>Delete reader</button>}
          {getting ? (
            <button type="button" onClick={stopReader}>Stop</button>
          ) : model.ready ? (
            <button type="button" className="primary" disabled={still} onClick={() => void read()}>Read this page</button>
          ) : (
            <button type="button" className="primary" onClick={() => void getModel(model.id)}>Download page reader, {gigabytes(model.size)}</button>
          )}
        </div>
        {reader.trouble && <p className="danger-text small" role="alert">{reader.trouble}</p>}
      </div>
    );
  }
  const names = (studio.project?.bible?.entries ?? []).flatMap((entry) => [entry.name, ...(entry.aliases ?? [])]);
  const fixes = nameFixes(words[lines], names);
  const text = words[lines].trim();
  return (
    <div className="scribe-words">
      <div className="scribe-tools">
        <div className="segmented" role="group" aria-label="Lines">
          {WAYS.map(([way, name]) => <button key={way} type="button" aria-pressed={lines === way} className={lines === way ? "on" : ""} onClick={() => choose({ lines: way })}>{name}</button>)}
        </div>
        <button type="button" className="ghost small" onClick={() => setAgain(true)}>Read again</button>
      </div>
      {fixes.length > 0 && (
        <div className="scribe-fixes" role="group" aria-label="Names from your book">
          {fixes.map((fix) => <button key={fix.from} type="button" className="small" onClick={() => change({ written: applyFix(words.written, fix), joined: applyFix(words.joined, fix), outline: applyFix(words.outline, fix) })}>{fix.from} → {fix.to}</button>)}
        </div>
      )}
      <textarea className="writing-surface" aria-label="Words" value={words[lines]} onChange={(event) => change({ ...words, [lines]: event.target.value })} />
      <div className="dialog-actions">
        <button type="button" disabled={!text} onClick={() => void navigator.clipboard.writeText(text).then(() => studio.notify("Copied"))}>Copy</button>
        <button type="button" className={lines === "outline" ? "" : "primary"} disabled={!text || !studio.project} title={studio.project ? undefined : "Open a book first"} onClick={() => {
          studio.changeProject((project) => ({ ...project, pad: [project.pad?.trimEnd(), text].filter(Boolean).join("\n\n") }), { label: "adding a handwritten page" });
          studio.notify("Added to the scratchpad");
        }}>Add to scratchpad</button>
        {lines === "outline" && <button type="button" className="primary" disabled={!text || !studio.project} title={studio.project ? undefined : "Open a book first"} onClick={() => (save(), layOut(text))}>Build chapters</button>}
      </div>
    </div>
  );
}
