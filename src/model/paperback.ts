import { t } from "../i18n";
import { COVER_RATIO, type CoverCrop, cropRect } from "./cover";
import { logoInches } from "./frontPages";
import { KDP_BLEED, type CoverSize } from "./kdpCover";
import { roman } from "./pageNumbers";
import { contrast, type LogoSize, type Project } from "./types";

/**
 * A paperback's whole cover: back, spine and front on one sheet, as KDP prints
 * it. Either a finished file the writer brings, or one made from the ebook
 * cover with a solid color around it. Everything here is measured in inches
 * from the top left of the sheet, bleed included; drawing is in paperbackArt.
 */

export type SpineText = {
  show: boolean;
  /** Set once the writer types their own; otherwise the book's title or author. */
  text?: string;
  font: string;
  color: string;
  /** How much of the spine's width the letters fill, 0.3 to 1. */
  size: number;
};

/** The book's place in its series. It always stands upright, so a shelf of them reads across. */
export type SpineNumber = SpineText & { place: "top" | "foot"; /** III instead of 3. */ roman: boolean };

export type LogoSpot = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";

export type ReadyCover = {
  /** Path inside the book's folder: a PDF or a picture. */
  file: string;
  name: string;
  /** A picture's size in dots, or a PDF page's in inches. 0 when a PDF doesn't say. */
  w: number;
  h: number;
};

export type PaperbackCover = {
  /** "made" from the ebook cover, or a "ready" file of the writer's. */
  kind: "made" | "ready";
  /** Leave the cover out when the paperback is exported. */
  skip?: boolean;
  ready?: ReadyCover;
  /** Fill the front to its edges, or show the whole ebook cover with the color around it. */
  fit: "fill" | "whole";
  /** The spine and back. */
  color: string;
  spine: { turn: "rotated" | "horizontal"; title: SpineText; author: SpineText; number: SpineNumber; logo: boolean };
  back: {
    text: string;
    font: string;
    /** In points. */
    size: number;
    color: string;
    align: "left" | "center";
    place: "top" | "middle";
    /** A panel of color behind the words. */
    shade: boolean;
    shadeColor: string;
    /** How solid the panel is, 0.1 to 1. */
    shadeStrength: number;
  };
  logo: {
    back: boolean;
    spot: LogoSpot;
    size: LogoSize;
    /** One color for the whole logo, or null for its own. */
    color: string | null;
  };
};

export const LOGO_SPOTS: { id: LogoSpot; label: string }[] = [
  { id: "top-left", label: t("Top left") },
  { id: "top-center", label: t("Top center") },
  { id: "top-right", label: t("Top right") },
  { id: "bottom-left", label: t("Bottom left") },
  { id: "bottom-center", label: t("Bottom center") },
  { id: "bottom-right", label: t("Bottom right, above the barcode") },
];

/** KDP prints nothing on the spine of a book thinner than this. */
export const SPINE_TEXT_PAGES = 79;
/** The smallest letters KDP accepts, in points. */
export const SMALLEST_POINTS = 7;
/** Clear space KDP asks for on each side of the spine's text. */
const SPINE_EDGE = 0.0625;
/** How far words and logos stay from the trimmed edge. */
const INSET = 0.375;
const GAP = 0.25;

export function newPaperback(color: string): PaperbackCover {
  const ink = inkOn(color);
  return {
    kind: "made",
    fit: "fill",
    color,
    spine: {
      turn: "rotated",
      title: { show: true, font: "book", color: ink, size: 0.7 },
      author: { show: true, font: "book", color: ink, size: 0.5 },
      number: { show: false, font: "book", color: ink, size: 0.8, place: "foot", roman: false },
      logo: false,
    },
    back: { text: "", font: "book", size: 12, color: ink, align: "left", place: "top", shade: false, shadeColor: ink === "#ffffff" ? "#000000" : "#ffffff", shadeStrength: 0.35 },
    logo: { back: true, spot: "bottom-left", size: "medium", color: null },
  };
}

/** Black or white, whichever reads better on a color. */
export function inkOn(color: string): string {
  return contrast(color, "#ffffff") >= contrast(color, "#1a1a1a") ? "#ffffff" : "#1a1a1a";
}

/** Is there a paperback cover to export? */
export function hasPaperback(cover: PaperbackCover | undefined, ebookCover: boolean): boolean {
  return !!cover && (cover.kind === "ready" ? !!cover.ready : ebookCover);
}

/* ---------- Reading it from project.json ---------- */

const HEX = /^#[0-9a-f]{6}$/i;
const READY_FILE = /^assets\/[\w.-]+\.(pdf|png|jpg|webp|gif)$/;

/** Read a saved cover, ignoring anything malformed. */
export function parsePaperback(value: unknown): PaperbackCover | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const part = (item: unknown) => (item && typeof item === "object" ? (item as Record<string, unknown>) : {});
  const hex = (item: unknown, usual: string) => (typeof item === "string" && HEX.test(item) ? item : usual);
  const text = (item: unknown, usual: string) => (typeof item === "string" ? item : usual);
  const number = (item: unknown, low: number, high: number, usual: number) => (typeof item === "number" && Number.isFinite(item) ? Math.min(high, Math.max(low, item)) : usual);
  const flag = (item: unknown, usual: boolean) => (typeof item === "boolean" ? item : usual);

  const base = newPaperback(hex(raw.color, "#2b2b2b"));
  const [spine, back, logo] = [part(raw.spine), part(raw.back), part(raw.logo)];
  const words = (item: unknown, usual: SpineText): SpineText => {
    const from = part(item);
    return {
      show: flag(from.show, usual.show),
      ...(typeof from.text === "string" ? { text: from.text } : {}),
      font: text(from.font, usual.font),
      color: hex(from.color, usual.color),
      size: number(from.size, 0.3, 1, usual.size),
    };
  };
  const ready = parseReady(raw.ready);
  return {
    kind: raw.kind === "ready" && ready ? "ready" : "made",
    ...(raw.skip === true ? { skip: true } : {}),
    ...(ready ? { ready } : {}),
    fit: raw.fit === "whole" ? "whole" : "fill",
    color: base.color,
    spine: {
      turn: spine.turn === "horizontal" ? "horizontal" : "rotated",
      title: words(spine.title, base.spine.title),
      author: words(spine.author, base.spine.author),
      number: { ...words(spine.number, base.spine.number), place: part(spine.number).place === "top" ? "top" : "foot", roman: flag(part(spine.number).roman, false) },
      logo: flag(spine.logo, base.spine.logo),
    },
    back: {
      text: text(back.text, ""),
      font: text(back.font, base.back.font),
      size: number(back.size, SMALLEST_POINTS, 36, base.back.size),
      color: hex(back.color, base.back.color),
      align: back.align === "center" ? "center" : "left",
      place: back.place === "middle" ? "middle" : "top",
      shade: flag(back.shade, base.back.shade),
      shadeColor: hex(back.shadeColor, base.back.shadeColor),
      shadeStrength: number(back.shadeStrength, 0.1, 1, base.back.shadeStrength),
    },
    logo: {
      back: flag(logo.back, base.logo.back),
      spot: LOGO_SPOTS.find((item) => item.id === logo.spot)?.id ?? base.logo.spot,
      size: logo.size === "small" || logo.size === "large" ? logo.size : "medium",
      color: typeof logo.color === "string" && HEX.test(logo.color) ? logo.color : null,
    },
  };
}

function parseReady(value: unknown): ReadyCover | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { file, name, w, h } = value as Record<string, unknown>;
  // Only a file in the book's own assets folder, never a path that climbs out of it.
  if (typeof file !== "string" || !READY_FILE.test(file)) return undefined;
  const side = (item: unknown) => (typeof item === "number" && Number.isFinite(item) && item > 0 ? item : 0);
  return { file, name: typeof name === "string" ? name : t("Paperback cover"), w: side(w), h: side(h) };
}

export type SpineWords = { title: string; author: string; number: string };

/** A whole number in Roman numerals. Anything else, such as 2.5 or “Two”, stays as it is. */
export const spineNumeral = (number: string): string => (/^0*[1-9]\d{0,2}$/.test(number) ? roman(Number(number)).toUpperCase() : number);

/** The words that go on the spine: the writer's own, or the book's. */
export function spineWords(project: Project, cover: PaperbackCover, author: string): SpineWords {
  const said = (item: SpineText, usual: string) => (item.show ? (item.text ?? usual).replace(/\s+/g, " ").trim() : "");
  const number = said(cover.spine.number, project.ebook?.number ?? "");
  return { title: said(cover.spine.title, project.title), author: said(cover.spine.author, author), number: cover.spine.number.roman ? spineNumeral(number) : number };
}

/* ---------- Where everything goes ---------- */

export type Box = { x: number; y: number; w: number; h: number };

/** The parts of the sheet. Back and front reach into the bleed; `trimmed` is each without it. */
export function coverParts(size: CoverSize): { back: Box; spine: Box; front: Box; trimmedBack: Box; trimmedFront: Box; barcode: Box } {
  const spineX = KDP_BLEED + size.trimWidth;
  const frontX = spineX + size.spine;
  return {
    back: { x: 0, y: 0, w: spineX, h: size.height },
    spine: { x: spineX, y: 0, w: size.spine, h: size.height },
    front: { x: frontX, y: 0, w: size.width - frontX, h: size.height },
    trimmedBack: { x: KDP_BLEED, y: KDP_BLEED, w: size.trimWidth, h: size.trimHeight },
    trimmedFront: { x: frontX, y: KDP_BLEED, w: size.trimWidth, h: size.trimHeight },
    // KDP prints its barcode here, 2 × 1.2 inches.
    barcode: { x: spineX - 0.25 - 2, y: KDP_BLEED + size.trimHeight - 0.25 - 1.2, w: 2, h: 1.2 },
  };
}

/**
 * The part of the ebook cover's picture that fills the front of the book, whose
 * shape is a little different. It grows from what the ebook cover shows into the
 * rest of the picture where there is more of it, and only then cuts any off.
 */
export function frontCrop(width: number, height: number, crop: CoverCrop, ratio: number): Box & { lost: number } {
  const shown = cropRect(width, height, crop);
  // A stretched cover is stretched to this shape instead.
  if (crop.fit === "stretch") return { ...shown, lost: 0 };
  let w = Math.max(shown.w, shown.h * ratio);
  let h = w / ratio;
  const shrink = Math.min(1, width / w, height / h);
  w *= shrink;
  h *= shrink;
  const x = Math.min(Math.max(shown.x + shown.w / 2 - w / 2, 0), width - w);
  const y = Math.min(Math.max(shown.y + shown.h / 2 - h / 2, 0), height - h);
  const kept = Math.min(1, w / shown.w) * Math.min(1, h / shown.h);
  return { x, y, w, h, lost: 1 - kept };
}

/** Where the front's picture is drawn, and which part of it. */
export function frontArt(size: CoverSize, width: number, height: number, crop: CoverCrop, fit: PaperbackCover["fit"]): { from: Box; to: Box; lost: number; dpi: number } {
  const { front, trimmedFront } = coverParts(size);
  if (fit === "whole") {
    const from = cropRect(width, height, crop);
    const scale = Math.min(trimmedFront.w / COVER_RATIO, trimmedFront.h);
    const [w, h] = [scale * COVER_RATIO, scale];
    const to = { x: trimmedFront.x + (trimmedFront.w - w) / 2, y: trimmedFront.y + (trimmedFront.h - h) / 2, w, h };
    return { from, to, lost: 0, dpi: Math.min(from.w / w, from.h / h) };
  }
  const { lost, ...from } = frontCrop(width, height, crop, front.w / front.h);
  return { from, to: front, lost, dpi: Math.min(from.w / front.w, from.h / front.h) };
}

export type LogoShape = { w: number; h: number };

/** The logo on the back, kept clear of the barcode. */
export function backLogo(size: CoverSize, logo: LogoShape, { spot, size: large }: PaperbackCover["logo"]): Box {
  const { trimmedBack: page, barcode } = coverParts(size);
  const { width: w, height: h } = logoInches({ ...logo, size: large });
  const [down, across] = spot.split("-");
  const x = across === "left" ? page.x + INSET : across === "right" ? page.x + page.w - INSET - w : page.x + (page.w - w) / 2;
  const y = down === "top" ? page.y + INSET : page.y + page.h - INSET - h;
  const clear = 0.125;
  const hits = x + w > barcode.x - clear && x < barcode.x + barcode.w + clear && y + h > barcode.y - clear;
  return { x, y: hits ? barcode.y - GAP - h : y, w, h };
}

/** How wide a text is and how far it reaches above and below its baseline, in em. */
export type Measure = (font: string, text: string) => { width: number; up: number; down: number };

export type BackText = {
  /** Behind the words, when they are shaded. */
  panel: Box;
  lines: { text: string; x: number; y: number }[];
  align: "left" | "center";
  /** Letter height, in inches. */
  size: number;
  /** The words need more room than the back has. */
  overflow: boolean;
};

const LEADING = 1.4;
const PAD = 0.22;

/** The words on the back, wrapped and placed above the barcode and clear of the logo. */
export function backText(size: CoverSize, back: PaperbackCover["back"], logo: Box | null, measure: Measure): BackText | null {
  const said = back.text.replace(/\r\n?/g, "\n").trim();
  if (!said) return null;
  const { trimmedBack: page, barcode } = coverParts(size);
  let top = page.y + INSET;
  let bottom = barcode.y - GAP;
  if (logo) {
    if (logo.y < page.y + page.h / 2) top = logo.y + logo.h + GAP;
    else bottom = Math.min(bottom, logo.y - GAP);
  }
  const pad = back.shade ? PAD : 0;
  const width = page.w - 2 * INSET - 2 * pad;
  const letter = back.size / 72;
  const line = letter * LEADING;
  const rows: { text: string; gap: number }[] = [];
  for (const paragraph of said.split(/\n\s*\n/)) {
    paragraph.split("\n").forEach((part, at) => {
      wrap(part, width / letter, (text) => measure(back.font, text).width).forEach((text, row) => rows.push({ text, gap: at === 0 && row === 0 && rows.length ? line * 0.6 : 0 }));
    });
  }
  const height = rows.reduce((sum, row) => sum + line + row.gap, 0) + 2 * pad;
  const room = bottom - top;
  const start = back.place === "middle" ? Math.max(top, top + (room - height) / 2) : top;
  const x = page.x + INSET;
  let y = start + pad;
  const lines = rows.map((row) => {
    y += row.gap + line;
    // The baseline sits about a third of the leading above the foot of its line.
    return { text: row.text, x: back.align === "center" ? page.x + page.w / 2 : x + pad, y: y - line * 0.3 };
  });
  return { panel: { x, y: start, w: page.w - 2 * INSET, h: height }, lines, align: back.align, size: letter, overflow: height > room + 0.001 };
}

/** Breaks a line at its spaces, and a word only when it is wider than the line by itself. */
function wrap(text: string, room: number, width: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of text.split(/\s+/).filter(Boolean)) {
    if (line && width(`${line} ${word}`) <= room) {
      line = `${line} ${word}`;
      continue;
    }
    if (line) lines.push(line);
    while (width(word) > room && [...word].length > 1) {
      const letters = [...word];
      let fit = 1;
      while (fit < letters.length && width(letters.slice(0, fit + 1).join("")) <= room) fit += 1;
      lines.push(letters.slice(0, fit).join(""));
      word = letters.slice(fit).join("");
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines;
}

export type SpinePiece = {
  text: string;
  font: string;
  color: string;
  /** Letter height, in inches. */
  size: number;
  /** Rotated: where the line starts, on the spine's center. Horizontal: the middle of the word's baseline. */
  x: number;
  y: number;
  /** Whether it runs down the spine. A number doesn't, even beside a title that does. */
  turned: boolean;
  /** Rotated: how far the baseline sits off the center, so the letters themselves are centered. */
  shift: number;
};
export type SpinePlan = { pieces: SpinePiece[]; logo: Box | null; note: string | null };

const WORD_LEADING = 1.12;
/** However thick the book, horizontal words grow no taller than this. */
const TALLEST_WORD = 0.55;

/**
 * The spine, from the top: the author, the title at its middle, the logo at its
 * foot, and the series number above the author or the logo. Rotated text reads
 * downward, as on books in English; horizontal text stands upright with a word
 * on each line.
 */
export function spinePlan(size: CoverSize, cover: PaperbackCover, words: SpineWords, logo: LogoShape | null, measure: Measure): SpinePlan {
  const turned = cover.spine.turn === "rotated";
  const empty: SpinePlan = { pieces: [], logo: null, note: null };
  const wanted = !!(words.title || words.author || words.number || (cover.spine.logo && logo));
  if (!wanted) return empty;
  if (size.pages < SPINE_TEXT_PAGES) return { ...empty, note: t("KDP prints nothing on the spine of a book under {SPINETEXTPAGES} pages, so the spine is left plain. This one has {pages}.", { SPINETEXTPAGES: SPINE_TEXT_PAGES, pages: size.pages }) };

  const room = size.spine - 2 * SPINE_EDGE;
  const center = coverParts(size).spine.x + size.spine / 2;
  let top = KDP_BLEED + INSET;
  let bottom = KDP_BLEED + size.trimHeight - INSET;
  let mark: Box | null = null;
  if (cover.spine.logo && logo) {
    const scale = Math.min((room * 0.9) / logo.w, 0.8 / logo.h);
    const [w, h] = [logo.w * scale, logo.h * scale];
    mark = { x: center - w / 2, y: bottom - h, w, h };
    bottom = mark.y - GAP;
  }

  const block = (text: string, { font, color, size: fill }: SpineText, across = !turned, least = "") => {
    if (!text) return null;
    if (!across) {
      const { width, up, down } = measure(font, text);
      const letter = (fill * room) / Math.max(0.2, up + down);
      return { across, rows: [text], font, color, letter, length: width * letter, shift: (up - down) / 2 };
    }
    const rows = text.split(" ");
    const widest = Math.max(0.1, ...[...rows, least].map((row) => measure(font, row).width));
    const letter = Math.min((fill * room) / widest, fill * TALLEST_WORD);
    return { across, rows, font, color, letter, length: rows.length * letter * WORD_LEADING, shift: 0 };
  };
  const author = block(words.author, cover.spine.author);
  const title = block(words.title, cover.spine.title);
  // Sized as if it had two digits, so book 9 and book 10 match on the shelf. Roman numerals match up to VII; only a wider one, such as VIII, is set smaller.
  const number = block(words.number, cover.spine.number, true, cover.spine.number.roman ? "VII" : "00");
  const place = cover.spine.number.place;
  const numberAt = place === "top" ? top : bottom - (number?.length ?? 0);
  if (number && place === "top") top += number.length + GAP;
  else if (number) bottom = numberAt - GAP;
  const blocks = [author, title].filter((item) => item !== null);
  const gap = author && title ? 0.35 : 0;
  const needed = blocks.reduce((sum, item) => sum + item.length, 0);
  const squeeze = Math.min(1, (bottom - top - gap) / Math.max(0.01, needed));
  for (const item of blocks) {
    item.letter *= squeeze;
    item.length *= squeeze;
  }

  const pieces: SpinePiece[] = [];
  const put = (item: NonNullable<typeof title>, from: number) =>
    item.rows.forEach((text, row) =>
      pieces.push({
        text,
        font: item.font,
        color: item.color,
        size: item.letter,
        x: center,
        y: !item.across ? from : from + (row + 0.8) * item.letter * WORD_LEADING,
        turned: !item.across,
        shift: item.shift * item.letter,
      }),
    );
  const middle = (item: NonNullable<typeof title>) => top + (bottom - top - item.length) / 2;
  if (author) put(author, title ? top : middle(author));
  if (title) {
    const after = author ? top + author.length + gap : top;
    put(title, Math.min(Math.max(middle(title), after), Math.max(after, bottom - title.length)));
  }
  if (number) put(number, numberAt);
  const all = number ? [...blocks, number] : blocks;
  const least = Math.min(...all.map((item) => item.letter * 72));
  const note =
    all.length && least < SMALLEST_POINTS
      ? t("The smallest letters on the spine come out at {least} points. KDP asks for at least {SMALLESTPOINTS}.{x}", { least: least.toFixed(1), SMALLESTPOINTS: SMALLEST_POINTS, x: turned ? "" : t(" Rotated text has more room on a thin spine.") })
      : null;
  return { pieces, logo: mark, note };
}

/* ---------- Finished covers ---------- */

/** The size of a PDF's first page, in inches, when the file says so in the open. */
export function pdfInches(bytes: Uint8Array): { w: number; h: number } | null {
  const text = new TextDecoder("latin1").decode(bytes);
  const found = /\/MediaBox\s*\[\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s*\]/.exec(text);
  if (!found) return null;
  const [left, low, right, high] = found.slice(1).map(Number);
  const [w, h] = [Math.abs(right - left) / 72, Math.abs(high - low) / 72];
  return w > 0 && h > 0 ? { w, h } : null;
}

export type CoverNote = { tone: "good" | "note" | "warn"; text: string };

const inches = (value: number) => value.toFixed(3).replace(/\.?0+$/, "");

/** Whether a finished cover suits this book: its size against the trim, paper and page count. */
export function readyNotes(ready: ReadyCover, size: CoverSize): CoverNote[] {
  const needed = `${inches(size.width)} × ${inches(size.height)} in`;
  if (/\.pdf$/.test(ready.file)) {
    if (!ready.w || !ready.h) return [{ tone: "note", text: t("This PDF doesn’t say its size where it can be read. For this book it should be {needed}.", { needed }) }];
    // KDP allows a sixteenth of an inch either way.
    const fits = Math.abs(ready.w - size.width) <= 0.0625 && Math.abs(ready.h - size.height) <= 0.0625;
    return [fits ? { tone: "good", text: t("The right size for this book: {needed}.", { needed }) } : { tone: "warn", text: t("This PDF is {inches} × {inches2} in, but this book needs {needed}. KDP may reject it.", { inches: inches(ready.w), inches2: inches(ready.h), needed }) }];
  }
  const notes: CoverNote[] = [];
  const off = ready.w / ready.h / (size.width / size.height);
  if (Math.abs(off - 1) < 0.006) notes.push({ tone: "good", text: t("The right shape for this book. It is saved as a PDF of {needed}.", { needed }) });
  else notes.push({ tone: "warn", text: t("The picture’s shape doesn’t match this book, which needs {needed}. {off}% is cut off its {off2}, and the spine may not line up.", { needed, off: Math.round((1 - Math.min(off, 1 / off)) * 1000) / 10, off2: off > 1 ? "sides" : "top and bottom" }) });
  const dpi = Math.min(ready.w / size.width, ready.h / size.height);
  if (dpi < 299) notes.push({ tone: "warn", text: t("The picture prints at {round} dots per inch. KDP asks for 300, which is {ceil} × {ceil2} dots.", { round: Math.round(dpi), ceil: Math.ceil(size.width * 300).toLocaleString(), ceil2: Math.ceil(size.height * 300).toLocaleString() }) });
  return notes;
}
