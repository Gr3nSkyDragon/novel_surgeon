import { PICTURE_PATH, bible, entriesOf, type StoryBible } from "./bible";
import { parseChart, type Chart } from "./charts";
import { createId } from "./ids";
import { parseDrawing, type MapDrawing } from "./mapDrawing";
import type { Project } from "./types";

/**
 * Maps of the book's world: a picture, with pins on it that name places. A pin
 * linked to a place in the Story Bible goes by that place's name, so renaming
 * the place renames the pin. Maps can be printed at the front of the book (see
 * model/frontPages).
 */
export type MapPin = {
  id: string;
  /** Where on the picture, from its top left corner, as shares of its width and height. */
  x: number;
  y: number;
  /** The Story Bible entry it stands for. */
  entryId?: string;
  /** Its words when it stands for no entry, or when it should say something else. */
  label?: string;
};

export type WorldMap = {
  id: string;
  name: string;
  /** Path inside the book's folder, such as "assets/1a2b….jpg". */
  image: string;
  /** The picture's size in dots, for its shape. */
  w: number;
  h: number;
  pins: MapPin[];
  /** Kept out of the printed book, though the maps page is in it. */
  leftOut?: boolean;
  /** Printed as the picture alone. For a map whose names are drawn on it already. */
  bare?: boolean;
  /** What the picture was made from, when it was drawn in the app. */
  drawing?: MapDrawing;
  /** The same for a chart of the sky, which is kept with the maps. */
  chart?: Chart;
  /** Drawn on since the picture was made. */
  behind?: boolean;
};

const share = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 10000) / 10000;

export const maps = (project: Project): WorldMap[] => bible(project).maps ?? [];

/** The charts of the sky, or the maps without them. */
export const mapsOf = (project: Project, charts: boolean): WorldMap[] => maps(project).filter((map) => !!map.chart === charts);

function withMaps(project: Project, change: (now: WorldMap[]) => WorldMap[]): Project {
  const { maps: _, ...rest } = bible(project);
  const next = change(maps(project));
  return { ...project, bible: { ...rest, ...(next.length ? { maps: next } : {}) } };
}

export function addMap(project: Project, map: Pick<WorldMap, "name" | "image" | "w" | "h" | "drawing" | "chart">): { project: Project; id: string } {
  const id = createId("map");
  return { project: withMaps(project, (now) => [...now, { id, ...map, pins: [] }]), id };
}

export const updateMap = (project: Project, id: string, patch: Partial<Omit<WorldMap, "id" | "pins">>): Project =>
  withMaps(project, (now) =>
    now.map((map) => {
      if (map.id !== id) return map;
      const next = { ...map, ...patch };
      if (!next.leftOut) delete next.leftOut;
      if (!next.bare) delete next.bare;
      return next;
    }),
  );

export const removeMap = (project: Project, id: string): Project => withMaps(project, (now) => now.filter((map) => map.id !== id));

export function moveMap(project: Project, id: string, by: -1 | 1): Project {
  return withMaps(project, (now) => {
    const at = now.findIndex((map) => map.id === id);
    // Past the next of its own kind: charts and maps are listed apart.
    let to = at + by;
    while (now[to] && !now[to].chart !== !now[at]?.chart) to += by;
    if (at < 0 || to < 0 || to >= now.length) return now;
    const next = [...now];
    [next[at], next[to]] = [next[to], next[at]];
    return next;
  });
}

const withPins = (project: Project, mapId: string, change: (pins: MapPin[]) => MapPin[]): Project => withMaps(project, (now) => now.map((map) => (map.id === mapId ? { ...map, pins: change(map.pins) } : map)));

export function addPin(project: Project, mapId: string, pin: Omit<MapPin, "id">): { project: Project; id: string } {
  const id = createId("pin");
  return { project: withPins(project, mapId, (pins) => [...pins, { id, ...pin, x: share(pin.x), y: share(pin.y) }]), id };
}

export const updatePin = (project: Project, mapId: string, pinId: string, patch: Partial<Omit<MapPin, "id">>): Project =>
  withPins(project, mapId, (pins) =>
    pins.map((pin) => {
      if (pin.id !== pinId) return pin;
      const next = { ...pin, ...patch };
      next.x = share(next.x);
      next.y = share(next.y);
      if (!next.entryId) delete next.entryId;
      if (!next.label) delete next.label;
      return next;
    }),
  );

export const removePin = (project: Project, mapId: string, pinId: string): Project => withPins(project, mapId, (pins) => pins.filter((pin) => pin.id !== pinId));

/** What a pin says: its own words, or the name of the entry it stands for. */
export function pinName(project: Project, pin: MapPin): string {
  return pin.label?.trim() || (pin.entryId && bible(project).entries.find((entry) => entry.id === pin.entryId)?.name.trim()) || "";
}

/** Every map a Story Bible entry is pinned on. */
export const mapsWith = (project: Project, entryId: string): WorldMap[] => maps(project).filter((map) => map.pins.some((pin) => pin.entryId === entryId));

/** Places with no pin on this map yet. */
export function unpinned(project: Project, map: WorldMap) {
  const on = new Set(map.pins.map((pin) => pin.entryId));
  return entriesOf(project, "place").filter((entry) => entry.name.trim() && !on.has(entry.id));
}

/* ---------- In the printed book ---------- */

/** A map as it prints: its name over it, and its pins with their words. */
export type PrintedMap = { id: string; name: string; file: string; w: number; h: number; pins: { x: number; y: number; name: string }[]; chart?: true; /** Drawn from this rather than from a file: the family tree. */ svg?: string; /** What its pins are written in, and edged with, when it is dark. */ night?: { ink: string; edge: string } };

export const printedMaps = (project: Project): PrintedMap[] =>
  maps(project)
    .filter((map) => !map.leftOut)
    .map((map) => ({
      id: map.id,
      name: map.name.trim(),
      file: map.image,
      w: map.w,
      h: map.h,
      ...(map.chart ? { chart: true as const, ...(map.chart.sky === "night" ? { night: { ink: map.chart.ink, edge: map.chart.color } } : {}) } : {}),
      // A pin with nothing to say yet stays off the page.
      pins: map.bare ? [] : map.pins.map((pin) => ({ x: pin.x, y: pin.y, name: pinName(project, pin) })).filter((pin) => pin.name),
    }));

/** What a map shows, for a reader who can't see it. */
export const mapAlt = (map: PrintedMap): string => map.svg ? `${map.name || "Family tree"}: ${map.pins.map((pin) => pin.name).join(", ")}` : `${map.chart ? "Chart" : "Map"}${map.name ? `: ${map.name}` : ""}${map.pins.length ? `. Shows ${map.pins.map((pin) => pin.name).join(", ")}` : ""}`;

export const mapsInBook = (project: Project): boolean => !!project.front?.maps && !project.front.maps.hidden;
export const isPrinted = (project: Project, map: WorldMap): boolean => mapsInBook(project) && !map.leftOut;

/**
 * Puts one map in the printed book, or takes it out. The first one brings the
 * maps page with it, and brings only itself: the writer asked for one map, not all.
 */
export function printMap(project: Project, id: string, on: boolean): Project {
  if (!on) return updateMap(project, id, { leftOut: true });
  const fresh = !mapsInBook(project);
  const chosen = withMaps(project, (now) => now.map((map) => {
    const { leftOut, ...rest } = map;
    return map.id === id || (!fresh && !leftOut) ? rest : { ...rest, leftOut: true };
  }));
  return { ...chosen, front: { ...chosen.front, maps: { ...chosen.front?.maps, hidden: undefined } } };
}

/** The largest size, in the units given, that fits the space and keeps the map's shape. */
export function fitMap(map: Pick<PrintedMap, "w" | "h">, width: number, height: number): { width: number; height: number } {
  const scale = Math.min(width / Math.max(1, map.w), height / Math.max(1, map.h));
  return { width: Math.round(map.w * scale * 100) / 100, height: Math.round(map.h * scale * 100) / 100 };
}

export type Label = { x: number; y: number; w: number; h: number; name: string; dot: { x: number; y: number } };

/**
 * Where each pin's name goes: beside its dot, on whichever side has room for
 * it inside the picture and covers the fewest dots and names already there.
 */
export function placeLabels(pins: PrintedMap["pins"], width: number, height: number, size: number, measure: (text: string) => number): Label[] {
  const gap = size * 0.55;
  const dots = pins.map((pin) => ({ x: pin.x * width, y: pin.y * height }));
  const placed: Label[] = [];
  const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  pins.forEach((pin, index) => {
    const dot = dots[index];
    const [w, h] = [measure(pin.name) + size * 0.5, size * 1.3];
    const spots = [
      { x: dot.x + gap, y: dot.y - h / 2 },
      { x: dot.x - gap - w, y: dot.y - h / 2 },
      { x: dot.x - w / 2, y: dot.y - gap - h },
      { x: dot.x - w / 2, y: dot.y + gap },
    ];
    const cost = (spot: { x: number; y: number }) => {
      const box = { ...spot, w, h };
      const outside = w * h - overlap(box, { x: 0, y: 0, w: width, h: height });
      const others = dots.reduce((sum, other) => sum + (other === dot ? 0 : overlap(box, { x: other.x - gap / 2, y: other.y - gap / 2, w: gap, h: gap })), 0);
      // To the nearest dot: anything less is only rounding, and must not beat the side tried first.
      return Math.round(outside * 4 + others * 2 + placed.reduce((sum, label) => sum + overlap(box, label), 0));
    };
    const best = spots.reduce((least, spot) => (cost(spot) < cost(least) ? spot : least));
    // A name too near the edge for any side is slid in until all of it shows.
    const slide = (at: number, long: number, room: number) => Math.max(0, Math.min(at, room - long));
    placed.push({ x: slide(best.x, w, width), y: slide(best.y, h, height), w, h, name: pin.name, dot });
  });
  return placed;
}

/* ---------- Reading it back ---------- */

export function parseMaps(value: unknown, entryIds: Set<string>): StoryBible["maps"] {
  const text = (item: unknown, max: number) => (typeof item === "string" ? item.slice(0, max) : "");
  const number = (item: unknown): item is number => typeof item === "number" && Number.isFinite(item);
  const seen = new Set<string>();
  const list = (Array.isArray(value) ? value : []).flatMap((item): WorldMap[] => {
    const raw = item as Record<string, unknown> | null;
    if (!raw || typeof raw.id !== "string" || seen.has(raw.id) || typeof raw.image !== "string" || !PICTURE_PATH.test(raw.image) || !number(raw.w) || !number(raw.h) || raw.w <= 0 || raw.h <= 0) return [];
    seen.add(raw.id);
    const pins = (Array.isArray(raw.pins) ? raw.pins : []).flatMap((one): MapPin[] => {
      const pin = one as Record<string, unknown> | null;
      if (!pin || typeof pin.id !== "string" || !number(pin.x) || !number(pin.y)) return [];
      const entryId = typeof pin.entryId === "string" && entryIds.has(pin.entryId) ? pin.entryId : undefined;
      const label = text(pin.label, 200);
      return [{ id: pin.id, x: share(pin.x), y: share(pin.y), ...(entryId ? { entryId } : {}), ...(label ? { label } : {}) }];
    });
    const chart = parseChart(raw.chart);
    const drawing = chart ? undefined : parseDrawing(raw.drawing);
    return [{ id: raw.id, name: text(raw.name, 200), image: raw.image, w: Math.round(raw.w), h: Math.round(raw.h), pins, ...(raw.leftOut === true ? { leftOut: true } : {}), ...(raw.bare === true ? { bare: true } : {}), ...(drawing ? { drawing } : {}), ...(chart ? { chart } : {}), ...((drawing || chart) && raw.behind === true ? { behind: true } : {}) }];
  });
  return list.length ? list : undefined;
}
