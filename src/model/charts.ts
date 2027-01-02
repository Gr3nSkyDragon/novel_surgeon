import { t } from "../i18n";
import art from "./data/chartArt.json";
import library from "./data/constellations.json";
import { createId } from "./ids";
import { anyTear, INKS, MAP_FONTS, MOST_RIPS, PAPERS, SHEET, shiftedLine, type MapWords, type Paper } from "./mapDrawing";

/**
 * Charts of the book's skies. A chart is kept with the maps, as a picture that
 * it can be drawn again from. All three kinds are made of the same things:
 * stars and planets, which stand by themselves or go around one another, and
 * the lines that join them.
 */
export const CHART_KINDS = [
  ["stars", t("Star Chart")],
  ["solar", t("Solar System")],
  ["systems", t("Star Systems")],
] as const;
export type ChartKind = (typeof CHART_KINDS)[number][0];

/** What a star or a planet can look like. All of them were made by people: public/charts names each one. */
export const STAR_LOOKS = [
  ["dot", t("Dot")],
  ["four", t("Four Points")],
  ["four-open", t("Four Open Points")],
  ["five", t("Five Points")],
  ["six", t("Six Points")],
  ["eight", t("Eight Points")],
  ["eight-fine", t("Eight Fine Points")],
  ["eight-thin", t("Eight Thin Points")],
  ["burst", t("Engraved")],
  ["twelve", t("Twelve Points")],
  ["sixteen", t("Sixteen Points")],
  ["ringed", t("Ringed")],
  ["circled", t("Circled Dot")],
  ["rapier-star", t("Hand-Cut Star")],
  ["rapier-compass", t("Compass Star")],
  ["rapier-fine", t("Fine Compass")],
  ["rapier-crossed", t("Crossed Points")],
  ["glow-bright", t("Bright Star")],
  ["glow-long", t("Shining Star")],
  ["glow-crossed", t("Crossed Rays")],
  ["glow-halo", t("Star with a Halo")],
] as const;
export const SUN_LOOKS = [
  ["sun", t("Sun")],
  ["rays", t("Sun with Rays")],
  ["sun-open", t("Open Sun")],
  ["sun-plain", t("Plain Sun")],
  ["sun-disc", t("Banded Sun")],
  ["sun-wheel", t("Sun Wheel")],
  ["sun-waves", t("Sun with Wavy Rays")],
  ["sun-flames", t("Burning Sun")],
  ["sun-uruguay", t("Sun of May")],
  ["sun-emblem", t("Sun Emblem")],
  ["hole", t("Eclipse")],
] as const;
export const DEEP_LOOKS = [
  ["cluster", t("Cluster")],
  ["comet", t("Comet")],
  ["comet-mark", t("Comet Mark")],
] as const;
/** Only for show. */
export const DECORATION_LOOKS = [["astrolabe", t("Astrolabe")]] as const;
export const PLANET_LOOKS = [
  ["bands", t("Banded")],
  ["gas", t("Ringed Planet")],
  ["saturn-drawn", t("Saturn, Drawn")],
  ["craters", t("Cratered")],
  ["storm", t("Jupiter")],
  ["saturn", t("Saturn")],
  ["land", t("Mars")],
  ["crescent", t("Moon")],
  ...Array.from({ length: 18 }, (_, index) => [`painted-${index}`, t("Painted {index}", { index: index + 1 })] as const),
] as const;
/** Looks the app drew itself once, and what stands in for them in a chart that has one. */
const GONE: Record<string, string> = { double: "ringed", glow: "dot", flare: "four", ball: "sun-plain", cloud: "cluster", spiral: "cluster", plain: "craters", smooth: "craters" };
export const isPlanet = (look: string): boolean => PLANET_LOOKS.some(([id]) => id === look);
const IN_COLOR = new Set(["storm", "saturn", "land", "crescent"]);
/** In colors of its own, unless the writer picks one. */
export const isPainted = (look: string): boolean => look.startsWith("painted-") || IN_COLOR.has(look);
/** Where a look keeps the color picked for it. Painted ones once ignored `color`, and old charts must stay as they were. */
export const colored = (look: string, color: string | undefined): Pick<Sphere, "color" | "wash"> => (isPainted(look) ? { wash: color } : { color });
const LOOKS = new Set<string>([...STAR_LOOKS, ...SUN_LOOKS, ...DEEP_LOOKS, ...DECORATION_LOOKS, ...PLANET_LOOKS].map(([id]) => id));
/** How wide each usually is on a sheet 2700 across. */
export const usualSize = (look: string): number => (isPlanet(look) ? 120 : SUN_LOOKS.some(([id]) => id === look) ? 260 : DEEP_LOOKS.some(([id]) => id === look) ? 240 : look === "astrolabe" ? 800 : look.startsWith("glow-") ? 110 : 46);

export type Side = "below" | "above" | "left" | "right";
/** Something in the sky. `size` is how wide it is. `turn` is in degrees. */
export type Sphere = {
  id: string;
  look: string;
  x: number;
  y: number;
  size: number;
  /** Unset is the ink of the chart, or the look's own color. */
  color?: string;
  /** The color over a painted one, in place of its own. */
  wash?: string;
  turn?: number;
  name?: string;
  side?: Side;
  /** A planet's own ring. */
  ring?: true;
  /** Goes around another, `far` from it, at an angle in degrees. Then `x` and `y` mean nothing. */
  round?: { id: string; far: number; angle: number };
};
export type Link = { id: string; a: string; b: string };
export type Dash = "solid" | "dashed" | "dotted";
/** Drawn by hand. */
export type Trail = { id: string; at: number[]; wide: number; dash: Dash };
/** A belt of rocks or dust around something. */
export type Belt = { id: string; round: string; far: number; wide: number; how: "rocks" | "dust" };
/** A picture behind the stars. `much` is how strongly it shows. */
export type Figure = { id: string; art: string; x: number; y: number; size: number; turn?: number; flip?: true; much: number; /** In its own colors, not the ink of the chart. */ painted?: true };
export type ChartWords = MapWords & { id: string };
/** A constellation's name, set off from its middle. It goes by any one of its stars. */
export type Title = { id: string; star: string; text: string; dx: number; dy: number; size: number };

export const CHART_LAYERS = [
  ["figures", t("Figures")],
  ["lines", t("Lines")],
  ["spheres", t("Stars and Planets")],
  ["names", t("Names and Words")],
] as const;
export type ChartLayer = (typeof CHART_LAYERS)[number][0];

export type Chart = {
  kind: ChartKind;
  w: number;
  h: number;
  paper: Paper;
  /** Night lays a dark sky over the paper. */
  sky: "night" | "paper";
  color: string;
  ink: string;
  /** How thick the small stars are in the background, and the bright band across them, from 0 to 1. */
  dust: number;
  glow: number;
  glowColor: string;
  seed: number;
  frame: "full" | "round";
  /** `true` is plain circles and lines. */
  grid: boolean | "astrolabe";
  /** How far the orbits lean away, from 0, seen from above, to 1. */
  tilt: number;
  font: string;
  nameSize: number;
  join: { wide: number; dash: Dash };
  spheres: Sphere[];
  links: Link[];
  trails: Trail[];
  belts: Belt[];
  figures: Figure[];
  words: ChartWords[];
  titles: Title[];
  /** What isn't shown. */
  hidden?: ChartLayer[];
};

export const SKIES = [
  ["#14203f", t("Midnight")],
  ["#0b0d16", t("Black")],
  ["#2b2350", t("Violet")],
  ["#10383d", t("Deep Teal")],
  ["#3a1d2b", t("Wine")],
] as const;
export const LIGHT_INKS = [
  ["#f3e9d0", t("Ivory")],
  ["#e3b85c", t("Gold")],
  ["#b9d3ee", t("Pale Blue")],
  ["#ffffff", t("White")],
  ["#eab3b0", t("Rose")],
] as const;
export const GLOWS = [
  ["#8fa7d9", t("Blue")],
  ["#c58bd0", t("Violet")],
  ["#e0a46c", t("Amber")],
  ["#6fc2b0", t("Teal")],
  ["#d9727f", t("Rose")],
] as const;
/** What to color stars and planets. */
export const TINTS = [
  ["#ffd27a", t("Gold")],
  ["#ff9c5b", t("Orange")],
  ["#e2604f", t("Red")],
  ["#8fc1ff", t("Blue")],
  ["#7cc4a4", t("Green")],
  ["#b79ae0", t("Violet")],
  ["#c9b394", t("Sand")],
] as const;
export const CHART_FONTS = [...MAP_FONTS, ["orbitron", t("Starship")], ["michroma", t("Console")], ["oxanium", t("Station")], ["audiowide", t("Cruiser")], ["zen-dots", t("Android")], ["poiret-one", t("Art Deco")]] as const;

export type FigureArt = { id: string; name: string; w: number; h: number };
export const FIGURES: FigureArt[] = art;
export const figureOf = (id: string): FigureArt | undefined => FIGURES.find((item) => item.id === id);
/** How much of its own size a figure is when it is put down. */
export const FIGURE_SIZE = 0.8;

export type Known = { id: string; name: string; means: string; w: number; h: number; stars: number[][]; links: number[][] };
/** The constellations of Earth's sky. */
export const CONSTELLATIONS = library as Known[];

const id = (kind: string) => createId(kind);

export function blankChart(kind: ChartKind): Chart {
  const [w, h] = [2700, 1900];
  const sun: Sphere = { id: id("sky"), look: "sun", x: w / 2, y: h / 2, size: 280, color: TINTS[0][0] };
  return {
    kind,
    w,
    h,
    paper: { sheet: "cream", tone: 0, stains: 0, folds: 0, crease: 0.5, edge: "straight", tear: anyTear(), rips: 0, ripped: anyTear() },
    sky: "night",
    color: kind === "stars" ? SKIES[0][0] : SKIES[1][0],
    ink: LIGHT_INKS[0][0],
    dust: 0.35,
    glow: kind === "stars" ? 0.3 : 0,
    glowColor: GLOWS[0][0],
    seed: anyTear(),
    frame: "full",
    grid: false,
    tilt: 0,
    font: "im-fell-english-sc",
    nameSize: 44,
    join: { wide: 4, dash: "solid" },
    spheres: kind === "solar" ? [sun] : [],
    links: [],
    trails: [],
    belts: [],
    figures: [],
    words: [],
    titles: [],
  };
}

/** With a sky of the other kind, and an ink that shows on it. */
export const underSky = (chart: Chart, sky: Chart["sky"]): Partial<Chart> => (sky === chart.sky ? {} : { sky, ink: sky === "night" ? LIGHT_INKS[0][0] : INKS[0][0] });

/* ---------- Where things are ---------- */

/** How tall an orbit is for its width. */
export const flatness = ({ tilt }: Pick<Chart, "tilt">): number => 1 - 0.8 * tilt;

export type Spot = { x: number; y: number };
/** Where everything is, by its id, with what goes around something put in its place. */
export function spots(chart: Pick<Chart, "spheres" | "tilt">): Map<string, Spot> {
  const byId = new Map(chart.spheres.map((one) => [one.id, one]));
  const out = new Map<string, Spot>();
  const flat = flatness(chart);
  const find = (one: Sphere, deep: number): Spot => {
    const known = out.get(one.id);
    if (known) return known;
    const around = one.round && deep < 9 ? byId.get(one.round.id) : undefined;
    let at: Spot = { x: one.x, y: one.y };
    if (around) {
      const middle = find(around, deep + 1);
      const angle = (one.round!.angle * Math.PI) / 180;
      at = { x: middle.x + Math.cos(angle) * one.round!.far, y: middle.y + Math.sin(angle) * one.round!.far * flat };
    }
    out.set(one.id, at);
    return at;
  };
  for (const one of chart.spheres) find(one, 0);
  return out;
}

/** The orbit that runs through a point: how far out, and at what angle. */
export function orbitThrough(middle: Spot, { x, y }: Spot, flat: number): { far: number; angle: number } {
  const [dx, dy] = [x - middle.x, (y - middle.y) / flat];
  return { far: Math.max(20, Math.round(Math.hypot(dx, dy))), angle: Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * 10) / 10 };
}

/** What a thing goes around, all the way up, with itself last. */
function lineage(chart: Chart, start: string): string[] {
  const way = [start];
  for (let one = chart.spheres.find((item) => item.id === start); one?.round && way.length < 10; one = chart.spheres.find((item) => item.id === one!.round!.id)) way.unshift(one.round.id);
  return way;
}
/** What goes around something, and what goes around that. */
export function satellites(chart: Chart, of: string): string[] {
  return chart.spheres.filter((one) => one.id !== of && lineage(chart, one.id).includes(of)).map((one) => one.id);
}

/** Every star joined to this one, by however many lines. */
export function constellation(chart: Pick<Chart, "links">, star: string): string[] {
  const found = new Set([star]);
  const next = [star];
  while (next.length) {
    const at = next.pop()!;
    for (const { a, b } of chart.links) {
      const other = a === at ? b : b === at ? a : null;
      if (other && !found.has(other)) (found.add(other), next.push(other));
    }
  }
  return [...found];
}
export const titleOf = (chart: Chart, star: string): Title | undefined => {
  const stars = new Set(constellation(chart, star));
  return chart.titles.find((title) => stars.has(title.star));
};
/** Where a constellation's name goes: under it, until it is moved. */
export function titleSpot(chart: Chart, title: Title, where = spots(chart)): Spot {
  const all = constellation(chart, title.star).flatMap((star) => where.get(star) ?? []);
  if (!all.length) return { x: title.dx, y: title.dy };
  const xs = all.map(({ x }) => x);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2 + title.dx, y: Math.max(...all.map(({ y }) => y)) + title.dy };
}

/* ---------- Changing it ---------- */

export const newSphere = (look: string, x: number, y: number, more: Partial<Sphere> = {}): Sphere => ({ id: id("sky"), look, x: Math.round(x), y: Math.round(y), size: usualSize(look), ...more });

/** With two stars joined, or parted again if they were. */
export function joined(chart: Chart, a: string, b: string): Partial<Chart> {
  if (a === b) return {};
  const links = chart.links.filter((link) => !((link.a === a && link.b === b) || (link.a === b && link.b === a)));
  return { links: links.length < chart.links.length ? links : [...links, { id: id("link"), a, b }] };
}

/** With the constellation that a star is in named, or renamed. No name takes it off. */
export function titled(chart: Chart, star: string, text: string): Partial<Chart> {
  const now = titleOf(chart, star);
  if (!now) return text ? { titles: [...chart.titles, { id: id("title"), star, text, dx: 0, dy: 110, size: Math.round(chart.nameSize * 1.6) }] } : {};
  return { titles: text ? chart.titles.map((title) => (title === now ? { ...title, text } : title)) : chart.titles.filter((title) => title !== now) };
}

/** Without some stars or planets, and so without their lines, moons, and belts. A constellation keeps its name while any of it is left. */
export function without(chart: Chart, gone: string[]): Partial<Chart> {
  const all = new Set([...gone, ...gone.flatMap((one) => satellites(chart, one))]);
  return {
    spheres: chart.spheres.filter((one) => !all.has(one.id)),
    links: chart.links.filter(({ a, b }) => !all.has(a) && !all.has(b)),
    belts: chart.belts.filter(({ round }) => !all.has(round)),
    titles: chart.titles.flatMap((title) => {
      if (!all.has(title.star)) return [title];
      const star = constellation(chart, title.star).find((one) => !all.has(one));
      return star ? [{ ...title, star }] : [];
    }),
  };
}

/** Moves things together. What goes around one of them comes along by itself. */
export function carried(chart: Chart, which: string[], dx: number, dy: number): Partial<Chart> {
  const moving = new Set(which);
  return { spheres: chart.spheres.map((one) => (moving.has(one.id) && !one.round ? { ...one, x: Math.round(one.x + dx), y: Math.round(one.y + dy) } : one)) };
}

/** Turns things, and spreads them out or draws them in, around a point. */
export function spun(chart: Chart, which: string[], middle: Spot, size: number, turn: number): Partial<Chart> {
  const moving = new Set(which);
  const [cos, sin] = [Math.cos((turn * Math.PI) / 180) * size, Math.sin((turn * Math.PI) / 180) * size];
  return {
    spheres: chart.spheres.map((one) => {
      if (!moving.has(one.id) || one.round) return one;
      const [dx, dy] = [one.x - middle.x, one.y - middle.y];
      return { ...one, x: Math.round(middle.x + dx * cos - dy * sin), y: Math.round(middle.y + dx * sin + dy * cos) };
    }),
  };
}

/** With one of Earth's constellations on it, `wide` across its longer side, around a point. */
export function withKnown(chart: Chart, known: Known, at: Spot, wide: number, look: string, named: boolean): { change: Partial<Chart>; star: string } {
  const scale = wide / 1000;
  // Planets this close together are drawn small enough to stand apart.
  const usual = Math.min(usualSize(look), wide * 0.06);
  const stars = known.stars.map(([x, y, bright]) => newSphere(look, at.x + (x - known.w / 2) * scale, at.y + (y - known.h / 2) * scale, { size: Math.max(6, Math.round(usual * (0.4 + bright * 0.2))) }));
  const links = known.links.map(([a, b]) => ({ id: id("link"), a: stars[a].id, b: stars[b].id }));
  const next = { ...chart, spheres: [...chart.spheres, ...stars], links: [...chart.links, ...links] };
  return { change: { spheres: next.spheres, links: next.links, ...(named ? titled(next, stars[0].id, known.name) : {}) }, star: stars[0].id };
}

/** On a sheet of another shape, with everything still in the middle. */
export function reshapedChart(chart: Chart, w: number, h: number): Partial<Chart> {
  const [dx, dy] = [(w - chart.w) / 2, (h - chart.h) / 2];
  const by = <T extends Spot>(list: T[]) => list.map((one) => ({ ...one, x: Math.round(one.x + dx), y: Math.round(one.y + dy) }));
  return { w, h, spheres: by(chart.spheres), figures: by(chart.figures), words: by(chart.words), trails: chart.trails.map((trail) => ({ ...trail, at: shiftedLine(trail.at, dx, dy) })) };
}

/** A hand-drawn line whose ends settle on the stars they come near. */
export function settled(at: number[], near: (spot: Spot) => Spot | null): number[] {
  const out = [...at];
  for (const from of [0, at.length - 2]) {
    const on = near({ x: at[from], y: at[from + 1] });
    if (on) [out[from], out[from + 1]] = [Math.round(on.x), Math.round(on.y)];
  }
  return out;
}

/* ---------- Reading it back ---------- */

const MOST = 20000;

export function parseChart(value: unknown): Chart | undefined {
  const raw = value as Record<string, unknown> | null;
  if (!raw || typeof raw !== "object") return undefined;
  const number = (item: unknown, least: number, most: number, usual: number) => (typeof item === "number" && Number.isFinite(item) ? Math.min(most, Math.max(least, item)) : usual);
  const pick = <T extends string>(item: unknown, from: readonly T[], usual: T): T => (from.includes(item as T) ? (item as T) : usual);
  const hue = (item: unknown, usual: string) => (typeof item === "string" && /^#[0-9a-f]{6}$/i.test(item) ? item : usual);
  const text = (item: unknown) => (typeof item === "string" ? item.slice(0, 200) : "");
  const seen = new Set<string>();
  const list = (item: unknown) =>
    (Array.isArray(item) ? item.slice(0, MOST) : []).filter((one): one is Record<string, unknown> & { id: string } => {
      if (!one || typeof one !== "object" || typeof one.id !== "string" || !one.id || seen.has(one.id)) return false;
      seen.add(one.id);
      return true;
    });
  const place = (item: Record<string, unknown>) => ({ x: number(item.x, -SHEET, 2 * SHEET, 0), y: number(item.y, -SHEET, 2 * SHEET, 0) });
  const turned = (item: Record<string, unknown>) => {
    const turn = number(item.turn, -180, 180, 0);
    return turn ? { turn } : {};
  };
  if (!CHART_KINDS.some(([kind]) => kind === raw.kind)) return undefined;
  const blank = blankChart(raw.kind as ChartKind);
  const [w, h] = [number(raw.w, 0, SHEET, 0), number(raw.h, 0, SHEET, 0)];
  if (w < 100 || h < 100) return undefined;
  const paper = (raw.paper ?? {}) as Record<string, unknown>;
  const fonts = CHART_FONTS.map(([font]) => font);
  const join = (raw.join ?? {}) as Record<string, unknown>;
  const dashes = ["solid", "dashed", "dotted"] as const;
  const spheres = list(raw.spheres).flatMap((item): Sphere[] => {
    const look = typeof item.look === "string" ? (Object.hasOwn(GONE, item.look) ? GONE[item.look] : item.look) : "";
    if (!LOOKS.has(look)) return [];
    const round = item.round as Record<string, unknown> | undefined;
    const color = hue(item.color, "");
    const wash = hue(item.wash, "");
    return [
      {
        id: item.id,
        look,
        ...place(item),
        size: number(item.size, 2, 2000, usualSize(look)),
        ...(color ? { color } : {}),
        ...(wash ? { wash } : {}),
        ...turned(item),
        ...(text(item.name) ? { name: text(item.name) } : {}),
        ...(["above", "left", "right", "below"].includes(item.side as string) ? { side: item.side as Side } : {}),
        ...(item.ring === true ? { ring: true as const } : {}),
        ...(round && typeof round === "object" && typeof round.id === "string" ? { round: { id: round.id, far: number(round.far, 1, 2 * SHEET, 300), angle: number(round.angle, -360, 360, 0) } } : {}),
      },
    ];
  });
  const here = new Map(spheres.map((one) => [one.id, one]));
  // Nothing goes around itself, or around what isn't there.
  for (const one of spheres) {
    const way = new Set([one.id]);
    for (let up = one; up.round; up = here.get(up.round.id)!) {
      if (here.has(up.round.id) && !way.has(up.round.id)) way.add(up.round.id);
      else {
        delete up.round;
        break;
      }
    }
  }
  const hidden = CHART_LAYERS.map(([layer]) => layer).filter((layer) => Array.isArray(raw.hidden) && raw.hidden.includes(layer));
  return {
    ...(hidden.length ? { hidden } : {}),
    kind: raw.kind as ChartKind,
    w,
    h,
    paper: {
      sheet: pick(paper.sheet, PAPERS.map(([sheet]) => sheet), "cream"),
      tone: number(paper.tone, -1, 1, 0),
      stains: number(paper.stains, 0, 1, 0),
      folds: Math.round(number(paper.folds, 0, 3, 0)),
      crease: number(paper.crease, 0, 1, 0.5),
      edge: pick(paper.edge, ["straight", "torn", "burnt"] as const, "straight"),
      tear: Math.round(number(paper.tear, 0, 99999, 0)),
      rips: Math.round(number(paper.rips, 0, MOST_RIPS, 0)),
      ripped: Math.round(number(paper.ripped, 0, 99999, 0)),
    },
    sky: pick(raw.sky, ["night", "paper"] as const, "night"),
    color: hue(raw.color, blank.color),
    ink: hue(raw.ink, blank.ink),
    dust: number(raw.dust, 0, 1, 0),
    glow: number(raw.glow, 0, 1, 0),
    glowColor: hue(raw.glowColor, blank.glowColor),
    seed: Math.round(number(raw.seed, 0, 99999, 0)),
    frame: pick(raw.frame, ["full", "round"] as const, "full"),
    grid: raw.grid === "astrolabe" ? raw.grid : raw.grid === true,
    tilt: number(raw.tilt, 0, 1, 0),
    font: pick<string>(raw.font, fonts, blank.font),
    nameSize: number(raw.nameSize, 10, 400, blank.nameSize),
    join: { wide: number(join.wide, 1, 60, 4), dash: pick(join.dash, dashes, "solid") },
    spheres,
    links: list(raw.links).flatMap(({ id, a, b }) => (typeof a === "string" && typeof b === "string" && a !== b && here.has(a) && here.has(b) ? [{ id, a, b }] : [])),
    trails: list(raw.trails).flatMap((item): Trail[] => {
      const at = item.at;
      return Array.isArray(at) && at.length >= 4 && at.length % 2 === 0 && at.length <= 10 * MOST && at.every((one) => typeof one === "number" && Number.isFinite(one)) ? [{ id: item.id, at, wide: number(item.wide, 1, 60, 4), dash: pick(item.dash, dashes, "solid") }] : [];
    }),
    belts: list(raw.belts).flatMap((item): Belt[] => (typeof item.round === "string" && here.has(item.round) ? [{ id: item.id, round: item.round, far: number(item.far, 1, 2 * SHEET, 500), wide: number(item.wide, 2, SHEET, 90), how: pick(item.how, ["rocks", "dust"] as const, "rocks") }] : [])),
    figures: list(raw.figures).flatMap((item): Figure[] => (typeof item.art === "string" && figureOf(item.art) ? [{ id: item.id, art: item.art, ...place(item), size: number(item.size, 0.05, 10, FIGURE_SIZE), ...turned(item), ...(item.flip === true ? { flip: true as const } : {}), much: number(item.much, 0.02, 1, 0.5), ...(item.painted === true ? { painted: true as const } : {}) }] : [])),
    words: list(raw.words).flatMap((item): ChartWords[] => {
      if (!text(item.text).trim()) return [];
      const bend = number(item.bend, -180, 180, 0);
      return [{ id: item.id, kind: "words", text: text(item.text), ...place(item), size: number(item.size, 10, 600, 70), font: pick<string>(item.font, fonts, blank.font), ...turned(item), ...(bend ? { bend } : {}) }];
    }),
    titles: list(raw.titles).flatMap((item): Title[] => (text(item.text).trim() && typeof item.star === "string" && here.has(item.star) ? [{ id: item.id, star: item.star, text: text(item.text), dx: number(item.dx, -SHEET, SHEET, 0), dy: number(item.dy, -SHEET, SHEET, 110), size: number(item.size, 10, 600, 70) }] : [])),
  };
}
