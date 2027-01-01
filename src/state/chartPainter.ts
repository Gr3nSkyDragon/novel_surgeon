import { figureOf, flatness, isPainted, spots, titleSpot, type Belt, type Chart, type Dash, type Figure, type Sphere, type Spot } from "../model/charts";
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

const loading = new Map<string, Promise<unknown>>();
const images = new Map<string, HTMLImageElement>();
const inked = new Map<string, Canvas>();
const planetUrl = (look: string) => `/charts/planets/${look}.webp`;
export const figureUrl = (id: string) => `/charts/figures/${id}.webp`;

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

/** Fetches whatever a chart needs that isn't here yet. */
export async function prepareChart(chart: Chart): Promise<void> {
  const fonts = new Set([...chart.words.map(({ font }) => font), ...(chart.titles.length || chart.spheres.some(({ name }) => name) ? [chart.font] : [])]);
  if (fonts.size) fonts.add(SPARE_FONT);
  const urls = new Set([...chart.spheres.filter(({ look }) => isPainted(look)).map(({ look }) => planetUrl(look)), ...chart.figures.map(({ art }) => figureUrl(art))]);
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
function points(pen: Pen, count: number, far: number, near: number, from = -Math.PI / 2): void {
  pen.beginPath();
  for (let index = 0; index < count * 2; index += 1) {
    const [angle, out] = [from + (index * Math.PI) / count, index % 2 ? near : far];
    pen.lineTo(Math.cos(angle) * out, Math.sin(angle) * out);
  }
  pen.closePath();
}
function halo(pen: Pen, r: number, color: string, much: number, from = 0): void {
  const fade = pen.createRadialGradient(0, 0, from, 0, 0, r);
  fade.addColorStop(0, see(color, much));
  fade.addColorStop(0.35, see(color, much * 0.35));
  fade.addColorStop(1, see(color, 0));
  pen.fillStyle = fade;
  disc(pen, 0, 0, r);
  pen.fill();
}

/** Anything in the sky, around 0, 0. `ground` is the color behind it. */
export function drawSphere(pen: Pen, { look, size, color, turn = 0, ring }: Pick<Sphere, "look" | "size" | "color" | "turn" | "ring">, ink: string, ground: string): void {
  const r = size / 2;
  const main = color ?? ink;
  const fine = Math.max(1, r * 0.045);
  pen.save();
  pen.rotate((turn * Math.PI) / 180);
  [pen.fillStyle, pen.strokeStyle, pen.lineWidth, pen.lineCap, pen.lineJoin] = [main, main, fine, "round", "round"];
  const star = (count: number, near: number) => (points(pen, count, r, r * near), pen.fill());
  const draw: Record<string, () => void> = {
    dot: () => (disc(pen, 0, 0, r * 0.55), pen.fill()),
    four: () => star(4, 0.2),
    five: () => star(5, 0.4),
    six: () => star(6, 0.36),
    eight: () => {
      points(pen, 4, r * 0.66, r * 0.16, -Math.PI / 4);
      pen.fill();
      star(4, 0.17);
    },
    burst: () => {
      // One side of each point is dark and the other open, as engravers drew them.
      for (const [far, from] of [[0.7, -Math.PI / 4], [1, -Math.PI / 2]]) {
        for (let index = 0; index < 4; index += 1) {
          const angle = from + (index * Math.PI) / 2;
          const tip = [Math.cos(angle) * r * far, Math.sin(angle) * r * far];
          for (const side of [-1, 1]) {
            const near = angle + (side * Math.PI) / 4;
            pen.beginPath();
            pen.moveTo(0, 0);
            pen.lineTo(tip[0], tip[1]);
            pen.lineTo(Math.cos(near) * r * 0.24, Math.sin(near) * r * 0.24);
            pen.closePath();
            pen.fillStyle = side > 0 ? main : ground;
            pen.fill();
            pen.stroke();
          }
        }
      }
    },
    ringed: () => {
      disc(pen, 0, 0, r * 0.42);
      pen.fill();
      pen.lineWidth = r * 0.12;
      disc(pen, 0, 0, r * 0.82);
      pen.stroke();
    },
    double: () => {
      disc(pen, 0, 0, r * 0.5);
      pen.fill();
      pen.lineWidth = r * 0.16;
      pen.beginPath();
      pen.moveTo(-r, 0);
      pen.lineTo(r, 0);
      pen.stroke();
    },
    glow: () => {
      halo(pen, r, main, 0.9);
      pen.fillStyle = mix(main, "#ffffff", 0.6);
      disc(pen, 0, 0, r * 0.2);
      pen.fill();
    },
    flare: () => {
      halo(pen, r * 0.75, main, 0.8);
      pen.fillStyle = mix(main, "#ffffff", 0.5);
      star(4, 0.07);
      disc(pen, 0, 0, r * 0.2);
      pen.fill();
    },
    sun: () => {
      points(pen, 16, r, r * 0.74);
      pen.fill();
      pen.fillStyle = ground;
      disc(pen, 0, 0, r * 0.7);
      pen.fill();
      pen.fillStyle = main;
      disc(pen, 0, 0, r * 0.62);
      pen.fill();
    },
    rays: () => {
      for (let index = 0; index < 16; index += 1) {
        pen.save();
        pen.rotate((index * TAU) / 16);
        pen.beginPath();
        pen.moveTo(r * 0.5, -r * 0.085);
        if (index % 2) {
          pen.bezierCurveTo(r * 0.64, -r * 0.16, r * 0.72, r * 0.07, r * 0.9, 0);
          pen.bezierCurveTo(r * 0.74, r * 0.16, r * 0.64, 0, r * 0.5, r * 0.085);
        } else {
          pen.lineTo(r, 0);
          pen.lineTo(r * 0.5, r * 0.085);
        }
        pen.fill();
        pen.restore();
      }
      disc(pen, 0, 0, r * 0.47);
      pen.fillStyle = color ?? ground;
      pen.fill();
      pen.lineWidth = r * 0.03;
      pen.stroke();
      disc(pen, 0, 0, r * 0.4);
      pen.strokeStyle = color ? mix(color, "#000000", 0.35) : ink;
      pen.stroke();
    },
    ball: () => {
      halo(pen, r, main, 0.9, r * 0.4);
      const fire = pen.createRadialGradient(0, 0, 0, 0, 0, r * 0.55);
      fire.addColorStop(0, mix(main, "#ffffff", 0.85));
      fire.addColorStop(0.7, mix(main, "#ffffff", 0.25));
      fire.addColorStop(1, main);
      pen.fillStyle = fire;
      disc(pen, 0, 0, r * 0.55);
      pen.fill();
    },
    hole: () => {
      halo(pen, r, main, 0.55, r * 0.2);
      const half = (from: number) => {
        for (let index = 0; index < 7; index += 1) {
          pen.strokeStyle = see(mix(main, "#ffffff", index / 9), 0.85);
          pen.lineWidth = r * 0.045;
          pen.beginPath();
          pen.ellipse(0, 0, r * (0.98 - index * 0.06), r * (0.27 - index * 0.022), 0, from, from + Math.PI);
          pen.stroke();
        }
      };
      half(Math.PI);
      pen.fillStyle = "#050507";
      disc(pen, 0, 0, r * 0.42);
      pen.fill();
      pen.strokeStyle = mix(main, "#ffffff", 0.5);
      pen.lineWidth = r * 0.04;
      pen.stroke();
      half(0);
    },
    cluster: () => {
      for (let index = 0; index < 70; index += 1) {
        const [angle, out] = [chance(index, 1, 7) * TAU, chance(index, 2, 7) ** 1.5 * r * 0.95];
        disc(pen, Math.cos(angle) * out, Math.sin(angle) * out, r * (0.018 + 0.045 * chance(index, 3, 7) ** 3));
        pen.fill();
      }
    },
    cloud: () => {
      for (let index = 0; index < 16; index += 1) {
        const [angle, out] = [chance(index, 1, 21) * TAU, chance(index, 2, 21) * r * 0.5];
        pen.save();
        pen.translate(Math.cos(angle) * out, Math.sin(angle) * out * 0.7);
        halo(pen, r * (0.25 + 0.25 * chance(index, 3, 21)), index % 4 ? main : mix(main, "#ffffff", 0.5), 0.34);
        pen.restore();
      }
      pen.fillStyle = mix(main, "#ffffff", 0.6);
      for (let index = 0; index < 7; index += 1) {
        disc(pen, (chance(index, 4, 21) - 0.5) * r, (chance(index, 5, 21) - 0.5) * r * 0.7, r * 0.02);
        pen.fill();
      }
    },
    spiral: () => {
      pen.scale(1, 0.62);
      halo(pen, r * 0.45, main, 0.95);
      for (let index = 0; index < 420; index += 1) {
        const along = chance(index, 1, 5) ** 0.8;
        const stray = (chance(index, 2, 5) - 0.5) * (0.5 + along * 0.3);
        const angle = (index % 2) * Math.PI + along * 5.4 + stray;
        pen.fillStyle = see(index % 5 ? main : mix(main, "#ffffff", 0.6), 0.9 - along * 0.55);
        disc(pen, Math.cos(angle) * r * (0.1 + along * 0.88), Math.sin(angle) * r * (0.1 + along * 0.88), r * (0.008 + 0.022 * chance(index, 3, 5)));
        pen.fill();
      }
    },
    comet: () => {
      for (let index = -3; index <= 3; index += 1) {
        const far = r * (1 - Math.abs(index) * 0.12);
        const fade = pen.createLinearGradient(-r * 0.6, 0, far, 0);
        fade.addColorStop(0, main);
        fade.addColorStop(1, see(main, 0));
        pen.strokeStyle = fade;
        pen.lineWidth = r * 0.04;
        pen.beginPath();
        pen.moveTo(-r * 0.65, index * r * 0.05);
        pen.quadraticCurveTo(0, index * r * 0.1, far, index * r * 0.16);
        pen.stroke();
      }
      pen.fillStyle = main;
      disc(pen, -r * 0.72, 0, r * 0.2);
      pen.fill();
    },
  };
  if (draw[look]) draw[look]();
  else {
    const half = (from: number) => {
      pen.save();
      pen.rotate(-0.3);
      pen.strokeStyle = color ?? ink;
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
    planet(pen, look, ring ? r * 0.62 : r, color, ink, ground);
    if (ring) half(0);
  }
  pen.restore();
}

function planet(pen: Pen, look: string, r: number, color: string | undefined, ink: string, ground: string): void {
  if (isPainted(look)) {
    const image = images.get(planetUrl(look));
    if (image) pen.drawImage(image, -r, -r, r * 2, r * 2);
    return;
  }
  const line = color ? mix(color, "#101014", 0.55) : ink;
  const soft = look === "smooth" || look === "gas";
  const base = color ?? (soft ? ink : ground);
  pen.save();
  disc(pen, 0, 0, r);
  pen.fillStyle = base;
  pen.fill();
  pen.clip();
  [pen.strokeStyle, pen.fillStyle, pen.lineWidth] = [line, line, Math.max(1, r * 0.035)];
  /** A line across it that bows as it goes around. */
  const belt = (at: number, wide: number, much: number) => {
    pen.globalAlpha = much;
    pen.lineWidth = r * wide;
    pen.beginPath();
    pen.ellipse(0, at * r - r * 0.18, r * 1.05, r * 0.3, 0, 0.1, Math.PI - 0.1);
    pen.stroke();
    pen.globalAlpha = 1;
  };
  /** Engraved shade down one side. */
  const shade = (from: number) => {
    pen.lineWidth = Math.max(1, r * 0.028);
    for (let at = -0.96; at < 1; at += 0.085) {
      const wide = Math.sqrt(1 - at * at);
      const start = wide * from + 0.06 * Math.sin(at * 40);
      if (start >= wide) continue;
      pen.beginPath();
      pen.moveTo(start * r, at * r);
      pen.lineTo(wide * r, at * r);
      pen.stroke();
    }
  };
  if (look === "plain") shade(0.25);
  else if (look === "bands" || look === "storm") {
    for (const [at, wide] of [[-0.62, 0.05], [-0.4, 0.14], [-0.12, 0.05], [0.12, 0.17], [0.42, 0.06], [0.64, 0.1]]) belt(at, wide, 0.85);
    if (look === "storm") {
      pen.fillStyle = base;
      pen.beginPath();
      pen.ellipse(-r * 0.28, r * 0.3, r * 0.3, r * 0.17, 0, 0, TAU);
      pen.fill();
      pen.lineWidth = r * 0.04;
      pen.stroke();
      pen.beginPath();
      pen.ellipse(-r * 0.28, r * 0.3, r * 0.15, r * 0.07, 0, 0, TAU);
      pen.stroke();
    }
  } else if (look === "craters") {
    for (const [x, y, wide] of [[-0.35, -0.35, 0.24], [0.3, -0.52, 0.13], [0.18, 0.12, 0.3], [-0.5, 0.28, 0.15], [-0.1, 0.62, 0.17], [0.62, 0.42, 0.14], [-0.02, -0.75, 0.08], [0.66, -0.14, 0.1], [-0.74, -0.06, 0.08]]) {
      pen.lineWidth = r * 0.03;
      disc(pen, x * r, y * r, wide * r);
      pen.stroke();
      pen.lineWidth = r * 0.07;
      pen.beginPath();
      pen.arc(x * r, y * r, wide * r * 0.86, Math.PI * 0.85, Math.PI * 1.65);
      pen.stroke();
    }
  } else if (look === "land") {
    pen.globalAlpha = 0.75;
    for (const [x, y, wide, seed] of [[-0.45, -0.3, 0.42, 3], [0.45, 0.05, 0.38, 8], [-0.15, 0.62, 0.3, 14], [0.35, -0.72, 0.2, 31], [-0.8, 0.35, 0.16, 40]]) {
      pen.beginPath();
      for (let step = 0; step < 40; step += 1) {
        const angle = (step / 40) * TAU;
        const out = wide * (1 + 0.55 * drift(Math.cos(angle) * 1.7 + seed, Math.sin(angle) * 1.7 + seed, 2) + 0.2 * drift(Math.cos(angle) * 5 + seed, Math.sin(angle) * 5, 4));
        pen.lineTo((x + Math.cos(angle) * out) * r, (y + Math.sin(angle) * out) * r);
      }
      pen.fill();
    }
    pen.globalAlpha = 1;
  } else if (look === "crescent") {
    pen.fillStyle = color ? mix(color, "#0a0c14", 0.82) : ground;
    pen.fillRect(-r, -r, 2 * r, 2 * r);
    pen.fillStyle = color ?? ink;
    pen.beginPath();
    pen.arc(0, 0, r, Math.PI / 2, Math.PI * 1.5);
    pen.ellipse(0, 0, r * 0.5, r, 0, Math.PI * 1.5, Math.PI / 2, true);
    pen.fill();
  }
  if (soft) {
    if (look === "gas") {
      for (const [at, wide, tint] of [[-0.66, 0.18, "#ffffff"], [-0.36, 0.13, "#2a1a14"], [-0.08, 0.2, "#ffffff"], [0.2, 0.16, "#2a1a14"], [0.48, 0.12, "#ffffff"], [0.7, 0.14, "#2a1a14"]] as const) {
        pen.strokeStyle = tint;
        belt(at, wide, 0.26);
      }
    }
    const light = pen.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.05, -r * 0.15, -r * 0.15, r * 1.25);
    light.addColorStop(0, "rgba(255,255,255,0.55)");
    light.addColorStop(0.35, "rgba(255,255,255,0)");
    light.addColorStop(0.55, "rgba(6,8,20,0.1)");
    light.addColorStop(1, "rgba(6,8,20,0.82)");
    pen.fillStyle = light;
    pen.fillRect(-r, -r, 2 * r, 2 * r);
  } else if (color && look !== "crescent") {
    const dark = pen.createLinearGradient(-r, -r, r, r);
    dark.addColorStop(0.45, "rgba(6,8,20,0)");
    dark.addColorStop(1, "rgba(6,8,20,0.45)");
    pen.fillStyle = dark;
    pen.fillRect(-r, -r, 2 * r, 2 * r);
  }
  pen.restore();
  if (!soft) {
    pen.strokeStyle = line;
    pen.lineWidth = Math.max(1, r * 0.05);
    disc(pen, 0, 0, r - pen.lineWidth / 2);
    pen.stroke();
  }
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
  if (chart.grid) {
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
