import { bookBeats, sceneLines, type SceneCard } from "./corkboard";
import type { WorldMap } from "./maps";
import { storyOrder } from "./plotting";
import type { Beat, Project } from "./types";

/**
 * Where a story goes on a map of its world: every scene is set somewhere, so
 * the scenes someone is in, one after another, are the way they went.
 */
export type RouteScene = { chapterId: string; index: number; beat: Beat };
/** One stay at a place: scene after scene there is one stop. */
export type RouteStop = { entryId: string; x: number; y: number; scenes: RouteScene[] };
export type Route = { stops: RouteStop[]; /** Places they go that have no pin on this map, by entry id. */ missing: string[] };
/** Whose route: a character's, or a plotline's. */
export type Traveller = { kind: "entry" | "line"; id: string };

/** Every scene set at a place, in reading order. */
export const scenesAt = (project: Project, entryId: string): RouteScene[] => bookBeats(project).filter(({ beat }) => beat.scene?.place === entryId);

const goes = (project: Project, who: Traveller, { chapterId, beat }: Pick<SceneCard, "chapterId"> & { beat: Beat }): boolean =>
  who.kind === "line" ? sceneLines(project, chapterId, beat).some((line) => line.id === who.id) : [beat.scene?.pov, ...(beat.scene?.cast ?? []), ...(beat.scene?.leaves ?? [])].includes(who.id);

/** The stops of a character or a plotline on a map, in the order things happen. */
export function routeOn(project: Project, map: WorldMap, who: Traveller): Route {
  const pins = new Map(map.pins.flatMap((pin) => (pin.entryId ? [[pin.entryId, pin] as const] : [])));
  const places = new Set((project.bible?.entries ?? []).map((entry) => entry.id));
  const byChapter = new Map<string, RouteScene[]>();
  for (const scene of bookBeats(project)) if (scene.beat.scene?.place && goes(project, who, scene)) byChapter.set(scene.chapterId, [...(byChapter.get(scene.chapterId) ?? []), scene]);
  const stops: RouteStop[] = [];
  const missing = new Set<string>();
  for (const scene of storyOrder(project).flatMap((id) => byChapter.get(id) ?? [])) {
    const entryId = scene.beat.scene!.place!;
    const pin = pins.get(entryId);
    if (!pin) {
      if (places.has(entryId)) missing.add(entryId);
      continue;
    }
    const last = stops.at(-1);
    if (last?.entryId === entryId) last.scenes.push(scene);
    else stops.push({ entryId, x: pin.x, y: pin.y, scenes: [scene] });
  }
  return { stops, missing: [...missing] };
}

/** Everyone and every plotline that goes to at least two places pinned on the map. */
export function travellers(project: Project, map: WorldMap): Traveller[] {
  const all: Traveller[] = [
    ...(project.bible?.entries ?? []).filter((entry) => entry.kind === "character").map((entry): Traveller => ({ kind: "entry", id: entry.id })),
    ...(project.plotting?.lines ?? []).map((line): Traveller => ({ kind: "line", id: line.id })),
  ];
  return all.filter((who) => routeOn(project, map, who).stops.length > 1);
}

/**
 * One leg as a path on a map this size. It bows to its left, so the way there
 * and the way back lie side by side, and each time over the same ground a little further out.
 */
export function legPath(stops: RouteStop[], index: number, width: number, height: number): string {
  const [from, to] = [stops[index], stops[index + 1]];
  const before = stops.slice(0, index).filter((stop, at) => stop.entryId === from.entryId && stops[at + 1].entryId === to.entryId).length;
  const [ax, ay, bx, by] = [from.x * width, from.y * height, to.x * width, to.y * height];
  const bow = 0.14 + before * 0.1;
  const round = (value: number) => Math.round(value * 10) / 10;
  return `M ${round(ax)} ${round(ay)} Q ${round((ax + bx) / 2 + (by - ay) * bow)} ${round((ay + by) / 2 - (bx - ax) * bow)} ${round(bx)} ${round(by)}`;
}
