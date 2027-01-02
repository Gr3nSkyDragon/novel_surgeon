import { figureOf, flatness, isPainted, spots, titleSpot, type Belt, type Chart, type Dash, type Figure, type Sphere, type Spot } from "../model/charts";
import marks from "../model/data/chartMarks.json";
import { chance, drift } from "../model/mapChance";
import { blankDrawing, SHEET, type MapDrawing, type MapWords } from "../model/mapDrawing";
import { jpeg, loadMapFont, MapPainter, picture, prepare, SPARE_FONT, trace, words, wordsSize } from "./mapPainter";

/** Draws charts of the sky. The sheet under them is the map maker's. */
type Canvas = HTMLCanvasElement;
type Pen = CanvasRenderingContext2D;

function board(w: number, h: number): [Canvas, Pen] {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))];
  return [canvas, canvas.getContext("2d")!];
}

/* ---------- Pictures ---------- */

type Mark = { d: string; x: number; y: number; r: number; up?: boolean };
const MARKS: Record<string, Mark> = marks;
const loading = new Map<string, Promise<unknown>>();
const images = new Map<string, HTMLImageElement>();
const inked = new Map<string, Canvas>();
/** Where a look's picture is. The plain marks have none: they are outlines. */
export const lookUrl = (look: string): string | null => (look in MARKS ? null : `${import.meta.env.BASE_URL}charts/${look.startsWith("painted-") ? "planets" : "symbols"}/${look}.webp`);
export const figureUrl = (id: string) => `${import.meta.env.BASE_URL}charts/figures/${id}.webp`;

function load(url: string): Promise<unknown> {
  let now = loading.get(url);
  if (!now) {
    now = picture(url).then((image) => images.set(url, image));
    now.catch(() => loading.delete(url));
    loading.set(url, now);
  }
  return now;
}

const empty = blankDrawing();
const sheetOf = ({ w, h, paper, ink }: Chart): MapDrawing => ({ ...empty, w, h, paper, ink });

/** The grid that is a picture. */
const ASTROLABE = "astrolabe-grid";

/** Fetches one look, for showing it alone. */
export const prepareLook = async (look: string): Promise<unknown> => load(lookUrl(look) ?? "");

/** Fetches whatever a chart needs that isn't here yet. */
export async function prepareChart(chart: Chart): Promise<void> {
  const fonts = new Set([...chart.words.map(({ font }) => font), ...(chart.titles.length || chart.spheres.some(({ name }) => name) ? [chart.font] : [])]);
  if (fonts.size) fonts.add(SPARE_FONT);
  const urls = new Set([...chart.spheres.flatMap(({ look }) => lookUrl(look) ?? []), ...chart.figures.map(({ art }) => figureUrl(art)), ...(chart.grid === "astrolabe" ? [lookUrl(ASTROLABE)!] : [])]);
  await Promise.all([prepare(sheetOf(chart)), ...[...fonts].map(loadMapFont), ...[...urls].map(load)]);
}

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const mix = (a: string, b: string, much: number) => {
  const [from, to] = [rgb(a), rgb(b)];
  return `#${from.map((value, index) => Math.round(value + (to[index] - value) * much).toString(16).padStart(2, "0")).join("")}`;
};
const see = (hex: string, much: number) => `rgba(${rgb(hex).join(",")},${much})`;

/** A figure as an engraving: its dark lines in the ink of the chart, and the rest of it a faint shade. */
function engraved(art: string, ink: string): Canvas | null {
  const key = `${art} ${ink}`;
  const known = inked.get(key);
  if (known) return known;
  const image = images.get(figureUrl(art));
  if (!image) return null;
  const [canvas, pen] = board(image.naturalWidth, image.naturalHeight);
  pen.drawImage(image, 0, 0);
  const all = pen.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = all;
  const [r, g, b] = rgb(ink);
  for (let at = 0; at < data.length; at += 4) {
    const light = (data[at] * 0.3 + data[at + 1] * 0.59 + data[at + 2] * 0.11) / 255;
    data[at + 3] *= 0.1 + 0.9 * Math.min(1, Math.max(0, (0.8 - light) * 1.5));
    [data[at], data[at + 1], data[at + 2]] = [r, g, b];
  }
  pen.putImageData(all, 0, 0);
  inked.set(key, canvas);
  return canvas;
}

/* ---------- Stars and planets ---------- */

const TAU = Math.PI * 2;
const disc = (pen: Pen, x: number, y: number, r: number) => {
  pen.beginPath();
  pen.arc(x, y, Math.max(0, r), 0, TAU);
};

/** A cutout in the writer's color: white becomes `light`, and the lines on it `dark`. */
function tinted(look: string, light: string, dark: string): Canvas | null {
  const key = `${look} ${light} ${dark}`;
  const known = inked.get(key);
  if (known) return known;
  const image = images.get(lookUrl(look)!);
  if (!image) return null;
  const [canvas, pen] = board(image.naturalWidth, image.naturalHeight);
  pen.drawImage(image, 0, 0);
  const all = pen.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = all;
  const [from, to] = [rgb(dark), rgb(light)];
  for (let at = 0; at < data.length; at += 4) {
    const much = data[at] / 255;
    for (let one = 0; one < 3; one += 1) data[at + one] = from[one] + (to[one] - from[one]) * much;
  }
  pen.putImageData(all, 0, 0);
  inked.set(key, canvas);
  return canvas;
}

/** A painted planet in one color, from nearly black through the color to nearly white. */
function washed(look: string, color: string): Canvas | null {
  const key = `${look} ${color}`;
  const known = inked.get(key);
  if (known) return known;
  const image = images.get(lookUrl(look)!);
  if (!image) return null;
  const [canvas, pen] = board(image.naturalWidth, image.naturalHeight);
  pen.drawImage(image, 0, 0);
  const all = pen.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = all;
  const lightness = (at: number) => data[at] * 0.3 + data[at + 1] * 0.59 + data[at + 2] * 0.11;
  // The darkest and the lightest of it, as some are dark all over.
  const some: number[] = [];
  for (let at = 0; at < data.length; at += 4 * 37) if (data[at + 3] > 200) some.push(lightness(at));
  some.sort((a, b) => a - b);
  const [low, high] = [some[Math.floor(some.length * 0.02)] ?? 0, some[Math.floor(some.length * 0.98)] ?? 255];
  const [dark, middle, light] = [mix(color, "#08080c", 0.85), color, mix(color, "#ffffff", 0.75)].map(rgb);
  for (let at = 0; at < data.length; at += 4) {
    const much = Math.min(1, Math.max(0, (lightness(at) - low) / Math.max(1, high - low)));
    const [from, to, part] = much < 0.6 ? [dark, middle, much / 0.6] : [middle, light, (much - 0.6) / 0.4];
    for (let one = 0; one < 3; one += 1) data[at + one] = from[one] + (to[one] - from[one]) * part;
  }
  pen.putImageData(all, 0, 0);
  inked.set(key, canvas);
  return canvas;
}

const bright = (hex: string) => rgb(hex).reduce((sum, value, index) => sum + value * [0.3, 0.59, 0.11][index], 0);
const paths = new Map<string, Path2D>();

/** Anything in the sky, around 0, 0. `ground` is the color behind it. */
export function drawSphere(pen: Pen, { look, size, color, wash, turn = 0, ring }: Pick<Sphere, "look" | "size" | "color" | "wash" | "turn" | "ring">, ink: string, ground: string): void {
  const r = size / 2;
  pen.save();
  pen.rotate((turn * Math.PI) / 180);
  const mark = MARKS[look];
  if (mark) {
    if (!paths.has(look)) paths.set(look, new Path2D(mark.d));
    pen.fillStyle = color ?? ink;
    // Letters of a font are measured upward.
    pen.scale(r / mark.r, (mark.up ? -r : r) / mark.r);
    pen.translate(-mark.x, -mark.y);
    pen.fill(paths.get(look)!);
    pen.restore();
    return;
  }
  const half = (from: number) => {
    pen.save();
    pen.rotate(-0.3);
    pen.strokeStyle = (isPainted(look) && wash) || (color ?? ink);
    for (const [out, wide] of [[1.62, 0.05], [1.45, 0.14], [1.28, 0.05]]) {
      pen.lineWidth = r * wide * 0.7;
      pen.beginPath();
      pen.ellipse(0, 0, r * 0.62 * out, r * 0.62 * out * 0.3, 0, from, from + Math.PI);
      pen.stroke();
    }
    pen.restore();
  };
  // With a ring, all of it still fits its size.
  if (ring) half(Math.PI);
  const image = isPainted(look) ? (wash ? washed(look, wash) : images.get(lookUrl(look)!)) : picked(look, color, ink, ground);
  if (image) {
    const [w, h] = "naturalWidth" in image ? [image.naturalWidth, image.naturalHeight] : [image.width, image.height];
    const scale = ((ring ? 0.62 : 1) * size) / Math.max(w, h);
    pen.drawImage(image, (-w * scale) / 2, (-h * scale) / 2, w * scale, h * scale);
  }
  if (ring) half(0);
  pen.restore();
}

/** What has no lines on it, and so is all in one color. */
const PLAIN = new Set(["glow-bright", "glow-long", "glow-crossed", "glow-halo", "astrolabe", "sun-disc", "sun-plain", "sun-wheel", "sun-waves", "cluster", "comet"]);
function picked(look: string, color: string | undefined, ink: string, ground: string): Canvas | null {
  const main = color ?? ink;
  if (PLAIN.has(look)) return tinted(look, main, main);
  // The moon in front of the sun is dark on any sky.
  if (look === "hole") return tinted(look, main, "#050507");
  // Its flames are its lines, so they are what shines.
  if (look === "sun-flames") return tinted(look, ground, main);
  if (color) return tinted(look, color, mix(color, "#101014", 0.82));
  // Without a color it is as it was printed, dark lines on light, whichever of the two the ink is.
  return bright(ink) > bright(ground) ? tinted(look, ink, ground) : tinted(look, ground, ink);
}

/* ---------- Words by things ---------- */

/** How a star's or planet's name is written, and where. */
export function nameOf(chart: Chart, one: Sphere, at: Spot): MapWords {
  const draft: MapWords = { kind: "words", text: one.name ?? "", x: at.x, y: at.y, size: chart.nameSize, font: chart.font };
  const { w } = wordsSize(draft);
  const gap = chart.nameSize * 0.3;
  const side = one.side ?? "below";
  if (side === "left" || side === "right") draft.x += (side === "left" ? -1 : 1) * (one.size / 2 + gap + w / 2);
  else draft.y += (side === "above" ? -1 : 1) * (one.size / 2 + gap + chart.nameSize * 0.45);
  return draft;
}
export function titleWords(chart: Chart, title: Chart["titles"][number], where?: Map<string, Spot>): MapWords {
  return { kind: "words", text: title.text, ...titleSpot(chart, title, where), size: title.size, font: chart.font };
}

/* ---------- The painter ---------- */

/** About what the sheets look like, for filling in what is only outlined. */
export const PAPER = "#f4ead2";
const dashes = (dash: Dash, wide: number): number[] => (dash === "dashed" ? [wide * 5, wide * 4] : dash === "dotted" ? [0.1, wide * 2.8] : []);
/** How big a round sky is. */
export const roundSize = ({ w, h }: Pick<Chart, "w" | "h">) => Math.min(w, h) * 0.465;

export class ChartPainter {
  private sheet: MapPainter;
  private groundKey = "";
  private ground: Canvas | null = null;
  constructor(scale: number) {
    this.sheet = new MapPainter(scale);
  }

  /** Everything it needs must be there: see prepareChart. */
  paint(canvas: Canvas, chart: Chart): void {
    this.sheet.paint(canvas, sheetOf(chart), (pen, scale) => {
      const { w, h, ink } = chart;
      const shown = (layer: NonNullable<Chart["hidden"]>[number]) => !chart.hidden?.includes(layer);
      const night = chart.sky === "night";
      const key = JSON.stringify([w, h, chart.sky, chart.color, chart.dust, chart.glow, chart.glowColor, chart.seed, chart.frame, chart.grid, ink]);
      if (key !== this.groundKey) {
        this.groundKey = key;
        this.ground = sky(chart, scale);
      }
      pen.drawImage(this.ground!, 0, 0);
      pen.scale(scale, scale);
      pen.imageSmoothingQuality = "high";
      if (shown("figures")) for (const figure of chart.figures) drawFigure(pen, figure, ink);
      if (!night || chart.frame === "full") return this.things(pen, chart, scale, ink, night ? chart.color : PAPER);
      // What lies past a round night is on the paper, where light ink wouldn't show.
      const round = new Path2D();
      round.arc(w / 2, h / 2, roundSize(chart), 0, TAU);
      const past = new Path2D(round);
      past.rect(0, 0, w, h);
      pen.save();
      pen.clip(round);
      this.things(pen, chart, scale, ink, chart.color);
      pen.restore();
      pen.clip(past, "evenodd");
      this.things(pen, chart, scale, mix(chart.color, "#000000", 0.2), PAPER);
    });
  }

  /** Everything but the sky and the figures, in an ink. Words clear the lines around them, and nothing under those. */
  private things(pen: Pen, chart: Chart, scale: number, ink: string, ground: string): void {
    const { w, h } = chart;
    const shown = (layer: NonNullable<Chart["hidden"]>[number]) => !chart.hidden?.includes(layer);
    const [layer, on] = board(w * scale, h * scale);
    on.scale(scale, scale);
    on.imageSmoothingQuality = "high";
    const where = spots(chart);
    if (shown("lines")) {
      this.orbits(on, chart, where, ink);
      [on.strokeStyle, on.lineCap, on.lineJoin] = [ink, "round", "round"];
      on.lineWidth = chart.join.wide;
      on.setLineDash(dashes(chart.join.dash, chart.join.wide));
      const byId = new Map(chart.spheres.map((one) => [one.id, one]));
      for (const { a, b } of chart.links) {
        const [from, to] = [where.get(a)!, where.get(b)!];
        const long = Math.hypot(to.x - from.x, to.y - from.y);
        // Lines stop a little short of the stars.
        const [start, end] = [a, b].map((id) => byId.get(id)!.size * 0.5 + chart.join.wide * 1.5);
        if (long <= start + end) continue;
        const at = (far: number): [number, number] => [from.x + ((to.x - from.x) * far) / long, from.y + ((to.y - from.y) * far) / long];
        on.beginPath();
        on.moveTo(...at(start));
        on.lineTo(...at(long - end));
        on.stroke();
      }
      for (const { at, wide, dash } of chart.trails) {
        on.lineWidth = wide;
        on.setLineDash(dashes(dash, wide));
        on.beginPath();
        trace(on, at);
        on.stroke();
      }
      on.setLineDash([]);
    }
    if (shown("spheres")) {
      // Seen from the side, what is nearer covers what is behind it.
      const order = chart.kind === "solar" && chart.tilt ? [...chart.spheres].sort((a, b) => where.get(a.id)!.y - where.get(b.id)!.y) : chart.spheres;
      for (const one of order) {
        const { x, y } = where.get(one.id)!;
        on.save();
        on.translate(x, y);
        drawSphere(on, one, ink, ground);
        on.restore();
      }
    }
    if (shown("names")) {
      const say = (item: MapWords) => words(on, item, ink);
      for (const one of chart.spheres) if (one.name) say(nameOf(chart, one, where.get(one.id)!));
      for (const title of chart.titles) say(titleWords(chart, title, where));
      chart.words.forEach(say);
    }
    pen.drawImage(layer, 0, 0, w, h);
  }

  private orbits(on: Pen, chart: Chart, where: Map<string, Spot>, ink: string): void {
    const flat = flatness(chart);
    on.strokeStyle = see(ink, 0.55);
    for (const { round, size } of chart.spheres) {
      if (!round) continue;
      const { x, y } = where.get(round.id)!;
      on.lineWidth = Math.min(3, Math.max(1.5, size / 30));
      on.beginPath();
      on.ellipse(x, y, round.far, round.far * flat, 0, 0, TAU);
      on.stroke();
    }
    chart.belts.forEach((belt, index) => drawBelt(on, belt, where.get(belt.round)!, flat, ink, chart.seed + index));
  }
}

function drawBelt(on: Pen, { far, wide, how }: Belt, { x, y }: Spot, flat: number, ink: string, seed: number): void {
  const many = Math.min(6000, Math.round((far * wide) / (how === "rocks" ? 110 : 30)));
  for (let index = 0; index < many; index += 1) {
    const angle = chance(index, 1, seed) * TAU;
    // Thickest along the middle.
    const out = far + ((chance(index, 2, seed) + chance(index, 3, seed) - 1) * wide) / 2;
    const size = how === "rocks" ? 1.5 + 6 * chance(index, 4, seed) ** 3 : 1.3;
    on.fillStyle = see(ink, how === "rocks" ? 0.45 + 0.5 * chance(index, 5, seed) : 0.5);
    disc(on, x + Math.cos(angle) * out, y + Math.sin(angle) * out * flat, size);
    on.fill();
  }
}

function drawFigure(pen: Pen, { art, x, y, size, turn = 0, flip, much, painted }: Figure, ink: string): void {
  const about = figureOf(art);
  const image = painted ? images.get(figureUrl(art)) : engraved(art, ink);
  if (!about || !image) return;
  pen.save();
  pen.translate(x, y);
  pen.rotate((turn * Math.PI) / 180);
  pen.scale(flip ? -size : size, size);
  pen.globalAlpha = much;
  pen.drawImage(image, -about.w / 2, -about.h / 2, about.w, about.h);
  pen.restore();
}

/** What lies behind everything: the night, a bright band across it, small stars, and the grid. */
function sky(chart: Chart, scale: number): Canvas {
  const { w, h, ink, seed, dust, glow } = chart;
  const [canvas, pen] = board(w * scale, h * scale);
  pen.scale(scale, scale);
  const [cx, cy] = [w / 2, h / 2];
  const round = chart.frame === "round" ? roundSize(chart) : 0;
  const night = chart.sky === "night";
  pen.save();
  if (round) {
    disc(pen, cx, cy, round);
    pen.clip();
  }
  if (night) {
    // A little of the paper's grain comes through.
    pen.globalAlpha = 0.95;
    pen.fillStyle = chart.color;
    pen.fillRect(0, 0, w, h);
    const dark = pen.createRadialGradient(cx, cy, Math.min(w, h) * 0.25, cx, cy, Math.hypot(cx, cy));
    dark.addColorStop(0, "rgba(0,0,0,0)");
    dark.addColorStop(1, "rgba(0,0,0,0.4)");
    pen.fillStyle = dark;
    pen.fillRect(0, 0, w, h);
    pen.globalAlpha = 1;
  }
  const lean = -0.35 - chance(seed, 1, 9) * 0.5;
  /** How far into the bright band a point is, from 0 to 1. */
  const band = (x: number, y: number) => {
    const [dx, dy] = [(x - cx) / h, (y - cy) / h];
    const off = -dx * Math.sin(lean) + dy * Math.cos(lean) + 0.13 * drift(dx * 1.6, 0, seed);
    return Math.exp(-((off / 0.17) ** 2));
  };
  if (glow) {
    const [fine, wide, high] = [6, Math.ceil(w / 6), Math.ceil(h / 6)];
    const [cloud, on] = board(wide, high);
    const all = on.createImageData(wide, high);
    const tint = rgb(chart.glowColor);
    for (let y = 0; y < high; y += 1) {
      for (let x = 0; x < wide; x += 1) {
        const [px, py] = [x * fine, y * fine];
        const rough = 0.55 + 0.45 * (drift(px / 260, py / 260, seed) + 0.5 * drift(px / 110, py / 110, seed + 1) + 0.25 * drift(px / 45, py / 45, seed + 2));
        const at = (y * wide + x) * 4;
        const much = Math.max(0, band(px, py) * rough) + 0.1 * Math.max(0, rough - 0.5);
        const pale = Math.min(1, much * much * 0.7);
        for (let one = 0; one < 3; one += 1) all.data[at + one] = tint[one] + (255 - tint[one]) * (night ? pale : 0);
        all.data[at + 3] = Math.min(1, much * glow * (night ? 0.95 : 0.6)) * 255;
      }
    }
    on.putImageData(all, 0, 0);
    pen.imageSmoothingQuality = "high";
    pen.drawImage(cloud, 0, 0, wide * fine, high * fine);
  }
  const many = Math.round(dust * 2600 * ((w * h) / (2700 * 1900)));
  for (let index = 0; index < many * (glow ? 2 : 1); index += 1) {
    const [x, y] = [chance(index, 1, seed) * w, chance(index, 2, seed) * h];
    // The second half only gathers in the band.
    if (index >= many && chance(index, 3, seed) > band(x, y)) continue;
    const bright = chance(index, 4, seed);
    pen.fillStyle = see(night && index % 7 === 0 ? "#bcd2ff" : ink, 0.25 + 0.6 * bright * (night ? 1 : 0.5));
    disc(pen, x, y, 0.9 + 2.3 * bright ** 6);
    pen.fill();
  }
  const drawn = chart.grid === "astrolabe" && tinted(ASTROLABE, ink, ink);
  if (drawn) {
    const far = (round || Math.min(w, h) * 0.5) * 0.94;
    pen.globalAlpha = 0.5;
    pen.imageSmoothingQuality = "high";
    pen.drawImage(drawn, cx - far, cy - far, far * 2, far * 2);
    pen.globalAlpha = 1;
  }
  if (chart.grid === true) {
    pen.strokeStyle = see(ink, 0.26);
    pen.lineWidth = 2;
    const far = round || Math.hypot(cx, cy);
    const step = (round || Math.min(w, h) * 0.465) / 4;
    for (let out = step; out < far - 1; out += step) {
      disc(pen, cx, cy, out);
      pen.stroke();
    }
    for (let index = 0; index < 24; index += 1) {
      const angle = (index * TAU) / 24;
      const from = index % 2 ? step : index % 6 ? step / 3 : 0;
      pen.beginPath();
      pen.moveTo(cx + Math.cos(angle) * from, cy + Math.sin(angle) * from);
      pen.lineTo(cx + Math.cos(angle) * far, cy + Math.sin(angle) * far);
      pen.stroke();
    }
  }
  pen.restore();
  if (round) {
    pen.strokeStyle = ink;
    for (const [out, wide] of [[round * 0.992, 5], [round * 0.962, 2.5]]) {
      pen.lineWidth = wide;
      disc(pen, cx, cy, out);
      pen.stroke();
    }
    for (let degree = 0; degree < 360; degree += 1) {
      const angle = (degree * TAU) / 360;
      const from = degree % 10 ? (degree % 5 ? 0.98 : 0.972) : 0.962;
      pen.lineWidth = degree % 10 ? 2 : 3.5;
      pen.beginPath();
      pen.moveTo(cx + Math.cos(angle) * round * from, cy + Math.sin(angle) * round * from);
      pen.lineTo(cx + Math.cos(angle) * round * 0.992, cy + Math.sin(angle) * round * 0.992);
      pen.stroke();
    }
  }
  return canvas;
}

/** The chart's picture, for the book. */
export async function drawnChart(chart: Chart): Promise<Uint8Array> {
  await prepareChart(chart);
  const canvas = document.createElement("canvas");
  new ChartPainter(SHEET / Math.max(chart.w, chart.h)).paint(canvas, chart);
  return jpeg(canvas);
}
