import { t } from "../i18n";
import type { Project } from "./types";

/**
 * Why a chapter or a scene is out of the order things happen in: a flashback, a
 * dream, a story told around the story. The Timeline can tell that something
 * happens earlier than it is read, but not what the writer means by it.
 */
export const TIME_LABELS = [
  { id: "flashback", name: t("Flashback"), hex: "#b7791f" },
  { id: "flash-forward", name: t("Flash-Forward"), hex: "#2f7fc4" },
  { id: "parallel", name: t("Parallel"), hex: "#3f9a5c" },
  { id: "frame", name: t("Frame"), hex: "#6a7683" },
  { id: "dream", name: t("Dream"), hex: "#9259b8" },
] as const;

/** The id of one of those, or a name the writer made up. */
export type TimeLabel = string;

const CUSTOM_HEX = "#c2478a";
const known = (label: TimeLabel) => TIME_LABELS.find((item) => item.id === label);

export const isCustomLabel = (label: TimeLabel): boolean => !known(label);
export const timeLabelName = (label: TimeLabel): string => known(label)?.name ?? label;
export const timeLabelColor = (label: TimeLabel): string => known(label)?.hex ?? CUSTOM_HEX;

/** A label as typed or as saved. "Flash forward" is the built-in one, however it is written. */
export function readTimeLabel(value: unknown): TimeLabel | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim().replace(/\s+/g, " ").slice(0, 40);
  const plain = (word: string) => word.toLowerCase().replace(/[\s-]/g, "");
  return TIME_LABELS.find((item) => plain(item.id) === plain(text))?.id ?? (text || undefined);
}

/** The writer's own labels, wherever in the book they are used. */
export function customLabels(project: Project): TimeLabel[] {
  const used = [...Object.values(project.plotting?.labels ?? {}), ...project.chapters.flatMap((chapter) => chapter.beats.flatMap((beat) => beat.scene?.label ?? []))];
  return [...new Set(used)].filter(isCustomLabel).sort((left, right) => left.localeCompare(right));
}

/** Labels that take a scene out of the story's present, so that someone who has left it can be there again. */
export const isPast = (label: TimeLabel | undefined): boolean => label === "flashback" || label === "dream";
