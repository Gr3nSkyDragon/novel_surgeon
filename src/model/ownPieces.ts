import { t, tn } from "../i18n";
import { canvasBytes } from "./raster";
import { fontName } from "./fontName";
import { buildFont, MOST_POINTS, UNITS, type Glyph } from "./buildFont";
import { inkBox, inkOf, traceInk, type Contour } from "./trace";
import type { OrnamentUse } from "./ornaments";
import type { FaceStyle, OwnFace, OwnFont, OwnPiece } from "./types";
import { hashBytes } from "../storage/store";

/**
 * Reads the ornaments and drop caps a writer brings along. Needs a browser:
 * pictures and fonts are drawn on a canvas first, so any kind the browser can
 * show will do, and nothing inside the file is trusted or carried along.
 */

/** Sharp enough for the widest headpiece in print. */
const WIDEST = 2400;
const TALLEST = 3200;
/** Below this a full-width ornament looks soft on paper. */
const SHARP = 800;
const MOST_BYTES = 40 * 1024 * 1024;

export type Added<T> = { item: T; bytes: Uint8Array; warning?: string };

/** A picture as pixels, no larger than needed; drawings made of outlines are drawn large. */
export async function pixelsOf(file: Blob, name: string, widest = WIDEST): Promise<{ canvas: HTMLCanvasElement; context: CanvasRenderingContext2D; outlines: boolean }> {
  if (file.size > MOST_BYTES) throw new Error(t("“{name}” is too large. Pictures can be up to 40 MB.", { name }));
  const outlines = /svg/i.test(file.type) || /\.svg$/i.test(name);
  const url = URL.createObjectURL(outlines ? new Blob([file], { type: "image/svg+xml" }) : file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new Error(t("“{name}” could not be read as a picture.", { name }));
    });
    const [width, height] = [image.naturalWidth || 1000, image.naturalHeight || 1000];
    const fit = Math.min(widest / width, Math.min(widest * 2, TALLEST) / height);
    const scale = outlines ? fit : Math.min(1, fit);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { canvas, context, outlines };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Make an ornament from a picture: trimmed to its ink, with a white page behind it taken away. */
export async function readPiece(file: File, use: OrnamentUse): Promise<Added<OwnPiece>> {
  const { canvas, context, outlines } = await pixelsOf(file, file.name);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  if (onWhite(image)) liftWhite(image);
  const ink = inkOf(image.data, canvas.width, canvas.height);
  const box = inkBox(ink, 40);
  if (!box) throw new Error(t("“{name}” looks empty.", { name: file.name }));
  const trimmed = document.createElement("canvas");
  trimmed.width = box.right - box.left;
  trimmed.height = box.bottom - box.top;
  trimmed.getContext("2d")!.putImageData(image, -box.left, -box.top);
  const bytes = await canvasBytes(trimmed, "image/png");
  const id = `own-${use}-${await hashBytes(bytes)}`;
  const soft = !outlines && trimmed.width < (use === "head" ? SHARP : SHARP / 2);
  return {
    item: { id, name: tidyName(file.name), use, w: trimmed.width, h: trimmed.height, file: `${id}.png`, tint: !ink.colorful },
    bytes,
    warning: soft ? t("“{tidyName}” is only {width} dots wide, so it may look soft in print.", { tidyName: tidyName(file.name), width: trimmed.width }) : undefined,
  };
}

/** Below this many dots across, a logo looks soft at its largest printed size. */
const SHARP_LOGO = 400;

/** Make a publisher's logo from a picture: trimmed to its ink, with a white page behind it taken away so it suits dark e-readers too. */
export async function readLogo(file: File): Promise<{ bytes: Uint8Array; w: number; h: number; name: string; warning?: string }> {
  const { canvas, context, outlines } = await pixelsOf(file, file.name);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  if (onWhite(image)) liftWhite(image);
  const box = inkBox(inkOf(image.data, canvas.width, canvas.height), 40);
  if (!box) throw new Error(t("“{name}” looks empty.", { name: file.name }));
  const trimmed = document.createElement("canvas");
  trimmed.width = box.right - box.left;
  trimmed.height = box.bottom - box.top;
  trimmed.getContext("2d")!.putImageData(image, -box.left, -box.top);
  const name = tidyName(file.name);
  const soft = !outlines && Math.max(trimmed.width, trimmed.height) < SHARP_LOGO;
  return {
    bytes: await canvasBytes(trimmed, "image/png"),
    w: trimmed.width,
    h: trimmed.height,
    name,
    warning: soft ? t("“{name}” is only {max} dots across, so it may look soft in print.", { name, max: Math.max(trimmed.width, trimmed.height) }) : undefined,
  };
}

/** Whether a picture sits on a solid white (or nearly white) background, as scans and most JPEGs do. */
export function onWhite({ data, width, height }: ImageData): boolean {
  let white = 0;
  let edge = 0;
  const look = (x: number, y: number) => {
    const at = (y * width + x) * 4;
    edge += 1;
    if (data[at + 3] > 250 && Math.min(data[at], data[at + 1], data[at + 2]) > 228) white += 1;
  };
  for (let x = 0; x < width; x += 1) {
    look(x, 0);
    look(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    look(0, y);
    look(width - 1, y);
  }
  return white > edge * 0.85;
}

/** Turns white into nothing and leaves every other color looking the same on a white page. */
export function liftWhite({ data }: ImageData): void {
  for (let at = 0; at < data.length; at += 4) {
    // Paper is rarely pure white; the last few shades count as blank.
    const alpha = Math.max(0, Math.min(1, (238 - Math.min(data[at], data[at + 1], data[at + 2])) / 238));
    if (alpha > 0) for (let side = 0; side < 3; side += 1) data[at + side] = Math.max(0, Math.min(255, (data[at + side] - 255 * (1 - alpha)) / alpha));
    data[at + 3] = Math.round(alpha * data[at + 3]);
  }
}

/** The same picture as a shape to fill with any color. */
export async function maskOf(picture: Blob): Promise<Blob> {
  const { canvas, context } = await pixelsOf(picture, "");
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = inkOf(image.data, canvas.width, canvas.height);
  for (let pixel = 0; pixel < data.length; pixel += 1) image.data.set([0, 0, 0, data[pixel]], pixel * 4);
  context.putImageData(image, 0, 0);
  return new Blob([(await canvasBytes(canvas, "image/png")) as BlobPart], { type: "image/png" });
}

/** "my_vine-header (2).png" → "My vine header" */
export function tidyName(filename: string): string {
  const words = filename.replace(/\.[^.]+$/, "").replace(/\(\d+\)/g, " ").replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1, 60) : t("My Own");
}

/* ---------- Drop caps ---------- */

const CAPITALS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const EXTRAS = "0123456789ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝÞŒŠŽ";
/** How many dots tall an em is drawn before its outline is traced. */
const EM = 900;
const FINE = 4000;

export const FONT_FILE = /\.(ttf|otf|woff2?)$/i;

/** The letter a picture is for, from its name: "B.png", "drop-cap-B.svg", "initialB.jpg", "B2.png". */
export function letterOf(filename: string): string | null {
  const name = filename.replace(/\.[^.]+$/, "").normalize("NFC");
  const capital = (letter: string) => {
    const upper = letter.toUpperCase();
    return (CAPITALS + EXTRAS).includes(upper) ? upper : null;
  };
  if ([...name].length === 1) return capital(name);
  const alone = name.split(/[^\p{L}\p{N}]+/u).filter((part) => [...part].length === 1);
  const letter = alone.filter((part) => /\p{L}/u.test(part)).pop();
  if (letter) return capital(letter);
  const numbered = /(?:^|[^\p{L}])(\p{L})\d+$/u.exec(name) ?? /\p{Ll}(\p{Lu})\d*$/u.exec(name);
  if (numbered) return capital(numbered[1]);
  return alone.length ? capital(alone[alone.length - 1]) : null;
}

/** Make drop caps from one font file, or from pictures of letters. */
export async function readDropCaps(files: File[]): Promise<Added<OwnFont>> {
  const font = files.find((file) => FONT_FILE.test(file.name));
  return font ? fromFont(font) : fromPictures(files);
}

async function fromFont(file: File): Promise<Added<OwnFont>> {
  if (file.size > MOST_BYTES) throw new Error(t("“{name}” is too large.", { name: file.name }));
  const data = await file.arrayBuffer();
  const family = `own-import-${Date.now()}`;
  const face = new FontFace(family, data);
  try {
    await face.load();
  } catch {
    throw new Error(t("“{name}” could not be read as a font.", { name: file.name }));
  }
  document.fonts.add(face);
  try {
    const glyphs: Glyph[] = [];
    const draw = letterDrawer(family);
    for (const letter of CAPITALS + EXTRAS) {
      // A font with only small letters still has something to offer.
      const drawn = draw(letter) ?? (CAPITALS.includes(letter) ? draw(letter.toLowerCase()) : null);
      if (drawn) glyphs.push({ letter, ...drawn });
      // Let the window breathe: tracing a whole alphabet takes a second or two.
      if (glyphs.length % 6 === 5) await new Promise((done) => setTimeout(done));
    }
    if (!glyphs.some((glyph) => CAPITALS.includes(glyph.letter))) throw new Error(t("“{name}” has no letters from A to Z.", { name: file.name }));
    return await finish(tidyName(file.name), glyphs, mayEmbed(data) ? undefined : t("The maker of “{tidyName}” marked it as not for embedding. Check its license before you publish with it.", { tidyName: tidyName(file.name) }));
  } finally {
    document.fonts.delete(face);
  }
}

/** Draws one letter of a font and traces it. Null when the font doesn't have it. */
function letterDrawer(family: string): (letter: string) => Omit<Glyph, "letter"> | null {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const set = (fallback: string) => {
    context.font = `${EM}px "${family}", ${fallback}`;
    context.textBaseline = "alphabetic";
    context.fillStyle = "#000";
  };
  return (letter) => {
    // A letter the font lacks comes from the fallback, so it changes when the fallback does.
    const measures = ["serif", "monospace"].map((fallback) => {
      set(fallback);
      const measure = context.measureText(letter);
      return [measure.width, measure.actualBoundingBoxLeft, measure.actualBoundingBoxRight, measure.actualBoundingBoxAscent, measure.actualBoundingBoxDescent];
    });
    if (measures[0].some((side, index) => Math.abs(side - measures[1][index]) > 0.01)) return null;
    const [width, left, right, up, down] = measures[0];
    if (!(left + right > 1) || !(up + down > 1)) return null;
    const pad = 4;
    const originX = Math.ceil(left) + pad;
    const originY = Math.ceil(up) + pad;
    canvas.width = Math.min(4000, originX + Math.ceil(right) + pad);
    canvas.height = Math.min(4000, originY + Math.ceil(down) + pad);
    set("serif");
    context.fillText(letter, originX, originY);
    const { data } = inkOf(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
    const contours = outlines({ data, width: canvas.width, height: canvas.height });
    if (contours.length === 0) return null;
    return place(contours, UNITS / EM, originX, originY, width);
  };
}

async function fromPictures(files: File[]): Promise<Added<OwnFont>> {
  const glyphs = new Map<string, Glyph>();
  const unnamed: string[] = [];
  for (const file of files) {
    const letter = letterOf(file.name);
    if (!letter) {
      unnamed.push(file.name);
      continue;
    }
    if (glyphs.has(letter)) continue;
    const { canvas, context } = await pixelsOf(file, file.name);
    const ink = inkOf(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
    const box = inkBox(ink);
    if (!box) throw new Error(t("“{name}” looks empty.", { name: file.name }));
    // Each picture stands as tall as a capital, sitting on the line.
    const scale = (0.7 * UNITS) / (box.bottom - box.top);
    glyphs.set(letter, { letter, ...place(outlines(ink), scale, box.left, box.bottom, box.right - box.left) });
  }
  if (glyphs.size === 0) throw new Error(t("Name each picture after its letter, such as B.png or initial-B.svg, then add them again."));
  const names = files.filter((file) => letterOf(file.name)).map((file) => file.name.replace(/\.[^.]+$/, ""));
  return finish(sharedName(names), [...glyphs.values()], unnamed.length ? t("Left out {x}: the name doesn’t say which letter it is.", { x: tn(unnamed.length, "“{x}”", "{unnamed} pictures", { x: unnamed[0], unnamed: unnamed.length }) }) : undefined);
}

/** What the names of a set have in common: "gothic-A", "gothic-B" → "Gothic". */
export function sharedName(names: string[]): string {
  let shared = names.length > 1 ? names[0] : "";
  for (const name of names) while (shared && !name.startsWith(shared)) shared = shared.slice(0, -1);
  const tidy = tidyName(`${shared}.x`);
  return shared.replace(/[^\p{L}]/gu, "").length > 2 ? tidy : t("My Letters");
}

/** Traced outlines, with fine detail given up only as far as it must be. */
function outlines(ink: { data: Uint8Array; width: number; height: number }): Contour[] {
  let tolerance = 0.3;
  for (;;) {
    const contours = traceInk(ink, { tolerance, smallest: 4 + tolerance * 4 });
    const points = contours.reduce((sum, contour) => sum + contour.length / 2, 0);
    if (points <= FINE || (tolerance > 3 && points <= MOST_POINTS)) return contours;
    tolerance *= 1.6;
  }
}

/** From picture dots (y down) to font units (y up from the baseline), never reaching left of the letter's own space. */
function place(contours: Contour[], scale: number, originX: number, originY: number, advance: number): Omit<Glyph, "letter"> {
  let left = 0;
  const moved = contours.map((contour) => contour.map((value, at) => (at % 2 ? (originY - value) * scale : (value - originX) * scale)));
  for (const contour of moved) for (let at = 0; at < contour.length; at += 2) left = Math.min(left, contour[at]);
  for (const contour of moved) for (let at = 0; at < contour.length; at += 2) contour[at] -= left;
  return { contours: moved, advance: advance * scale - left };
}

async function finish(name: string, glyphs: Glyph[], warning?: string): Promise<Added<OwnFont>> {
  const letters: OwnFont["letters"] = {};
  for (const { letter, contours } of glyphs) {
    let [top, low] = [0, 0];
    for (const contour of contours) {
      for (let at = 1; at < contour.length; at += 2) {
        top = Math.max(top, contour[at]);
        low = Math.max(low, -contour[at]);
      }
    }
    // A mark that hangs entirely under the line could never open a chapter.
    if (top > 0.05 * UNITS) letters[letter] = [Math.round((top / UNITS) * 1000) / 1000, Math.round((low / UNITS) * 1000) / 1000];
  }
  const kept = glyphs.filter((glyph) => letters[glyph.letter]);
  const bytes = buildFont(name, kept);
  const id = `own-font-${await hashBytes(bytes)}`;
  const missing = [...CAPITALS].filter((letter) => !letters[letter]).join("");
  return { item: { id, name, file: `${id}.ttf`, letters, missing }, bytes, warning };
}

/* ---------- Text typefaces ---------- */

/** Keeps a font file for the book's text, just as it is. Its name and style come from its own notes, or else from the file's name. */
export async function readTextFont(file: File): Promise<Added<OwnFace>> {
  const ending = FONT_FILE.exec(file.name)?.[1].toLowerCase();
  if (!ending) throw new Error(t("“{name}” isn’t a font. Add TTF, OTF, WOFF, or WOFF2 files.", { name: file.name }));
  if (file.size > MOST_BYTES) throw new Error(t("“{name}” is too large. Fonts can be up to 40 MB.", { name: file.name }));
  const data = await file.arrayBuffer();
  await new FontFace("own-import-check", data).load().catch(() => {
    throw new Error(t("“{name}” could not be read as a font.", { name: file.name }));
  });
  const bytes = new Uint8Array(data);
  const { name, style, varies } = faceOf(bytes, file.name);
  const sealed = !mayEmbed(data);
  const id = `own-face-${await hashBytes(bytes)}`;
  return {
    item: { id, name, style, file: `${id}.${ending}`, ...(varies ? { varies } : {}), ...(sealed ? { sealed } : {}) },
    bytes,
    warning: sealed ? t("“{name}” doesn’t allow embedding, so e-books and Word files leave it out.", { name }) : undefined,
  };
}

const styleOf = (bold: boolean, italic: boolean): FaceStyle => (bold ? (italic ? "bold-italic" : "bold") : italic ? "italic" : "regular");

/** What typeface a font file belongs to, and which style of it this is. */
export function faceOf(bytes: Uint8Array, filename: string): { name: string; style: FaceStyle; varies: boolean } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const plain = bytes.length > 12 && [0x00010000, 0x4f54544f].includes(view.getUint32(0));
  const family = plain ? fontName(bytes) : null;
  if (!family) {
    // Packed web fonts hide their notes: "Minion-BoldItalic.woff2" is Minion, bold italic.
    const style = styleOf(/bold/i.test(filename), /ital|obli/i.test(filename));
    const varies = /variable|\[[^\]]*wght/i.test(filename);
    return { name: tidyName(filename.replace(/\[[^\]]*\]/g, "").replace(/[-_ ]*(bold|italic|oblique|regular|variable(font)?)/gi, "")), style, varies };
  }
  const tables = new Map<string, number>();
  for (let at = 12, left = view.getUint16(4); left > 0 && at + 16 <= bytes.length; left -= 1, at += 16) tables.set(String.fromCharCode(...bytes.subarray(at, at + 4)), view.getUint32(at + 8));
  const os2 = tables.get("OS/2");
  const marks = os2 !== undefined && os2 + 64 <= bytes.length ? view.getUint16(os2 + 62) : 0;
  const varies = tables.has("fvar");
  // One with every weight in it is the regular file, whatever weight it starts at.
  return { name: family, style: styleOf(!varies && (marks & 32) > 0, (marks & 1) > 0), varies };
}

/** Whether a font file's own notes allow it to be embedded. Packed web fonts don't say. */
export function mayEmbed(data: ArrayBuffer): boolean {
  const view = new DataView(data);
  if (data.byteLength < 12 || ![0x00010000, 0x4f54544f].includes(view.getUint32(0))) return true;
  const count = view.getUint16(4);
  for (let index = 0, at = 12; index < count && at + 16 <= data.byteLength; index += 1, at += 16) {
    if (view.getUint32(at) !== 0x4f532f32) continue; // "OS/2"
    const start = view.getUint32(at + 8);
    return start + 10 > data.byteLength || (view.getUint16(start + 8) & 0x000f) !== 2;
  }
  return true;
}
