import { parseProse, serializeProse } from "./markdown";
import { withFilenames } from "./project";
import { createId } from "./ids";
import type { Chapter, PhoneMark, PhoneMarks, Project } from "./types";
import { carryPins } from "./words";

/**
 * A book that has been out on the phone, coming home. Each chapter is
 * compared with how it was when it left, so only what the phone changed comes
 * in. Nothing here is ever deleted, and a chapter rewritten in both places
 * keeps both versions: the one here stays in the book, and the phone's goes in
 * Cut Content, where it changes no chapter numbers or word counts.
 */
export type Copy = { project: Project; texts: Record<string, string> };
export type Homecoming = {
  updated: string[];
  added: string[];
  /** Changed in both places: the phone's version was put in Cut Content. */
  both: string[];
  /** Deleted on the phone, still here. */
  kept: string[];
};

/** A chapter's words as a short fingerprint. How the Markdown happens to be spaced makes no difference. */
function printOf(text: string): string {
  const words = serializeProse(parseProse(text));
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let at = 0; at < words.length; at += 1) {
    const code = words.charCodeAt(at);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${words.length}-${(b >>> 0).toString(36)}-${(a >>> 0).toString(36)}`;
}

export function marksOf({ project, texts }: Copy): PhoneMarks {
  return Object.fromEntries(project.chapters.map((chapter) => [chapter.id, { text: printOf(texts[chapter.id] ?? ""), title: chapter.title }]));
}

/** Whether these are two copies of one book: they have a chapter in common. */
export function sameBook(left: Project, right: Project): boolean {
  const ids = new Set(left.chapters.map((chapter) => chapter.id));
  return right.chapters.some((chapter) => ids.has(chapter.id));
}

/** The desktop's book with the phone's work brought into it. */
export function bringHome(desk: Copy, phone: Copy): Copy & { report: Homecoming } {
  const base = phone.project.phone?.base ?? {};
  const brought: PhoneMarks = { ...desk.project.phone?.brought };
  const report: Homecoming = { updated: [], added: [], both: [], kept: [] };
  const texts = { ...desk.texts };
  let project = desk.project;
  const find = (id: string) => project.chapters.find((chapter) => chapter.id === id);
  const update = (chapter: Chapter, text: string) => {
    project = carryPins(project, chapter.id, texts[chapter.id] ?? "", text);
    texts[chapter.id] = text;
    report.updated.push(chapter.title);
  };
  const add = (chapter: Chapter, text: string, after: string | undefined, cut: boolean) => {
    project = insert(project, chapter, after, cut);
    texts[chapter.id] = text;
  };

  const order = [...phone.project.acts.flatMap((act) => act.chapterIds), ...(phone.project.cut ?? [])];
  let before: string | undefined;
  for (const id of order) {
    const theirs = phone.project.chapters.find((chapter) => chapter.id === id);
    if (!theirs) continue;
    const text = phone.texts[id] ?? "";
    const now: PhoneMark = { text: printOf(text), title: theirs.title };
    const [was, had] = [base[id], brought[id]];
    const ours = find(id);
    const cut = !!phone.project.cut?.includes(id);
    if (!ours) {
      // Deleted here, and nothing new was written in it since.
      if (now.text === was?.text || now.text === had?.text) continue;
      add(theirs, text, before, cut);
      report.added.push(theirs.title);
      brought[id] = now;
    } else {
      const mine = printOf(texts[id] ?? "");
      if (theirs.title !== ours.title && [was?.title, had?.title].includes(ours.title) && ![was?.title, had?.title].includes(theirs.title)) {
        project = { ...project, chapters: project.chapters.map((chapter) => (chapter.id === id ? { ...chapter, title: theirs.title } : chapter)) };
        if (now.text === mine || now.text === was?.text || now.text === had?.text) report.updated.push(theirs.title);
      }
      if (now.text === mine) brought[id] = now;
      else if (now.text !== was?.text && now.text !== had?.text) {
        if (mine === was?.text || mine === had?.text) update(find(id)!, text);
        else {
          // Later versions from the phone go to the same second copy, until that one is changed here too.
          const second = find(`${id}-phone`);
          const free = second && printOf(texts[second.id] ?? "") === brought[second.id]?.text;
          const copyId = second && !free ? createId("ch") : `${id}-phone`;
          if (free) update(second, text);
          else add({ ...theirs, id: copyId, title: `${theirs.title} (from phone)`, beats: [], synopsis: "" }, text, undefined, true);
          brought[copyId] = { ...now, title: `${theirs.title} (from phone)` };
          report.both.push(theirs.title);
        }
        brought[id] = now;
      } else if (now.text === was?.text && !had) {
        // Untouched on the phone: this one stands.
      } else brought[id] = { text: now.text, title: theirs.title };
    }
    if (!cut) before = id;
  }
  for (const id of Object.keys(base)) if (!order.includes(id) && find(id)) report.kept.push(find(id)!.title);
  return { project: withFilenames({ ...project, phone: { brought } }).project, texts, report };
}

/** A chapter put in after another one, wherever that is, or at the front of the book. */
function insert(project: Project, chapter: Chapter, after: string | undefined, cut: boolean): Project {
  const chapters = [...project.chapters, { ...chapter, colorTagId: project.colorTags.some((tag) => tag.id === chapter.colorTagId) ? chapter.colorTagId : null }];
  if (cut) return { ...project, chapters, cut: [...(project.cut ?? []), chapter.id] };
  const place = (ids: string[], at: number) => [...ids.slice(0, at), chapter.id, ...ids.slice(at)];
  if (after && project.cut?.includes(after)) return { ...project, chapters, cut: place(project.cut, project.cut.indexOf(after) + 1) };
  if (!project.acts.length) return { ...project, chapters, acts: [{ id: createId("act"), title: "Draft", chapterIds: [chapter.id] }] };
  const home = Math.max(0, project.acts.findIndex((act) => after && act.chapterIds.includes(after)));
  return {
    ...project,
    chapters,
    acts: project.acts.map((act, index) => (index === home ? { ...act, chapterIds: place(act.chapterIds, after ? act.chapterIds.indexOf(after) + 1 : 0) } : act)),
  };
}

/** What happened, in a sentence or two. */
export function homecomingText({ updated, added, both, kept }: Homecoming): string {
  const count = (list: string[]) => `${list.length} chapter${list.length === 1 ? "" : "s"}`;
  const parts: string[] = [];
  if (updated.length) parts.push(`${count(updated)} updated`);
  if (added.length) parts.push(`${count(added)} added`);
  if (both.length) parts.push(`${count(both)} changed in both places, so the phone's version is in Cut Content as “${both[0]} (from phone)”${both.length > 1 ? " and so on" : ""}`);
  if (!parts.length) parts.push("Nothing new from the phone");
  const said = `${parts.join(", ")}.`;
  return kept.length ? `${said} ${count(kept)} deleted on the phone ${kept.length === 1 ? "is" : "are"} still here.` : said;
}

export function parsePhone(raw: unknown): Project["phone"] {
  const read = (value: unknown): PhoneMarks | undefined => {
    if (!value || typeof value !== "object") return undefined;
    const marks = Object.entries(value).filter(([, mark]) => typeof mark?.text === "string" && typeof mark?.title === "string");
    return marks.length ? Object.fromEntries(marks) : undefined;
  };
  const data = (raw ?? {}) as { base?: unknown; brought?: unknown };
  const [base, brought] = [read(data.base), read(data.brought)];
  return base || brought ? { ...(base && { base }), ...(brought && { brought }) } : undefined;
}
