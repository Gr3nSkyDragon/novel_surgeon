import { t, tn, tx } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { createId } from "../model/ids";
import { Crop } from "../scribe/Crop";
import { everyWay, linesOf, WAYS, type Lines, type Read } from "../scribe/lines";
import { cut, jpegOf, KEPT, openPhoto, rowsOf, snap, turn, type Found } from "../scribe/photo";
import { dropPage, getModel, keepPage, keepWords, listPages, lookAtReader, PAGES_CAME, photoOf, readPage, removeModel, restReader, sortPage, Stopped, stopReader, useReader, type ModelId, type Page } from "../scribe/reader";
import { turned, wholeOf } from "../scribe/shape";
import { isPdf, pagesOfPdf } from "../scribe/pdf";
import { proseOf } from "../scribe/prose";
import { putInStack, stackName, stacksOf, type Moved, type Stacked } from "../scribe/stacks";
import { applyFix, nameFixes, tidy } from "../scribe/tidy";
import { titleFrom, type KeepKind } from "../model/keepAs";
import { useStudio } from "../state/studio";
import { placeAt, useDragSlide } from "./dragSlide";
import { FloatingMenu } from "./FloatingMenu";
import { PlusIcon } from "./Icons";
import { OutlineAsPick } from "./OutlineAsPick";
import { useDismiss } from "./useDismiss";

const KEY = "novel-surgeon.scribe";
type Taste = { lines: Lines; model: ModelId };
function savedTaste(): Taste {
  try {
    const { lines, model } = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Taste>;
    return { lines: linesOf(lines), model: model && model in MODELS ? model : "quick" };
  } catch {
    return { lines: "joined", model: "quick" };
  }
}

const why = (reason: unknown) => (reason instanceof Stopped ? "" : reason instanceof Error ? reason.message : t("Something went wrong. Try again."));
const gigabytes = (bytes: number) => `${(bytes / 1e9).toFixed(1)} GB`;
/** A photo being cut out: a new one, or a kept page again. */
type Cutting = Found & { photo: HTMLCanvasElement; id?: string };

type Spot = { stack: string; index: number };
const UNSORTED = t("Unsorted");

/** What to do with each missive of a stack once it is read, or with the whole stack as one. */
type Want = "ask" | KeepKind | "read" | "onePage" | "oneOutline" | "pad";
const EACH: [Want, string][] = [["ask", t("Ask After Each")], ["loose", t("Loose Pages")], ["chapter", t("Chapters")], ["outline", t("Outlines")]];
const TOGETHER: [Want, string][] = [["pad", t("Scratchpad")], ["onePage", t("One Loose Page")], ["oneOutline", t("One Outline")]];
const COUNTED: Record<KeepKind, [string, string]> = { loose: [t("loose page"), t("loose pages")], chapter: ["chapter", "chapters"], outline: ["outline", "outlines"] };
/** The writer's answer about one missive. Its words come as they are shown. */
type Answer = "stop" | "skip" | { kind: KeepKind; text: string; way: Lines };
/** An outline has no use for run-on lines, and prose none for bullets. */
const proseWay = (way: Lines): Lines => (way === "outline" ? "joined" : way);

/** Missives, the photos of handwritten pages, in their stacks, to sort, read, and use. @param onOutline Opens pages as an outline. @param onLeave Closes the window. */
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
  /** Reading several, or taking them out of a PDF, one after another. */
  const [batch, setBatch] = useState<{ done: number; total: number; adding?: boolean } | null>(null);
  const going = useRef(false);
  /** The missive just read, waiting to hear what it should be saved as. */
  const [asked, setAsked] = useState<{ id: string; done: number; total: number } | null>(null);
  const answer = useRef<(said: Answer) => void>(() => {});
  const [want, setWant] = useState<Want>("ask");
  /** The stack that photos chosen together go in. */
  const session = useRef("");
  /** The last stack made here, which is where new missives are meant to go. */
  const made = useRef("");
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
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
      answer.current("stop");
      restReader();
    };
  }, []);

  /** Chosen photos are cut out one after another. */
  const next = (files: File[]) => {
    setWaiting(files.slice(1));
    setCutting(null);
    if (files[0]) openPhoto(files[0]).then((photo) => setCutting({ photo, ...snap(photo) }), (reason) => (fail(reason), next(files.slice(1))));
  };
  /** Scans are flat already, so their pages go straight in a stack: the one just made, or one named after the file. */
  const addScans = async (files: File[], into: string) => {
    going.current = true;
    const at = Date.now();
    let count = 0;
    const troubles: string[] = [];
    for (const file of files) {
      const stack = into || file.name.replace(/\.pdf$/i, "").trim().slice(0, 60);
      try {
        await pagesOfPdf(file, async (jpeg, done, total) => {
          if (!going.current) return false;
          setBatch({ done: done - 1, total, adding: true });
          await keepPage(createId("page"), await bytesOf(jpeg), at + count++, stack);
          return going.current;
        });
      } catch (reason) {
        troubles.push(files.length > 1 ? `${file.name}: ${why(reason)}` : why(reason));
      }
      if (!going.current) break;
    }
    going.current = false;
    setBatch(null);
    setTrouble(troubles.join(" "));
    await look().catch(fail);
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
      await keepPage(cutting!.id ?? createId("page"), await bytesOf(await cut(cutting!, KEPT)), undefined, session.current);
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
    if (made.current === from) made.current = name;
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
    let name = t("New stack");
    for (let count = 2; stacks.some((stack) => stack.name === name); count++) name = t("New stack {count}", { count });
    setEmpty((names) => [...names, name]);
    setFresh(name);
    made.current = name;
  };
  const removeStack = (name: string, some: Page[]) => {
    if (made.current === name) made.current = "";
    setEmpty((names) => names.filter((item) => item !== name));
    if (some.length)
      run(async () => {
        try {
          for (const { id } of some) await dropPage(id);
        } finally {
          await look();
        }
      });
  };
  const remove = (id: string) => run(async () => (await dropPage(id), look()));
  const menuFor = (id: string) => (event: React.MouseEvent) => {
    event.preventDefault();
    if (!busy && !batch && !asked) setMenu({ x: event.clientX, y: event.clientY, id });
  };

  const openPage = (id: string) => () => {
    onLeave();
    studio.selectChapter(id, { scroll: true });
  };
  /** Saves words in the book. Says whether there was anything to save. */
  const saveAs = (kind: KeepKind, text: string, way: Lines, title = ""): { done: boolean; open?: () => void } => {
    if (kind === "outline") return { done: studio.appendOutline(text) };
    const prose = proseOf(text, way);
    const id = kind === "chapter" ? studio.appendChapter(prose) : studio.createLoosePage(prose, title || titleFrom(text));
    return { done: !!id, open: id ? openPage(id) : undefined };
  };
  const saveOne = (kind: KeepKind, text: string, way: Lines, title?: string) => {
    if (kind === "outline") return onOutline(text);
    const { open } = saveAs(kind, text, way, title);
    if (open) studio.notify(kind === "chapter" ? t("Saved as the last chapter") : t("Saved in Loose Pages"), { action: { label: t("Open"), run: open } });
  };

  /** Goes through a stack one missive at a time: reads it if it hasn't been, then saves it or asks. */
  const goThrough = async (some: Page[], want: Want) => {
    const { model, lines } = savedTaste();
    const ready = reader.models.filter((item) => item.ready);
    const by = ready.find((item) => item.id === model) ?? ready[0];
    const unread = some.find((item) => !item.words);
    // The page itself offers the download.
    if (!by && unread) return setChosen(unread.id);
    going.current = true;
    setTrouble("");
    let blank = 0;
    const saved: Record<KeepKind, number> = { loose: 0, chapter: 0, outline: 0 };
    let last: (() => void) | undefined;
    try {
      for (const [done, item] of some.entries()) {
        if (!going.current) break;
        let { words } = item;
        if (!words) {
          setBatch({ done, total: some.length });
          const jpeg = await (await fetch(photoOf(item))).blob();
          const text = tidy(await readPage(by!.id, jpeg));
          if (!text) {
            blank += 1;
            continue;
          }
          words = everyWay(text, await rowsOf(jpeg).catch(() => []));
          await keepWords(item.id, words);
          withWords(item.id, words);
        }
        if (!going.current) break;
        let one: Answer = "skip";
        if (want === "ask") {
          setBatch(null);
          setCutting(null);
          setChosen(item.id);
          setAsked({ id: item.id, done, total: some.length });
          one = await new Promise<Answer>((resolve) => (answer.current = resolve));
          setAsked(null);
          setChosen("");
        } else if (want === "outline") one = { kind: want, text: words.outline, way: "outline" };
        else if (want === "loose" || want === "chapter") one = { kind: want, text: words[proseWay(lines)], way: proseWay(lines) };
        if (one === "stop") break;
        if (one === "skip" || !one.text.trim()) continue;
        const { done: kept, open } = saveAs(one.kind, one.text, one.way);
        if (kept) saved[one.kind] += 1;
        last = open ?? last;
      }
      if (blank) setTrouble(t("No words found in {x}.", { x: tn(blank, "one missive", "{blank} missives", { blank }) }));
    } catch (reason) {
      fail(reason);
    } finally {
      going.current = false;
      setBatch(null);
      const list = (Object.keys(saved) as KeepKind[]).filter((kind) => saved[kind]).map((kind) => `${saved[kind]} ${COUNTED[kind][saved[kind] === 1 ? 0 : 1]}`);
      if (list.length) studio.notify(t("Saved {list}", { list: list.join(", ") }), last && { action: { label: t("Open"), run: last } });
    }
  };

  const grid = useRef<HTMLDivElement>(null);
  const slide = useDragSlide<Spot>(grid, (id, spot) => sort(putInStack(pages ?? [], id, spot.stack, spot.index)));

  const reading = batch && (
    <span className="scribe-batch" role="status">
      {batch.adding ? tx("Adding {done} of {total}…", { done: batch.done + 1, total: batch.total }) : tx("Reading {done} of {total}…", { done: batch.done + 1, total: batch.total })}
      <button type="button" className="small" onClick={() => ((going.current = false), stopReader())}>{t("Stop")}</button>
    </span>
  );
  const thumb = (item: Page) => (
    <>
      <img src={photoOf(item)} alt="" draggable={false} />
      {item.words && <small>{t("Read")}</small>}
    </>
  );
  const labelOf = (item: Page) => (item.words ? t("Missive from {x}, read", { x: new Date(item.at).toLocaleString() }) : t("Missive from {x}", { x: new Date(item.at).toLocaleString() }));

  return (
    <>
      {cutting ? (
        <>
          <Crop photo={cutting.photo} corners={cutting.corners} still={busy} onMove={(corners) => setCutting({ ...cutting, corners })} />
          <div className="dialog-actions">
            <span className="muted small">{waiting.length > 0 && t("{waiting} more", { waiting: waiting.length })}</span>
            <button type="button" disabled={busy} onClick={() => next(waiting)}>{waiting.length ? t("Skip") : t("Cancel")}</button>
            <button type="button" disabled={busy} onClick={() => setCutting({ ...cutting, photo: turn(cutting.photo), corners: turned(cutting.corners, cutting.photo.height) })}>{t("Rotate")}</button>
            <button type="button" className="primary" disabled={busy} onClick={keepCut}>{cutting.id ? t("Crop") : t("Add Missive")}</button>
          </div>
        </>
      ) : page ? (
        <>
          <div className="scribe-tools scribe-head">
            {asked ? (
              <span className="scribe-batch" role="status">
                {tx("Missive {done} of {total}", { done: asked.done + 1, total: asked.total })}
                <button type="button" className="small" onClick={() => answer.current("stop")}>{t("Stop")}</button>
              </span>
            ) : (
              <button type="button" className="ghost small" onClick={() => (setTrouble(""), setChosen(""))}>{t("← Missives")}</button>
            )}
            {reading}
          </div>
          <div className="scribe-desk">
            <nav className="scribe-pages" aria-label={t("Missives in This Stack")}>
              {stacks.find((stack) => stack.name === (page.stack ?? ""))?.pages.map((item) => (
                <button key={item.id} type="button" aria-label={labelOf(item)} aria-current={item.id === chosen || undefined} disabled={!!asked} onContextMenu={menuFor(item.id)} onClick={() => (setTrouble(""), setChosen(item.id))}>{thumb(item)}</button>
              ))}
            </nav>
            <div className="scribe-photo">
              <div className="scribe-tools" hidden={!!asked}>
                <select aria-label={t("Stack")} value={page.stack ?? ""} disabled={busy} onChange={(event) => sort(putInStack(pages ?? [], page.id, event.target.value))}>
                  {[...new Set(["", ...stacks.map((stack) => stack.name)])].map((name) => <option key={name} value={name}>{name || UNSORTED}</option>)}
                </select>
                <button type="button" className="ghost small" disabled={busy} onClick={() => run(async () => (await keepPage(page.id, await bytesOf(await jpegOf(turn(await photoAgain(page))))), look()))}>{t("Rotate")}</button>
                <button type="button" className="ghost small" disabled={busy} onClick={() => run(async () => { const photo = await photoAgain(page); setCutting({ photo, corners: wholeOf(photo.width, photo.height), id: page.id }); })}>{t("Crop")}</button>
                <Delete key={page.id} disabled={busy} onDelete={() => remove(page.id)} />
              </div>
              <Photo key={page.id} address={photoOf(page)} />
            </div>
            <Words key={`words ${page.id}`} page={page} queued={!!asked} onSkip={() => answer.current("skip")} onSave={(kind, text, way) => (asked ? answer.current({ kind, text, way }) : saveOne(kind, text, way))} still={busy || !!batch} onTrouble={setTrouble} onWords={(words) => withWords(page.id, words)} />
          </div>
        </>
      ) : (
        <>
          <div className="scribe-tools scribe-head">
            <h3>{t("Missives")}</h3>
            {reading}
            <button type="button" className="ghost small" onClick={addStack}>{t("Add Stack")}</button>
            <label className="scribe-add">
              <PlusIcon size={16} />{" "}{t("Add Missives")}
              <input type="file" accept="image/*,application/pdf,.pdf" multiple disabled={!!batch} aria-label={t("Add Photos or PDFs")} onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = "";
                setTrouble("");
                session.current = made.current || stackName(Date.now(), studio.project?.title);
                const scans = files.filter(isPdf);
                next(files.filter((file) => !scans.includes(file)));
                if (scans.length) void addScans(scans, made.current);
              }} />
            </label>
          </div>
          <div ref={grid} className="scribe-stacks" {...slide.area}>
            {pages && !stacks.length && <p className="muted scribe-empty">{t("Add photos or PDFs, or send them from Apprentice.")}</p>}
            {stacks.map(({ name, pages: some }) => {
              const unread = some.filter((item) => !item.words);
              const read = some.filter((item) => item.words);
              const pick = [...EACH, ...(unread.length ? [["read"]] : TOGETHER)].some(([id]) => id === want) ? want : "ask";
              const option = ([id, label]: [Want, string]) => <option key={id} value={id}>{label}</option>;
              const wordsOf = (way: Lines) => read.map((item) => item.words![way].trim()).filter(Boolean).join("\n\n");
              const saveStack = () => {
                const way = proseWay(savedTaste().lines);
                if (pick === "pad") return toScratchpad(studio, wordsOf(way));
                if (pick === "oneOutline") return onOutline(wordsOf("outline"));
                // A stack's own name is the page's too, unless it only says when the photos were taken.
                if (pick === "onePage") return saveOne("loose", wordsOf(way), way, /\d[:.]\d\d/.test(name) || name === studio.project?.title.trim() ? "" : name);
                void goThrough(some, pick);
              };
              return (
                <section
                  key={name}
                  aria-label={name || UNSORTED}
                  onDragOver={(event) => slide.drag && slide.over(event, { stack: name, index: placeAt(event.currentTarget, ".scribe-page-card:not(.drag-away)", event, "grid") })}
                >
                  <div className="scribe-tools">
                    {name ? <StackName name={name} fresh={name === fresh} onName={(to) => (setFresh(""), rename(name, to))} /> : <h4>{UNSORTED}</h4>}
                    {some.length > 0 && !batch && (studio.project ? (
                      <>
                        {pick === "outline" && <OutlineAsPick />}
                        <label className="scribe-want">
                          {t("Save As")}
                          <select value={pick} onChange={(event) => setWant(event.target.value as Want)}>
                            <optgroup label={t("Each on Its Own")}>{EACH.map(option)}</optgroup>
                            {unread.length ? option(["read", t("Don't save yet")]) : <optgroup label={t("All Together")}>{TOGETHER.map(option)}</optgroup>}
                          </select>
                        </label>
                        {unread.length ? (
                          reader.able && <button type="button" className="small" onClick={() => void goThrough(unread, pick)}>{read.length ? t("Read {unread} More", { unread: unread.length }) : t("Read Stack")}</button>
                        ) : (
                          <button type="button" className="small" onClick={() => saveStack()}>{t("Save Stack")}</button>
                        )}
                      </>
                    ) : (
                      unread.length > 0 && reader.able && <button type="button" className="small" onClick={() => void goThrough(unread, "read")}>{read.length ? t("Read {unread} More", { unread: unread.length }) : t("Read Stack")}</button>
                    ))}
                    {some.length ? !batch && <Delete count={some.length} disabled={busy} onDelete={() => removeStack(name, some)} /> : <button type="button" className="ghost small" onClick={() => removeStack(name, some)}>{t("Delete")}</button>}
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
                        onContextMenu={menuFor(item.id)}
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
      {menu && <PageMenu key={menu.id} at={menu} onClose={() => setMenu(null)} onDelete={() => (setMenu(null), remove(menu.id))} />}
      {trouble && <p className="danger-text small" role="alert">{trouble}</p>}
    </>
  );
}

function toScratchpad(studio: ReturnType<typeof useStudio>, text: string) {
  studio.changeProject((project) => ({ ...project, pad: [project.pad?.trimEnd(), text].filter(Boolean).join("\n\n") }), { label: t("adding missives") });
  studio.notify(t("Added to the scratchpad"));
}

/** Takes the new name when the writer is done with it. */
function StackName({ name, fresh, onName }: { name: string; fresh: boolean; onName: (name: string) => void }) {
  const [draft, setDraft] = useState(name);
  return (
    <input
      className="shelf-name"
      aria-label={t("Stack Name")}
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
      <button type="button" aria-label={near ? t("See the Whole Width") : t("See It Larger")} onClick={() => setNear(!near)}>
        <img src={address} alt={t("The missive")} />
      </button>
    </div>
  );
}

/** Nothing brings a missive back, so it takes a second click. */
function Delete({ disabled, count, role, onDelete }: { disabled?: boolean; /** Of a stack. */ count?: number; role?: string; onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  const look = role ? "" : "ghost small";
  return <button type="button" role={role} className={sure ? `${look} danger-text` : look} disabled={disabled} onBlur={() => setSure(false)} onClick={() => (sure ? (setSure(false), onDelete()) : setSure(true))}>{sure ? t("Click to Delete{x}", { x: count ? ` ${count}` : "" }) : t("Delete")}</button>;
}

function PageMenu({ at, onClose, onDelete }: { at: { x: number; y: number }; onClose: () => void; onDelete: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useDismiss(true, onClose, box);
  // Escape would close all of Scribe, which hears it first.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && (event.stopPropagation(), onClose());
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  return (
    <FloatingMenu at={at} box={box}>
      <Delete role="menuitem" onDelete={onDelete} />
    </FloatingMenu>
  );
}

const MODELS: Record<ModelId, { name: string; about: string }> = {
  light: { name: t("Light"), about: t("Fastest, runs lines together") },
  quick: { name: t("Quick"), about: t("Same as the phone") },
  careful: { name: t("Careful"), about: t("Slower, more accurate") },
};

function Words({ page, still, queued, onWords, onTrouble, onSave, onSkip }: { page: Page; /** One of a stack being gone through, waiting for an answer. */ queued: boolean; onSave: (kind: KeepKind, text: string, way: Lines) => void; onSkip: () => void; still: boolean; onWords: (words: Read) => void; onTrouble: (said: string) => void }) {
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
      if (!text) throw new Error(t("No words found in that missive."));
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
        <p role="status">{tx("Reading… {max} s", { max: Math.max(0, Math.round((now - since) / 1000)) })}</p>
        <button type="button" onClick={stopReader}>{t("Stop")}</button>
      </div>
    );
  }
  if (!words || again) {
    const model = reader.models.find((item) => item.id === taste.model) ?? reader.models[0];
    const { getting } = reader;
    if (reader.able === false) return <div className="scribe-words"><p className="muted">{"novelSurgeonDesk" in window ? t("This computer can't read missives.") : t("Reading needs the installed app.")}</p></div>;
    if (!model) return <div className="scribe-words" />;
    return (
      <div className="scribe-words">
        {reader.models.length > 1 && (
          <div className="scribe-models" role="radiogroup" aria-label={t("Reader")}>
            {reader.models.map((item) => (
              <button key={item.id} type="button" role="radio" aria-checked={item.id === model.id} disabled={!!getting} onClick={() => choose({ model: item.id })}>
                <strong>{MODELS[item.id].name}</strong>
                <span className="muted small">{MODELS[item.id].about}</span>
              </button>
            ))}
          </div>
        )}
        {!model.ready && reader.memory < model.memory && <p className="muted small">{t("May be slow on this computer.")}</p>}
        {getting ? (
          <>
            <progress aria-label={t("Download")} max={getting.total} value={getting.checking ? undefined : getting.done} />
            <p className="muted small" role="status">{getting.checking ? t("Checking the download…") : t("{gigabytes} of {gigabytes2}", { gigabytes: gigabytes(getting.done), gigabytes2: gigabytes(getting.total) })}</p>
          </>
        ) : null}
        <div className="dialog-actions">
          {again && !getting && <button type="button" onClick={() => setAgain(false)}>{t("Cancel")}</button>}
          {model.ready && !getting && <button type="button" onClick={() => void removeModel(model.id).catch((reason) => onTrouble(why(reason)))}>{t("Delete Reader")}</button>}
          {getting ? (
            <button type="button" onClick={stopReader}>{t("Stop")}</button>
          ) : model.ready ? (
            <button type="button" className="primary" disabled={still} onClick={() => void read()}>{t("Read Missive")}</button>
          ) : (
            <button type="button" className="primary" onClick={() => void getModel(model.id)}>{tx("Download Reader, {gigabytes}", { gigabytes: gigabytes(model.size) })}</button>
          )}
        </div>
        {reader.trouble && <p className="danger-text small" role="alert">{reader.trouble}</p>}
      </div>
    );
  }
  const names = (studio.project?.bible?.entries ?? []).flatMap((entry) => [entry.name, ...(entry.aliases ?? [])]);
  const fixes = nameFixes(words[lines], names);
  const text = words[lines].trim();
  const ready = { disabled: !text || !studio.project, title: studio.project ? undefined : t("Open a Book First") };
  const as = (kind: KeepKind) => {
    save();
    const way = kind === "outline" ? "outline" : proseWay(lines);
    onSave(kind, words[way].trim(), way);
  };
  return (
    <div className="scribe-words">
      <div className="scribe-tools">
        <div className="segmented" role="group" aria-label={t("Lines")}>
          {WAYS.map(([way, name]) => <button key={way} type="button" aria-pressed={lines === way} className={lines === way ? "on" : ""} onClick={() => choose({ lines: way })}>{name}</button>)}
        </div>
        <span>
          <button type="button" className="ghost small" disabled={!text} onClick={() => void navigator.clipboard.writeText(text).then(() => studio.notify(t("Copied")))}>{t("Copy")}</button>
          {!queued && <button type="button" className="ghost small" onClick={() => setAgain(true)}>{t("Read Again")}</button>}
        </span>
      </div>
      {fixes.length > 0 && (
        <div className="scribe-fixes" role="group" aria-label={t("Names from Your Book")}>
          {fixes.map((fix) => <button key={fix.from} type="button" className="small" onClick={() => change({ written: applyFix(words.written, fix), joined: applyFix(words.joined, fix), outline: applyFix(words.outline, fix) })}>{fix.from} → {fix.to}</button>)}
        </div>
      )}
      <textarea className="writing-surface" aria-label={t("Words")} value={words[lines]} onChange={(event) => change({ ...words, [lines]: event.target.value })} />
      {queued && lines === "outline" && <OutlineAsPick />}
      <div className="dialog-actions">
        {queued && <button type="button" onClick={onSkip}>{t("Skip")}</button>}
        <span className="muted small">{t("Save To")}</span>
        {!queued && <button type="button" {...ready} onClick={() => toScratchpad(studio, text)}>{t("Scratchpad")}</button>}
        <button type="button" {...ready} className={lines === "outline" ? "" : "primary"} onClick={() => as("loose")}>{t("Loose Pages")}</button>
        <button type="button" {...ready} onClick={() => as("chapter")}>{t("Chapters")}</button>
        <button type="button" {...ready} className={lines === "outline" ? "primary" : ""} onClick={() => as("outline")}>{t("Outline")}</button>
      </div>
    </div>
  );
}
