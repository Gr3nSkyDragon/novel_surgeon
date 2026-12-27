import { useEffect, useRef, useState } from "react";
import { createId } from "../model/ids";
import { Crop } from "../scribe/Crop";
import { everyWay, linesOf, WAYS, type Lines, type Read } from "../scribe/lines";
import { cut, jpegOf, KEPT, openPhoto, rowsOf, snap, turn, type Found } from "../scribe/photo";
import { dropPage, getModel, keepPage, keepWords, listPages, lookAtReader, PAGES_CAME, photoOf, readPage, removeModel, sortPage, Stopped, stopReader, useReader, type ModelId, type Page } from "../scribe/reader";
import { turned, wholeOf } from "../scribe/shape";
import { proseOf } from "../scribe/prose";
import { putInStack, stacksOf, type Moved, type Stacked } from "../scribe/stacks";
import { applyFix, nameFixes, tidy } from "../scribe/tidy";
import { useStudio } from "../state/studio";
import { placeAt, useDragSlide } from "./dragSlide";
import { PlusIcon } from "./Icons";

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

type Spot = { stack: string; index: number };
const UNSORTED = "Unsorted";

/** Loose pages in their stacks, to sort, read, and use: a part of the Apprentice window. @param onOutline Opens pages as an outline. @param onLeave Closes the window. */
export function Scribe({ onOutline, onLeave }: { onOutline: (text: string) => void; onLeave: () => void }) {
  const studio = useStudio();
  const reader = useReader();
  const [pages, setPages] = useState<Page[] | null>(null);
  /** The page that is open. With none, all of them are on the desk. */
  const [chosen, setChosen] = useState("");
  /** Stacks made here that have nothing in them yet. */
  const [empty, setEmpty] = useState<string[]>([]);
  /** The one just made, ready to be named. */
  const [fresh, setFresh] = useState("");
  const [waiting, setWaiting] = useState<File[]>([]);
  const [cutting, setCutting] = useState<Cutting | null>(null);
  const [trouble, setTrouble] = useState("");
  const [busy, setBusy] = useState(false);
  /** Reading several, one after another. */
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null);
  const going = useRef(false);
  const fail = (reason: unknown) => setTrouble(why(reason));
  const look = async () => {
    const found = await listPages();
    setPages(found);
    setChosen((now) => (found.some((page) => page.id === now) ? now : ""));
  };
  const page = pages?.find((item) => item.id === chosen);
  const stacks = stacksOf(pages ?? [], empty);

  useEffect(() => {
    look().catch(fail);
    lookAtReader().catch(fail);
    const came = () => void look().catch(fail);
    window.addEventListener(PAGES_CAME, came);
    return () => {
      window.removeEventListener(PAGES_CAME, came);
      if (going.current) stopReader();
      going.current = false;
    };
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
      await keepPage(cutting!.id ?? createId("page"), await bytesOf(await cut(cutting!, KEPT)), undefined, studio.project?.title.trim());
      await look();
      next(waiting);
    });
  const withWords = (id: string, words: Read) => setPages((all) => all?.map((item) => (item.id === id ? { ...item, words } : item)) ?? null);

  const sort = (moved: Moved[]) => {
    if (!moved.length) return;
    setPages((all) => all?.map((item) => ({ ...item, ...moved.find(({ id }) => id === item.id) })) ?? null);
    run(async () => {
      try {
        for (const one of moved) await sortPage(one);
      } catch (reason) {
        await look();
        throw reason;
      }
    });
  };
  const rename = (from: string, to: string) => {
    const name = to.trim();
    if (!name || name === from) return;
    setEmpty((names) => [...new Set(names.map((item) => (item === from ? name : item)))]);
    let all: Stacked[] = pages ?? [];
    const moved = new Map<string, Moved>();
    // One at a time, so they follow what a stack of that name already holds.
    for (const { id } of stacks.find((stack) => stack.name === from)?.pages ?? []) {
      for (const one of putInStack(all, id, name)) moved.set(one.id, one);
      all = all.map((item) => ({ ...item, ...moved.get(item.id) }));
    }
    sort([...moved.values()]);
  };
  const addStack = () => {
    let name = "New stack";
    for (let count = 2; stacks.some((stack) => stack.name === name); count++) name = `New stack ${count}`;
    setEmpty((names) => [...names, name]);
    setFresh(name);
  };

  const readAll = async (some: Page[]) => {
    const { model } = savedTaste();
    const ready = reader.models.filter((item) => item.ready);
    const by = ready.find((item) => item.id === model) ?? ready[0];
    // The page itself offers the download.
    if (!by) return setChosen(some[0].id);
    going.current = true;
    setTrouble("");
    let blank = 0;
    try {
      for (const [done, item] of some.entries()) {
        if (!going.current) break;
        setBatch({ done, total: some.length });
        const jpeg = await (await fetch(photoOf(item))).blob();
        const text = tidy(await readPage(by.id, jpeg));
        if (!text) {
          blank += 1;
          continue;
        }
        const words = everyWay(text, await rowsOf(jpeg).catch(() => []));
        await keepWords(item.id, words);
        withWords(item.id, words);
      }
      if (blank) setTrouble(`No words found on ${blank === 1 ? "one page" : `${blank} pages`}.`);
    } catch (reason) {
      fail(reason);
    } finally {
      going.current = false;
      setBatch(null);
    }
  };

  const grid = useRef<HTMLDivElement>(null);
  const slide = useDragSlide<Spot>(grid, (id, spot) => sort(putInStack(pages ?? [], id, spot.stack, spot.index)));

  const makePage = (text: string, way: Lines, stack: string) => {
    // Photos start in a stack named for their book, which says nothing about the page.
    const id = studio.createLoosePage(proseOf(text, way), stack === studio.project?.title.trim() ? "" : stack);
    if (!id) return;
    const open = () => {
      onLeave();
      studio.setView("manuscript");
      studio.selectChapter(id, { scroll: true });
    };
    studio.notify("Added to the book's Loose Pages", { action: { label: "Open", run: open } });
  };

  const reading = batch && (
    <span className="scribe-batch" role="status">
      Reading {batch.done + 1} of {batch.total}…
      <button type="button" className="small" onClick={() => ((going.current = false), stopReader())}>Stop</button>
    </span>
  );
  const thumb = (item: Page) => (
    <>
      <img src={photoOf(item)} alt="" draggable={false} />
      {item.words && <small>Read</small>}
    </>
  );
  const labelOf = (item: Page) => `Page from ${new Date(item.at).toLocaleString()}${item.words ? ", read" : ""}`;

  return (
    <>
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
      ) : page ? (
        <>
          <div className="scribe-tools scribe-head">
            <button type="button" className="ghost small" onClick={() => (setTrouble(""), setChosen(""))}>← Loose Pages</button>
            {reading}
          </div>
          <div className="scribe-desk">
            <nav className="scribe-pages" aria-label="Pages">
              {stacks.find((stack) => stack.name === (page.stack ?? ""))?.pages.map((item) => (
                <button key={item.id} type="button" aria-label={labelOf(item)} aria-current={item.id === chosen || undefined} onClick={() => (setTrouble(""), setChosen(item.id))}>{thumb(item)}</button>
              ))}
            </nav>
            <div className="scribe-photo">
              <div className="scribe-tools">
                <select aria-label="Stack" value={page.stack ?? ""} disabled={busy} onChange={(event) => sort(putInStack(pages ?? [], page.id, event.target.value))}>
                  {[...new Set(["", ...stacks.map((stack) => stack.name), ...(studio.project?.title.trim() ? [studio.project.title.trim()] : [])])].map((name) => <option key={name} value={name}>{name || UNSORTED}</option>)}
                </select>
                <button type="button" className="ghost small" disabled={busy} onClick={() => run(async () => (await keepPage(page.id, await bytesOf(await jpegOf(turn(await photoAgain(page))))), look()))}>Rotate</button>
                <button type="button" className="ghost small" disabled={busy} onClick={() => run(async () => { const photo = await photoAgain(page); setCutting({ photo, corners: wholeOf(photo.width, photo.height), id: page.id }); })}>Crop</button>
                <DeletePage key={page.id} disabled={busy} onDelete={() => run(async () => (await dropPage(page.id), look()))} />
              </div>
              <Photo key={page.id} address={photoOf(page)} />
            </div>
            <Words key={`words ${page.id}`} page={page} onOutline={onOutline} onPage={(text, way) => makePage(text, way, page.stack ?? "")} still={busy || !!batch} onTrouble={setTrouble} onWords={(words) => withWords(page.id, words)} />
          </div>
        </>
      ) : (
        <>
          <div className="scribe-tools scribe-head">
            <h3>Loose Pages</h3>
            {reading}
            <button type="button" className="ghost small" onClick={addStack}>Add stack</button>
            <label className="scribe-add">
              <PlusIcon size={16} /> Add photos
              <input type="file" accept="image/*" multiple aria-label="Add photos" onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = "";
                setTrouble("");
                next(files);
              }} />
            </label>
          </div>
          <div ref={grid} className="scribe-stacks" {...slide.area}>
            {pages && !stacks.length && <p className="muted scribe-empty">Add photos, or send Loose Pages from Apprentice.</p>}
            {stacks.map(({ name, pages: some }) => {
              const unread = some.filter((item) => !item.words);
              const read = some.filter((item) => item.words);
              const wordsOf = (way: Lines) => read.map((item) => item.words![way].trim()).filter(Boolean).join("\n\n");
              return (
                <section
                  key={name}
                  aria-label={name || UNSORTED}
                  onDragOver={(event) => slide.drag && slide.over(event, { stack: name, index: placeAt(event.currentTarget, ".scribe-page-card:not(.drag-away)", event, "grid") })}
                >
                  <div className="scribe-tools">
                    {name ? <StackName name={name} fresh={name === fresh} onName={(to) => (setFresh(""), rename(name, to))} /> : <h4>{UNSORTED}</h4>}
                    <span className="muted small">{some.length}</span>
                    {unread.length > 0 && reader.able && !batch && <button type="button" className="ghost small" onClick={() => void readAll(unread)}>{read.length ? `Read ${unread.length} more` : "Read all"}</button>}
                    {read.length > 0 && studio.project && (
                      <>
                        <button type="button" className="ghost small" onClick={() => toScratchpad(studio, wordsOf(savedTaste().lines))}>Add to scratchpad</button>
                        <button type="button" className="ghost small" onClick={() => makePage(wordsOf(savedTaste().lines), savedTaste().lines, name)}>Make page</button>
                        <button type="button" className="ghost small" onClick={() => onOutline(wordsOf("outline"))}>Make outline</button>
                      </>
                    )}
                    {!some.length && <button type="button" className="ghost small" onClick={() => setEmpty((names) => names.filter((item) => item !== name))}>Remove</button>}
                  </div>
                  <div className="scribe-stack">
                    {slide.fill(some, (item) => item.id, slide.drag?.spot.stack === name ? slide.drag.spot.index : null, (item, index) => (
                      <button
                        key={item.id}
                        type="button"
                        data-slide=""
                        draggable
                        className={`scribe-page-card${slide.away(item.id)}`}
                        aria-label={labelOf(item)}
                        onDragStart={(event) => slide.start(event, item.id, { stack: name, index })}
                        onDragEnd={slide.cancel}
                        onClick={() => (setTrouble(""), setChosen(item.id))}
                      >
                        {thumb(item)}
                      </button>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
      {trouble && <p className="danger-text small" role="alert">{trouble}</p>}
    </>
  );
}

function toScratchpad(studio: ReturnType<typeof useStudio>, text: string) {
  studio.changeProject((project) => ({ ...project, pad: [project.pad?.trimEnd(), text].filter(Boolean).join("\n\n") }), { label: "adding handwritten pages" });
  studio.notify("Added to the scratchpad");
}

/** Takes the new name when the writer is done with it. */
function StackName({ name, fresh, onName }: { name: string; fresh: boolean; onName: (name: string) => void }) {
  const [draft, setDraft] = useState(name);
  return (
    <input
      className="shelf-name"
      aria-label="Stack name"
      autoFocus={fresh}
      onFocus={(event) => fresh && event.currentTarget.select()}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => (draft.trim() ? onName(draft) : setDraft(name))}
      onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
    />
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

function Words({ page, still, onWords, onTrouble, onOutline, onPage }: { page: Page; onPage: (text: string, way: Lines) => void; onOutline: (text: string) => void; still: boolean; onWords: (words: Read) => void; onTrouble: (said: string) => void }) {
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
        <button type="button" disabled={!text || !studio.project} title={studio.project ? undefined : "Open a book first"} onClick={() => toScratchpad(studio, text)}>Add to scratchpad</button>
        <button type="button" className={lines === "outline" ? "" : "primary"} disabled={!text || !studio.project} title={studio.project ? undefined : "Open a book first"} onClick={() => onPage(text, lines)}>Make page</button>
        {lines === "outline" && <button type="button" className="primary" disabled={!text || !studio.project} title={studio.project ? undefined : "Open a book first"} onClick={() => (save(), onOutline(text))}>Make outline</button>}
      </div>
    </div>
  );
}
