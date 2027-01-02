import { t } from "../i18n";
import { bible, type Entry, type EntryField, type EntryKind, type StoryBible } from "./bible";
import { createId } from "./ids";
import type { Project } from "./types";

/**
 * The writer's own types of Story Bible entry: cultures, ships, spells, gods.
 * A type has a name, and the fields every entry of it shows. It belongs to one
 * of the app's own kinds, which decides what the rest of the app does with it,
 * and it is kept in the book. It can be shared as a Markdown file.
 */
export type TypeField = { id: string; label: string };
export type EntryType = { id: string; name: string; plural: string; kind: WorldKind; fields: TypeField[] };
export type WorldKind = Exclude<EntryKind, "character">;
export type TypePlan = { name: string; plural: string; kind: WorldKind; fields: string[] };

const MAX_TYPES = 100;
const MAX_FIELDS = 60;
const WORLD: WorldKind[] = ["place", "race", "thing", "group", "term"];

export const STARTER_TYPES: TypePlan[] = [
  { name: t("Culture"), plural: t("Cultures"), kind: "group", fields: [t("Where It Is Found"), t("Language"), t("Beliefs"), t("Customs"), t("Food and Dress"), t("What It Prizes"), t("What It Forbids")] },
  { name: t("Ship"), plural: t("Ships"), kind: "thing", fields: [t("Class"), t("Captain"), t("Crew"), t("Speed and Range"), t("Weapons and Defenses"), t("History")] },
  { name: t("Spell"), plural: t("Spells"), kind: "term", fields: [t("Effect"), t("Cost"), t("How It Is Cast"), t("Who Can Cast It"), t("Limits")] },
  { name: t("God"), plural: t("Gods"), kind: "group", fields: [t("Domain"), t("Symbols"), t("Followers"), t("Rites"), t("Allies and Rivals")] },
];

export const entryTypes = (project: Project): EntryType[] => bible(project).types ?? [];
export const typeOf = (project: Project, entry: Pick<Entry, "type">): EntryType | undefined => (entry.type ? entryTypes(project).find((type) => type.id === entry.type) : undefined);

/** What an entry is called: its own type, or its kind. */
export const kindName = (project: Project, entry: Pick<Entry, "type" | "kind">, kinds: { id: EntryKind; label: string }[]): string => typeOf(project, entry)?.name ?? kinds.find((kind) => kind.id === entry.kind)!.label;

function withTypes(project: Project, change: (types: EntryType[], current: StoryBible) => { types: EntryType[]; entries?: Entry[] }): Project {
  const { types: old = [], ...rest } = bible(project);
  const { types, entries } = change(old, rest as StoryBible);
  return { ...project, bible: { ...rest, ...(entries ? { entries } : {}), ...(types.length ? { types } : {}) } };
}

const fieldsFrom = (labels: string[]): TypeField[] => labels.slice(0, MAX_FIELDS).map((label) => ({ id: createId("tf"), label }));

export function addType(project: Project, plan: TypePlan): { project: Project; id: string } {
  const id = createId("type");
  return { project: withTypes(project, (types) => ({ types: [...types, { id, name: plan.name, plural: plan.plural, kind: plan.kind, fields: fieldsFrom(plan.fields) }] })), id };
}

/**
 * Changes a type. A field that is taken off moves, with what it says, to the
 * entry's own fields, so no words are lost.
 */
export function updateType(project: Project, id: string, patch: Partial<Omit<EntryType, "id">>): Project {
  return withTypes(project, (types, current) => {
    const old = types.find((type) => type.id === id);
    if (!old) return { types };
    const next = { ...old, ...patch };
    const gone = old.fields.filter((field) => !next.fields.some((kept) => kept.id === field.id));
    return {
      types: types.map((type) => (type === old ? next : type)),
      entries: current.entries.map((entry) => (entry.type === id ? { ...freed(entry, gone), kind: next.kind } : entry)),
    };
  });
}

function freed(entry: Entry, gone: TypeField[]): Entry {
  const values = { ...entry.values };
  const extra: EntryField[] = [];
  for (const { id, label } of gone) {
    if (values[id]?.trim()) extra.push({ id: createId("field"), label, value: values[id] });
    delete values[id];
  }
  return { ...entry, values, extra: [...entry.extra, ...extra] };
}

/** Takes a type away. Its entries stay, as the kind it belonged to, with their fields. */
export function removeType(project: Project, id: string): Project {
  return withTypes(project, (types, current) => {
    const old = types.find((type) => type.id === id);
    if (!old) return { types };
    return {
      types: types.filter((type) => type !== old),
      entries: current.entries.map((entry) => {
        if (entry.type !== id) return entry;
        const { type: _, ...rest } = freed(entry, old.fields);
        return rest;
      }),
    };
  });
}

/** Field names, as a list to edit, made into fields. One that keeps its name, or its place when nothing else changed, keeps what entries say in it. */
export function relabeled(fields: TypeField[], labels: string[]): TypeField[] {
  const clean = [...new Map(labels.map((label) => label.trim().slice(0, 80)).filter(Boolean).map((label) => [label.toLowerCase(), label])).values()].slice(0, MAX_FIELDS);
  const left = [...fields];
  const take = (find: (field: TypeField) => boolean) => {
    const index = left.findIndex(find);
    return index < 0 ? undefined : left.splice(index, 1)[0];
  };
  const named = clean.map((label) => take((field) => field.label.toLowerCase() === label.toLowerCase()));
  // The same number of fields means the ones that don't match were renamed.
  const renamed = clean.length === fields.length;
  return clean.map((label, index) => ({ id: (named[index] ?? (renamed ? left.shift() : undefined))?.id ?? createId("tf"), label }));
}

/** An entry with its type's fields among its own, by name, for comparing it with one in a book that may not have the type. */
export function spelledOut(project: Project, entry: Entry): Entry {
  const type = typeOf(project, entry);
  return type ? { ...entry, ...(({ values, extra }) => ({ values, extra }))(freed(entry, type.fields)) } : entry;
}

/* Sharing */

/** A type as a file to share: a title, then a heading for each field. */
export const typeFile = ({ name, plural, kind, fields }: EntryType): string => `# ${name}\n\nPlural: ${plural}\nKind: ${kind}\n\n${fields.map(({ label }) => `## ${label}\n`).join("\n")}`;

/** A type from such a file, or from any sheet with headings or lines (see templateFromText). */
export function typeFromText(text: string, template: { name: string; fields: string[] }): TypePlan {
  const line = (key: string) => new RegExp(`^${key}:\\s*(.+?)\\s*$`, "im").exec(text)?.[1];
  const kind = line("Kind")?.toLowerCase() as WorldKind | undefined;
  return { name: template.name, plural: line("Plural")?.slice(0, 120) ?? `${template.name}s`, kind: kind && WORLD.includes(kind) ? kind : "thing", fields: template.fields.filter((field) => !/^(?:Plural|Kind):/.test(field) && !(kind && field === template.name)) };
}

/** With a type from another book, under the id it has there, so an entry brought over keeps its sheet. */
export const withType = (project: Project, type: EntryType | undefined): Project => (!type || entryTypes(project).some(({ id }) => id === type.id) ? project : withTypes(project, (types) => ({ types: [...types, type] })));

export function parseEntryTypes(value: unknown): EntryType[] {
  const seen = new Set<string>();
  const words = (item: unknown, most: number) => (typeof item === "string" ? item.trim().slice(0, most) : "");
  return (Array.isArray(value) ? value.slice(0, MAX_TYPES) : []).flatMap((item): EntryType[] => {
    const raw = item as Record<string, unknown> | null;
    if (!raw || typeof raw.id !== "string" || !raw.id || seen.has(raw.id)) return [];
    seen.add(raw.id);
    const ids = new Set<string>();
    const fields = (Array.isArray(raw.fields) ? raw.fields.slice(0, MAX_FIELDS) : []).flatMap((field): TypeField[] => {
      if (!field || typeof field.id !== "string" || !words(field.label, 80) || ids.has(field.id)) return [];
      ids.add(field.id);
      return [{ id: field.id, label: words(field.label, 80) }];
    });
    const name = words(raw.name, 120) || t("Untitled");
    return [{ id: raw.id, name, plural: words(raw.plural, 120) || name, kind: WORLD.includes(raw.kind as WorldKind) ? (raw.kind as WorldKind) : "thing", fields }];
  });
}

/* ---------- Subgroups ---------- */

export type Folder = { /** Its whole path. */ path: string; name: string; entries: Entry[]; folders: Folder[] };

/** Entries sorted into their subgroups. Those in none are at the top. */
export function inFolders(entries: Entry[]): Folder {
  const top: Folder = { path: "", name: "", entries: [], folders: [] };
  for (const entry of entries) {
    let at = top;
    for (const name of entry.folder?.split("/") ?? []) {
      let next = at.folders.find((folder) => folder.name.toLowerCase() === name.toLowerCase());
      if (!next) at.folders.push((next = { path: at.path ? `${at.path}/${name}` : name, name, entries: [], folders: [] }));
      at = next;
    }
    at.entries.push(entry);
  }
  const sort = (folder: Folder) => {
    folder.folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
    folder.folders.forEach(sort);
  };
  sort(top);
  return top;
}

export const sizeOf = (folder: Folder): number => folder.entries.length + folder.folders.reduce((sum, item) => sum + sizeOf(item), 0);

/** Every subgroup in use, and those around them, to choose from. */
export const folderPaths = (entries: Entry[]): string[] =>
  [...new Set(entries.flatMap(({ folder }) => folder?.split("/").map((_, index, all) => all.slice(0, index + 1).join("/")) ?? []))].sort((a, b) => a.localeCompare(b));

/** Renames a subgroup wherever it is used, with what is inside it. An empty name takes it away, and what it held moves out. */
export function renameFolder(project: Project, which: (entry: Entry) => boolean, path: string, name: string): Project {
  const parts = path.split("/");
  const clean = name.replace(/\//g, " ").trim();
  const next = [...parts.slice(0, -1), ...(clean ? [clean] : [])].join("/");
  const now = bible(project);
  const inside = (folder: string) => folder.toLowerCase() === path.toLowerCase() || folder.toLowerCase().startsWith(`${path.toLowerCase()}/`);
  return {
    ...project,
    bible: {
      ...now,
      entries: now.entries.map((entry) => {
        if (!entry.folder || !which(entry) || !inside(entry.folder)) return entry;
        const { folder, ...rest } = entry;
        const moved = [next, folder.slice(path.length + 1)].filter(Boolean).join("/");
        return moved ? { ...rest, folder: moved } : rest;
      }),
    },
  };
}
