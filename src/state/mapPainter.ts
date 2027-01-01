import { bodyOf, drawOrder, SHEET, startsAsSea, type Body, type MapDrawing, type MapLine, type MapStamp, type MapWords, type Paper, ripsOn, type Rub, type Stroke, TORN } from "../model/mapDrawing";
import { bodyFor, stampOf } from "../model/mapStamps";
import { ownStamp } from "./ownStamps";

/**
 * Draws a map: the sheet, the sea, then everything in ink on a layer of its
 * own. A stamp first rubs out the ink where it is solid, so a mountain hides
 * the one behind it and the paper still shows through both.
 */
type Canvas = HTMLCanvasElement;
type Pen = CanvasRenderingContext2D;
const board = (w: number, h: number): [Canvas, Pen] => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  return [canvas, canvas.getContext("2d", { willReadFrequently: false })!];
};

/* ---------- What it is drawn with ---------- */

export type Look = { url: string; w: number; h: number; plain: boolean; body: Body };
export function lookOf(id: string): Look | null {
  const known = stampOf(id);
  if (known) return { url: `/maps/stamps/${id}.webp`, w: known.w, h: known.h, plain: true, body: bodyFor(known.group) };
  const own = ownStamp(id);
  return own ? { ...own, body: "whole" } : null;
}

/** `pad` is how much room there is around it, which smudged ink needs. */
type Ready = { ink: Canvas; body: Canvas | null; w: number; h: number; pad: number };
const ready = new Map<string, Promise<Ready | null>>();
const got = new Map<string, Ready>();

async function picture(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function readyStamp(id: string, color: string): Promise<Ready | null> {
  const look = lookOf(id);
  if (!look) return Promise.resolve(null);
  const key = `${id} ${look.plain ? color : ""}`;
  let making = ready.get(key);
  if (!making) {
    making = makeStamp(look, color).then((stamp) => (got.set(key, stamp), stamp));
    // One that failed to load is tried again the next time.
    making.catch(() => ready.delete(key));
    ready.set(key, making);
  }
  return making;
}

async function makeStamp({ url, w, h, plain, body: how }: Look, color: string): Promise<Ready> {
  const image = await picture(url);
  const [ink, pen] = board(image.naturalWidth, image.naturalHeight);
  pen.drawImage(image, 0, 0);
  const dots = pen.getImageData(0, 0, ink.width, ink.height);
  const dark = new Uint8ClampedArray(ink.width * ink.height);
  for (let at = 0; at < dark.length; at += 1) dark[at] = dots.data[at * 4 + 3];
  let body: Canvas | null = null;
  if (how !== "none") {
    const solid = bodyOf(dark, ink.width, ink.height, how);
    const [canvas, on] = board(ink.width, ink.height);
    const mask = on.createImageData(canvas.width, canvas.height);
    for (let at = 0; at < solid.length; at += 1) mask.data[at * 4 + 3] = solid[at];
    on.putImageData(mask, 0, 0);
    body = canvas;
  }
  if (plain) {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
    for (let at = 0; at < dots.data.length; at += 4) {
      // White inside a stamp is paper, not ink.
      const light = (dots.data[at] + dots.data[at + 1] + dots.data[at + 2]) / 765;
      dots.data[at + 3] *= 1 - light;
      [dots.data[at], dots.data[at + 1], dots.data[at + 2]] = [r, g, b];
    }
    pen.putImageData(dots, 0, 0);
  }
  return { ink, body, w, h, pad: 0 };
}

/* ---------- Touching up ---------- */

/** Each pass is only worked out once: the next one starts from where it left the stamp. */
const rubbed = new WeakMap<Rub, Map<Ready, Ready>>();
function withRubs(stamp: Ready, rubs: Rub[] = []): Ready {
  let now = stamp;
  for (const rub of rubs) {
    let done = rubbed.get(rub);
    if (!done) rubbed.set(rub, (done = new Map()));
    let next = done.get(now);
    if (!next) done.set(now, (next = rubStamp(now, rub)));
    now = next;
  }
  return now;
}

function copied(from: Canvas, room = 0): [Canvas, Pen] {
  const [canvas, pen] = board(from.width + 2 * room, from.height + 2 * room);
  pen.drawImage(from, room, room);
  return [canvas, pen];
}

function rubStamp(stamp: Ready, rub: Rub): Ready {
  const fine = stamp.ink.width / (stamp.w + 2 * stamp.pad);
  const room = rub.how === "erase" || stamp.pad ? 0 : Math.round(Math.max(stamp.ink.width, stamp.ink.height) * 0.4);
  const pad = stamp.pad + room / fine;
  const [ink, pen] = copied(stamp.ink, room);
  let body = stamp.body && room ? copied(stamp.body, room)[0] : stamp.body;
  const wide = rub.wide * fine;
  const at = rub.at.map((value, index) => (value + (index % 2 ? stamp.h : stamp.w) / 2 + pad) * fine);
  if (rub.how === "smudge") smudge(ink, pen, at, wide, rub.much);
  else {
    const [mask, on] = board(ink.width, ink.height);
    // Firm in the middle and soft at the rim.
    on.filter = `blur(${Math.max(0.5, wide * 0.1)}px)`;
    on.globalAlpha = rub.how === "erase" ? rub.much : 1;
    brush(on, { at, wide: wide * 0.85 });
    const wipe = (from: Pen) => {
      from.globalCompositeOperation = "destination-out";
      from.drawImage(mask, 0, 0);
    };
    if (rub.how === "erase") {
      wipe(pen);
      if (body) {
        const [left, over] = copied(body);
        wipe(over);
        body = left;
      }
    } else {
      const [soft, over] = board(ink.width, ink.height);
      over.filter = `blur(${Math.max(0.6, rub.much * Math.min(14, wide * 0.16))}px)`;
      over.drawImage(ink, 0, 0);
      over.filter = "none";
      over.globalCompositeOperation = "destination-in";
      over.drawImage(mask, 0, 0);
      wipe(pen);
      pen.globalCompositeOperation = "lighter";
      pen.drawImage(soft, 0, 0);
    }
  }
  return { ...stamp, ink, body, pad };
}

/** Drags the ink along, as a finger does: at each step, some of what was under it comes too. */
function smudge(ink: Canvas, pen: Pen, at: number[], wide: number, much: number): void {
  const size = Math.max(2, Math.ceil(wide));
  const [tip, round] = board(size, size);
  const fade = round.createRadialGradient(size / 2, size / 2, size * 0.2, size / 2, size / 2, size / 2);
  fade.addColorStop(0, "#000");
  fade.addColorStop(1, "transparent");
  round.fillStyle = fade;
  round.fillRect(0, 0, size, size);
  const [held, hold] = board(size, size);
  const gap = Math.max(1, size / 12);
  const keep = 0.45 + 0.5 * much;
  let [x, y] = at;
  for (let i = 2; i < at.length; i += 2) {
    const [sx, sy] = [x, y];
    const steps = Math.ceil(Math.hypot(at[i] - sx, at[i + 1] - sy) / gap);
    for (let step = 1; step <= steps; step += 1) {
      const [nx, ny] = [sx + ((at[i] - sx) * step) / steps, sy + ((at[i + 1] - sy) * step) / steps];
      hold.globalCompositeOperation = "copy";
      hold.drawImage(ink, x - size / 2, y - size / 2, size, size, 0, 0, size, size);
      hold.globalCompositeOperation = "destination-in";
      hold.drawImage(tip, 0, 0);
      pen.globalAlpha = keep;
      pen.globalCompositeOperation = "destination-out";
      pen.drawImage(tip, nx - size / 2, ny - size / 2);
      pen.globalCompositeOperation = "lighter";
      pen.drawImage(held, nx - size / 2, ny - size / 2);
      [x, y] = [nx, ny];
    }
  }
}

const sheets = new Map<string, Promise<HTMLImageElement>>();
const sheetsGot = new Map<string, HTMLImageElement>();
const fonts = new Map<string, Promise<unknown>>();
export const familyOf = (font: string) => `Map ${font}`;
export function loadMapFont(font: string): Promise<unknown> {
  let loading = fonts.get(font);
  if (!loading) {
    loading = new FontFace(familyOf(font), `url(/fonts/dropcaps/${font}.ttf)`).load().then((face) => document.fonts.add(face));
    loading.catch(() => fonts.delete(font));
    fonts.set(font, loading);
  }
  return loading;
}

/** Fetches whatever a drawing needs that isn't here yet. */
export async function prepare(drawing: MapDrawing): Promise<void> {
  const { sheet } = drawing.paper;
  let paper = sheets.get(sheet);
  if (!paper) {
    paper = picture(`/maps/paper/${sheet}.webp`).then((image) => (sheetsGot.set(sheet, image), image));
    paper.catch(() => sheets.delete(sheet));
    sheets.set(sheet, paper);
  }
  const stamps = new Set(drawing.items.flatMap((item) => (item.kind === "stamp" ? [item.stamp] : [])));
  const words = new Set(drawing.items.flatMap((item) => (item.kind === "words" ? [item.font] : [])));
  await Promise.all([paper, ...[...stamps].map((id) => readyStamp(id, drawing.ink)), ...[...words].map(loadMapFont)]);
}

/* ---------- Chance that comes out the same every time ---------- */

const chance = (x: number, y: number, seed: number) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
/** Wanders smoothly between -1 and 1. */
function drift(x: number, y: number, seed: number): number {
  const [cx, cy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - cx, y - cy];
  const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const top = chance(cx, cy, seed) * (1 - sx) + chance(cx + 1, cy, seed) * sx;
  const low = chance(cx, cy + 1, seed) * (1 - sx) + chance(cx + 1, cy + 1, seed) * sx;
  return (top * (1 - sy) + low * sy) * 2 - 1;
}

/* ---------- The painter ---------- */

export class MapPainter {
  /** How many dots of the canvas to one of the sheet. */
  constructor(readonly scale: number) {}
  private paperKey = "";
  private paper: Canvas | null = null;
  private edges: Canvas | null = null;
  private seaFor: { strokes: Stroke[]; key: string } | null = null;
  private land: Canvas | null = null;
  private seaInk: Canvas | null = null;
  private wash: Canvas | null = null;
  private layer: Canvas | null = null;

  /** Everything it needs must be there: see prepare. */
  paint(canvas: Canvas, drawing: MapDrawing): void {
    const { scale } = this;
    const [w, h] = [Math.round(drawing.w * scale), Math.round(drawing.h * scale)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    const pen = canvas.getContext("2d")!;
    this.readyPaper(drawing.paper, w, h);
    this.readySea(drawing, w, h);
    pen.globalCompositeOperation = "source-over";
    pen.drawImage(this.paper!, 0, 0);
    const look = (stamp: MapStamp) => {
      const clean = got.get(`${stamp.stamp} ${lookOf(stamp.stamp)?.plain === false ? "" : drawing.ink}`);
      return clean && withRubs(clean, stamp.rubs);
    };
    const order = drawOrder(drawing.items, (stamp) => stamp.y + ((look(stamp)?.h ?? 0) * stamp.size) / 2);
    if (this.wash) {
      // What stands over the water isn't the color of it, but ships are in it.
      const [wash, on] = board(w, h);
      on.drawImage(this.wash, 0, 0);
      on.scale(scale, scale);
      on.globalCompositeOperation = "destination-out";
      for (const item of order) {
        const body = item.kind === "stamp" && stampOf(item.stamp)?.group.kind !== "marks" && look(item)?.body;
        if (body) put(on, item as MapStamp, look(item as MapStamp)!, body);
      }
      pen.globalCompositeOperation = "multiply";
      pen.drawImage(wash, 0, 0);
      pen.globalCompositeOperation = "source-over";
    }
    if (!this.layer || this.layer.width !== w || this.layer.height !== h) [this.layer] = board(w, h);
    const on = this.layer.getContext("2d")!;
    on.setTransform(1, 0, 0, 1, 0, 0);
    on.clearRect(0, 0, w, h);
    if (this.seaInk) on.drawImage(this.seaInk, 0, 0);
    this.rivers(on, drawing, w, h);
    on.setTransform(scale, 0, 0, scale, 0, 0);
    on.imageSmoothingQuality = "high";
    for (const item of order) {
      if (item.kind === "line" && item.line !== "river") line(on, item, drawing.ink);
      else if (item.kind === "words") words(on, item, drawing.ink);
      else if (item.kind === "stamp") {
        const stamp = look(item);
        if (!stamp) continue;
        if (stamp.body) {
          on.globalCompositeOperation = "destination-out";
          put(on, item, stamp, stamp.body);
          on.globalCompositeOperation = "source-over";
        }
        put(on, item, stamp, stamp.ink);
      }
    }
    pen.drawImage(this.layer, 0, 0);
    if (this.edges) pen.drawImage(this.edges, 0, 0);
  }

  private rivers(on: Pen, drawing: MapDrawing, w: number, h: number): void {
    const rivers = drawing.items.filter((item): item is MapLine => item.kind === "line" && item.line === "river");
    if (!rivers.length) return;
    const [canvas, pen] = board(w, h);
    pen.scale(this.scale, this.scale);
    for (const river of rivers) line(pen, river, drawing.ink);
    // A river ends where the sea begins.
    if (this.land) {
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.globalCompositeOperation = "destination-in";
      pen.drawImage(this.land, 0, 0);
    }
    on.drawImage(canvas, 0, 0);
  }

  private readyPaper(paper: Paper, w: number, h: number): void {
    const key = JSON.stringify([paper, w, h]);
    if (key === this.paperKey) return;
    this.paperKey = key;
    const [canvas, pen] = board(w, h);
    const sheet = sheetsGot.get(paper.sheet);
    pen.imageSmoothingQuality = "high";
    const clean = TORN[paper.sheet];
    if (sheet) {
      // Lies the way the map does, and covers it. One with an outline of its own shows all of that, when the edges are torn.
      const whole = !!clean && paper.edge !== "straight";
      const [left, top, right, bottom] = whole || !clean ? [0, 0, 1, 1] : clean;
      const [fw, fh] = [sheet.naturalWidth * (right - left), sheet.naturalHeight * (bottom - top)];
      const turned = h > w !== fh > fw && fh !== fw;
      const [aw, ah] = turned ? [h, w] : [w, h];
      const cover = Math.max(aw / fw, ah / fh);
      const [pw, ph] = whole ? [aw, ah] : [fw * cover, fh * cover];
      pen.save();
      pen.translate(w / 2, h / 2);
      if (turned) pen.rotate(Math.PI / 2);
      pen.drawImage(sheet, sheet.naturalWidth * left, sheet.naturalHeight * top, fw, fh, -pw / 2, -ph / 2, pw, ph);
      pen.restore();
    }
    const [speck, one] = board(1, 1);
    one.drawImage(canvas, 0, 0, 1, 1);
    const shade = [...one.getImageData(0, 0, speck.width, 1).data].slice(0, 3);
    pen.fillStyle = `rgb(${shade.join()})`;
    pen.globalCompositeOperation = "destination-over";
    if (!clean) pen.fillRect(0, 0, w, h);
    pen.globalCompositeOperation = "destination-out";
    pen.save();
    pen.scale(this.scale, this.scale);
    pen.fillStyle = "#000";
    for (const at of ripsOn(w / this.scale, h / this.scale, paper)) {
      pen.beginPath();
      for (let i = 0; i < at.length; i += 2) pen.lineTo(at[i], at[i + 1]);
      pen.fill();
    }
    pen.restore();
    this.edges = clean || paper.rips || paper.edge !== "straight" ? this.makeEdges(pen, w, h, paper, shade) : null;
    pen.globalCompositeOperation = "destination-over";
    pen.fillRect(0, 0, w, h);
    pen.globalCompositeOperation = "source-over";
    if (paper.tone) {
      pen.globalCompositeOperation = paper.tone > 0 ? "screen" : "multiply";
      pen.globalAlpha = Math.abs(paper.tone) * 0.75;
      pen.fillStyle = paper.tone > 0 ? "#b9ab90" : "#8a6a44";
      pen.fillRect(0, 0, w, h);
      pen.globalAlpha = 1;
      pen.globalCompositeOperation = "source-over";
    }
    pen.save();
    pen.scale(this.scale, this.scale);
    const [sw, sh] = [w / this.scale, h / this.scale];
    folds(pen, sw, sh, paper.folds);
    stains(pen, sw, sh, paper.stains);
    pen.restore();
    this.paper = canvas;
  }

  /** What lies past the edges and in the rips, in white, and the worn or burnt paper beside it. */
  private makeEdges(sheet: Pen, w: number, h: number, { sheet: name, edge, tear }: Paper, shade: number[]): Canvas {
    const [canvas, pen] = board(w, h);
    const { scale } = this;
    const dots = pen.createImageData(w, h);
    const gone = dots.data;
    const from = sheet.getImageData(0, 0, w, h).data;
    for (let at = 3; at < gone.length; at += 4) gone[at] = 255 - from[at];
    if (edge !== "straight" && !TORN[name]) {
      const seed = tear * 10;
      const reach = 54 * scale;
      for (let y = 0; y < h; y += 1)
        for (let x = 0; x < w; x += 1) {
          const far = Math.min(x, y, w - 1 - x, h - 1 - y);
          // Nothing happens in the middle.
          if (far > reach) x = Math.max(x, Math.floor(w - reach) - 2);
          else {
            const [sx, sy] = [x / scale, y / scale];
            const rough = drift(sx / 90, sy / 90, seed + 5) * 14 + drift(sx / 26, sy / 26, seed + 6) * 7 + drift(sx / 7, sy / 7, seed + 7) * 3;
            if (far / scale < 27 + rough) gone[(y * w + x) * 4 + 3] = 255;
          }
        }
    }
    // How far each dot is from where the paper ends.
    const far = new Float32Array(w * h).fill(1e6);
    const near = (at: number, other: number, by: number) => {
      if (far[other] + by < far[at]) far[at] = far[other] + by;
    };
    for (let at = 0; at < far.length; at += 1) {
      const x = at % w;
      if (gone[at * 4 + 3] > 127) far[at] = 0;
      if (x) near(at, at - 1, 1);
      if (at >= w) {
        near(at, at - w, 1);
        if (x) near(at, at - w - 1, 1.414);
        if (x < w - 1) near(at, at - w + 1, 1.414);
      }
    }
    for (let at = far.length - 1; at >= 0; at -= 1) {
      const x = at % w;
      if (x < w - 1) near(at, at + 1, 1);
      if (at < far.length - w) {
        near(at, at + w, 1);
        if (x < w - 1) near(at, at + w + 1, 1.414);
        if (x) near(at, at + w - 1, 1.414);
      }
    }
    const burnt = edge === "burnt";
    // Worn paper is a darker shade of the sheet itself. Burnt paper is brown, whatever it was.
    const dark = burnt ? [34, 18, 8] : shade.map((one) => one * 0.4);
    const reach = (burnt ? 190 : 60) * scale;
    for (let at = 0; at < far.length; at += 1) {
      const dot = at * 4;
      const missing = gone[dot + 3] / 255;
      if (missing > 0.95) {
        gone[dot] = gone[dot + 1] = gone[dot + 2] = gone[dot + 3] = 255;
        continue;
      }
      if (far[at] > reach) {
        gone[dot + 3] = 0;
        continue;
      }
      const long = burnt ? 38 + 22 * drift((at % w) / scale / 120, Math.floor(at / w) / scale / 120, 8) : 9;
      const worn = (burnt ? 0.96 : 0.5) * Math.exp(-far[at] / scale / long);
      const all = missing + worn * (1 - missing);
      for (let one = 0; one < 3; one += 1) gone[dot + one] = all ? (255 * missing + dark[one] * worn * (1 - missing)) / all : 0;
      gone[dot + 3] = 255 * all;
    }
    pen.putImageData(dots, 0, 0);
    return canvas;
  }

  private readySea(drawing: MapDrawing, w: number, h: number): void {
    const key = [drawing.sea, drawing.ink, w, h].join();
    if (this.seaFor?.strokes === drawing.strokes && this.seaFor.key === key) return;
    this.seaFor = { strokes: drawing.strokes, key };
    this.land = this.seaInk = this.wash = null;
    if (!drawing.strokes.length) return;
    const { scale } = this;
    const [, pen] = board(w, h);
    pen.scale(scale, scale);
    if (!startsAsSea(drawing)) pen.fillRect(0, 0, drawing.w, drawing.h);
    for (const stroke of drawing.strokes) {
      pen.globalCompositeOperation = stroke.water ? "destination-out" : "source-over";
      brush(pen, stroke);
    }
    const from = pen.getImageData(0, 0, w, h).data;
    // The brush is round and smooth. A coast isn't.
    const isLand = new Uint8Array(w * h);
    const sway = 15 * scale;
    const near = Math.ceil(sway * 1.9);
    const solid = (x: number, y: number) => from[(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4 + 3] > 127;
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        const here = solid(x, y);
        let plain = true;
        for (let side = -1; side <= 1 && plain; side += 1) plain = solid(x + side * near, y - near) === here && solid(x + side * near, y + near) === here && (side === 0 || solid(x + side * near, y) === here);
        if (plain) {
          isLand[y * w + x] = here ? 1 : 0;
          continue;
        }
        const [sx, sy] = [x / scale, y / scale];
        const dx = (drift(sx / 70, sy / 70, 1) + drift(sx / 21, sy / 21, 2) * 0.5 + drift(sx / 8, sy / 8, 9) * 0.25) * sway;
        const dy = (drift(sx / 70, sy / 70, 3) + drift(sx / 21, sy / 21, 4) * 0.5 + drift(sx / 8, sy / 8, 10) * 0.25) * sway;
        isLand[y * w + x] = solid(Math.round(x + dx), Math.round(y + dy)) ? 1 : 0;
      }
    const [land, onLand] = board(w, h);
    const mask = onLand.createImageData(w, h);
    for (let at = 0; at < isLand.length; at += 1) mask.data[at * 4 + 3] = isLand[at] * 255;
    onLand.putImageData(mask, 0, 0);
    this.land = land;

    // How near the land is, from a blurred copy.
    const [blurred, blur] = board(w / 4, h / 4);
    blur.filter = `blur(${(44 * scale) / 4}px)`;
    blur.drawImage(land, 0, 0, blurred.width, blurred.height);
    const [spread, wide] = board(w, h);
    wide.drawImage(blurred, 0, 0, w, h);
    const close = wide.getImageData(0, 0, w, h).data;

    const [seaInk, ink] = board(w, h);
    const lines = ink.createImageData(w, h);
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(drawing.ink.slice(at, at + 2), 16));
    const thick = Math.max(1, Math.round(3 * scale));
    for (let y = 0; y < h; y += 1) {
      const row = Math.floor(y / scale / 11);
      const onRow = y / scale - row * 11 < 2.2;
      for (let x = 0; x < w; x += 1) {
        const at = y * w + x;
        const here = isLand[at];
        let dark = 0;
        if ((x + thick < w && isLand[at + thick] !== here) || (y + thick < h && isLand[at + thick * w] !== here)) dark = 255;
        else if (!here && onRow && drawing.sea === "lines") {
          // Short lines along the coast, each ending where it likes.
          const ends = 10 + 62 * chance(row, Math.floor(x / scale / 120), 11);
          dark = Math.max(0, Math.min(150, (close[at * 4 + 3] - ends) * 7));
        }
        if (!dark) continue;
        lines.data[at * 4] = r;
        lines.data[at * 4 + 1] = g;
        lines.data[at * 4 + 2] = b;
        lines.data[at * 4 + 3] = dark;
      }
    }
    ink.putImageData(lines, 0, 0);
    const [soft, softly] = board(w, h);
    softly.filter = `blur(${0.7 * scale}px)`;
    // Twice, so that softening the edge of a line doesn't make it paler.
    for (let i = 0; i < 2; i += 1) softly.drawImage(seaInk, 0, 0);
    this.seaInk = soft;
    if (drawing.sea === "wash") {
      const tint = wide.getImageData(0, 0, w, h);
      for (let at = 0; at < isLand.length; at += 1) {
        const deep = close[at * 4 + 3] / 255;
        tint.data[at * 4] = 112;
        tint.data[at * 4 + 1] = 156;
        tint.data[at * 4 + 2] = 160;
        tint.data[at * 4 + 3] = isLand[at] ? 0 : 125 + 110 * deep;
      }
      wide.putImageData(tint, 0, 0);
      this.wash = spread;
    }
  }
}

/* ---------- Strokes, lines, and words ---------- */

function put(pen: Pen, { x, y, size, turn, flip }: MapStamp, { w, h, pad }: Ready, picture: Canvas): void {
  pen.save();
  pen.translate(x, y);
  if (turn) pen.rotate((turn * Math.PI) / 180);
  if (flip) pen.scale(-1, 1);
  pen.drawImage(picture, (-w / 2 - pad) * size, (-h / 2 - pad) * size, (w + 2 * pad) * size, (h + 2 * pad) * size);
  pen.restore();
}

/** A hand-drawn line with its corners rounded off. */
export function trace(pen: Pen | Path2D, at: number[]): void {
  pen.moveTo(at[0], at[1]);
  for (let i = 2; i < at.length - 2; i += 2) pen.quadraticCurveTo(at[i], at[i + 1], (at[i] + at[i + 2]) / 2, (at[i + 1] + at[i + 3]) / 2);
  // A dot is a line to itself.
  pen.lineTo(at[at.length - 2], at[at.length - 1]);
}

function brush(pen: Pen, { at, wide }: Stroke): void {
  pen.lineCap = pen.lineJoin = "round";
  pen.lineWidth = wide;
  pen.beginPath();
  trace(pen, at);
  pen.stroke();
}

function line(pen: Pen, { line: kind, at, wide }: MapLine, color: string): void {
  pen.save();
  pen.strokeStyle = pen.fillStyle = color;
  pen.lineJoin = "round";
  if (kind === "river") {
    // Thin at its source, and wider all the way down.
    const long = at.length / 2 - 1;
    pen.lineCap = "round";
    for (let i = 0; i < long; i += 1) {
      const point = (n: number) => [at[Math.min(long, Math.max(0, n)) * 2], at[Math.min(long, Math.max(0, n)) * 2 + 1]];
      const [[ax, ay], [bx, by], [cx, cy]] = [point(i - 1), point(i), point(i + 1)];
      const [, , [dx, dy]] = [0, 0, point(i + 2)];
      pen.lineWidth = wide * (0.25 + (0.75 * (i + 1)) / long);
      pen.beginPath();
      pen.moveTo(i ? (ax + bx) / 2 : bx, i ? (ay + by) / 2 : by);
      pen.quadraticCurveTo(bx, by, (bx + cx) / 2, (by + cy) / 2);
      if (i === long - 1) pen.lineTo(dx, dy);
      pen.stroke();
    }
  } else {
    pen.lineWidth = wide;
    pen.lineCap = kind === "trail" ? "round" : "butt";
    pen.setLineDash({ road: [wide * 4, wide * 2], trail: [0.1, wide * 2.6], border: [wide * 5, wide * 2, wide, wide * 2] }[kind]);
    pen.beginPath();
    trace(pen, at);
    pen.stroke();
  }
  pen.restore();
}

let ruler: Pen | null = null;
/** How much room words take, before they are turned. */
export function wordsSize({ text, size, font, bend = 0 }: MapWords): { w: number; h: number } {
  ruler ??= board(1, 1)[1];
  ruler.font = `${size}px "${familyOf(font)}", Georgia, serif`;
  const w = ruler.measureText(text).width;
  const arch = (Math.abs(bend) * Math.PI) / 180;
  return { w, h: size * 1.2 + (arch ? (w / arch) * (1 - Math.cos(arch / 2)) * 1.6 : 0) };
}

function words(pen: Pen, item: MapWords, color: string): void {
  const { text, x, y, size, font, turn = 0, bend = 0 } = item;
  pen.save();
  pen.translate(x, y);
  pen.rotate((turn * Math.PI) / 180);
  pen.font = `${size}px "${familyOf(font)}", Georgia, serif`;
  pen.textBaseline = "middle";
  pen.lineJoin = "round";
  pen.lineWidth = size * 0.22;
  const each = (draw: (letter: string, at: number) => void) => {
    if (!bend) {
      pen.textAlign = "center";
      draw(text, 0);
      return;
    }
    pen.textAlign = "center";
    const wide = pen.measureText(text).width;
    const arch = (bend * Math.PI) / 180;
    const round = wide / arch;
    let along = 0;
    let before = "";
    for (const letter of text) {
      const whole = pen.measureText(before + letter).width;
      const middle = (along + whole) / 2;
      const angle = (middle / wide - 0.5) * arch;
      pen.save();
      pen.translate(Math.sin(angle) * round, (1 - Math.cos(angle)) * round - (1 - Math.cos(arch / 2)) * round * 0.5);
      pen.rotate(angle);
      draw(letter, 0);
      pen.restore();
      before += letter;
      along = whole;
    }
  };
  // Clears a little room around the letters, whatever they lie over.
  pen.globalCompositeOperation = "destination-out";
  each((letter) => (pen.strokeText(letter, 0, 0), pen.fillText(letter, 0, 0)));
  pen.globalCompositeOperation = "source-over";
  pen.fillStyle = color;
  each((letter) => pen.fillText(letter, 0, 0));
  pen.restore();
}

/* ---------- A sheet that has been used ---------- */

function folds(pen: Pen, w: number, h: number, count: number): void {
  if (!count) return;
  const across = [0, 1, 1, 3][count];
  const down = [0, 0, 1, 1][count] + (count === 3 ? 2 : 0);
  const crease = (x: number, y: number, dx: number, dy: number, long: number, shade: number) => {
    const wide = 46;
    const fade = pen.createLinearGradient(x - dy * wide, y - dx * wide, x + dy * wide, y + dx * wide);
    fade.addColorStop(0, "rgba(70,45,15,0)");
    fade.addColorStop(0.49, `rgba(70,45,15,${shade})`);
    fade.addColorStop(0.5, "rgba(50,30,10,0.38)");
    fade.addColorStop(0.512, "rgba(255,246,222,0.5)");
    fade.addColorStop(1, "rgba(255,246,222,0)");
    pen.fillStyle = fade;
    pen.fillRect(x - dy * wide, y - dx * wide, dx * long + 2 * dy * wide, dy * long + 2 * dx * wide);
  };
  for (let i = 1; i <= across; i += 1) crease((w * i) / (across + 1), 0, 0, 1, h, i % 2 ? 0.2 : 0.12);
  for (let i = 1; i <= down; i += 1) crease(0, (h * i) / (down + 1), 1, 0, w, i % 2 ? 0.16 : 0.1);
}

function stains(pen: Pen, w: number, h: number, much: number): void {
  const count = Math.round(much * 16);
  pen.save();
  pen.globalCompositeOperation = "multiply";
  for (let i = 0; i < count; i += 1) {
    const [x, y] = [chance(i, 1, 21) * w, chance(i, 2, 21) * h];
    const size = 50 + 190 * chance(i, 3, 21) ** 2;
    const ring = chance(i, 4, 21) > 0.55;
    const fade = pen.createRadialGradient(x, y, ring ? size * 0.72 : 0, x, y, size);
    fade.addColorStop(0, ring ? "rgba(150,105,55,0.06)" : "rgba(140,95,45,0.34)");
    fade.addColorStop(0.75, "rgba(150,105,55,0.2)");
    fade.addColorStop(ring ? 0.9 : 0.96, `rgba(110,70,30,${ring ? 0.42 : 0.26})`);
    fade.addColorStop(1, "rgba(150,105,55,0)");
    pen.fillStyle = fade;
    pen.beginPath();
    for (let a = 0; a <= 48; a += 1) {
      const angle = (a / 48) * Math.PI * 2;
      const r = size * (0.93 + 0.07 * drift(Math.cos(angle) * 2 + i * 9, Math.sin(angle) * 2, 22));
      pen.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r * (0.85 + 0.15 * chance(i, 5, 21)));
    }
    pen.fill();
  }
  pen.restore();
}

/* ---------- The finished picture ---------- */

/** The map's picture, for the book: as large as the sheet, as a JPEG. */
export async function drawnMap(drawing: MapDrawing): Promise<Uint8Array> {
  await prepare(drawing);
  const canvas = document.createElement("canvas");
  new MapPainter(SHEET / Math.max(drawing.w, drawing.h)).paint(canvas, drawing);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
  if (!blob) throw new Error("The map could not be drawn.");
  return new Uint8Array(await blob.arrayBuffer());
}
