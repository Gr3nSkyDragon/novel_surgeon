import { outlines } from "../model/mapCoast";
import { bodyOf, hasWater, waterOf, drawOrder, mapFontFile, SHEET, type Body, type CoastRub, type Fill, type Layer, type MapDrawing, type MapLine, type MapStamp, type MapWords, type Paper, ripsOn, type Rub, type Stroke, TORN } from "../model/mapDrawing";
import { chance, drift, stray, STRAY } from "../model/mapChance";
import { bodyFor, isAfloat, isLaidOver, isWet, stampOf } from "../model/mapStamps";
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

export type Look = { url: string; w: number; h: number; plain: boolean; body: Body; /** Can be filled with the color of the water. */ wet?: boolean };
export function lookOf(id: string): Look | null {
  const known = stampOf(id);
  if (known) return { url: `${import.meta.env.BASE_URL}maps/stamps/${id}.webp`, w: known.w, h: known.h, plain: true, body: bodyFor(known.group), wet: isWet(id) };
  const own = ownStamp(id);
  return own ? { ...own, body: "whole", wet: true } : null;
}

/** `pad` is how much room there is around it, which smudged ink needs. */
type Ready = { ink: Canvas; body: Canvas | null; /** Where its water is. */ wet?: Canvas | null; w: number; h: number; pad: number; /** Nothing is ever smudged past its sides. */ tight?: true };
const ready = new Map<string, Promise<Ready | null>>();
const got = new Map<string, Ready>();

export async function picture(url: string): Promise<HTMLImageElement> {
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

async function makeStamp({ url, w, h, plain, body: how, wet }: Look, color: string): Promise<Ready> {
  const image = await picture(url);
  const [ink, pen] = board(image.naturalWidth, image.naturalHeight);
  pen.drawImage(image, 0, 0);
  const dots = pen.getImageData(0, 0, ink.width, ink.height);
  const dark = new Uint8ClampedArray(ink.width * ink.height);
  for (let at = 0; at < dark.length; at += 1) dark[at] = dots.data[at * 4 + 3];
  const masked = (solid: Uint8Array) => {
    const [canvas, on] = board(ink.width, ink.height);
    const mask = on.createImageData(canvas.width, canvas.height);
    for (let at = 0; at < solid.length; at += 1) mask.data[at * 4 + 3] = solid[at];
    on.putImageData(mask, 0, 0);
    return canvas;
  };
  const body = how === "none" ? null : masked(bodyOf(dark, ink.width, ink.height, how));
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
  return { ink, body, wet: wet ? masked(waterOf(dark, ink.width, ink.height)) : null, w, h, pad: 0 };
}

/** How finely it is known where there is something on a stamp. */
const CELLS = 28;
const solids = new WeakMap<Ready, Uint8ClampedArray>();
/** Whether a point, from the middle of a stamp at its usual size, is on or near something drawn there, and not in an empty corner. */
export function onStamp(item: MapStamp, x: number, y: number): boolean {
  const look = lookOf(item.stamp);
  const stamp = [...got].find(([key]) => key.startsWith(`${item.stamp} `))?.[1];
  if (!look || !stamp) return true;
  let solid = solids.get(stamp);
  if (!solid) {
    const [, pen] = board(CELLS, CELLS);
    pen.imageSmoothingQuality = "high";
    for (const part of [stamp.body, stamp.ink]) if (part) pen.drawImage(part, 0, 0, CELLS, CELLS);
    solids.set(stamp, (solid = pen.getImageData(0, 0, CELLS, CELLS).data));
  }
  const [cx, cy] = [Math.floor((x / look.w + 0.5) * CELLS), Math.floor((y / look.h + 0.5) * CELLS)];
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (cx + dx >= 0 && cx + dx < CELLS && solid[((cy + dy) * CELLS + cx + dx) * 4 + 3] > 20) return true;
  return false;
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
  const room = rub.how === "erase" || stamp.pad || stamp.tight ? 0 : Math.round(Math.max(stamp.ink.width, stamp.ink.height) * 0.4);
  const pad = stamp.pad + room / fine;
  const [ink, pen] = copied(stamp.ink, room);
  let [body, wet] = [stamp.body, stamp.wet].map((mask) => (mask && room ? copied(mask, room)[0] : mask));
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
      [body, wet] = [body, wet].map((mask) => {
        if (!mask) return mask;
        const [left, over] = copied(mask);
        wipe(over);
        return left;
      });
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
  return { ...stamp, ink, body: body ?? null, wet, pad };
}

/** Puts the coast back as it was first drawn, under strokes. */
function mended(ink: Canvas, clean: Canvas, strokes: CoastRub[], scale: number): Canvas {
  const [mask, on] = board(ink.width, ink.height);
  on.scale(scale, scale);
  for (const { at, wide, shape } of strokes) {
    if (!shape) {
      brush(on, { at, wide });
      continue;
    }
    cover(on, { at, wide, shape });
    on.lineWidth = wide;
    on.lineJoin = "round";
    const way = new Path2D();
    trace(way, at);
    way.closePath();
    on.stroke(way);
  }
  on.setTransform(1, 0, 0, 1, 0, 0);
  const [out, pen] = copied(ink);
  pen.globalCompositeOperation = "destination-out";
  pen.drawImage(mask, 0, 0);
  on.globalCompositeOperation = "source-in";
  on.drawImage(clean, 0, 0);
  pen.globalCompositeOperation = "lighter";
  pen.drawImage(mask, 0, 0);
  return out;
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
/** Supplies the marks that the hand-drawn lettering lacks, such as an ampersand. */
export const SPARE_FONT = "im-fell-english-sc";
export function loadMapFont(font: string): Promise<unknown> {
  let loading = fonts.get(font);
  if (!loading) {
    loading = new FontFace(familyOf(font), `url(${import.meta.env.BASE_URL}${mapFontFile(font)})`).load().then((face) => document.fonts.add(face));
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
    paper = picture(`${import.meta.env.BASE_URL}maps/paper/${sheet}.webp`).then((image) => (sheetsGot.set(sheet, image), image));
    paper.catch(() => sheets.delete(sheet));
    sheets.set(sheet, paper);
  }
  const stamps = new Set(drawing.items.flatMap((item) => (item.kind === "stamp" ? [item.stamp] : [])));
  const words = new Set(drawing.items.flatMap((item) => (item.kind === "words" ? [item.font] : [])));
  await Promise.all([paper, ...[...stamps].map((id) => readyStamp(id, drawing.ink)), ...(words.size ? [...words.add(SPARE_FONT)] : []).map(loadMapFont)]);
}

/* ---------- The painter ---------- */

export class MapPainter {
  /** How many dots of the canvas to one of the sheet. */
  constructor(readonly scale: number) {}
  private paperKey = "";
  private paper: Canvas | null = null;
  private edges: Canvas | null = null;
  private seaFor: { strokes: Stroke[]; key: string } | null = null;
  /** The coast before it was touched up, and after all but the last touch. */
  private coast: Canvas[] = [];
  private settled: { rubs: CoastRub[]; coast: Canvas[] } = { rubs: [], coast: [] };
  private land: Canvas | null = null;
  private seaInk: Canvas | null = null;
  private wash: Canvas | null = null;
  private field: Canvas | null = null;
  private layer: Canvas | null = null;

  /** Everything it needs must be there: see prepare. `over` draws on the finished sheet, inside its edges. */
  paint(canvas: Canvas, drawing: MapDrawing, over?: (pen: Pen, scale: number) => void): void {
    const { scale } = this;
    const [w, h] = [Math.round(drawing.w * scale), Math.round(drawing.h * scale)];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    const pen = canvas.getContext("2d")!;
    this.readyPaper(drawing.paper, w, h);
    this.readySea(drawing, w, h);
    this.touchUp(drawing);
    const much = (layer: Layer) => (drawing.layers?.[layer]?.hidden ? 0 : (drawing.layers?.[layer]?.much ?? 1));
    pen.globalCompositeOperation = "source-over";
    pen.drawImage(this.paper!, 0, 0);
    const look = (stamp: MapStamp) => {
      const clean = got.get(`${stamp.stamp} ${lookOf(stamp.stamp)?.plain === false ? "" : drawing.ink}`);
      return clean && withRubs(clean, stamp.rubs);
    };
    const order = drawOrder(drawing.items, (stamp) => stamp.y + ((look(stamp)?.h ?? 0) * stamp.size) / 2, isLaidOver);
    /** Partly a stain, which keeps the grain of the paper, and partly paint, which keeps its own color on a brown sheet. */
    const color = (tint: Canvas) => {
      for (const [how, share] of [["source-over", 0.6], ["multiply", 0.5]] as const) {
        pen.globalCompositeOperation = how;
        pen.globalAlpha = share * much("land");
        pen.drawImage(tint, 0, 0);
      }
      pen.globalCompositeOperation = "source-over";
      pen.globalAlpha = 1;
    };
    const { waterFill } = drawing;
    /** Lakes and marshes, when the water has a color. */
    const wetIn = (item: MapStamp) => (waterFill && much("stamps") && hasWater(item, isWet(item.stamp)) ? look(item)?.wet : null);
    const stamps = order.filter((item): item is MapStamp => item.kind === "stamp");
    if (this.field && much("land")) {
      const [field, on] = copied(this.field);
      on.scale(scale, scale);
      on.globalCompositeOperation = "destination-out";
      for (const item of stamps) {
        const wet = wetIn(item);
        if (wet) put(on, item, look(item)!, wet);
      }
      color(field);
    }
    if (waterFill && much("land")) {
      const [wash, on] = board(w, h);
      if (this.wash) on.drawImage(this.wash, 0, 0);
      on.scale(scale, scale);
      for (const item of stamps) {
        // What stands over the water isn't the color of it, but ships are in it.
        const { body } = look(item) ?? {};
        on.globalCompositeOperation = "destination-out";
        if (body && much("stamps") && !isAfloat(item.stamp)) put(on, item, look(item)!, body);
        const wet = wetIn(item);
        if (!wet) continue;
        const [tint, over] = copied(wet);
        over.globalCompositeOperation = "source-in";
        over.fillStyle = waterFill.color;
        over.globalAlpha = 0.85 * waterFill.much * much("stamps");
        over.fillRect(0, 0, tint.width, tint.height);
        on.globalCompositeOperation = "source-over";
        put(on, item, look(item)!, tint);
      }
      color(wash);
    }
    if (!this.layer || this.layer.width !== w || this.layer.height !== h) [this.layer] = board(w, h);
    const on = this.layer.getContext("2d")!;
    on.setTransform(1, 0, 0, 1, 0, 0);
    on.clearRect(0, 0, w, h);
    on.imageSmoothingQuality = "high";
    /** A layer that is partly see-through lets what it would have hidden show by as much. */
    const through = (layer: Layer, draw: () => void) => {
      const solid = much(layer);
      if (!solid) return;
      const before = solid < 1 ? copied(this.layer!)[0] : null;
      on.setTransform(scale, 0, 0, scale, 0, 0);
      draw();
      on.setTransform(1, 0, 0, 1, 0, 0);
      if (!before) return;
      const after = copied(this.layer!)[0];
      on.clearRect(0, 0, w, h);
      on.globalAlpha = 1 - solid;
      on.drawImage(before, 0, 0);
      on.globalAlpha = solid;
      on.globalCompositeOperation = "lighter";
      on.drawImage(after, 0, 0);
      on.globalAlpha = 1;
      on.globalCompositeOperation = "source-over";
    };
    const each = (kind: MapStamp["kind"] | MapLine["kind"] | MapWords["kind"]) => () => order.forEach((item) => {
      if (item.kind !== kind) return;
      if (item.kind === "line" && item.line !== "river") line(on, item, drawing.ink);
      else if (item.kind === "words") words(on, item, drawing.ink);
      else if (item.kind === "stamp") {
        const stamp = look(item);
        if (!stamp) return;
        if (stamp.body) {
          on.globalCompositeOperation = "destination-out";
          put(on, item, stamp, stamp.body);
          on.globalCompositeOperation = "source-over";
        }
        put(on, item, stamp, stamp.ink);
      }
    });
    through("land", () => {
      on.setTransform(1, 0, 0, 1, 0, 0);
      if (this.seaInk) on.drawImage(this.seaInk, 0, 0);
    });
    through("lines", () => {
      on.setTransform(1, 0, 0, 1, 0, 0);
      this.rivers(on, drawing, w, h);
      on.setTransform(scale, 0, 0, scale, 0, 0);
      each("line")();
    });
    through("stamps", each("stamp"));
    through("words", each("words"));
    pen.drawImage(this.layer, 0, 0);
    if (over) {
      pen.save();
      over(pen, scale);
      pen.restore();
    }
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
    folds(pen, sw, sh, paper.folds, paper.crease);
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

  /** Rubs at the coastline and its sea lines. The colors stay, so that land and water can still be told apart. Only the last pass is still changing, so the ones before it are kept as they came out. */
  private touchUp(drawing: MapDrawing): void {
    const rubs = drawing.coastRubs ?? [];
    const rubbed = ([ink, ...colors]: Canvas[], rub: Rub): Canvas[] => {
      if (!ink) return [];
      const at = rub.at.map((value, index) => value - (index % 2 ? drawing.h : drawing.w) / 2);
      return [rubStamp({ ink, body: null, w: drawing.w, h: drawing.h, pad: 0, tight: true }, { ...rub, at }).ink, ...colors];
    };
    const isMend = (rub?: CoastRub) => rub?.how === "mend";
    const last = rubs.length - 1;
    const done = isMend(rubs[last]) ? rubs.length : Math.max(0, last);
    if (this.settled.rubs.length > done || this.settled.rubs.some((rub, index) => rub !== rubs[index])) this.settled = { rubs: [], coast: this.coast };
    while (this.settled.rubs.length < done) {
      const from = this.settled.rubs.length;
      // Mends in a row are made at once, as a map can have a great many.
      let to = from + 1;
      while (isMend(rubs[from]) && to < done && isMend(rubs[to])) to += 1;
      const [ink, ...colors] = this.settled.coast;
      const coast = !isMend(rubs[from]) ? rubbed(this.settled.coast, rubs[from] as Rub) : ink ? [mended(ink, this.coast[0], rubs.slice(from, to), this.scale), ...colors] : [];
      this.settled = { rubs: rubs.slice(0, to), coast };
    }
    const now = done === rubs.length ? this.settled.coast : rubbed(this.settled.coast, rubs[last] as Rub);
    [this.seaInk, this.wash, this.field] = [now[0] ?? null, drawing.waterFill ? now[1] ?? null : null, drawing.landFill ? now[drawing.waterFill ? 2 : 1] ?? null : null];
  }

  private readySea(drawing: MapDrawing, w: number, h: number): void {
    const key = JSON.stringify([drawing.sea, drawing.ink, drawing.landFill, drawing.waterFill, w, h]);
    if (this.seaFor?.strokes === drawing.strokes && this.seaFor.key === key) return;
    this.seaFor = { strokes: drawing.strokes, key };
    this.land = null;
    this.coast = [];
    this.settled = { rubs: [], coast: [] };
    if (!drawing.strokes.length) return;
    const { scale } = this;
    const { isLand } = landOn(drawing.strokes, { x: 0, y: 0, scale }, w, h);
    const [land, onLand] = board(w, h);
    const mask = onLand.createImageData(w, h);
    for (let at = 0; at < isLand.length; at += 1) mask.data[at * 4 + 3] = isLand[at] * 255;
    onLand.putImageData(mask, 0, 0);
    this.land = land;

    // How near the land is, from a blurred copy.
    const [blurred, blur] = board(w / 4, h / 4);
    blur.filter = `blur(${(44 * scale) / 4}px)`;
    blur.drawImage(land, 0, 0, blurred.width, blurred.height);
    const [, wide] = board(w, h);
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
    /** Strongest along the coast, as if it was put on by hand. */
    const tinted = ({ color, much }: Fill, onIt: number, strength: (near: number) => number) => {
      const [canvas, over] = board(w, h);
      const tint = over.createImageData(w, h);
      const shade = [1, 3, 5].map((from) => parseInt(color.slice(from, from + 2), 16));
      for (let at = 0; at < isLand.length; at += 1) {
        if (isLand[at] !== onIt) continue;
        [tint.data[at * 4], tint.data[at * 4 + 1], tint.data[at * 4 + 2]] = shade;
        tint.data[at * 4 + 3] = Math.min(255, strength(close[at * 4 + 3] / 255)) * much;
      }
      over.putImageData(tint, 0, 0);
      return canvas;
    };
    this.coast = [soft];
    if (drawing.waterFill) this.coast.push(tinted(drawing.waterFill, 0, (near) => 170 + 80 * near));
    if (drawing.landFill) this.coast.push(tinted(drawing.landFill, 1, (near) => 150 + 200 * (1 - near)));
    this.settled = { rubs: [], coast: this.coast };
  }
}

type Place = { x: number; y: number; scale: number };
/** Where the land is, in a picture of part of the sheet. `soft` has its edges between the dots too, as `outlines` wants. */
function landOn(strokes: Stroke[], { x: left, y: top, scale }: Place, w: number, h: number): { isLand: Uint8Array; soft: Uint8Array } {
  const around = !!strokes[0]?.water;
  const canvas = (): Pen => {
    const [, pen] = board(w, h);
    pen.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    return pen;
  };
  // The outlines come first, if there are any. They are rough enough already.
  const rough = strokes.findIndex((stroke) => !stroke.exact);
  const [outlined, drawn] = rough < 0 ? [strokes, []] : [strokes.slice(0, rough), strokes.slice(rough)];
  let base: Uint8ClampedArray | null = null;
  if (outlined.length) {
    const pen = canvas();
    if (around) pen.fillRect(left, top, w / scale, h / scale);
    for (const stroke of outlined) {
      pen.globalCompositeOperation = stroke.water ? "destination-out" : "source-over";
      cover(pen, stroke);
    }
    base = pen.getImageData(0, 0, w, h).data;
  }
  const isLand = new Uint8Array(w * h);
  const soft = new Uint8Array(w * h);
  const under = (at: number) => (base ? base[at * 4 + 3] : around ? 255 : 0);
  if (!drawn.length) {
    for (let at = 0; at < isLand.length; at += 1) isLand[at] = (soft[at] = under(at)) > 127 ? 1 : 0;
    return { isLand, soft };
  }
  const pen = canvas();
  for (const stroke of drawn) {
    pen.strokeStyle = pen.fillStyle = stroke.water ? "#00f" : "#f00";
    cover(pen, stroke);
  }
  const from = pen.getImageData(0, 0, w, h).data;
  // The brush is round and smooth. A coast isn't.
  const near = Math.ceil(STRAY * scale * 1.9);
  /** What was drawn on a dot: nothing, land, or water. */
  const on = (x: number, y: number) => {
    const at = (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4;
    return from[at + 3] <= 127 ? 0 : from[at] >= from[at + 2] ? 1 : 2;
  };
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      let here = on(x, y);
      let plain = true;
      for (let side = -1; side <= 1 && plain; side += 1) plain = on(x + side * near, y - near) === here && on(x + side * near, y + near) === here && (side === 0 || on(x + side * near, y) === here);
      if (!plain) {
        const [sx, sy] = [x / scale + left, y / scale + top];
        const [dx, dy] = stray(sx, sy);
        here = on(Math.round(x + dx * scale), Math.round(y + dy * scale));
      }
      const at = y * w + x;
      soft[at] = here ? (here === 1 ? 255 : 0) : under(at);
      isLand[at] = soft[at] > 127 ? 1 : 0;
    }
  return { isLand, soft };
}

const traced = new WeakMap<Stroke[], Stroke[]>();
/** The land as outlines, just as it is drawn. What is a little way past the sheet is kept too. */
export function coastOf({ strokes, w: wide, h: high }: MapDrawing): Stroke[] {
  const known = traced.get(strokes);
  if (known || !strokes.length) return known ?? [];
  const [mx, my] = [wide * 0.4, high * 0.4];
  const box = [wide + mx, high + my, -mx, -my];
  for (const { at, wide: brushed, shape } of strokes) {
    const room = (shape ? 0 : brushed / 2) + 40;
    if (shape === "out") box.splice(0, 4, -mx, -my, wide + mx, high + my);
    for (let i = 0; i < at.length; i += 2) {
      box[0] = Math.max(-mx, Math.min(box[0], at[i] - room));
      box[1] = Math.max(-my, Math.min(box[1], at[i + 1] - room));
      box[2] = Math.min(wide + mx, Math.max(box[2], at[i] + room));
      box[3] = Math.min(high + my, Math.max(box[3], at[i + 1] + room));
    }
  }
  const place = { x: box[0], y: box[1], scale: 2 / 3 };
  const [w, h] = [Math.max(1, Math.ceil((box[2] - box[0]) * place.scale)), Math.max(1, Math.ceil((box[3] - box[1]) * place.scale))];
  let { soft } = landOn(strokes, place, w, h);
  if (strokes.some((stroke) => !stroke.exact)) {
    // Rounds off the steps from one dot to the next.
    const [from, pen] = board(w, h);
    const dots = pen.createImageData(w, h);
    for (let at = 0; at < soft.length; at += 1) dots.data[at * 4 + 3] = soft[at];
    pen.putImageData(dots, 0, 0);
    const [, even] = board(w, h);
    even.filter = "blur(0.8px)";
    even.drawImage(from, 0, 0);
    const smooth = even.getImageData(0, 0, w, h).data;
    // The blur fades the sides of the picture, which aren't a coast.
    soft = soft.map((value, at) => (at % w < 3 || at % w > w - 4 || at < 3 * w || at >= soft.length - 3 * w ? value : smooth[at * 4 + 3]));
  }
  const rings = outlines(soft, w, h, !!strokes[0].water, place);
  traced.set(strokes, rings);
  return rings;
}

/** Lays down one stroke, in whatever color the pen has. */
function cover(pen: Pen, stroke: Stroke): void {
  if (!stroke.shape) return brush(pen, stroke);
  const { at, shape, exact } = stroke;
  const way = new Path2D();
  if (exact) for (let i = 0; i < at.length; i += 2) way.lineTo(at[i], at[i + 1]);
  else trace(way, at);
  way.closePath();
  if (shape === "in") return pen.fill(way);
  way.rect(-SHEET, -SHEET, 3 * SHEET, 3 * SHEET);
  pen.fill(way, "evenodd");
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
  // A dot is a very short line: one with no length at all isn't drawn.
  pen.lineTo(at[at.length - 2] + (at.length === 2 ? 0.1 : 0), at[at.length - 1]);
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
  ruler.font = `${size}px "${familyOf(font)}", "${familyOf(SPARE_FONT)}", Georgia, serif`;
  const w = ruler.measureText(text).width;
  const arch = (Math.abs(bend) * Math.PI) / 180;
  return { w, h: size * 1.2 + (arch ? (w / arch) * (1 - Math.cos(arch / 2)) * 1.6 : 0) };
}

export function words(pen: Pen, item: MapWords, color: string): void {
  const { text, x, y, size, font, turn = 0, bend = 0 } = item;
  pen.save();
  pen.translate(x, y);
  pen.rotate((turn * Math.PI) / 180);
  pen.font = `${size}px "${familyOf(font)}", "${familyOf(SPARE_FONT)}", Georgia, serif`;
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

/** Creases, in shades of the paper itself: one side dips away from the light, and the worn line between them is darker. */
function folds(pen: Pen, w: number, h: number, count: number, deep: number): void {
  if (!count || !deep) return;
  const across = [0, 1, 1, 3][count];
  const down = [0, 0, 1, 1][count] + (count === 3 ? 2 : 0);
  const crease = (x: number, y: number, dx: number, dy: number, long: number, seed: number) => {
    const side = (to: number, color: string, wide: number, much: number) => {
      const fade = pen.createLinearGradient(x, y, x + dy * wide * to, y + dx * wide * to);
      for (let i = 0; i <= 4; i += 1) fade.addColorStop(i / 4, `rgba(${color},${much * deep * (1 - i / 4) ** 2})`);
      pen.fillStyle = fade;
      pen.fillRect(Math.min(x, x + dy * wide * to), Math.min(y, y + dx * wide * to), dx ? long : wide, dy ? long : wide);
    };
    pen.globalCompositeOperation = "soft-light";
    side(-1, "40,24,8", 60, seed % 2 ? 0.5 : 0.36);
    side(1, "255,250,235", 26, 0.34);
    // The line itself wanders a little, and is worn away in places.
    pen.globalCompositeOperation = "multiply";
    pen.lineCap = "round";
    for (let at = 0; at < long; at += 12) {
      const off = (to: number) => drift(to / 60, seed, 31) * 1.6;
      const [a, b] = [off(at), off(at + 12)];
      pen.strokeStyle = `rgba(96,64,32,${deep * (0.3 + 0.28 * drift(at / 45, seed, 32))})`;
      pen.lineWidth = 1.6 + drift(at / 30, seed, 33) * 0.8;
      pen.beginPath();
      pen.moveTo(x + dx * at + dy * a, y + dy * at + dx * a);
      pen.lineTo(x + dx * (at + 12) + dy * b, y + dy * (at + 12) + dx * b);
      pen.stroke();
    }
  };
  pen.save();
  for (let i = 1; i <= across; i += 1) crease((w * i) / (across + 1), 0, 0, 1, h, i);
  for (let i = 1; i <= down; i += 1) crease(0, (h * i) / (down + 1), 1, 0, w, i + 4);
  pen.restore();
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
  return jpeg(canvas);
}

export async function jpeg(canvas: Canvas): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
  if (!blob) throw new Error("The picture could not be drawn.");
  return new Uint8Array(await blob.arrayBuffer());
}
