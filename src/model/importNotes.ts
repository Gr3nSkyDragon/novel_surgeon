import { t } from "../i18n";
import { addEntry, addImages, bible, ENTRY_KINDS, entryById, FULL_SHEET, KIND_FIELDS, updateEntry, type Entry, type EntryKind } from "./bible";
import { blocksFromMarkdown, decodeText } from "./blocks";
import { blocksToMarkdown, titleFromFilename } from "./importPlan";
import type { ScrivenerFiles } from "./importScrivener";
import { inlinesText, parseProse } from "./markdown";
import { addScratchNote } from "./scratch";
import { createEmptyProject, withFilenames } from "./project";
import { createId } from "./ids";
import type { Chapter, Project } from "./types";

/**
 * A folder of Markdown notes, such as an Obsidian vault. Each folder in it goes
 * where the writer says: into the manuscript, the Story Bible or the research.
 * Links between notes are followed: they join Story Bible entries to each
 * other and to chapters, and the words a note is linked by become other names.
 */
export type FolderUse = "chapters" | EntryKind | "research" | "skip";
export type NoteFolder = { /** "" for the notes at the top. */ path: string; notes: number; files: number; use: FolderUse };
export type Vault = { name: string; notes: Note[]; files: { path: string; read: () => Promise<ArrayBuffer> }[]; folders: NoteFolder[] };
export type NotesReport = { chapters: number; entries: number; research: number; notes: number; links: number };
export type NotesImport = { project: Project; texts: Record<string, string>; pictures: { note: string; name: string; bytes: Uint8Array }[]; report: NotesReport };

type Fields = Record<string, string[]>;
type Link = { target: string; label: string };
export type Note = { path: string; folder: string; name: string; fields: Fields; body: string; links: Link[]; embeds: string[]; comments: string[]; raw: string };

const FOLDERS: [FolderUse, RegExp][] = [
  ["skip", /^(?:templates?|trash|archive)$/i],
  ["chapters", /^(?:manuscript|draft|chapters?|scenes?|book|novel|story|text|writing|prose)\b/i],
  ["character", /^(?:(?:main|minor|major|secondary|supporting) )?(?:characters?|cast|people|dramatis personae|npcs?)\b/i],
  ["place", /^(?:places?|locations?|settings?|geography)\b/i],
  ["race", /^(?:races?|species|peoples)\b/i],
  ["group", /^(?:groups?|factions?|organi[sz]ations?|houses)\b/i],
  ["thing", /^(?:objects?|items?|things?|artifacts?|props|magic items)\b/i],
  ["term", /^(?:terms?|glossary|lore|concepts?|world ?building|codex)\b/i],
  ["research", /^(?:research|references?|sources?|attachments?|assets|images?|files|clippings)\b/i],
];
const guess = (name: string) => FOLDERS.find(([, pattern]) => pattern.test(name.replace(/^[\d\s._-]+/, "")))?.[0];
const CHAPTERISH = /^(?:chapter|ch\.?|scene|prologue|epilogue|interlude)\b|^\d+\b/i;
const PICTURE = /\.(?:png|jpe?g|webp|gif)$/i;
/** A name without the number that keeps notes in order. */
const bareName = (name: string) => name.replace(/^[\d\s._-]+(?=\p{L})/u, "").toLowerCase();
const folderOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
const compare = (left: string, right: string) => left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });

export async function readNotes(source: ScrivenerFiles): Promise<Vault> {
  const paths = [...source.keys()].filter((path) => !path.split("/").some((part) => part.startsWith(".") || part === "__MACOSX"));
  // The chosen folder itself is the vault, however the browser says it.
  const top = paths[0]?.split("/")[0] ?? "";
  const inside = paths.length > 0 && paths.every((path) => path.startsWith(`${top}/`));
  const short = (path: string) => (inside ? path.slice(top.length + 1) : path);
  const notes: Note[] = [];
  const files: Vault["files"] = [];
  for (const path of paths.sort((a, b) => compare(short(a), short(b)))) {
    const read = source.get(path)!;
    if (/\.(?:md|markdown)$/i.test(path)) notes.push(readNote(short(path), decodeText(await read())));
    else files.push({ path: short(path), read });
  }
  if (!notes.length) throw new Error(t("There are no Markdown notes in that folder."));
  const folders: NoteFolder[] = [];
  const all = new Set([...notes.map((note) => note.folder), ...files.filter((file) => /\.(?:pdf|png|jpe?g|webp|gif|html?|mhtml?|docx|rtf|txt)$/i.test(file.path)).map((file) => folderOf(file.path))]);
  // A folder that only holds folders is still named, so that they can be read under it.
  for (const path of [...all]) for (let up = folderOf(path); up; up = folderOf(up)) all.add(up);
  for (const path of [...all].sort(compare)) {
    const here = notes.filter((note) => note.folder === path);
    const over = folders.find((folder) => folder.path === folderOf(path) && folder.path !== path);
    const kinds = here.map(kindOf);
    const most = ENTRY_KINDS.map(({ id }) => id).find((id) => kinds.filter((kind) => kind === id).length * 2 > here.length);
    const use = (path ? guess(path.split("/").pop()!) : undefined) ?? most ?? (over && over.path && over.use !== "research" ? over.use : undefined) ?? (here.length > 0 && here.filter((note) => CHAPTERISH.test(note.name)).length * 2 > here.length ? "chapters" : "research");
    folders.push({ path, notes: here.length, files: files.filter((file) => folderOf(file.path) === path).length, use });
  }
  return { name: inside ? top : t("Notes"), notes, files, folders };
}

function kindOf(note: Note): EntryKind | null {
  const said = ["type", "kind", "category", "class", "tags", "tag"].flatMap((key) => note.fields[key] ?? []).map((value) => value.replace(/^#/, "").split("/")[0]);
  for (const value of said) {
    const found = guess(value);
    if (found && ENTRY_KINDS.some(({ id }) => id === found)) return found as EntryKind;
  }
  return null;
}

/* ---------- One note ---------- */

/** The properties at the top of a note: enough YAML for what notes apps write there. */
export function readFields(source: string): { fields: Fields; body: string } {
  const text = source.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  const front = /^---\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(text);
  if (!front || !/^[^\s:#][^:\n]*:/m.test(front[1])) return { fields: {}, body: text };
  const fields: Fields = {};
  let key = "";
  const bare = (value: string) => value.trim().replace(/^(["'])([\s\S]*)\1$/, "$2").replace(/^\[\[|\]\]$/g, "").replace(/^[^|\]]*\|/, "").trim();
  for (const line of front[1].split("\n")) {
    const item = /^\s*-\s+(.*)$/.exec(line);
    const named = /^([^\s:#-][^:]*):(?:\s+(.*))?$/.exec(line);
    if (item && key) fields[key].push(bare(item[1]));
    else if (named) {
      key = named[1].trim().toLowerCase();
      const value = (named[2] ?? "").trim();
      const list = /^\[(?!\[)(.*)\]$/.exec(value);
      fields[key] = list ? list[1].split(/,(?![^[]*\]\])/).map(bare).filter(Boolean) : value && !/^[|>][+-]?$/.test(value) ? [bare(value)] : [];
    } else if (key && /^\s+\S/.test(line) && !/^\s+[\w -]+:(\s|$)/.test(line)) fields[key] = [[...fields[key], line.trim()].join(" ")];
    else if (/^\s+[\w -]+:\s*$/.test(line)) fields[(key = line.trim().slice(0, -1).toLowerCase())] = [];
  }
  return { fields, body: text.slice(front[0].length) };
}

const linkPath = (target: string) => {
  try {
    return decodeURIComponent(target);
  } catch {
    return target;
  }
};

function readNote(path: string, raw: string): Note {
  const { fields, body: source } = readFields(raw);
  const links: Link[] = [];
  const embeds: string[] = [];
  const comments: string[] = [];
  const link = (target: string, label: string) => {
    const [file] = linkPath(target).split(/[#^]/);
    if (file.trim()) links.push({ target: file.trim().replace(/\.(?:md|markdown)$/i, ""), label });
    return label;
  };
  const body = source
    .replace(/%%([\s\S]*?)%%/g, (_, text: string) => {
      if (text.trim()) comments.push(text.trim());
      return "";
    })
    .replace(/!\[\[([^\]\n|]+)(?:\|[^\]\n]*)?\]\]/g, (_, target: string) => {
      if (/\.\w{2,5}$/.test(target)) embeds.push(target.split("#")[0].trim());
      else return link(target, target.split("/").pop()!.split("#")[0]);
      return "";
    })
    .replace(/!\[[^\]\n]*\]\(<?([^)>\n]+?)>?(?:\s+"[^"]*")?\)/g, (_, target: string) => {
      if (!/^[a-z]+:/i.test(target)) embeds.push(linkPath(target).trim());
      return "";
    })
    .replace(/\[\[([^\]\n|]*)(?:\|([^\]\n]+))?\]\]/g, (_, target: string, label?: string) => link(target, label?.trim() || target.split("#")[0].split("/").pop() || target.replace(/^#+/, "")))
    .replace(/(?<!!)\[([^\]\n]+)\]\(<?([^)>\s]+\.(?:md|markdown)(?:#[^)>\s]*)?)>?\)/gi, (_, label: string, target: string) => link(target, label))
    .replace(/==([^=\n]+)==/g, "$1")
    .replace(/^(\s*>\s*)\[![\w-]+\][+-]?\s*/gm, "$1")
    .replace(/[ \t]+\^[\w-]+[ \t]*$/gm, "")
    .replace(/^[ \t]*(?:#[\p{L}\d_/-]+[ \t]*)+$/gmu, "");
  // Links in the properties count too.
  for (const [, target, label] of raw.slice(0, raw.length - source.length).matchAll(/\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/g)) link(target, label ?? target);
  return { path, folder: folderOf(path), name: titleFromFilename(path.split("/").pop()!), fields, body, links, embeds, comments, raw };
}

/* ---------- Bringing them in ---------- */

const first = (fields: Fields, ...keys: string[]) => keys.map((key) => fields[key]?.filter(Boolean).join(", ")).find(Boolean) ?? "";
/** Properties that are the notes app's own, or have a place of their own here. */
const KNOWN = new Set(["type", "kind", "category", "class", "tag", "tags", "alias", "aliases", "title", "name", "summary", "description", "synopsis", "role", "order", "cssclass", "cssclasses", "publish", "created", "updated", "date", "modified", "id", "uid", "status", "cover", "image", "banner", "longform", "scenes"]);

/** `into` is the open book, or null for a new one. `uses` says where each folder goes. */
export async function importNotes(vault: Vault, uses: Map<string, FolderUse>, into: { project: Project; texts: Record<string, string> } | null): Promise<NotesImport> {
  const report: NotesReport = { chapters: 0, entries: 0, research: 0, notes: 0, links: 0 };
  const fresh = createEmptyProject(vault.name).project;
  let project: Project = into?.project ?? { ...fresh, autoNumber: false, chapters: [], acts: [] };
  const texts = { ...into?.texts };
  const useOf = (note: Note): FolderUse => {
    const use = uses.get(note.folder) ?? "skip";
    // A note that says what it is goes with its kind, wherever it was filed.
    return use === "chapters" || use === "skip" ? use : (kindOf(note) ?? use);
  };

  // The manuscript: folders of chapters are acts, and a folder named like a chapter is one, with a scene for each note.
  const homes = new Map<Note, string>();
  const scenesIn = (folder: string) => CHAPTERISH.test(folder.split("/").pop()!.replace(/^[\d\s._-]+(?=[a-z])/i, "")) && !/^(?:chapters|scenes)$/i.test(folder.split("/").pop()!);
  const manuscript = vault.notes.filter((note) => useOf(note) === "chapters" && !("longform" in note.fields));
  const roots = vault.folders.filter((folder) => uses.get(folder.path) === "chapters").map((folder) => folder.path);
  const rank = new Map(vault.notes.flatMap((note) => note.fields.scenes ?? []).map((name, index) => [name.toLowerCase(), index]));
  const numbered = manuscript.length > 0 && manuscript.every((note) => /^\d+(\.\d+)?$/.test(first(note.fields, "order", "chapter")));
  const placeOf = (note: Note) => (rank.size ? (rank.get(note.name.toLowerCase()) ?? 1e6) : numbered ? Number(first(note.fields, "order", "chapter")) : 0);
  const byFolder = new Map<string, Note[]>();
  for (const note of [...manuscript].sort((a, b) => placeOf(a) - placeOf(b) || compare(a.path, b.path))) byFolder.set(note.folder, [...(byFolder.get(note.folder) ?? []), note]);
  let act = "";
  const addChapter = (title: string, notes: Note[]) => {
    const id = createId("ch");
    const written = notes.map((note) => {
      const blocks = blocksFromMarkdown(note.body);
      // The note's name again, at its top.
      const own = blocks[0]?.type === "heading" && bareName(blocks[0].text) === bareName(note.name);
      return blocksToMarkdown(own ? blocks.slice(1) : blocks);
    });
    texts[id] = written.filter(Boolean).join("\n\n---\n\n");
    const beats = notes.length > 1 ? notes.map((note) => ({ id: createId("beat"), text: [note.name, first(note.fields, "synopsis", "summary", "description")].filter(Boolean).join(": ") })) : [];
    const chapter: Chapter = { id, title, filename: "", colorTagId: null, synopsis: notes.length === 1 ? first(notes[0].fields, "synopsis", "summary", "description") : "", beats };
    project = { ...project, chapters: [...project.chapters, chapter], acts: project.acts.map((item) => (item.id === act ? { ...item, chapterIds: [...item.chapterIds, id] } : item)) };
    for (const note of notes) homes.set(note, id);
    for (const text of notes.flatMap((note) => note.comments).reverse()) {
      project = addScratchNote(project, text, { pin: { chapterId: id, block: 0, at: 0, length: 0, quote: "" } }).project;
      report.notes += 1;
    }
    report.chapters += 1;
  };
  const startAct = (title: string) => {
    act = createId("act");
    project = { ...project, acts: [...project.acts, { id: act, title, chapterIds: [] }] };
  };
  let actFor: string | null = null;
  for (const folder of [...byFolder.keys()].sort(compare)) {
    const notes = byFolder.get(folder)!;
    const chapter = !!folder && scenesIn(folder);
    const group = chapter ? folderOf(folder) : folder;
    if (group !== actFor) {
      const top = !roots.some((other) => other !== group && group.startsWith(other ? `${other}/` : ""));
      startAct(top ? (into ? vault.name : "Draft") : group.split("/").pop()!);
      actFor = group;
    }
    if (chapter) addChapter(folder.split("/").pop()!, notes);
    else for (const note of notes) addChapter(first(note.fields, "title") || note.name, [note]);
  }

  // The Story Bible.
  const pictures: NotesImport["pictures"] = [];
  const findFile = (from: Note, name: string) => {
    const clean = name.replace(/^\.\//, "").toLowerCase();
    return vault.files.find((file) => file.path.toLowerCase() === clean || file.path.toLowerCase() === `${from.folder}/${clean}`.toLowerCase()) ?? vault.files.find((file) => file.path.toLowerCase().split("/").pop() === clean.split("/").pop());
  };
  for (const note of vault.notes) {
    const use = useOf(note);
    if (use === "chapters" || use === "skip" || use === "research") continue;
    const name = first(note.fields, "name") || note.name;
    const same = bible(project).entries.find((entry) => entry.kind === use && entry.name.trim().toLowerCase() === name.toLowerCase());
    if (!same) {
      const added = addEntry(project, use, name);
      project = added.project;
      homes.set(note, added.id);
      report.entries += 1;
    } else homes.set(note, same.id);
    project = fillEntry(project, homes.get(note)!, note);
    for (const embed of [...note.embeds, ...(note.fields.image ?? []), ...(note.fields.cover ?? [])]) {
      const file = PICTURE.test(embed) ? findFile(note, embed) : undefined;
      if (file) pictures.push({ note: homes.get(note)!, name: file.path, bytes: new Uint8Array(await file.read()) });
    }
  }

  // Links, once everything they may lead to is in.
  const byName = new Map<string, Note>();
  for (const note of [...vault.notes].reverse()) {
    for (const alias of note.fields.aliases ?? note.fields.alias ?? []) byName.set(alias.toLowerCase(), note);
  }
  for (const note of [...vault.notes].reverse()) byName.set(note.path.split("/").pop()!.replace(/\.[^.]+$/, "").toLowerCase(), note);
  for (const note of vault.notes) byName.set(note.path.replace(/\.[^.]+$/, "").toLowerCase(), note);
  const taken = new Set(bible(project).entries.flatMap((entry) => [entry.name, ...entry.aliases]).map((name) => name.toLowerCase()));
  for (const note of vault.notes) {
    const from = homes.get(note);
    if (!from) continue;
    for (const { target, label } of note.links) {
      const to = homes.get(byName.get(target.toLowerCase()) ?? byName.get(target.split("/").pop()!.toLowerCase()) ?? note);
      if (!to || to === from) continue;
      report.links += 1;
      const entry = entryById(project, to);
      const words = label.trim();
      // "[[Mara Venn|the Captain]]" says another name for her, "[[Mara Venn|she]]" doesn't.
      if (entry && /^\p{Lu}/u.test(words) && words.split(/\s+/).length <= 4 && !/[/#]/.test(words) && !taken.has(words.toLowerCase())) {
        taken.add(words.toLowerCase());
        project = updateEntry(project, to, { aliases: [...entry.aliases, words] });
      }
      const holder = entryById(project, from);
      if (holder && !holder.links?.includes(to)) project = updateEntry(project, from, { links: [...(holder.links ?? []), to] });
      // A chapter that links to an entry by a word that isn't its name is remembered from the entry's side.
      else if (!holder && entry && !entry.links?.includes(from)) project = updateEntry(project, to, { links: [...(entryById(project, to)!.links ?? []), from] });
    }
  }

  if (!into && !project.acts.length) {
    const chapter = fresh.chapters[0];
    texts[chapter.id] = "";
    project = { ...project, chapters: [chapter], acts: fresh.acts };
  }
  return { project: withFilenames(project).project, texts, pictures, report };
}

/** The files and notes that are to be research. */
export function researchFrom(vault: Vault, uses: Map<string, FolderUse>): { name: string; read: () => Promise<ArrayBuffer> }[] {
  const wanted = (folder: string) => uses.get(folder) === "research";
  return [
    ...vault.notes.filter((note) => wanted(note.folder) && !kindOf(note)).map((note) => ({ name: note.path, read: async () => new TextEncoder().encode(note.body).buffer as ArrayBuffer })),
    ...vault.files.filter((file) => wanted(folderOf(file.path))).map((file) => ({ name: file.path, read: file.read })),
  ];
}

/** Puts pictures from the notes, once they are kept with the book, on their entries: the first on top, the rest below. */
export function withPictures(project: Project, stored: { note: string; path: string }[]): Project {
  return stored.reduce((next, { note, path }) => {
    const entry = entryById(next, note);
    if (!entry || entry.picture === path || entry.images?.includes(path)) return next;
    return entry.picture ? addImages(next, note, [path]) : updateEntry(next, note, { picture: path });
  }, project);
}

/** What a note says goes where the entry has a place for it, by the name of its property or heading; the rest is its page. */
function fillEntry(project: Project, id: string, note: Note): Project {
  const entry = entryById(project, id)!;
  const places = entry.kind === "character" ? FULL_SHEET.flatMap((section) => section.fields) : KIND_FIELDS[entry.kind];
  const values = { ...entry.values };
  const extra = [...entry.extra];
  const put = (label: string, value: string): void => {
    if (!value.trim()) return;
    const own = places.find((field) => field.label.toLowerCase() === label.toLowerCase() || field.key === label.toLowerCase());
    if (own) values[own.key] = values[own.key] && values[own.key] !== value ? `${values[own.key]}\n${value}` : value;
    else if (!extra.some((field) => field.label.toLowerCase() === label.toLowerCase())) extra.push({ id: createId("field"), label: `${label[0].toUpperCase()}${label.slice(1)}`.slice(0, 80), value });
  };
  for (const [key, list] of Object.entries(note.fields)) if (!KNOWN.has(key) && list.some(Boolean)) put(key, list.filter(Boolean).join(", "));
  const body = note.body.replace(/^([\p{L}][\p{L}\d ]{0,40})::[ \t]*(.+)$/gmu, (_, label: string, value: string) => (put(label.trim(), value.trim()), ""));
  const page: string[] = [];
  let field: string | null = null;
  let held: string[] = [];
  const settle = () => {
    if (field && held.length) put(field, held.join("\n"));
    [field, held] = [null, []];
  };
  for (const block of blocksFromMarkdown(body)) {
    if (block.type === "heading") {
      settle();
      if (block.text.toLowerCase() === note.name.toLowerCase()) continue;
      if (places.some((place) => place.label.toLowerCase() === block.text.toLowerCase())) field = block.text;
      else page.push(block.text);
      continue;
    }
    const text = block.type === "scene" ? "" : parseProse(block.markdown).map((line) => (line.type === "scene" ? "" : inlinesText(line.inlines))).join("\n").trim();
    if (text) (field ? held : page).push(text);
  }
  settle();
  const said = [page.join("\n\n"), ...note.comments].filter(Boolean).join("\n\n");
  const aliases = [...new Set([...entry.aliases, ...(note.fields.aliases ?? note.fields.alias ?? []).filter(Boolean)])];
  const summary = first(note.fields, "summary", "description", "synopsis");
  const role = first(note.fields, "role");
  const patch: Partial<Entry> = { aliases, page: entry.page.includes(said) ? entry.page : [entry.page, said].filter(Boolean).join("\n\n"), ...(summary && !entry.summary ? { summary } : {}), ...(role && entry.kind === "character" && !entry.role ? { role } : {}) };
  const next = updateEntry(project, id, patch);
  return { ...next, bible: { ...bible(next), entries: bible(next).entries.map((item) => (item.id === id ? { ...item, values, extra } : item)) } };
}
