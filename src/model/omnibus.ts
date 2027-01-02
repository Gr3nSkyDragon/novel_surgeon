import { t } from "../i18n";
import { parseOpening } from "./openings";
import { bibleSayings } from "./bibleMentions";
import { respectNumbers } from "./chapterNumbers";
import { createId } from "./ids";
import { createEmptyProject, manuscriptOrder, withFilenames } from "./project";
import { tidyScene } from "./scenes";
import type { Setup } from "./setups";
import type { Act, Beat, Chapter, ColorTag, Project } from "./types";

export type OmnibusBook = {
  project: Project;
  texts: Record<string, string>;
};

/**
 * Several books bound as one. Each book becomes an act named after it, and
 * its chapters keep their titles, synopses and wording. Front pages come from
 * the first book, back pages from the last.
 */
export function bundleOmnibus(title: string, books: OmnibusBook[]): { project: Project; texts: Record<string, string> } {
  if (books.length === 0) return createEmptyProject(title);
  const first = books[0].project;
  const last = books[books.length - 1].project;
  const tags: ColorTag[] = [];
  const tagByName = new Map<string, string>();
  const takeTags = (from: ColorTag[]) => {
    for (const tag of from) {
      const key = tag.name.trim().toLowerCase();
      if (tagByName.has(key)) continue;
      const id = createId("tag");
      tagByName.set(key, id);
      tags.push({ ...tag, id });
    }
  };
  for (const book of books) takeTags(book.project.colorTags);

  const chapters: Chapter[] = [];
  const acts: Act[] = [];
  const texts: Record<string, string> = {};
  const setups: Setup[] = [];
  const sayings: { word: string; as: string }[] = [];
  const said = new Set<string>();

  for (const book of books) {
    const chapterIds: string[] = [];
    const beatIds = new Map<string, string>();
    const tagMap = new Map(book.project.colorTags.map((tag) => [tag.id, tagByName.get(tag.name.trim().toLowerCase()) ?? null]));
    for (const id of manuscriptOrder(book.project)) {
      const source = book.project.chapters.find((chapter) => chapter.id === id);
      if (!source) continue;
      const nextId = createId("ch");
      const beats: Beat[] = source.beats.map(({ scene, ...beat }) => {
        // An omnibus has a Story Bible of its own, so who and where stay behind with the book's.
        const kept = scene && tidyScene({ when: scene.when, status: scene.status });
        const id = createId("beat");
        beatIds.set(beat.id, id);
        return { ...beat, id, ...(kept ? { scene: kept } : {}) };
      });
      chapters.push({
        id: nextId,
        title: source.title,
        filename: "",
        colorTagId: source.colorTagId ? (tagMap.get(source.colorTagId) ?? null) : null,
        synopsis: source.synopsis,
        beats,
        ...parseOpening(source),
      });
      texts[nextId] = book.texts[id] ?? "";
      chapterIds.push(nextId);
    }
    const setupIds = new Map((book.project.setups ?? []).map((setup) => [setup.id, createId("setup")]));
    for (const { to, toBook, twist, ...setup } of book.project.setups ?? []) {
      const from = beatIds.get(setup.from);
      if (from) setups.push({ ...setup, id: setupIds.get(setup.id)!, from, ...(twist ? { twist: setupIds.get(twist) } : {}), ...(to && !toBook && beatIds.has(to) ? { to: beatIds.get(to)! } : {}) });
    }
    acts.push({ id: createId("act"), title: book.project.title.trim() || t("Untitled"), chapterIds });
    for (const saying of [...(book.project.sayings ?? []), ...bibleSayings(book.project)]) {
      const key = saying.word.trim().toLowerCase();
      if (!key || said.has(key)) continue;
      said.add(key);
      sayings.push(saying);
    }
  }

  let project: Project = {
    version: 1,
    title: title.trim() || t("Omnibus"),
    autoNumber: true,
    createdAt: Date.now(),
    chapters,
    acts: acts.length ? acts : [{ id: createId("act"), title: t("Draft"), chapterIds: [] }],
    colorTags: tags.length ? tags : first.colorTags.map((tag) => ({ ...tag, id: createId("tag") })),
    boards: [],
    theme: first.theme,
    front: first.front,
    back: last.back,
    print: first.print,
    sayings: sayings.length ? sayings : undefined,
    ...(setups.length ? { setups } : {}),
  };
  // Chapter numbers that start over in each book stay as written.
  project = respectNumbers(withFilenames(project).project);
  return { project, texts };
}
