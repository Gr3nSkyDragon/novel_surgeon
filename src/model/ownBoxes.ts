import { t } from "../i18n";
import { heldBox, holdBox, parseBoxes, type HeldBox } from "./boxArt";
import { INK } from "./exportPrint";
import { liftWhite, onWhite, pixelsOf, tidyName, type Added } from "./ownPieces";
import { canvasBytes } from "./raster";
import { inkOf } from "./trace";
import type { OwnBox } from "./types";
import { bytesToBase64, hashBytes } from "../storage/store";

/**
 * Message designs the writer brings along, from any picture. It is drawn on a
 * canvas first, so nothing else inside the file is carried, and then it is
 * looked over for the parts that can stretch and for where the words can go.
 */

/** Sharp in print at any size a message is. */
const WIDEST = 1200;
type Sides = OwnBox["cut"];
type Pixels = { data: Uint8ClampedArray; width: number; height: number };

export async function readBox(file: File): Promise<Added<OwnBox>> {
  const { canvas, context } = await pixelsOf(file, file.name, WIDEST);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { colorful } = inkOf(image.data, canvas.width, canvas.height);
  // In ink, white is the page showing through. In color, only what is outside the drawing is.
  // One that is see-through already has no page behind it, and its white is drawn.
  if (onWhite(image) && !seeThrough(image)) (colorful ? floodWhite : liftWhite)(image);
  const area = drawnArea(image);
  if (!area) throw new Error(t("“{name}” looks empty.", { name: file.name }));
  const trimmed = document.createElement("canvas");
  const [w, h] = [area.right - area.left, area.bottom - area.top];
  trimmed.width = w;
  trimmed.height = h;
  const pen = trimmed.getContext("2d", { willReadFrequently: true })!;
  pen.putImageData(image, -area.left, -area.top);
  if (Math.min(w, h) < 8) throw new Error(t("“{name}” is too small.", { name: file.name }));
  const bytes = await canvasBytes(trimmed, "image/png");
  const id = `own-${(await hashBytes(bytes)).slice(0, 12)}`;
  const { cut, frame: edge } = measureBox(pen.getImageData(0, 0, w, h));
  // The parts that never stretch have to leave room for a message one line tall.
  const size = Math.round(Math.max(1.5, Math.min(6, (2.4 * h) / Math.max(cut[0] + cut[2], h * 0.4))) * 10) / 10;
  // Some air between the frame and the words, but never so much that they have nowhere to go.
  const line = h / size;
  const frame = edge.map((side, at) => Math.round(Math.min(side + line * (at % 2 ? 0.7 : 0.35), (at % 2 ? w : h) * 0.45))) as Sides;
  return { item: { id, name: tidyName(file.name), file: `${id}.png`, w, h, cut, frame, size, tint: !colorful, flip: true }, bytes };
}

/** Makes a design ready to show, without adding it to the ones there are. */
export async function drawBox(box: OwnBox, bytes: Uint8Array): Promise<HeldBox> {
  const plain = `data:image/png;base64,${bytesToBase64(bytes)}`;
  const { canvas, context } = await pixelsOf(new Blob([bytes as BlobPart], { type: "image/png" }), box.name, WIDEST);
  const { width, height } = canvas;
  const image = context.getImageData(0, 0, width, height);
  if (box.tint) {
    const ink = [1, 3, 5].map((at) => parseInt(INK.slice(at, at + 2), 16));
    const { data } = inkOf(image.data, width, height);
    for (let pixel = 0; pixel < data.length; pixel += 1) image.data.set([...ink, data[pixel]], pixel * 4);
    context.putImageData(image, 0, 0);
  }
  const middle = middleOf(image, box.frame);
  const mirror = document.createElement("canvas");
  mirror.width = width;
  mirror.height = height;
  const pen = mirror.getContext("2d")!;
  pen.translate(width, 0);
  pen.scale(-1, 1);
  pen.drawImage(canvas, 0, 0);
  const light = middle && 0.2126 * middle[0] + 0.7152 * middle[1] + 0.0722 * middle[2] > 130;
  return {
    box,
    picture: box.tint ? canvas.toDataURL("image/png") : plain,
    mirrored: mirror.toDataURL("image/png"),
    ...(middle ? { words: box.tint ? "page" : light ? "#1d1a17" : "#fff", under: `rgb(${middle.join(" ")})` } : {}),
  };
}

/** Draws the designs a book carries, from its files. */
export async function holdBoxes(boxes: unknown, read: (path: string) => Promise<Uint8Array | null | undefined>): Promise<void> {
  for (const box of parseBoxes(boxes) ?? []) {
    if (JSON.stringify(heldBox(box.id)?.box) === JSON.stringify(box)) continue;
    const bytes = await read(`assets/${box.file}`).catch(() => null);
    if (bytes) await drawBox(box, bytes).then(holdBox, () => undefined);
  }
}

/** How different two dots look, wherever they are shown. */
function apart(data: Uint8ClampedArray, a: number, b: number): number {
  const seen = Math.min(data[a + 3], data[b + 3]) / 255;
  return Math.abs(data[a + 3] - data[b + 3]) + Math.max(Math.abs(data[a] - data[b]), Math.abs(data[a + 1] - data[b + 1]), Math.abs(data[a + 2] - data[b + 2])) * seen;
}

/** Finds the parts of a frame that are the same all along, which can stretch, and how deep its edges are. */
export function measureBox({ data, width, height }: Pixels): { cut: Sides; frame: Sides } {
  /** The longest run of lines across that are all alike, or the middle third where nothing repeats. */
  const run = (count: number, length: number, at: (line: number, along: number) => number): [number, number] => {
    let best: [number, number] = [0, 0];
    let start = 0;
    for (let line = 1; line <= count; line += 1) {
      let off = 0;
      // Like the line before it, and not far from where the run began: a slant changes little at a time.
      if (line < count) for (let along = 0; along < length; along += 1) if (apart(data, at(line, along), at(line - 1, along)) > 24 || apart(data, at(line, along), at(start, along)) > 90) off += 1;
      if (line < count && off <= length * 0.004) continue;
      if (line - start > best[1] - best[0]) best = [start, line];
      start = line;
    }
    const [from, to] = best;
    if (to - from < Math.max(3, count * 0.03)) return [Math.round(count * 0.36), Math.round(count * 0.36)];
    // A frame's own corners stay whole however plain they are.
    return [Math.max(1, from + 1), Math.max(1, count - to + 1)];
  };
  const [left, right] = run(width, height, (x, y) => (y * width + x) * 4);
  const [top, bottom] = run(height, width, (y, x) => (y * width + x) * 4);
  const cut: Sides = [top, right, bottom, left];

  /** From the middle out, how far the first thing drawn is from the edge. */
  const depth = (length: number, across: number, at: (out: number, side: number) => number, from: number): number => {
    const found: number[] = [];
    for (let sample = 0; sample < 9; sample += 1) {
      const side = Math.round(across * (0.4 + sample * 0.025));
      let out = Math.max(1, Math.round(length * from));
      const here = at(out, side);
      while (out > 0 && apart(data, at(out, side), here) < 70) out -= 1;
      found.push(out);
    }
    found.sort((a, b) => a - b);
    const half = found[4];
    // Something in the middle, such as the grain of paper, is no frame.
    return half > length * 0.42 ? Math.round(length * 0.1) : half;
  };
  const dot = (x: number, y: number) => (Math.min(height - 1, y) * width + Math.min(width - 1, x)) * 4;
  // The middle of what stretches, since a tail puts the middle of the picture elsewhere.
  const [midX, midY] = [(left + width - right) / 2 / width, (top + height - bottom) / 2 / height];
  const frame: Sides = [
    depth(height, width, (out, side) => dot(side, out), midY),
    depth(width, height, (out, side) => dot(width - 1 - out, side), 1 - midX),
    depth(height, width, (out, side) => dot(side, height - 1 - out), 1 - midY),
    depth(width, height, (out, side) => dot(out, side), midX),
  ];
  return { cut, frame };
}

/** The usual color of the middle. Null when the page shows through it. */
function middleOf({ data, width, height }: Pixels, [top, right, bottom, left]: Sides): number[] | null {
  const sum = [0, 0, 0, 0];
  let count = 0;
  for (let y = 1; y < 8; y += 1)
    for (let x = 1; x < 8; x += 1) {
      const at = (Math.floor(top + ((height - top - bottom) * y) / 8) * width + Math.floor(left + ((width - left - right) * x) / 8)) * 4;
      const alpha = data[at + 3];
      for (let tone = 0; tone < 3; tone += 1) sum[tone] += data[at + tone] * alpha;
      sum[3] += alpha;
      count += 1;
    }
  return sum[3] < count * 128 ? null : sum.slice(0, 3).map((tone) => Math.round(tone / sum[3]));
}

function seeThrough({ data }: Pixels): boolean {
  let clear = 0;
  for (let at = 3; at < data.length; at += 4) if (data[at] < 128) clear += 1;
  return clear > data.length / 4 / 50;
}

function drawnArea({ data, width, height }: Pixels): { left: number; top: number; right: number; bottom: number } | null {
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      if (data[(y * width + x) * 4 + 3] > 20) {
        left = Math.min(left, x);
        right = Math.max(right, x + 1);
        top = Math.min(top, y);
        bottom = y + 1;
      }
  return right > left ? { left, top, right, bottom } : null;
}

/** Takes away the white around a drawing, and leaves the white inside it. */
export function floodWhite({ data, width, height }: Pixels): void {
  const white = (at: number) => data[at + 3] > 0 && Math.min(data[at], data[at + 1], data[at + 2]) > 228;
  const next: number[] = [];
  const look = (x: number, y: number) => {
    const at = (y * width + x) * 4;
    if (x < 0 || y < 0 || x >= width || y >= height || !white(at)) return;
    data[at + 3] = 0;
    next.push(x, y);
  };
  for (let x = 0; x < width; x += 1) look(x, 0), look(x, height - 1);
  for (let y = 0; y < height; y += 1) look(0, y), look(width - 1, y);
  while (next.length) {
    const y = next.pop()!;
    const x = next.pop()!;
    look(x + 1, y), look(x - 1, y), look(x, y + 1), look(x, y - 1);
  }
}
