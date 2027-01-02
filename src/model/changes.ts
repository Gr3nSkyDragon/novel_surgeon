import { t } from "../i18n";
import { bible, entryById, visibleFields, type Entry } from "./bible";
import { createId } from "./ids";
import { storyOrder } from "./plotting";
import { relationsOf, type Relation, type RelationKind } from "./relations";
import type { Project } from "./types";

/**
 * What changes about an entry as the story goes on: a new title, a lost hand, a
 * house that burns down. The entry's own page says how things are at the
 * start; each change says what is different from a chapter on, in the order
 * things happen rather than the order they are read.
 */
export type EntryChange = { id: string; chapterId: string; /** Which field, as changeFields names it. */ key: string; value: string };
export type RelationChange = { id: string; chapterId: string; kind: RelationKind; note?: string };

/** The fields of an entry that can change: its name, one line and role, and all its sheet shows. */
export function changeFields(project: Project, entry: Entry): { key: string; label: string }[] {
  return [
    { key: "summary", label: t("In one line") },
    { key: "name", label: t("Name") },
    ...(entry.kind === "character" ? [{ key: "role", label: t("Role") }] : []),
    ...visibleFields(project, entry).map((field) => ({ key: field.extra ? `extra:${field.key}` : `value:${field.key}`, label: field.label })),
  ];
}

/** What an entry says in a field at the start. */
export function startValue(entry: Entry, key: string): string {
  if (key === "summary" || key === "name") return entry[key];
  if (key === "role") return entry.role ?? "";
  if (key.startsWith("value:")) return entry.values[key.slice(6)] ?? "";
  return entry.extra.find((field) => `extra:${field.id}` === key)?.value ?? "";
}

function put(entry: Entry, key: string, value: string): Entry {
  if (key === "summary" || key === "name" || key === "role") return { ...entry, [key]: value };
  if (key.startsWith("value:")) return { ...entry, values: { ...entry.values, [key.slice(6)]: value } };
  return { ...entry, extra: entry.extra.map((field) => (`extra:${field.id}` === key ? { ...field, value } : field)) };
}

/** The changes that have happened by a chapter, itself included, oldest first. A chapter out of the book has no time, so nothing has. */
function happened<T extends { chapterId: string }>(project: Project, changes: T[] | undefined, chapterId: string): T[] {
  if (!changes?.length) return [];
  const order = storyOrder(project);
  const now = order.indexOf(chapterId);
  return inOrder(project, changes).filter((change) => {
    const at = order.indexOf(change.chapterId);
    return at >= 0 && at <= now;
  });
}

/** In the order they happen. Two in one chapter stay as they were written. */
export function inOrder<T extends { chapterId: string }>(project: Project, changes: T[]): T[] {
  const order = storyOrder(project);
  const place = (change: T) => {
    const at = order.indexOf(change.chapterId);
    return at < 0 ? Infinity : at;
  };
  return changes.map((change, index) => ({ change, index })).sort((a, b) => (place(a.change) === place(b.change) ? a.index - b.index : place(a.change) - place(b.change))).map(({ change }) => change);
}

/** An entry as it is in a chapter, and which fields are no longer as they were at the start. */
export function entryAt(project: Project, entry: Entry, chapterId: string | null | undefined): { entry: Entry; changed: Set<string> } {
  const changes = chapterId ? happened(project, entry.changes, chapterId) : [];
  return { entry: changes.reduce((next, change) => put(next, change.key, change.value), entry), changed: new Set(changes.map((change) => change.key)) };
}

/** A relationship as it is in a chapter. */
export function relationAt(project: Project, relation: Relation, chapterId: string | null | undefined): Relation {
  const last = chapterId ? happened(project, relation.changes, chapterId).at(-1) : undefined;
  if (!last) return relation;
  const { note: _, ...rest } = relation;
  return { ...rest, kind: last.kind, ...(last.note ? { note: last.note } : {}) };
}

/** The chapters where a relationship changes, in the order they happen. */
export function relationTurns(project: Project): string[] {
  const at = new Set(relationsOf(project).flatMap((relation) => (relation.changes ?? []).map((change) => change.chapterId)));
  return storyOrder(project).filter((id) => at.has(id));
}

/* ---------- Changing them ---------- */

function editEntry(project: Project, entryId: string, change: (now: EntryChange[]) => EntryChange[]): Project {
  return {
    ...project,
    bible: {
      ...bible(project),
      entries: bible(project).entries.map((entry) => {
        if (entry.id !== entryId) return entry;
        const { changes, ...rest } = entry;
        const next = change(changes ?? []);
        return next.length ? { ...rest, changes: next } : rest;
      }),
    },
  };
}

/** Adds a change, starting from what the entry says by then. */
export function addChange(project: Project, entryId: string, chapterId: string, key = "summary"): { project: Project; id: string } {
  const id = createId("change");
  const entry = entryById(project, entryId);
  if (!entry) return { project, id: "" };
  return { project: editEntry(project, entryId, (now) => [...now, { id, chapterId, key, value: startValue(entryAt(project, entry, chapterId).entry, key) }]), id };
}

export const updateChange = (project: Project, entryId: string, id: string, patch: Partial<Omit<EntryChange, "id">>): Project => editEntry(project, entryId, (now) => now.map((change) => (change.id === id ? { ...change, ...patch } : change)));
export const removeChange = (project: Project, entryId: string, id: string): Project => editEntry(project, entryId, (now) => now.filter((change) => change.id !== id));

function editRelation(project: Project, relationId: string, change: (now: RelationChange[]) => RelationChange[]): Project {
  const relations = relationsOf(project).map((relation) => {
    if (relation.id !== relationId) return relation;
    const { changes, ...rest } = relation;
    const next = change(changes ?? []);
    return next.length ? { ...rest, changes: next } : rest;
  });
  return { ...project, bible: { ...bible(project), relations } };
}

export function addRelationChange(project: Project, relationId: string, chapterId: string): Project {
  const relation = relationsOf(project).find((item) => item.id === relationId);
  if (!relation) return project;
  const { kind, note } = relationAt(project, relation, chapterId);
  return editRelation(project, relationId, (now) => [...now, { id: createId("change"), chapterId, kind, ...(note ? { note } : {}) }]);
}

export const updateRelationChange = (project: Project, relationId: string, id: string, patch: Partial<Omit<RelationChange, "id">>): Project =>
  editRelation(project, relationId, (now) =>
    now.map((change) => {
      if (change.id !== id) return change;
      const { note, ...rest } = { ...change, ...patch };
      return note ? { ...rest, note } : rest;
    }),
  );
export const removeRelationChange = (project: Project, relationId: string, id: string): Project => editRelation(project, relationId, (now) => now.filter((change) => change.id !== id));

/* ---------- Reading them back ---------- */

const rows = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter((item) => item && typeof item === "object") : []);

export function parseChanges(value: unknown, chapterIds: Set<string>): EntryChange[] | undefined {
  const changes = rows(value).flatMap((raw): EntryChange[] =>
    typeof raw.id === "string" && typeof raw.chapterId === "string" && chapterIds.has(raw.chapterId) && typeof raw.key === "string" ? [{ id: raw.id, chapterId: raw.chapterId, key: raw.key.slice(0, 200), value: typeof raw.value === "string" ? raw.value.slice(0, 100_000) : "" }] : [],
  );
  return changes.length ? changes : undefined;
}

export function parseRelationChanges(value: unknown, chapterIds: Set<string>, kinds: { id: RelationKind }[]): RelationChange[] | undefined {
  const changes = rows(value).flatMap((raw): RelationChange[] =>
    typeof raw.id === "string" && typeof raw.chapterId === "string" && chapterIds.has(raw.chapterId)
      ? [{ id: raw.id, chapterId: raw.chapterId, kind: kinds.find((kind) => kind.id === raw.kind)?.id ?? "knows", ...(typeof raw.note === "string" && raw.note ? { note: raw.note.slice(0, 500) } : {}) }]
      : [],
  );
  return changes.length ? changes : undefined;
}
