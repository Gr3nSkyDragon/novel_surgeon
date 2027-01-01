import groups from "./data/mapStamps.json";
import type { Body } from "./mapDrawing";

/** The stamps that come with the app, made by scripts/build_map_art.py. `sizes` is how large each usually is on a map. */
export type StampGroup = { id: string; kind: string; name: string; pack: string; sizes: number[][] };
export const STAMP_GROUPS: StampGroup[] = groups;

export const STAMP_KINDS = [
  ["mountains", "Mountains"],
  ["hills", "Hills"],
  ["forests", "Forests"],
  ["trees", "Trees"],
  ["wild", "Wetlands and wilds"],
  ["slopes", "Slopes and cliffs"],
  ["fields", "Fields"],
  ["towns", "Towns"],
  ["marks", "Compasses and ships"],
] as const;

export const stampIds = (group: StampGroup): string[] => group.sizes.map((_, index) => `${group.id}-${index}`);

const byId = new Map<string, { group: StampGroup; w: number; h: number }>(STAMP_GROUPS.flatMap((group) => group.sizes.map(([w, h], index) => [`${group.id}-${index}`, { group, w, h }] as const)));
export const stampOf = (id: string) => byId.get(id);

/** How a group hides what is behind it. */
export function bodyFor({ id, kind }: StampGroup): Body {
  if (id.endsWith("-ranges") || kind === "forests") return "parts";
  if (kind === "slopes" || kind === "fields") return "none";
  return kind === "wild" && id !== "wild-lakes" ? "none" : "whole";
}
