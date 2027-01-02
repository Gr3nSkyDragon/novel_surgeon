import { t } from "../i18n";
import torn from "./data/tornPapers.json";

/**
 * A map drawn in the app: what is on it, in the order it was put there. The
 * map's picture is made from this (see state/mapArt), so everything else that
 * shows maps only ever needs the picture.
 *
 * Places and sizes are in dots of a sheet whose longest side is SHEET.
 */
export const SHEET = 2700;

export const PAPERS = [
  ["aged", t("Aged")],
  ["warm", t("Warm")],
  ["cream", t("Cream")],
  ["tan", t("Tan")],
  ["straw", t("Straw")],
  ["yellow", t("Yellow")],
  ["golden", t("Golden")],
  ["hide", t("Hide")],
  ["olive", t("Olive")],
  ["brown", t("Brown")],
  ["clouded", t("Clouded")],
  ["spotted", t("Spotted")],
  ["leathery", t("Leathery")],
  ["woven", t("Woven")],
  ["old-map", t("Old map")],
  ["worn", t("Worn")],
  ["folded", t("Folded")],
  ["creased", t("Creased")],
  ["plain", t("Pale")],
  ["ashen", t("Ashen")],
] as const;
export const MOST_RIPS = 15;
/** Picks a tear, or a set of rips. */
export const anyTear = (): number => 1 + Math.floor(Math.random() * 99999);
/** The sheets that were torn when they came, and the part of each to use for clean edges: left, top, right, and bottom, as shares. */
export const TORN: Record<string, number[] | undefined> = torn;
export type Edge = "straight" | "torn" | "burnt";
export type Paper = {
  sheet: string;
  /** From -1, dark, to 1, light. */
  tone: number;
  /** From 0 to 1. */
  stains: number;
  /** How many times it was folded. */
  folds: number;
  /** How deep the folds are, from 0 to 1. */
  crease: number;
  edge: Edge;
  /** Which of the torn edges the app can draw. */
  tear: number;
  /** How many rips and holes it was given, and which. */
  rips: number;
  ripped: number;
};

/** The outlines of a sheet's rips and holes. One more leaves the others where they were. */
export function ripsOn(w: number, h: number, { rips, ripped }: Pick<Paper, "rips" | "ripped">): number[][] {
  return Array.from({ length: rips }, (_, index) => {
    let state = (Math.imul(ripped + 1, 2654435761) ^ Math.imul(index + 1, 1597334677)) >>> 0;
    const next = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let n = Math.imul(state ^ (state >>> 15), state | 1);
      n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
      return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
    };
    const between = (low: number, high: number) => low + (high - low) * next();
    const kind = next();
    if (kind < 0.25) {
      // A hole.
      const [x, y, size, long, turn] = [between(0.08, 0.92) * w, between(0.08, 0.92) * h, between(14, 48), between(1, 2.2), between(0, Math.PI)];
      const count = 26;
      let rough = 1;
      return Array.from({ length: count }, (_, i) => {
        rough = rough * 0.5 + between(0.6, 1.4) * 0.5;
        const angle = (i / count) * 2 * Math.PI;
        const [dx, dy] = [Math.cos(angle) * size * long * rough, Math.sin(angle) * size * rough];
        return [x + dx * Math.cos(turn) - dy * Math.sin(turn), y + dx * Math.sin(turn) + dy * Math.cos(turn)];
      }).flat();
    }
    // A rip, which comes in from an edge and narrows, or lies within the sheet and narrows both ways.
    const inward = kind < 0.65;
    let [x, y, turn] = [between(0.1, 0.9) * w, between(0.1, 0.9) * h, between(0, 2 * Math.PI)];
    if (inward) {
      const side = Math.floor(next() * 4);
      if (side % 2) x = side === 1 ? w + 10 : -10;
      else y = side ? h + 10 : -10;
      turn = [0.5, 1, 1.5, 0][side] * Math.PI + between(-0.7, 0.7);
    }
    const long = inward ? between(170, 480) : between(110, 380);
    const wide = inward ? between(14, 44) : between(8, 24);
    const heading = turn;
    const steps = Math.ceil(long / 14);
    const [one, other]: number[][][] = [[], []];
    for (let i = 0; i <= steps; i += 1) {
      const along = i / steps;
      const half = (wide / 2) * (inward ? (1 - along) ** 0.8 : Math.sin(Math.PI * along) ** 0.7);
      const [nx, ny] = [-Math.sin(turn), Math.cos(turn)];
      const [a, b] = [half * between(0.5, 1.5), half * between(0.5, 1.5)];
      one.push([x + nx * a, y + ny * a]);
      other.push([x - nx * b, y - ny * b]);
      // It strays, but keeps its heading.
      turn += between(-0.4, 0.4) + (heading - turn) * 0.25;
      x += Math.cos(turn) * (long / steps);
      y += Math.sin(turn) * (long / steps);
    }
    return [...one, ...other.reverse()].flat();
  });
}

/**
 * One pass of the brush that makes land, or water. With a `shape`, it is an
 * outline instead, filled inside or all around. An `exact` one is a coast that
 * is already as rough as it should be (see mapCoast).
 */
export type Stroke = { water?: true; wide: number; at: number[]; shape?: "in" | "out"; exact?: true };

export type RubKind = "erase" | "smudge" | "blur";
/** A pass of the eraser, or of a finger, over a stamp. `much` is how strongly, up to 1. Measured from the stamp's middle at its usual size, so it goes wherever the stamp does. */
export type Rub = { how: RubKind; much: number; wide: number; at: number[] };
/** A pass over the coastline. "mend" brings it back, where land or water was painted again. */
export type CoastRub = Omit<Rub, "how"> & { how: RubKind | "mend"; /** Inside or outside an outline, as for a stroke. */ shape?: "in" | "out" };
/** `x` and `y` are its middle. */
export type MapStamp = { kind: "stamp"; stamp: string; x: number; y: number; size: number; turn?: number; flip?: true; /** Filled with the color of the water, or not. Unset leaves it to the kind of stamp. */ wet?: boolean; rubs?: Rub[] };
export type LineKind = "river" | "road" | "trail" | "border";
/** `at` is x and y by turns, as for a stroke. */
export type MapLine = { kind: "line"; line: LineKind; wide: number; at: number[] };
export type MapWords = { kind: "words"; text: string; x: number; y: number; size: number; font: string; turn?: number; /** How far the words arch, in degrees from end to end. */ bend?: number };
export type MapItem = MapStamp | MapLine | MapWords;

export type Sea = "lines" | "plain";
/** A color laid over the paper. `much` is how strongly, up to 1. */
export type Fill = { color: string; much: number };
export const LAYERS = [
  ["words", t("Words")],
  ["stamps", t("Stamps")],
  ["lines", t("Lines")],
  ["land", t("Coast")],
] as const;
export type Layer = (typeof LAYERS)[number][0];
export type LayerLook = { much: number; hidden?: true };
/** A picture to draw over. It is never on the finished map. `x` and `y` are its middle, and `w` and `h` its usual size on the sheet. `map` is how solid the map over it looks meanwhile. */
export type Reference = { image: string; x: number; y: number; w: number; h: number; size: number; turn?: number; much: number; map: number; hidden?: true };
export type MapDrawing = {
  w: number;
  h: number;
  paper: Paper;
  ink: string;
  sea: Sea;
  landFill?: Fill;
  waterFill?: Fill;
  strokes: Stroke[];
  /** Passes of the eraser, or of a finger, over the coast and its colors. Measured on the sheet. */
  coastRubs?: CoastRub[];
  items: MapItem[];
  layers?: Partial<Record<Layer, LayerLook>>;
  reference?: Reference;
};

export const layerOf = (item: MapItem): Layer => (item.kind === "words" ? "words" : item.kind === "line" ? "lines" : "stamps");

export const FILLS = {
  land: [["#a8b98a", t("Green")], ["#d9b878", t("Sand")], ["#b8875a", t("Brown")], ["#c98f7c", t("Rose")], ["#a9a79c", t("Gray")]],
  water: [["#5fa5a8", t("Sea green")], ["#5f9bd0", t("Blue")], ["#2f6b9a", t("Deep blue")], ["#7db58c", t("Green")], ["#8b8f96", t("Gray")]],
} as const;

export const INKS = [
  ["#221c14", t("Black")],
  ["#5a3518", t("Brown")],
  ["#6b231a", t("Red")],
  ["#1f3350", t("Blue")],
] as const;
export const MAP_FONTS = [
  ["im-fell-english-sc", t("Engraved")],
  ["im-fell-great-primer-italic", t("Engraved italic")],
  ["kauffer-hand", t("Mapmaker")],
  ["kauffer-hand-italic", t("Mapmaker italic")],
  ["kauffer-hand-title", t("Mapmaker capitals")],
  ["myer-scratch", t("Scratched")],
  ["cormorant-garamond", "Garamond"],
  ["sorts-mill-goudy", t("Old book")],
  ["cinzel", t("Carved")],
  ["cinzel-decorative", t("Carved flourish")],
  ["medievalsharp", t("Medieval")],
  ["metamorphous", t("Romanesque")],
  ["uncial-antiqua", t("Uncial")],
  ["almendra", t("Scribe")],
  ["almendra-sc", t("Scribe capitals")],
  ["fondamento", t("Quill")],
  ["fondamento-italic", t("Quill italic")],
  ["quintessential", t("Chancery")],
  ["felipa", t("Courtier")],
  ["eagle-lake", t("Herald")],
  ["kings", t("Royal")],
  ["jim-nightshade", t("Spellbook")],
  ["macondo-swash-caps", t("Swash")],
  ["henny-penny", t("Storybook")],
  ["unifraktur-maguntia", t("Blackletter")],
  ["manufacturing-consent", t("Olde English")],
  ["unifraktur-cook", t("Heavy blackletter")],
  ["pirata-one", t("Pirate")],
  ["pinyon-script", t("Script")],
] as const;

/** The ones kept for maps alone. The others are drop caps too. */
const OWN_FONTS = new Set(["kauffer-hand", "kauffer-hand-italic", "myer-scratch", "im-fell-great-primer-italic", "metamorphous", "almendra", "almendra-sc", "fondamento", "fondamento-italic", "quintessential", "felipa", "eagle-lake", "kings", "jim-nightshade", "manufacturing-consent"]);
export const mapFontFile = (font: string): string => `fonts/${OWN_FONTS.has(font) ? "maps" : "dropcaps"}/${font}.ttf`;

export const SHAPES = [
  ["landscape", t("Wide"), 2700, 1900],
  ["square", t("Square"), 2700, 2700],
  ["portrait", t("Tall"), 1800, 2700],
] as const;

export const blankDrawing = (): MapDrawing => ({
  w: SHAPES[0][2],
  h: SHAPES[0][3],
  paper: { sheet: "aged", tone: 0, stains: 0, folds: 0, crease: 0.5, edge: "straight", tear: anyTear(), rips: 0, ripped: anyTear() },
  ink: INKS[0][0],
  sea: "lines",
  strokes: [],
  items: [],
});

/** Whether the sheet is sea until land is drawn on it. The first stroke decides: land needs a sea around it, and water needs land. */
export const startsAsSea = (drawing: MapDrawing): boolean => drawing.strokes.length > 0 && !drawing.strokes[0].water;

/** With a stroke of land or water on top. Where the coast was rubbed out before, painting over it brings it back. */
export const painted = (drawing: MapDrawing, stroke: Stroke): Partial<MapDrawing> => ({ strokes: [...drawing.strokes, stroke], ...mendedBy(drawing, stroke) });
/** What was rubbed out of the coast, brought back wherever a stroke comes near it. */
export function mendedBy({ coastRubs }: MapDrawing, { wide, at, shape }: Stroke): Partial<MapDrawing> {
  const near = (rub: CoastRub) => {
    const room = wide / 2 + MEND + rub.wide / 2;
    const apart = (from: number) => {
      const [a, b] = [at, rub.at].map((line) => line.filter((_, index) => index % 2 === from));
      return Math.max(Math.min(...a) - Math.max(...b), Math.min(...b) - Math.max(...a));
    };
    return rub.how !== "mend" && (shape === "out" || (apart(0) < room && apart(1) < room));
  };
  return coastRubs?.some(near) ? { coastRubs: [...coastRubs, { how: "mend", much: 1, wide: wide + 2 * MEND, at, ...(shape ? { shape } : {}) }] } : {};
}
/** How far past the paint a coast and its sea lines can reach. */
const MEND = 60;

/** The writer's own stamps on it, which may not be on this computer. */
export const ownStampsOn = (drawing: MapDrawing): string[] => [...new Set(drawing.items.flatMap((item) => (item.kind === "stamp" && item.stamp.startsWith("own-") ? [item.stamp] : [])))];

/** Things lower on the sheet are nearer, so they go over the ones behind. Lines lie under all of them, and words over. Those laid over the rest keep the order they were placed in. */
export function drawOrder(items: MapItem[], foot: (stamp: MapStamp) => number, laidOver: (id: string) => boolean = () => false): MapItem[] {
  const layer = { line: 0, stamp: 1, words: 2 };
  return items
    .map((item, index) => ({ item, index, at: item.kind !== "stamp" ? 0 : laidOver(item.stamp) ? 1e9 : foot(item) }))
    .sort((a, b) => layer[a.item.kind] - layer[b.item.kind] || a.at - b.at || a.index - b.index)
    .map(({ item }) => item);
}

/** Leaves out the points of a hand-drawn line that are too close together to matter. */
export function thin(at: number[], gap: number): number[] {
  const kept = at.slice(0, 2);
  for (let i = 2; i < at.length; i += 2) {
    const last = i === at.length - 2;
    if (last || Math.hypot(at[i] - kept[kept.length - 2], at[i + 1] - kept[kept.length - 1]) >= gap) kept.push(at[i], at[i + 1]);
  }
  return kept.map(Math.round);
}

export const shiftedLine = (at: number[], dx: number, dy: number) => at.map((value, index) => Math.round(value + (index % 2 ? dy : dx)));
/** Where something is once it has been moved. */
export const shifted = (item: MapItem, dx: number, dy: number): Partial<MapItem> => (item.kind === "line" ? { at: shiftedLine(item.at, dx, dy) } : { x: Math.round(item.x + dx), y: Math.round(item.y + dy) });

/** On a sheet of another shape, with everything still in the middle. What no longer fits is kept, past the edge. */
export function reshaped(drawing: MapDrawing, w: number, h: number): MapDrawing {
  const [dx, dy] = [(w - drawing.w) / 2, (h - drawing.h) / 2];
  return { ...drawing, w, h, strokes: drawing.strokes.map((stroke) => ({ ...stroke, at: shiftedLine(stroke.at, dx, dy) })), items: drawing.items.map((item) => ({ ...item, ...shifted(item, dx, dy) }) as MapItem), ...(drawing.coastRubs ? { coastRubs: drawing.coastRubs.map((rub) => ({ ...rub, at: shiftedLine(rub.at, dx, dy) })) } : {}), ...(drawing.reference ? { reference: { ...drawing.reference, x: drawing.reference.x + dx, y: drawing.reference.y + dy } } : {}) };
}

/** What a pass over the sheet does to one stamp, whose usual size is `w` by `h`. Null when it misses. */
export function rubOn(stamp: MapStamp, { w, h }: { w: number; h: number }, rub: Rub): Rub | null {
  const far = rub.wide / 2 + (Math.hypot(w, h) * stamp.size) / 2;
  const [cos, sin] = [Math.cos((-(stamp.turn ?? 0) * Math.PI) / 180), Math.sin((-(stamp.turn ?? 0) * Math.PI) / 180)];
  const wide = rub.wide / stamp.size;
  const at: number[] = [];
  let [first, last] = [-1, -1];
  for (let i = 0; i < rub.at.length; i += 2) {
    const [dx, dy] = [rub.at[i] - stamp.x, rub.at[i + 1] - stamp.y];
    const x = ((dx * cos - dy * sin) / stamp.size) * (stamp.flip ? -1 : 1);
    const y = (dx * sin + dy * cos) / stamp.size;
    at.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
    // The part of the way from the last point counts too: a quick hand leaves them far apart.
    const from = Math.max(0, i - 2);
    const near = distanceTo(at.slice(from), 0, 0) <= far / stamp.size;
    if (near && crosses(at.slice(from), w / 2 + wide / 2, h / 2 + wide / 2)) {
      if (first < 0) first = from;
      last = i + 2;
    }
  }
  return first < 0 ? null : { ...rub, wide: Math.round(wide * 10) / 10, at: at.slice(first, last) };
}

/** Whether a short line comes inside a box around the middle. */
function crosses(at: number[], w: number, h: number): boolean {
  const [ax, ay] = at;
  const [bx, by] = [at[2] ?? ax, at[3] ?? ay];
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
  for (let i = 0; i <= steps; i += 1) if (Math.abs(ax + ((bx - ax) * i) / steps) <= w && Math.abs(ay + ((by - ay) * i) / steps) <= h) return true;
  return false;
}

/** How far a point is from a line. */
export function distanceTo(at: number[], x: number, y: number): number {
  let least = Math.hypot(at[0] - x, at[1] - y);
  for (let i = 2; i < at.length; i += 2) {
    const [ax, ay, bx, by] = [at[i - 2], at[i - 1], at[i], at[i + 1]];
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    const along = long ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
    least = Math.min(least, Math.hypot(ax + along * (bx - ax) - x, ay + along * (by - ay) - y));
  }
  return least;
}

export type Body = "whole" | "parts" | "none";

/**
 * Where a stamp is solid, so that it hides what is behind it: a mountain is
 * only lines, and another one would show through. Under its skyline, down to a
 * line along its foot. In "parts", each thing in it has its own, such as the
 * trees of a forest. `ink` is how dark each dot is, and so is what comes back.
 */
export function bodyOf(ink: Uint8ClampedArray | Uint8Array, w: number, h: number, how: Body): Uint8Array {
  const body = new Uint8Array(w * h);
  if (how === "none") return body;
  const DARK = 50;
  if (how === "whole") {
    fillUnder(body, w, h, (x, y) => ink[y * w + x] > DARK);
    return body;
  }
  // Things less than two cells apart are one thing.
  const cell = Math.max(2, Math.round(Math.max(w, h) / 60));
  const [cw, ch] = [Math.ceil(w / cell), Math.ceil(h / cell)];
  const part = new Int32Array(cw * ch).fill(-1);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (ink[y * w + x] > DARK) part[Math.floor(y / cell) * cw + Math.floor(x / cell)] = 0;
  let count = 0;
  for (let from = 0; from < part.length; from += 1) {
    if (part[from] !== 0) continue;
    count += 1;
    const todo = [from];
    part[from] = count;
    while (todo.length) {
      const at = todo.pop()!;
      const [x, y] = [at % cw, Math.floor(at / cw)];
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const next = (y + dy) * cw + x + dx;
          if (x + dx < 0 || x + dx >= cw || y + dy < 0 || y + dy >= ch || part[next] !== 0) continue;
          part[next] = count;
          todo.push(next);
        }
    }
  }
  for (let one = 1; one <= count; one += 1) fillUnder(body, w, h, (x, y) => ink[y * w + x] > DARK && part[Math.floor(y / cell) * cw + Math.floor(x / cell)] === one);
  return body;
}

/** Whether a stamp is filled with the color of the water. Lakes are, unless the writer says otherwise. */
export const hasWater = (stamp: MapStamp, usually: boolean): boolean => stamp.wet ?? usually;

/** Where the water is in a lake or a marsh, which are drawn as level lines: between those that are as near each other as most. What is narrow is a reed or a tuft beside it. */
export function waterOf(ink: Uint8ClampedArray | Uint8Array, w: number, h: number): Uint8Array {
  const dark = (x: number, y: number) => ink[y * w + x] > 90;
  const gaps: number[] = [];
  for (let x = 0; x < w; x += 2)
    for (let y = 0, last = -1; y < h; y += 1) {
      if (!dark(x, y)) continue;
      if (last >= 0 && y - last > 1) gaps.push(y - last);
      last = y;
    }
  const water = new Uint8Array(w * h);
  if (!gaps.length) return water;
  const usual = gaps.sort((a, b) => a - b)[gaps.length >> 1];
  const gap = Math.min(Math.max(3, Math.round(usual * 2.6)), Math.round(Math.max(w, h) * 0.14));
  /** Fills each run of a line whose parts are no more than `near` apart, if it is at least `least` long. */
  const fill = (long: number, near: number, least: number, on: (at: number) => boolean, put: (at: number) => void) => {
    for (let at = 0, first = -1, last = -1; at <= long + near; at += 1) {
      if (first >= 0 && at - last > near) {
        if (last - first >= least) for (let to = first; to <= last; to += 1) put(to);
        first = -1;
      }
      if (at >= long || !on(at)) continue;
      if (first < 0) first = at;
      last = at;
    }
  };
  const down = new Uint8Array(w * h);
  for (let x = 0; x < w; x += 1) fill(h, gap, gap * 0.8, (y) => dark(x, y), (y) => (down[y * w + x] = 1));
  // The narrow ones go first, and only then are the gaps in what is left closed.
  const level = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) {
    fill(w, Math.max(1, Math.round(w * 0.015)), w * 0.08, (x) => down[y * w + x] === 1, (x) => (level[y * w + x] = 1));
    fill(w, Math.round(w * 0.08), 0, (x) => level[y * w + x] === 1, (x) => (water[y * w + x] = 255));
  }
  // A pinhole is a gap in the lines. Anything larger is an island.
  const seen = Uint8Array.from(water);
  for (let from = 0; from < seen.length; from += 1) {
    if (seen[from]) continue;
    const hole = [from];
    seen[from] = 1;
    let open = false;
    for (let i = 0; i < hole.length; i += 1) {
      const [x, y] = [hole[i] % w, Math.floor(hole[i] / w)];
      if (!x || !y || x === w - 1 || y === h - 1) open = true;
      for (const next of [x && hole[i] - 1, x < w - 1 && hole[i] + 1, y && hole[i] - w, y < h - 1 && hole[i] + w]) if (next && !seen[next]) (seen[next] = 1), hole.push(next);
    }
    if (!open && hole.length < w * h * 0.02) for (const at of hole) water[at] = 255;
  }
  return water;
}

function fillUnder(body: Uint8Array, w: number, h: number, dark: (x: number, y: number) => boolean): void {
  const tops: { x: number; y: number }[] = [];
  const feet: { x: number; y: number }[] = [];
  for (let x = 0; x < w; x += 1) {
    let top = 0;
    while (top < h && !dark(x, top)) top += 1;
    if (top === h) continue;
    let foot = h - 1;
    while (!dark(x, foot)) foot -= 1;
    tops.push({ x, y: top });
    // The lowest line that stays under everything, as a string pulled tight below it.
    while (feet.length > 1) {
      const [a, b] = feet.slice(-2);
      if ((b.x - a.x) * (foot - a.y) - (b.y - a.y) * (x - a.x) < 0) break;
      feet.pop();
    }
    feet.push({ x, y: foot });
  }
  let [t, f] = [0, 0];
  for (let x = tops[0]?.x ?? w; tops.length && x <= tops[tops.length - 1].x; x += 1) {
    while (t < tops.length - 2 && tops[t + 1].x <= x) t += 1;
    while (f < feet.length - 2 && feet[f + 1].x <= x) f += 1;
    const [top, foot] = [between(tops, t, x), between(feet, f, x)];
    for (let y = Math.ceil(top); y <= foot; y += 1) body[y * w + x] = 255;
  }
}

function between(line: { x: number; y: number }[], at: number, x: number): number {
  const [a, b] = [line[at], line[at + 1] ?? line[at]];
  return b.x === a.x ? a.y : a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y);
}

/* ---------- Reading it back ---------- */

const MOST = 20000;
/** A picture kept with the book. */
const PICTURE = /^assets\/[0-9a-f]{24}\.(?:jpg|png|webp|gif)$/;

export function parseDrawing(value: unknown): MapDrawing | undefined {
  const raw = value as Record<string, unknown> | null;
  if (!raw || typeof raw !== "object") return undefined;
  const number = (item: unknown, least: number, most: number, usual: number) => (typeof item === "number" && Number.isFinite(item) ? Math.min(most, Math.max(least, item)) : usual);
  const list = (item: unknown) => (Array.isArray(item) ? (item.slice(0, MOST) as (Record<string, unknown> | null)[]) : []).filter((one) => !!one && typeof one === "object") as Record<string, unknown>[];
  const points = (item: unknown): number[] | null => (Array.isArray(item) && item.length >= 2 && item.length % 2 === 0 && item.length <= 10 * MOST && item.every((one) => typeof one === "number" && Number.isFinite(one)) ? (item as number[]) : null);
  const one = <T extends string>(item: unknown, from: readonly T[], usual: T): T => (from.includes(item as T) ? (item as T) : usual);
  const color = (item: unknown, usual: string) => (typeof item === "string" && /^#[0-9a-f]{6}$/i.test(item) ? item : usual);
  const blank = blankDrawing();
  const [w, h] = [number(raw.w, 0, SHEET, 0), number(raw.h, 0, SHEET, 0)];
  if (w < 100 || h < 100) return undefined;
  const paper = (raw.paper ?? {}) as Record<string, unknown>;
  const place = (item: Record<string, unknown>) => ({ x: number(item.x, -SHEET, 2 * SHEET, 0), y: number(item.y, -SHEET, 2 * SHEET, 0) });
  const turn = (item: Record<string, unknown>) => {
    const by = number(item.turn, -180, 180, 0);
    return by ? { turn: by } : {};
  };
  const fill = (item: unknown): Fill | undefined => {
    const from = item as Record<string, unknown> | null;
    return from && typeof from === "object" && color(from.color, "") ? { color: from.color as string, much: number(from.much, 0, 1, 1) } : undefined;
  };
  // Color was once one of the ways to draw the sea.
  const [landFill, waterFill] = [fill(raw.landFill), fill(raw.waterFill) ?? (raw.sea === "wash" ? { color: FILLS.water[0][0], much: 1 } : undefined)];
  const layers = Object.fromEntries(
    LAYERS.flatMap(([id]) => {
      const look = (raw.layers as Record<string, Record<string, unknown> | undefined> | undefined)?.[id];
      return look && typeof look === "object" ? [[id, { much: number(look.much, 0, 1, 1), ...(look.hidden === true ? { hidden: true as const } : {}) }]] : [];
    }),
  );
  const under = raw.reference as Record<string, unknown> | undefined;
  const rubs = (raw: unknown) => {
    const all = list(raw).flatMap((rub): Rub[] => {
      const at = points(rub.at);
      return at ? [{ how: one(rub.how, ["erase", "smudge", "blur"] as const, "erase"), much: number(rub.much, 0.01, 1, 1), wide: number(rub.wide, 0.1, 2 * SHEET, 40), at }] : [];
    });
    return all.length ? all : undefined;
  };
  const mends = (raw: unknown): CoastRub[] => list(raw).flatMap((rub): CoastRub[] => {
    if (rub.how !== "mend") return rubs([rub]) ?? [];
    const at = points(rub.at);
    return at ? [{ how: "mend", much: 1, wide: number(rub.wide, 0.1, 2 * SHEET, 40), at, ...(rub.shape === "in" || rub.shape === "out" ? { shape: rub.shape } : {}) }] : [];
  });
  const coastRubs = mends(raw.coastRubs);
  const rubsOf = (item: Record<string, unknown>) => {
    const all = rubs(item.rubs);
    return all ? { rubs: all } : {};
  };
  return {
    w,
    h,
    paper: {
      sheet: one(paper.sheet, PAPERS.map(([id]) => id), blank.paper.sheet as (typeof PAPERS)[number][0]),
      tone: number(paper.tone, -1, 1, 0),
      stains: number(paper.stains, 0, 1, 0),
      folds: Math.round(number(paper.folds, 0, 3, 0)),
      crease: number(paper.crease, 0, 1, 0.5),
      edge: one(paper.edge, ["straight", "torn", "burnt"] as const, "straight"),
      tear: Math.round(number(paper.tear, 0, 99999, 0)),
      rips: Math.round(number(paper.rips, 0, MOST_RIPS, 0)),
      ripped: Math.round(number(paper.ripped, 0, 99999, 0)),
    },
    ink: color(raw.ink, blank.ink),
    sea: raw.sea === "wash" ? "plain" : one(raw.sea, ["lines", "plain"] as const, "lines"),
    ...(landFill ? { landFill } : {}),
    ...(waterFill ? { waterFill } : {}),
    ...(coastRubs.length ? { coastRubs } : {}),
    ...(Object.keys(layers).length ? { layers } : {}),
    ...(under && typeof under === "object" && typeof under.image === "string" && PICTURE.test(under.image)
      ? { reference: { image: under.image, ...place(under), w: number(under.w, 1, 4 * SHEET, SHEET), h: number(under.h, 1, 4 * SHEET, SHEET), size: number(under.size, 0.05, 20, 1), ...turn(under), much: number(under.much, 0, 1, 1), map: number(under.map, 0, 1, 0.5), ...(under.hidden === true ? { hidden: true as const } : {}) } }
      : {}),
    strokes: list(raw.strokes).flatMap((stroke): Stroke[] => {
      const at = points(stroke.at);
      return at ? [{ ...(stroke.water === true ? { water: true as const } : {}), wide: number(stroke.wide, 4, SHEET, 100), at, ...(stroke.shape === "in" || stroke.shape === "out" ? { shape: stroke.shape } : {}), ...(stroke.exact === true ? { exact: true as const } : {}) }] : [];
    }),
    items: list(raw.items).flatMap((item): MapItem[] => {
      if (item.kind === "stamp" && typeof item.stamp === "string" && /^[a-z0-9-]{1,80}$/.test(item.stamp)) return [{ kind: "stamp", stamp: item.stamp, ...place(item), size: number(item.size, 0.1, 10, 1), ...turn(item), ...(item.flip === true ? { flip: true as const } : {}), ...(typeof item.wet === "boolean" ? { wet: item.wet } : {}), ...rubsOf(item) }];
      if (item.kind === "line") {
        const at = points(item.at);
        return at ? [{ kind: "line", line: one(item.line, ["river", "road", "trail", "border"] as const, "river"), wide: number(item.wide, 1, 100, 6), at }] : [];
      }
      if (item.kind === "words" && typeof item.text === "string" && item.text.trim()) {
        const bend = number(item.bend, -180, 180, 0);
        return [{ kind: "words", text: item.text.slice(0, 200), ...place(item), size: number(item.size, 10, 600, 70), font: one(item.font, MAP_FONTS.map(([id]) => id), "im-fell-english-sc"), ...turn(item), ...(bend ? { bend } : {}) }];
      }
      return [];
    }),
  };
}
