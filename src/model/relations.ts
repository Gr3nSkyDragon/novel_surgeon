import { t } from "../i18n";
import { bible, byName, type Entry, type StoryBible } from "./bible";
import { parseRelationChanges, type RelationChange } from "./changes";
import { createId } from "./ids";
import type { Project } from "./types";

/**
 * Who knows whom: links between Story Bible entries, drawn on the
 * Relationships map. A link has no direction; its note says the rest ("owes
 * him money"). Two people can have more than one, such as family and enemy.
 */
export type RelationKind = "ally" | "enemy" | "family" | "romance" | "knows" | "parent" | "spouse" | "rival" | "member";

export type Relation = { id: string; from: string; to: string; kind: RelationKind; note?: string; /** How it turns from some chapter on (see model/changes). */ changes?: RelationChange[] };

/** Each kind has its own dash as well as its color, so the map can be read without telling the colors apart. */
export const RELATION_KINDS: { id: RelationKind; label: string; hex: string; dash?: string }[] = [
  { id: "ally", label: t("Ally"), hex: "#4f9d69" },
  { id: "enemy", label: t("Enemy"), hex: "#d2553f", dash: "9 5" },
  { id: "family", label: t("Family"), hex: "#5b8fd0", dash: "16 4" },
  { id: "romance", label: t("Romance"), hex: "#cf6a9c", dash: "2 5" },
  { id: "knows", label: t("Knows"), hex: "#94897a", dash: "5 5" },
  // From the parent, to the child.
  { id: "parent", label: t("Parent"), hex: "#3a78b8" },
  { id: "spouse", label: t("Spouse"), hex: "#b8498a" },
  { id: "rival", label: t("Rival"), hex: "#d98a2b", dash: "12 4 2 4" },
  { id: "member", label: t("Member"), hex: "#8a6fc0", dash: "2 4 8 4" },
];

/** What a link can be made into: a parent link has a direction, so it is two choices. */
export type RelationChoice = RelationKind | "child";
export const RELATION_CHOICES: { id: RelationChoice; label: string }[] = RELATION_KINDS.flatMap(({ id, label }): { id: RelationChoice; label: string }[] => (id === "parent" ? [{ id, label }, { id: "child", label: t("Child") }] : [{ id, label }]));

/** What the other end of a link is to this one: their parent, or their child. */
export const choiceOf = (relation: Relation, entryId: string): RelationChoice => (relation.kind === "parent" && relation.from === entryId ? "child" : relation.kind);
export const choiceLabel = (choice: RelationChoice): string => RELATION_CHOICES.find((item) => item.id === choice)!.label;

export function chooseRelation(project: Project, relation: Relation, entryId: string, choice: RelationChoice): Project {
  const other = otherEnd(relation, entryId);
  if (choice === "child") return updateRelation(project, relation.id, { kind: "parent", from: entryId, to: other });
  return updateRelation(project, relation.id, choice === "parent" ? { kind: "parent", from: other, to: entryId } : { kind: choice });
}

export const relationKind = (id: RelationKind) => RELATION_KINDS.find((kind) => kind.id === id)!;

function withBible(project: Project, change: (current: StoryBible) => StoryBible): Project {
  return { ...project, bible: change(bible(project)) };
}

const withRelations = (current: StoryBible, relations: Relation[]): StoryBible => {
  const { relations: _, ...rest } = current;
  return relations.length ? { ...rest, relations } : rest;
};

export function relationsOf(project: Project, entryId?: string): Relation[] {
  const all = bible(project).relations ?? [];
  return entryId ? all.filter((item) => item.from === entryId || item.to === entryId) : all;
}

/** The entry at the other end of a link. */
export const otherEnd = (relation: Relation, entryId: string) => (relation.from === entryId ? relation.to : relation.from);

const joins = (item: Relation, a: string, b: string) => (item.from === a && item.to === b) || (item.from === b && item.to === a);

/** Links two entries. The same link twice is one link. */
export function addRelation(project: Project, from: string, to: string, kind: RelationKind = "knows"): { project: Project; id: string } {
  const same = relationsOf(project).find((item) => item.kind === kind && joins(item, from, to));
  if (same || from === to) return { project, id: same?.id ?? "" };
  const id = createId("rel");
  return { project: withBible(project, (current) => withRelations(current, [...(current.relations ?? []), { id, from, to, kind }])), id };
}

export function updateRelation(project: Project, id: string, patch: { kind?: RelationKind; note?: string; from?: string; to?: string }): Project {
  return withBible(project, (current) => {
    const old = current.relations?.find((item) => item.id === id);
    if (!old) return current;
    const { note, ...next } = { ...old, ...patch };
    // Changed into a link that is already there, the two become one.
    const twin = current.relations!.find((item) => item.id !== id && item.kind === next.kind && joins(item, next.from, next.to));
    const kept = [note, twin?.note].filter(Boolean).join("; ");
    return withRelations(
      current,
      current.relations!.flatMap((item) => (item === twin ? [] : item.id === id ? [kept ? { ...next, note: kept } : next] : [item])),
    );
  });
}

export function removeRelation(project: Project, id: string): Project {
  return withBible(project, (current) => withRelations(current, (current.relations ?? []).filter((item) => item.id !== id)));
}

/** Keeps where an entry was dragged to on the map. */
export function placeOnMap(project: Project, entryId: string, spot: { x: number; y: number }): Project {
  return withBible(project, (current) => ({ ...current, spots: { ...current.spots, [entryId]: { x: Math.round(spot.x), y: Math.round(spot.y) } } }));
}

export function clearMapPlaces(project: Project): Project {
  return withBible(project, ({ spots: _, ...rest }) => rest);
}

/** Who is on the map: every character, and anything else that has a link. */
export function mapEntries(project: Project): Entry[] {
  const linked = new Set(relationsOf(project).flatMap((item) => [item.from, item.to]));
  return bible(project)
    .entries.filter((entry) => entry.kind === "character" || linked.has(entry.id))
    .sort(byName);
}

/**
 * Where everyone goes until they are dragged: the best connected in the
 * middle, and the rest in rings around them, each near those they know.
 */
export function mapLayout(project: Project): Map<string, { x: number; y: number }> {
  const entries = mapEntries(project);
  const links = relationsOf(project);
  const degree = (id: string) => links.filter((item) => item.from === id || item.to === id).length;
  const queue = [...entries].sort((a, b) => degree(b.id) - degree(a.id));
  // Friends of the last one placed come next, so links stay short.
  const order: Entry[] = [];
  const seen = new Set<string>();
  const visit = (start: Entry) => {
    const waiting = [start];
    while (waiting.length) {
      const entry = waiting.shift()!;
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      order.push(entry);
      waiting.push(...queue.filter((item) => !seen.has(item.id) && links.some((link) => joins(link, entry.id, item.id))));
    }
  };
  queue.forEach(visit);
  const spots = new Map<string, { x: number; y: number }>();
  let index = 0;
  for (let ring = 0; index < order.length; ring += 1) {
    const room = ring === 0 ? 1 : ring * 7;
    const here = order.slice(index, index + room);
    here.forEach((entry, at) => {
      const angle = (2 * Math.PI * at) / here.length - Math.PI / 2 + (ring % 2 ? 0 : Math.PI / room);
      spots.set(entry.id, { x: Math.round(Math.cos(angle) * ring * 260), y: Math.round(Math.sin(angle) * ring * 180) });
    });
    index += room;
  }
  for (const [id, spot] of Object.entries(bible(project).spots ?? {})) if (spots.has(id)) spots.set(id, spot);
  return spots;
}

/* Reading it back */

export function parseRelations(value: unknown, entryIds: Set<string>, chapterIds: Set<string>): Relation[] {
  return (Array.isArray(value) ? value : []).flatMap((item): Relation[] => {
    const raw = item as Record<string, unknown> | null;
    if (!raw || typeof raw.id !== "string" || typeof raw.from !== "string" || typeof raw.to !== "string") return [];
    if (raw.from === raw.to || !entryIds.has(raw.from) || !entryIds.has(raw.to)) return [];
    const kind = RELATION_KINDS.find((option) => option.id === raw.kind)?.id ?? "knows";
    const changes = parseRelationChanges(raw.changes, chapterIds, RELATION_KINDS);
    return [{ id: raw.id, from: raw.from, to: raw.to, kind, ...(typeof raw.note === "string" && raw.note ? { note: raw.note.slice(0, 500) } : {}), ...(changes ? { changes } : {}) }];
  });
}

export function parseSpots(value: unknown, entryIds: Set<string>): Record<string, { x: number; y: number }> | undefined {
  if (!value || typeof value !== "object") return undefined;
  const spots = Object.entries(value as Record<string, { x?: unknown; y?: unknown } | null>).flatMap(([id, spot]) =>
    entryIds.has(id) && Number.isFinite(spot?.x) && Number.isFinite(spot?.y) ? [[id, { x: spot!.x as number, y: spot!.y as number }] as const] : [],
  );
  return spots.length ? Object.fromEntries(spots) : undefined;
}
