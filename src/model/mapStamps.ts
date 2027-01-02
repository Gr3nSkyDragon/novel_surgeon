import { t } from "../i18n";
import groups from "./data/mapStamps.json";
import type { Body } from "./mapDrawing";

/** The stamps that come with the app, made by scripts/build_map_art.py. `sizes` is how large each usually is on a map. */
export type StampGroup = { id: string; kind: string; name: string; pack: string; sizes: number[][] };
export const STAMP_GROUPS: StampGroup[] = groups;

export const STAMP_KINDS = [
  ["mountains", t("Mountains")],
  ["hills", t("Hills")],
  ["forests", t("Forests")],
  ["trees", t("Trees")],
  ["wild", t("Wetlands and Wilds")],
  ["slopes", t("Slopes and Cliffs")],
  ["fields", t("Fields")],
  ["towns", t("Towns")],
  ["marks", t("Compasses")],
  ["ships", t("Ships")],
  ["sea", t("Sea Monsters")],
  ["beasts", t("Beasts and Figures")],
  ["heraldry", t("Heraldry")],
  ["frames", t("Frames")],
] as const;

export const stampIds = (group: StampGroup): string[] => group.sizes.map((_, index) => `${group.id}-${index}`);

const byId = new Map<string, { group: StampGroup; w: number; h: number }>(STAMP_GROUPS.flatMap((group) => group.sizes.map(([w, h], index) => [`${group.id}-${index}`, { group, w, h }] as const)));
export const stampOf = (id: string) => byId.get(id);

/** What may lie on the water, which keeps its color behind them. */
const AFLOAT = new Set(["marks", "ships", "sea", "beasts"]);
export const isAfloat = (id: string): boolean => AFLOAT.has(stampOf(id)?.group.kind ?? "");

/** What is water itself, and can take its color. */
const WET = new Set(["wild-lakes", "wild-swamps", "wild-marshes"]);
export const isWet = (id: string): boolean => WET.has(stampOf(id)?.group.id ?? "");

/** Shields, seals, and frames lie over the land and each other in the order they were placed, whatever their height on the sheet. */
const LAID_OVER = new Set(["heraldry", "frames"]);
export const isLaidOver = (id: string): boolean => LAID_OVER.has(stampOf(id)?.group.kind ?? "");

/** How a group hides what is behind it. */
export function bodyFor({ id, kind }: StampGroup): Body {
  if (id.endsWith("-ranges") || kind === "forests") return "parts";
  if (kind === "slopes" || kind === "fields") return "none";
  return kind === "wild" && id !== "wild-lakes" ? "none" : "whole";
}
