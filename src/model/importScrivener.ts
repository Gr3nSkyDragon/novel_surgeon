import { t } from "../i18n";
import { addEntry, updateEntry, type EntryKind } from "./bible";
import { blocksFromRtf, chapterBreak, decodeText } from "./blocks";
import { readRtf } from "./importRtf";
import { createId } from "./ids";
import { inlinesText } from "./markdown";
import { writtenScenes } from "./beats";
import { createEmptyProject, withFilenames } from "./project";
import { researchKind } from "./research";
import { addScratchNote } from "./scratch";
import type { Beat, Chapter, Project, SceneStatus } from "./types";
import { kidOf, kidsOf, parseXml, textOf, type XmlNode } from "./xml";

/**
 * A Scrivener project as a book. Its Draft folder becomes the manuscript:
 * folders of folders are acts, a folder of texts is a chapter with a scene for
 * each, and a text on its own is a chapter. Synopses, statuses and document
 * notes come along, folders of characters and places fill the Story Bible, and
 * everything else in words goes on the Scratchpad. Reads projects saved by
 * Scrivener 1, 2 and 3; the Scrivener project itself is never written to.
 */

/** The project's files by their path inside the .scriv folder's parent. */
export type ScrivenerFiles = Map<string, () => Promise<ArrayBuffer>>;

export type ScrivenerReport = {
  chapters: number;
  scenes: number;
  /** Left out of Scrivener's compile, so in Cut Content. */
  cut: number;
  entries: number;
  notes: number;
  /** Research and other documents, on the Scratchpad. */
  pages: number;
  /** Pictures, PDFs and web pages, kept as research. */
  research: number;
  /** Sounds, films and the like, which can't come along. */
  skipped: number;
  /** Documents whose file could not be read. */
  unread: string[];
};
export type ScrivenerBook = { title: string; project: Project; texts: Record<string, string>; report: ScrivenerReport; /** Its pictures, PDFs and web pages, each with the name it goes by there. */ research: { name: string; read: () => Promise<ArrayBuffer> }[] };

type Item = { id: string; type: string; title: string; included: boolean; label: string; status: string; kids: Item[]; prose: string; words: string; synopsis: string; notes: string[] };
type Scene = { title: string; synopsis: string; prose: string; status?: SceneStatus; label: string; notes: string[] };
type Draft = { title: string; synopsis: string; scenes: Scene[] };

export const isScrivener = (paths: Iterable<string>) => [...paths].some((path) => /\.scrivx$/i.test(path));

const CHAPTERISH = /^(?:chapter|ch\.?|scene|prologue|epilogue|interlude)\b|^\d+\b/i;
const PARTISH = /^(?:part|act|book|volume)\b/i;
const TEMPLATES = /^template sheets$/i;
const KINDS: [EntryKind, RegExp][] = [
  ["character", /^(?:(?:main|minor|major|secondary|supporting) )?(?:characters?|cast|people|dramatis personae)\b/i],
  ["place", /^(?:places?|locations?|settings?)\b/i],
  ["thing", /^(?:objects?|items?|things?|artifacts?|props)$/i],
  ["group", /^(?:groups?|factions?|organi[sz]ations?)$/i],
];
const MEDIA = /^(?:image|pdf|webarchive|quicktime|other|movie|sound|video)/i;

export async function readScrivener(files: ScrivenerFiles, fallbackTitle = "Untitled"): Promise<ScrivenerBook> {
  const main = [...files.keys()].filter((path) => /\.scrivx$/i.test(path) && !path.includes("__MACOSX")).sort((a, b) => a.split("/").length - b.split("/").length || a.length - b.length)[0];
  if (!main) throw new Error(t("No Scrivener project was found there. Choose the folder whose name ends in .scriv."));
  const root = main.slice(0, main.lastIndexOf("/") + 1);
  const byPath = new Map([...files].map(([path, read]) => [path.toLowerCase(), read]));
  const read = async (...paths: string[]): Promise<string | null> => {
    for (const path of paths) {
      const file = byPath.get(`${root}files/${path}`.toLowerCase());
      if (file) return decodeText(await file());
    }
    return null;
  };
  const book = parseXml(decodeText(await files.get(main)!()));
  const binder = kidOf(book, "Binder");
  if (!binder) throw new Error(t("That Scrivener project has no binder, so there is nothing to import."));
  const names = (settings: string, name: string) => new Map(deep(kidOf(book, settings), name).map((node) => [node.at.ID ?? "", textOf(node).trim()]));
  const labels = names("LabelSettings", "Label");
  const statuses = names("StatusSettings", "Status");
  const report: ScrivenerReport = { chapters: 0, scenes: 0, cut: 0, entries: 0, notes: 0, pages: 0, research: 0, skipped: 0, unread: [] };
  const research: ScrivenerBook["research"] = [];

  const load = async (node: XmlNode): Promise<Item> => {
    const id = node.at.UUID ?? node.at.ID ?? "";
    const type = node.at.Type ?? "Text";
    const meta = kidOf(node, "MetaData");
    const item: Item = {
      id, type,
      title: textOf(kidOf(node, "Title")).replace(/\s+/g, " ").trim(),
      included: /^yes$/i.test(textOf(kidOf(meta, "IncludeInCompile")).trim()),
      label: labels.get(textOf(kidOf(meta, "LabelID")).trim()) ?? "",
      status: statuses.get(textOf(kidOf(meta, "StatusID")).trim()) ?? "",
      kids: [], prose: "", words: "", synopsis: "", notes: [],
    };
    // What was thrown away in Scrivener stays there.
    if (/^trash/i.test(type)) return item;
    if (MEDIA.test(type)) {
      const extension = textOf(kidOf(meta, "FileExtension")).trim().toLowerCase();
      const own = (extension: string) => byPath.get(`${root}files/data/${id}/content.${extension}`.toLowerCase()) ?? byPath.get(`${root}files/docs/${id}.${extension}`.toLowerCase());
      const kind = [extension, "pdf", "webarchive", "jpg", "jpeg", "png", "html", "mht", "mhtml", "gif"].find((one) => one && researchKind(`.${one}`) && own(one));
      if (kind) research.push({ name: `${(item.title || "Untitled").replace(/\//g, "-").replace(new RegExp(`\\.${kind}$`, "i"), "")}.${kind}`, read: own(kind)! });
      else report.skipped += 1;
    }
    else if (/^[\w-]+$/.test(id)) {
      try {
        const rtf = await read(`Data/${id}/content.rtf`, `Data/${id}/content.rtfd/TXT.rtf`, `Docs/${id}.rtf`, `Docs/${id}.rtfd/TXT.rtf`);
        if (rtf !== null) [item.prose, item.words] = proseOf(rtf);
        else {
          const text = await read(`Data/${id}/content.txt`, `Docs/${id}.txt`);
          if (text) [item.prose, item.words] = proseOf(plainRtf(text));
        }
        item.synopsis = ((await read(`Data/${id}/synopsis.txt`, `Docs/${id}_synopsis.txt`)) ?? textOf(kidOf(meta, "Synopsis")) ?? "").replace(/\s*\n\s*/g, " ").trim();
        const notes = await read(`Data/${id}/notes.rtf`, `Docs/${id}_notes.rtf`, `Data/${id}/notes.rtfd/TXT.rtf`);
        if (notes) item.notes.push(proseOf(notes)[1]);
        const comments = await read(`Data/${id}/content.comments`, `Docs/${id}.comments`);
        if (comments) for (const comment of kidsOf(parseXml(comments), "Comment")) item.notes.push(proseOf(textOf(comment))[1]);
        item.notes = item.notes.map((note) => note.trim()).filter(Boolean);
      } catch {
        report.unread.push(item.title || "Untitled");
      }
    }
    for (const kid of kidsOf(kidOf(node, "Children"), "BinderItem")) item.kids.push(await load(kid));
    return item;
  };
  const items: Item[] = [];
  for (const node of kidsOf(binder, "BinderItem")) items.push(await load(node));

  const title = (textOf(deep(book, "ProjectTitle")[0]).trim() || main.slice(root.length).replace(/\.scrivx$/i, "").trim() || fallbackTitle).slice(0, 200);
  const empty = createEmptyProject(title).project;
  const texts: Record<string, string> = {};
  let project: Project = { ...empty, autoNumber: false, chapters: [], acts: [] };

  // The Story Bible first, so that scenes can say whose point of view they are in.
  const loose: Item[] = [];
  const shelve = (item: Item, kind: EntryKind | null, path: string[]) => {
    if (/^(?:trash|draft)/i.test(item.type) || TEMPLATES.test(item.title)) return;
    const own = item.kids.length ? (KINDS.find(([, pattern]) => pattern.test(item.title))?.[0] ?? kind) : kind;
    const isShelf = item.kids.length > 0 && own !== null;
    if (own && !isShelf && !MEDIA.test(item.type) && item.title) {
      const added = addEntry(project, own, item.title);
      project = updateEntry(added.project, added.id, { summary: item.synopsis, page: [item.words, ...item.notes].filter(Boolean).join("\n\n") });
      report.entries += 1;
    } else if (item.words || item.synopsis || item.notes.length) loose.push({ ...item, title: [...path, item.title].filter(Boolean).join(" › ") });
    for (const kid of item.kids) shelve(kid, own, own ? [] : [...path, item.title]);
  };
  for (const item of items) shelve(item, null, []);
  const people = (project.bible?.entries ?? []).filter((entry) => entry.kind === "character");
  const povOf = (label: string) => people.find((person) => person.name.toLowerCase() === label.toLowerCase()) ?? (label && people.filter((person) => person.name.toLowerCase().split(/\s+/).includes(label.toLowerCase())).length === 1 ? people.find((person) => person.name.toLowerCase().split(/\s+/).includes(label.toLowerCase())) : undefined);

  const draft = items.find((item) => /^draft/i.test(item.type));
  const everything = (item: Item): Item[] => [item, ...item.kids.flatMap(everything)];
  // A project that never used the setting has it off everywhere, which says nothing.
  const compiled = !!draft && draft.kids.flatMap(everything).some((item) => item.included);
  const left = (item: Item) => compiled && !item.included;

  const addDraft = ({ title: name, synopsis, scenes }: Draft, to: "act" | "cut") => {
    const id = createId("ch");
    const beats: Beat[] = [];
    const parts = scenes.map((scene) => scene.prose);
    // Scenes planned but not written, at the end, need no scene breaks.
    while (parts.length > 1 && !parts.at(-1)) parts.pop();
    const lone = scenes.length === 1 && scenes[0].title === name;
    for (const scene of scenes) {
      const text = [lone ? "" : scene.title, scene.synopsis].filter(Boolean).join(": ");
      const pov = povOf(scene.label);
      const details = { ...(pov ? { pov: pov.id } : {}), ...(scene.status ? { status: scene.status } : {}) };
      if (!lone || Object.keys(details).length) beats.push({ id: createId("beat"), text: text || scene.title || name, ...(Object.keys(details).length ? { scene: details } : {}) });
      // Breaks inside one document make scenes of their own.
      if (beats.length) for (let extra = writtenScenes(scene.prose).length; extra > 1; extra -= 1) beats.push({ id: createId("beat"), text: t("{title} (continued)", { title: scene.title || name }) });
    }
    const chapter: Chapter = { id, title: name || t("Untitled chapter"), filename: "", colorTagId: null, synopsis, beats };
    texts[id] = parts.join("\n\n---\n\n").trim();
    project = { ...project, chapters: [...project.chapters, chapter] };
    if (to === "cut") {
      project = { ...project, cut: [...(project.cut ?? []), id] };
      report.cut += 1;
    } else {
      project = { ...project, acts: project.acts.map((act, index) => (index === project.acts.length - 1 ? { ...act, chapterIds: [...act.chapterIds, id] } : act)) };
      report.chapters += 1;
      report.scenes += Math.max(1, scenes.length);
    }
    for (const scene of [...scenes].reverse()) for (const note of [...scene.notes].reverse()) {
      const about = lone || !scene.title ? note : `${scene.title}\n${note}`;
      project = addScratchNote(project, about, { pin: { chapterId: id, block: 0, at: 0, length: 0, quote: "" } }).project;
      report.notes += 1;
    }
  };
  const sceneOf = (item: Item): Scene => ({ title: item.title, synopsis: item.synopsis, prose: item.prose, status: statusOf(item.status), label: item.label, notes: item.notes });
  const addChapter = (item: Item) => {
    const all = everything(item).filter((one) => !MEDIA.test(one.type));
    // A folder's own page is a scene only when it says something.
    const pages = all.filter((one) => one === item || one.prose || one.synopsis || !one.kids.length).filter((one) => one !== item || !item.kids.length || one.prose);
    const kept = pages.filter((one) => !left(one));
    if (!kept.length && pages.length) return addDraft({ title: item.title, synopsis: item.synopsis, scenes: pages.map(sceneOf) }, "cut");
    const scenes = kept.map(sceneOf);
    if (item.kids.length && !item.prose && item.notes.length) scenes[0] ? (scenes[0] = { ...scenes[0], notes: [...item.notes, ...scenes[0].notes] }) : scenes.push(sceneOf(item));
    addDraft({ title: item.title, synopsis: item.synopsis, scenes }, "act");
    for (const one of pages) if (left(one)) addDraft({ title: [item.title, one.title].filter(Boolean).join(": "), synopsis: one.synopsis, scenes: [sceneOf(one)] }, "cut");
  };
  const startAct = (name: string) => {
    project = { ...project, acts: [...project.acts, { id: createId("act"), title: name, chapterIds: [] }] };
  };
  const isPart = (item: Item) => item.kids.length > 0 && !CHAPTERISH.test(item.title) && (PARTISH.test(item.title) || item.kids.some((kid) => kid.kids.length > 0) || item.kids.every((kid) => !!chapterBreak(kid.title)));
  let inPart = true;
  const walk = (list: Item[], over: string) => {
    for (const item of list) {
      if (MEDIA.test(item.type)) continue;
      if (isPart(item)) {
        const name = [over, item.title].filter(Boolean).join(": ");
        startAct(name || "Part");
        if (item.prose) addChapter({ ...item, kids: [] });
        walk(item.kids, name);
        inPart = true;
      } else {
        if (!over && inPart) startAct("Draft");
        if (!over) inPart = false;
        addChapter(item);
      }
    }
  };
  walk(draft?.kids ?? [], "");
  project = { ...project, acts: project.acts.filter((act) => act.chapterIds.length) };
  if (!project.acts.length) {
    const first = { ...empty.chapters[0] };
    texts[first.id] = "";
    project = { ...project, chapters: [first, ...project.chapters], acts: empty.acts };
  }

  if (loose.length) {
    report.pages = loose.length;
    project = { ...project, pad: loose.map((item) => [item.title || "Untitled", item.synopsis, item.words, ...item.notes].filter(Boolean).join("\n\n")).join("\n\n\n") };
  }
  return { title, project: withFilenames(project).project, texts, report, research };
}

function deep(node: XmlNode | undefined, name: string): XmlNode[] {
  return (node?.kids ?? []).flatMap((kid) => (typeof kid === "string" ? [] : [...(kid.name === name ? [kid] : []), ...deep(kid, name)]));
}

function statusOf(name: string): SceneStatus | undefined {
  if (/\b(?:final|done|finished|complete[d]?)\b/i.test(name)) return "done";
  if (/\brevis|\bedit|\bsecond draft/i.test(name)) return "revised";
  if (/\bdraft|\bprogress|\bwritten/i.test(name)) return "draft";
  if (/\b(?:to ?do|idea|outline|planned)/i.test(name)) return "idea";
  return undefined;
}

const plainRtf = (text: string) => `{\\rtf1 ${text.replace(/[\\{}]/g, "\\$&").replace(/[\u0080-\uffff]/g, (char) => `\\u${char.charCodeAt(0)}?`).replace(/\r?\n/g, "\\par ")}}`;

/** Scrivener's own marks inside the text: style tags go, inline notes go, inline footnotes become real ones. */
function withoutMarks(rtf: string): string {
  return rtf
    .replace(/<!?\$Scr[^<>]{0,60}>/g, "")
    .replace(/\\\{\\\\Scrv_annot[\s\S]*?\\\\end_Scrv_annot\\\}/g, "")
    .replace(/\\\{\\\\Scrv_fn\s*\\\\text=([\s\S]*?)\\\\end_Scrv_fn\\\}/g, "{\\footnote $1}");
}

/** A document as a chapter's Markdown, and as plain words. */
function proseOf(source: string): [string, string] {
  const rtf = withoutMarks(source);
  const blocks = blocksFromRtf(rtf).map((block) => (block.type === "scene" ? "---" : block.type === "heading" ? block.text : block.markdown));
  const { lines } = readRtf(rtf);
  return [blocks.join("\n\n").trim(), lines.map((line) => inlinesText(line.inlines).trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim()];
}
