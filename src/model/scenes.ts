import { t } from "../i18n";
import { entryById, type Entry } from "./bible";
import { readTimeLabel, timeLabelName } from "./timeLabels";
import type { Beat, Project, SceneDetails, SceneLink, SceneMark, SceneStatus } from "./types";

/**
 * What is known about a scene besides its beat: whose eyes it is seen through,
 * where and when it happens, who is there, and how far along it is. Each beat
 * is one scene (see model/beats), so the details are kept with the beat.
 * People and places are Story Bible entries, by id, so a rename there shows here.
 */

export const SCENE_STATUSES: { id: SceneStatus; label: string }[] = [
  { id: "idea", label: t("Idea") },
  { id: "draft", label: t("Drafted") },
  { id: "revised", label: t("Revised") },
  { id: "done", label: t("Done") },
];
export const SCENE_MARKS: { id: SceneMark; label: string; title: string }[] = [
  { id: "irony", label: t("Dramatic Irony"), title: t("The reader knows something a character doesn’t") },
  { id: "reversal", label: t("Reversal"), title: t("Someone’s fortunes turn around") },
];

/** How one scene leads to the next. */
export const SCENE_LINKS: { id: SceneLink; label: string }[] = [
  { id: "but", label: t("But") },
  { id: "so", label: t("So") },
  { id: "then", label: t("And Then") },
];

/** Each status's color, the same on the desktop and the phone (see DESIGN.md). */
export const STATUS_HEX: Record<SceneStatus, string> = { idea: "#94897a", draft: "#c9a227", revised: "#3d7cc9", done: "#4f9a5a" };

/** Drops what is empty, so a scene with nothing filled in carries nothing. */
export function tidyScene(details: SceneDetails): SceneDetails | undefined {
  const tidy: SceneDetails = {};
  if (details.pov) tidy.pov = details.pov;
  if (details.place) tidy.place = details.place;
  if (details.cast?.length) tidy.cast = [...new Set(details.cast)];
  if (details.when?.trim()) tidy.when = details.when;
  if (details.label) tidy.label = details.label;
  if (details.status) tidy.status = details.status;
  if (details.lines?.length) tidy.lines = [...new Set(details.lines)];
  if (details.leaves?.length) tidy.leaves = [...new Set(details.leaves)];
  const marks = SCENE_MARKS.flatMap(({ id }) => (details.marks?.includes(id) ? [id] : []));
  if (marks.length) tidy.marks = marks;
  if (details.irony?.trim() && marks.includes("irony")) tidy.irony = details.irony;
  if (details.link) tidy.link = details.link;
  return Object.keys(tidy).length ? tidy : undefined;
}

export function setScene(project: Project, chapterId: string, beatId: string, patch: Partial<SceneDetails>): Project {
  return {
    ...project,
    chapters: project.chapters.map((chapter) =>
      chapter.id !== chapterId
        ? chapter
        : {
            ...chapter,
            beats: chapter.beats.map((beat) => {
              if (beat.id !== beatId) return beat;
              const { scene, ...rest } = beat;
              const next = tidyScene({ ...scene, ...patch });
              return next ? { ...rest, scene: next } : rest;
            }),
          },
    ),
  };
}

/** The entries a scene names. One that has been removed from the Story Bible is left out. */
export function sceneEntries(project: Project, beat: Beat): { pov?: Entry; place?: Entry; cast: Entry[] } {
  const find = (id: string | undefined) => (id ? entryById(project, id) : undefined);
  return {
    pov: find(beat.scene?.pov),
    place: find(beat.scene?.place),
    cast: (beat.scene?.cast ?? []).flatMap((id) => find(id) ?? []),
  };
}

/** Everyone and everywhere in a scene, whoever sees it included. */
export function sceneIds(scene: SceneDetails | undefined): string[] {
  return [...new Set([scene?.pov, scene?.place, ...(scene?.cast ?? []), ...(scene?.leaves ?? [])].filter((id): id is string => !!id))];
}

/** A scene in one line: "Mara, with Julian · The harbor · Day 3, dawn · Flashback · Drafted". Empty when nothing is filled in. */
export function sceneLine(project: Project, beat: Beat): string {
  const { pov, place, cast } = sceneEntries(project, beat);
  const name = (entry: Entry) => entry.name.trim() || t("Unnamed");
  const others = cast.filter((entry) => entry.id !== pov?.id).map(name).join(", ");
  const people = pov ? (others ? t("{name}, with {others}", { name: name(pov), others }) : name(pov)) : others;
  const status = SCENE_STATUSES.find((item) => item.id === beat.scene?.status)?.label;
  const marks = SCENE_MARKS.flatMap(({ id, label }) => (beat.scene?.marks?.includes(id) ? [label] : []));
  return [people, place && name(place), beat.scene?.when?.trim(), beat.scene?.label && timeLabelName(beat.scene.label), ...marks, status].filter(Boolean).join(" · ");
}

export function parseScene(value: unknown): SceneDetails | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const text = (item: unknown) => (typeof item === "string" && item ? item : undefined);
  const ids = (item: unknown) => (Array.isArray(item) ? item.filter((id): id is string => typeof id === "string" && !!id) : undefined);
  return tidyScene({
    pov: text(raw.pov),
    place: text(raw.place),
    cast: ids(raw.cast),
    lines: ids(raw.lines),
    leaves: ids(raw.leaves),
    when: text(raw.when)?.slice(0, 300),
    label: readTimeLabel(raw.label),
    status: SCENE_STATUSES.find((item) => item.id === raw.status)?.id,
    marks: ids(raw.marks) as SceneMark[] | undefined,
    irony: text(raw.irony)?.slice(0, 500),
    link: SCENE_LINKS.find((item) => item.id === raw.link)?.id,
  });
}

/** Takes an entry out of every scene, when it leaves the Story Bible. */
export function forgetInScenes(project: Project, entryId: string): Project {
  if (!project.chapters.some((chapter) => chapter.beats.some((beat) => sceneIds(beat.scene).includes(entryId)))) return project;
  const keep = (id: string | undefined) => (id === entryId ? undefined : id);
  return {
    ...project,
    chapters: project.chapters.map((chapter) => ({
      ...chapter,
      beats: chapter.beats.map((beat) => {
        if (!sceneIds(beat.scene).includes(entryId)) return beat;
        const { scene, ...rest } = beat;
        const next = tidyScene({ ...scene, pov: keep(scene?.pov), place: keep(scene?.place), cast: scene?.cast?.filter((id) => id !== entryId), leaves: scene?.leaves?.filter((id) => id !== entryId) });
        return next ? { ...rest, scene: next } : rest;
      }),
    })),
  };
}
