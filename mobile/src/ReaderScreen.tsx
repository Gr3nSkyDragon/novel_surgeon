import { t, tn } from "../../src/i18n";
import { ProseTable } from "../../src/components/ProseTable";
import { Capacitor, SystemBars } from "@capacitor/core";
import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { isRtl } from "../../src/model/bookLanguage";
import { openingOf, type Opening } from "../../src/model/openings";
import { boxClassAt, sceneClass, senderLength, verseClassAt, verseInlines } from "../../src/model/book";
import { readPicture } from "../../src/model/pictures";
import { NOTE_MARK, inlinesText, isBox, noteInlines, notesIn, parseProse, wordCount, type Inline } from "../../src/model/markdown";
import { sliceInlines } from "../../src/model/passages";
import { plain } from "../../src/model/find";
import type { NotePin } from "../../src/model/types";
import { Sheet } from "./App";
import type { Note } from "./model/notes";
import { COVER_FILE } from "../../src/model/cover";
import { Icon } from "./Icon";
import { PictureFigure } from "../../src/components/PictureFigure";
import { usePictures } from "./PictureSheet";
import { ReadBar } from "./ReadBar";
import { bookmark, keepBookmark, SIZES, setReaderTaste, useReaderTaste, type Bookmark } from "./readerTaste";
import { canRead, readFrom, stopReading, useReading } from "./voice/reading";

/**
 * The book as an ebook: pages to turn, and nothing to edit. The open chapter
 * and its neighbors are each laid out in screen-wide columns, side by side on
 * one long strip that slides under the screen. Where the reader is, is kept as
 * a place in the text, so it holds when the pages change size.
 */
type Shown = { id: string; title: string; prose: string } & Opening;
type Props = { bookId: string; /** What the book is written in, which its pages follow. */ language: string; title: string; chapters: Shown[]; writing: string; /** Notes pinned to these chapters. */ notes: Note[]; onNote: (note: Pick<Note, "text"> & Partial<Note>) => void; onClose: () => void; onEdit: (place: Bookmark) => void };
/** The note being written: one that is there already, or a new one for a place. */
type Noting = { id?: string; pin: NotePin; text: string };

const TOP = { block: -1, at: 0 };
/** Space beside the text. */
const MARGIN = 26;
/** How tall the menu is, with a little air under it. */
const BAR = 58;
/** The screen stays lit this long after a page is turned. */
const AWAKE = 5 * 60_000;

export function ReaderScreen({ bookId, language, title, chapters, writing, notes, onNote, onClose, onEdit }: Props) {
  const taste = useReaderTaste();
  const { phase, chapterId: readId, line } = useReading();
  const [place, setPlace] = useState<Bookmark>(() => {
    const kept = bookmark(bookId);
    return kept && chapters.some(({ id }) => id === kept.chapterId) ? kept : { chapterId: chapters[0].id, ...TOP };
  });
  const [page, setPage] = useState({ at: 0, of: 1 });
  const [bars, setBars] = useState(true);
  const [sheet, setSheet] = useState<"contents" | "look" | null>(null);
  const [noting, setNoting] = useState<Noting | null>(null);
  const cover = usePictures([COVER_FILE], bookId).pictures[COVER_FILE];
  // The cover comes before the first page. A book already begun opens at its bookmark.
  const [closed, setClosed] = useState(() => chapters[0].id === place.chapterId && place.block <= 0 && place.at === 0);
  const onCover = closed && !!cover;
  const view = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  /** Where the open chapter starts on the strip, and which of its pages is showing. */
  const spot = useRef({ start: 0, page: 0, width: 0 });

  const index = Math.max(0, chapters.findIndex(({ id }) => id === place.chapterId));
  const open = chapters[index];
  const near = chapters.slice(Math.max(0, index - 1), index + 2);
  const live = useRef({ index, chapters, place, onCover, cover });
  live.current = { index, chapters, place, onCover, cover };

  const element = (id: string) => strip.current!.querySelector<HTMLElement>(`[data-chapter="${CSS.escape(id)}"]`);
  const pagesIn = (chapter: HTMLElement) => Math.max(1, Math.round((chapter.scrollWidth + MARGIN * 2) / spot.current.width));

  // Pages follow each other the way the book is read.
  const toward = isRtl(language) ? -1 : 1;
  const slide = useCallback((smooth: boolean, by = 0) => {
    const { start, page: at, width } = spot.current;
    strip.current!.style.transition = smooth ? "" : "none";
    strip.current!.style.transform = `translateX(${by - toward * (start + at * width)}px)`;
  }, [toward]);

  /** Sets the chapters out beside the open one, which stays where it is. */
  const lay = useCallback(() => {
    const { index: here, chapters: all } = live.current;
    const width = Math.floor(view.current!.clientWidth);
    spot.current.width = width;
    // Pages are set for the whole screen. While the menu shows they are drawn smaller, to fit under it with every word in its place.
    const tall = view.current!.clientHeight;
    view.current!.style.setProperty("--under", String(Math.max(0.5, (tall - BAR) / Math.max(1, tall))));
    const middle = element(all[here].id)!;
    const [before, after] = [all[here - 1] && element(all[here - 1].id), all[here + 1] && element(all[here + 1].id)];
    for (const chapter of [before, middle, after]) if (chapter) chapter.style.width = chapter.style.columnWidth = `${width - MARGIN * 2}px`;
    const { start } = spot.current;
    middle.style.insetInlineStart = `${start + MARGIN}px`;
    if (before) before.style.insetInlineStart = `${start - pagesIn(before) * width + MARGIN}px`;
    if (after) after.style.insetInlineStart = `${start + pagesIn(middle) * width + MARGIN}px`;
    return middle;
  }, []);

  const count = useCallback((middle: HTMLElement) => {
    const of = pagesIn(middle);
    spot.current.page = Math.min(spot.current.page, of - 1);
    setPage((old) => (old.at === spot.current.page && old.of === of ? old : { at: spot.current.page, of }));
  }, []);

  // New sizes, or other words: find the same place on the new pages.
  const refit = useCallback(() => {
    const middle = lay();
    spot.current.page = pageOf(middle, live.current.place, spot.current.width);
    count(middle);
    slide(false);
  }, [lay, count, slide]);
  useLayoutEffect(() => {
    refit();
    const watcher = new ResizeObserver(refit);
    watcher.observe(view.current!);
    return () => watcher.disconnect();
  }, [refit, chapters, taste.size, taste.font]);

  // Another chapter is open: its neighbors join the strip.
  const opened = useRef(open.id);
  const jumped = useRef(false);
  useLayoutEffect(() => {
    if (opened.current === open.id) return;
    opened.current = open.id;
    if (jumped.current) {
      jumped.current = false;
      spot.current.start = 0;
      refit();
    } else count(lay());
  }, [open.id, lay, count, refit]);

  useEffect(() => keepBookmark(bookId, place), [bookId, place]);

  /** Moves to a page of the open chapter, or on into the one beside it. */
  const turn = useCallback(
    (by: -1 | 0 | 1) => {
      const { index: here, chapters: all } = live.current;
      const middle = element(all[here].id)!;
      const { width } = spot.current;
      const next = spot.current.page + by;
      if (live.current.onCover) return by > 0 && setClosed(false);
      if (next < 0 && here === 0 && live.current.cover) return setClosed(true), slide(true);
      const beside = next < 0 ? all[here - 1] : next >= pagesIn(middle) ? all[here + 1] : undefined;
      if (beside) {
        const chapter = element(beside.id);
        if (!chapter) return;
        spot.current = { start: parseFloat(chapter.style.insetInlineStart) - MARGIN, page: next < 0 ? pagesIn(chapter) - 1 : 0, width };
        slide(true);
        setPlace({ chapterId: beside.id, ...firstOn(chapter, spot.current.page, width) });
      } else {
        spot.current.page = Math.min(Math.max(next, 0), pagesIn(middle) - 1);
        slide(true);
        if (by) setPlace({ chapterId: all[here].id, ...firstOn(middle, spot.current.page, width) });
      }
    },
    [slide],
  );
  // The place gives the page number, as pages turn within a chapter.
  useLayoutEffect(() => count(element(open.id)!), [place, open.id, count]);

  /** Straight to a place, with no sliding. */
  const jump = (to: Bookmark) => {
    setClosed(false);
    live.current = { ...live.current, place: to };
    setPlace(to);
    if (to.chapterId === opened.current) refit();
    else jumped.current = true;
  };

  // The pages keep up with the voice, without turning back to the start of a line that began on the last one.
  const lineAt = line && `${readId} ${line.block} ${line.at}`;
  useEffect(() => {
    if (!line || !readId) return;
    setClosed(false);
    if (readId !== live.current.place.chapterId) return jump({ chapterId: readId, block: line.block, at: line.at });
    const chapter = element(readId)!;
    const { width, page: now } = spot.current;
    const from = pageOf(chapter, line, width);
    if (now >= from && now <= pageOf(chapter, { block: line.block, at: line.at + line.length - 1 }, width)) return;
    spot.current.page = from;
    slide(true);
    setPlace({ chapterId: readId, block: line.block, at: line.at });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineAt]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void SystemBars.hide().catch(() => {});
    return () => void SystemBars.show().catch(() => {});
  }, []);
  useAwake(place);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (document.querySelector(".scrim")) return;
      if (event.key === "Escape") onClose();
      else if (event.target instanceof HTMLButtonElement && (event.key === " " || event.key === "Enter")) return;
      else if ([toward > 0 ? "ArrowRight" : "ArrowLeft", "PageDown", " "].includes(event.key)) turn(1);
      else if ([toward > 0 ? "ArrowLeft" : "ArrowRight", "PageUp"].includes(event.key)) turn(-1);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose, turn, toward]);

  /* ---------- Touch ---------- */

  const held = useRef<{ id: number; x: number; y: number; at: number; moved: boolean } | null>(null);
  /** Runs out when a finger stays put: a note goes there. */
  const holding = useRef(0);
  useEffect(() => () => clearTimeout(holding.current), []);
  /** A note for the sentence at a place, or the one already there. */
  const write = ({ chapterId, block, at }: Bookmark) => {
    const pin = pinAt(chapters.find((chapter) => chapter.id === chapterId)!, block, at);
    if (!pin) return;
    const there = notes.find((note) => note.pin?.chapterId === chapterId && note.pin.block === pin.block && note.pin.at < pin.at + pin.length && note.pin.at + note.pin.length > pin.at);
    setNoting(there ? { id: there.id, pin: there.pin!, text: there.text } : { pin, text: "" });
  };
  const noted = useMemo(() => new Map(chapters.map(({ id }) => [id, new Set(notes.flatMap(({ pin }) => (pin?.chapterId === id ? pin.block : [])))])), [chapters, notes]);
  const press = (event: React.PointerEvent) => {
    if (held.current || event.button) return;
    held.current = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, moved: false };
    const { clientX, clientY } = event;
    clearTimeout(holding.current);
    holding.current = window.setTimeout(() => {
      const start = held.current;
      const touched = start && !start.moved && !onCover && placeUnder(clientX, clientY);
      if (!touched) return;
      held.current = null;
      navigator.vibrate?.(10);
      write(touched);
    }, 500);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const drag = (event: React.PointerEvent) => {
    const start = held.current;
    if (start?.id !== event.pointerId) return;
    const by = event.clientX - start.x;
    if (onCover) return void (start.moved ||= Math.abs(by) >= 10);
    if (!start.moved && Math.abs(by) < 10) return;
    clearTimeout(holding.current);
    start.moved = true;
    // The ends of the book give a little, and no more.
    const end = by * toward > 0 ? index === 0 && page.at === 0 : index === chapters.length - 1 && page.at === page.of - 1;
    slide(false, end ? by / 5 : by);
  };
  const release = (event: React.PointerEvent) => {
    const start = held.current;
    if (start?.id !== event.pointerId) return;
    held.current = null;
    clearTimeout(holding.current);
    if (event.type === "pointercancel") return turn(0);
    const by = event.clientX - start.x;
    if (start.moved) {
      const fast = Math.abs(by) / Math.max(1, event.timeStamp - start.at) > 0.35;
      return turn(Math.abs(by) > spot.current.width / 4 || (fast && Math.abs(by) > 24) ? (by * toward < 0 ? 1 : -1) : 0);
    }
    if (Math.abs(event.clientY - start.y) > 16) return;
    const box = view.current!.getBoundingClientRect();
    const across = (toward > 0 ? event.clientX - box.left : box.right - event.clientX) / box.width;
    if (onCover) turn(1);
    else if (bars) setBars(false);
    else if (across < 0.3) turn(-1);
    else if (across > 0.7) turn(1);
    else setBars(true);
  };

  const words = useMemo(() => chapters.map(({ prose }) => wordCount(prose)), [chapters]);
  const total = words.reduce((sum, some) => sum + some, 0);
  const last = index === chapters.length - 1 && page.at === page.of - 1;
  const read = words.slice(0, index).reduce((sum, some) => sum + some, 0) + (words[index] * page.at) / page.of;
  const percent = last ? 100 : Math.min(99, Math.floor((read / Math.max(1, total)) * 100));
  const left = page.of - page.at - 1;

  return (
    <div className={`reader ${taste.look} ${taste.font}`} style={{ "--size": `${taste.size}px` } as React.CSSProperties} role="region" aria-label={t("Reading {title}", { title: title || t("Untitled Book") })}>
      <div className={bars ? "leaf under" : "leaf"} ref={view} onPointerDown={press} onPointerMove={drag} onPointerUp={release} onPointerCancel={release}>
        <div className="strip" ref={strip} dir={toward > 0 ? "ltr" : "rtl"} lang={language}>
          {near.map((chapter) => (
            <Pages key={chapter.id} chapter={chapter} noted={noted.get(chapter.id)!} hidden={chapter.id !== open.id} lit={phase !== "idle" && readId === chapter.id ? line : null} />
          ))}
        </div>
        {cover && <img className={onCover ? "front" : "front turned"} src={cover} alt={onCover ? t("The cover of {title}", { title: title || t("the book") }) : ""} draggable={false} />}
      </div>
      <p className="where">
        <span>{onCover ? t("Cover") : last ? t("End of the book") : left ? tn(left, "{left} page left in chapter", "{left} pages left in chapter", { left }) : t("Last page of chapter")}</span>
        <span>{percent}%</span>
      </p>
      {bars && (
        <div className="reader-bar" role="toolbar" aria-label={t("Reader")}>
          <button type="button" className="icon" aria-label={t("Back to Writing")} onClick={onClose}><Icon name="back" /></button>
          <button type="button" className="contents" aria-label={t("Contents")} onClick={() => setSheet("contents")}><Icon name="pages" /><span>{open.title || t("Untitled Chapter")}</span></button>
          {canRead && phase === "idle" && (
            <button type="button" className="icon" aria-label={t("Read Aloud")} disabled={!total} onClick={() => (setBars(false), readFrom(place))}><Icon name="speaker" /></button>
          )}
          <button type="button" className="icon" aria-label={t("Write a Note Here")} disabled={onCover} onClick={() => write(place)}><Icon name="note" /></button>
          <button type="button" className="icon" aria-label={t("Edit Here")} onClick={() => onEdit(place)}><Icon name="edit" /></button>
          <button type="button" className="icon" aria-label={t("Text and Page Color")} onClick={() => setSheet("look")}>{t("Aa")}</button>
        </div>
      )}
      {phase !== "idle" && <ReadBar />}
      {sheet === "contents" && (
        <Sheet title={t("Contents")} onClose={() => setSheet(null)}>
          <ul className="pages">
            {chapters.map((chapter, at) => (
              <li key={chapter.id} className={chapter.id === open.id ? "current" : ""}>
                <button type="button" onClick={() => (stopReading(), setSheet(null), jump({ chapterId: chapter.id, ...TOP }))}>
                  {chapter.title || t("Untitled Chapter")}
                  <small>{chapter.id === writing ? t("{x} words · open in Write", { x: words[at].toLocaleString() }) : t("{x} words", { x: words[at].toLocaleString() })}</small>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
      {noting && (
        <Sheet title={t("Note")} onClose={() => setNoting(null)}>
          <form
            className="pinned-note"
            onSubmit={(event) => {
              event.preventDefault();
              onNote(noting);
              setNoting(null);
            }}
          >
            <blockquote>{noting.pin.quote}</blockquote>
            <textarea autoFocus rows={4} aria-label={t("Note")} autoCapitalize="sentences" value={noting.text} onChange={(event) => setNoting({ ...noting, text: event.target.value })} />
            <div className="actions">
              <button type="submit" className="primary" disabled={!noting.id && !noting.text.trim()}>{t("Save")}</button>
              {noting.id && <button type="button" onClick={() => (onNote({ ...noting, text: "" }), setNoting(null))}>{t("Delete")}</button>}
            </div>
          </form>
        </Sheet>
      )}
      {sheet === "look" && (
        <Sheet title={t("Text and Page Color")} onClose={() => setSheet(null)}>
          <label className="setting">
            {t("Text Size")}
            <input type="range" min={SIZES.min} max={SIZES.max} step={1} value={taste.size} onChange={(event) => setReaderTaste({ size: Number(event.target.value) })} />
            <output>{taste.size}</output>
          </label>
          <Choice label={t("Font")} value={taste.font} options={{ serif: t("Serif"), sans: t("Sans") }} onPick={(font) => setReaderTaste({ font })} />
          <Choice label={t("Page Color")} value={taste.look} options={{ paper: t("Paper"), white: t("White"), dark: t("Dark") }} onPick={(look) => setReaderTaste({ look })} />
        </Sheet>
      )}
    </div>
  );
}

function Choice<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: Record<T, string>; onPick: (value: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={label} style={{ gridAutoFlow: "column", gridTemplateColumns: "none", gridAutoColumns: "1fr" }}>
      {(Object.keys(options) as T[]).map((option) => (
        <button key={option} type="button" aria-pressed={option === value} onClick={() => onPick(option)}>{options[option]}</button>
      ))}
    </div>
  );
}

/** One chapter's pages. */
const Pages = memo(function Pages({ chapter, noted, hidden, lit }: { chapter: Shown; /** The paragraphs with notes. */ noted: Set<number>; hidden: boolean; lit: { block: number; at: number; length: number } | null }) {
  const blocks = useMemo(() => parseProse(chapter.prose), [chapter.prose]);
  const { subtitle, quote, source } = openingOf(chapter);
  return (
    <article data-chapter={chapter.id} aria-hidden={hidden}>
      <h2 data-block={-1}>{lit?.block === -1 ? <span className="read">{chapter.title}</span> : chapter.title}</h2>
      {subtitle && <p className="subtitle">{subtitle}</p>}
      {quote.length > 0 && <div className="epigraph"><p>{quote.join("\n")}</p>{source && <p className="source">{source}</p>}</div>}
      {blocks.map((block, at) => {
        if (block.type === "scene") return <p key={at} data-block={at} className={`scene-break ${sceneClass(blocks, at)}`}>* * *</p>;
        if (block.type === "picture") return <PictureFigure key={at} data-block={at} picture={block} />;
        const mark = noted.has(at) ? "noted" : undefined;
        if (block.type === "verse") return <p key={at} data-block={at} className={[verseClassAt(blocks, at), mark].filter(Boolean).join(" ")}><Words inlines={verseInlines(block.inlines)} lit={lit?.block === at ? lit : null} /></p>;
        if (block.type === "cell") return <ProseTable key={at} blocks={blocks} index={at} cellProps={(index) => ({ "data-block": index, className: noted.has(index) ? "noted" : undefined })}>{(cell, index) => <Words inlines={cell.inlines} lit={lit?.block === index ? lit : null} />}</ProseTable>;
        const name = block.type === "text" ? senderLength(inlinesText(block.inlines)) : 0;
        const text = <Words inlines={name ? [...sliceInlines(block.inlines, 0, name).map((inline) => ({ ...inline, bold: true })), ...sliceInlines(block.inlines, name)] : block.inlines} lit={lit?.block === at ? lit : null} />;
        if (isBox(block.type)) return <p key={at} data-block={at} className={[boxClassAt(blocks, at), mark].filter(Boolean).join(" ")}>{text}</p>;
        return block.type === "quote" ? <blockquote key={at} data-block={at} className={mark}>{text}</blockquote> : <p key={at} data-block={at} className={mark}>{text}</p>;
      })}
      {notesIn(chapter.prose).map((note, at) => <p key={`note${at}`} className={at ? "footnote" : "footnote first"}>{at + 1}. {inlinesText(noteInlines(note))}</p>)}
    </article>
  );
});

function Words({ inlines, lit }: { inlines: Inline[]; lit: { at: number; length: number } | null }) {
  let start = 0;
  return inlines.map(({ text, bold, italic, underline, strike, note }, key) => {
    const from = lit ? Math.min(Math.max(lit.at - start, 0), text.length) : 0;
    const to = lit ? Math.min(Math.max(lit.at + lit.length - start, 0), text.length) : 0;
    start += text.length;
    const inside = note === undefined ? null : readPicture(note);
    if (inside) return <PictureFigure key={key} picture={inside} inset />;
    if (note !== undefined) return <sup key={key} className="fn">{NOTE_MARK}</sup>;
    let words: React.ReactNode = to > from ? <>{text.slice(0, from)}<span className="read">{text.slice(from, to)}</span>{text.slice(to)}</> : text;
    if (italic) words = <em>{words}</em>;
    if (bold) words = <strong>{words}</strong>;
    if (underline) words = <u>{words}</u>;
    return <Fragment key={key}>{strike ? <s>{words}</s> : words}</Fragment>;
  });
}

/* ---------- Places and pages ---------- */

/** The words under a finger. */
function placeUnder(x: number, y: number): Bookmark | null {
  const range = document.caretRangeFromPoint?.(x, y);
  const block = range?.startContainer.parentElement?.closest("[data-block]");
  const chapterId = block?.closest<HTMLElement>("[data-chapter]")?.dataset.chapter;
  if (!range || !block || !chapterId) return null;
  const before = document.createRange();
  before.setStart(block, 0);
  before.setEnd(range.startContainer, range.startOffset);
  return { chapterId, block: Number((block as HTMLElement).dataset.block), at: before.toString().length };
}

/** The sentence at a place, for a note to hold on to. From a title or a scene break, the first one after it. */
function pinAt(chapter: Shown, block: number, at: number): NotePin | null {
  const blocks = parseProse(chapter.prose);
  const index = blocks.findIndex((item, place) => place >= block && item.type !== "scene" && plain(item).trim());
  if (index < 0) return null;
  const text = plain(blocks[index]);
  const spot = index === block ? Math.min(at, text.length - 1) : 0;
  const { index: start, segment } = new Intl.Segmenter("en", { granularity: "sentence" }).segment(text).containing(spot)!;
  const quote = segment.trim().slice(0, 200);
  return { chapterId: chapter.id, block: index, at: start + segment.indexOf(quote), length: quote.length, quote };
}

/** The box of one letter. */
function letter(block: Element, at: number): DOMRect {
  const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let left = at;
  let node = walk.nextNode() as Text | null;
  for (let next = node; next; next = walk.nextNode() as Text | null) {
    node = next;
    if (left < next.length) break;
    left -= next.length;
  }
  if (!node?.length) return block.getBoundingClientRect();
  const range = document.createRange();
  const from = Math.min(Math.max(left, 0), node.length - 1);
  range.setStart(node, from);
  range.setEnd(node, from + 1);
  // A space at the end of a line can have no box.
  return range.getClientRects()[0] ?? block.getClientRects()[0] ?? block.getBoundingClientRect();
}

function pageAt(chapter: HTMLElement, box: DOMRect, width: number): number {
  const at = chapter.getBoundingClientRect();
  // Under the menu, everything measures smaller than it was laid out.
  const shrunk = at.width / chapter.offsetWidth || 1;
  return Math.max(0, Math.floor(((getComputedStyle(chapter).direction === "rtl" ? at.right - box.right : box.left - at.left) / shrunk + MARGIN) / width));
}

function pageOf(chapter: HTMLElement, { block, at }: { block: number; at: number }, width: number): number {
  const found = chapter.querySelector(`[data-block="${block}"]`);
  return found ? pageAt(chapter, letter(found, at), width) : 0;
}

/** The first place on a page. */
function firstOn(chapter: HTMLElement, page: number, width: number): { block: number; at: number } {
  if (!page) return TOP;
  const blocks = [...chapter.children];
  const least = (size: number, reached: (at: number) => boolean) => {
    let [low, high] = [0, size];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (reached(middle)) high = middle;
      else low = middle + 1;
    }
    return low;
  };
  const ends = (block: Element) => pageAt(chapter, letter(block, Math.max(0, block.textContent!.length - 1)), width);
  const at = least(blocks.length, (item) => ends(blocks[item]) >= page);
  if (at === blocks.length) return TOP;
  return { block: at - 1, at: least(blocks[at].textContent!.length, (item) => pageAt(chapter, letter(blocks[at], item), width) >= page) };
}

/** Reading has long stretches with no touching, so the screen is kept lit for a while after each page. */
function useAwake(turned: unknown): void {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const hold = async () => {
      if (over || document.visibilityState !== "visible") return;
      const held = (await navigator.wakeLock?.request("screen").catch(() => null)) ?? null;
      if (over) void held?.release();
      else lock = held;
    };
    const drop = () => ((over = true), void lock?.release());
    void hold();
    document.addEventListener("visibilitychange", hold);
    const timer = setTimeout(drop, AWAKE);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hold);
      drop();
    };
  }, [turned]);
}
