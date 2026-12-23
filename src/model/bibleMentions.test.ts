import { describe, expect, it } from "vitest";
import { addEntry, bible, ignoreName, parseBible, updateEntry } from "./bible";
import { allSayings, bibleSayings, bookText, entryMentions, mentionContext, namesWithoutEntry, sayingFits } from "./bibleMentions";
import { addChapter, createEmptyProject } from "./project";
import type { Project } from "./types";

function book() {
  const created = createEmptyProject("The River Road");
  let project = created.project;
  const one = project.chapters[0].id;
  const added = addChapter(project, "Two");
  project = added.project;
  const texts = {
    ...created.texts,
    [one]: "Mara Holt came home. The rose by the door had died.\n\nMara’s brother rose early. Saint Street was empty.",
    [added.id]: "“Mara,” Julian said. Rose waited at the Saint’s gate.\n\n---\n\nThe Saint said nothing.",
  };
  return { project, texts, one, two: added.id };
}

function withEntry(project: Project, name: string, patch: Parameters<typeof updateEntry>[2] = {}) {
  const added = addEntry(project, "character", name);
  return { project: updateEntry(added.project, added.id, patch), id: added.id };
}

describe("names in the manuscript", () => {
  it("finds an entry by its name and other names, as whole words, in reading order", () => {
    const { project, texts, one, two } = book();
    const { project: next, id } = withEntry(project, "Mara Holt", { aliases: ["Mara"] });
    const mentions = entryMentions(bookText(next, texts), bible(next).entries.find((entry) => entry.id === id)!);
    expect(mentions.count).toBe(3);
    expect(mentions.chapters).toEqual([
      { id: one, count: 2 },
      { id: two, count: 1 },
    ]);
    expect(mentionContext(mentions.first!)).toEqual({ before: "", name: "Mara Holt", after: " came home. The rose by the door had died." });
  });

  it("matches capitals only when asked, and leaves out phrases that aren't it", () => {
    const { project, texts } = book();
    const text = bookText(project, texts);
    let next = withEntry(project, "Rose").project;
    expect(entryMentions(text, bible(next).entries[0]).count).toBe(3);
    next = updateEntry(next, bible(next).entries[0].id, { matchCase: true });
    expect(entryMentions(text, bible(next).entries[0]).count).toBe(1);

    const saint = withEntry(project, "Saint", { exclude: ["Saint Street"] }).project;
    expect(entryMentions(text, bible(saint).entries[0]).count).toBe(2);
  });

  it("offers names without an entry, unless covered by a word of one or set aside", () => {
    let project = withEntry(book().project, "Mara Holt").project;
    expect(namesWithoutEntry(project, ["Mara", "Holt", "Julian", "Rose"])).toEqual(["Julian", "Rose"]);
    project = ignoreName(project, "rose");
    expect(namesWithoutEntry(project, ["Julian", "Rose"])).toEqual(["Julian"]);
    expect(parseBible(JSON.parse(JSON.stringify(project.bible)), [])?.ignoredNames).toEqual(["rose"]);
    expect(bible(ignoreName(project, "Rose", false)).ignoredNames).toBeUndefined();
  });

  it("gives Read Aloud the names' sayings, word by word, under the writer's own", () => {
    let project = withEntry(book().project, "Ciaran Holt", { say: "KEER-an HOLT" }).project;
    project = withEntry(project, "Niamh", { say: "NEEV" }).project;
    project = withEntry(project, "Odd Name", { say: "just-one" }).project;
    const ipa = withEntry(book().project, "Ciaran Holt", { say: "/ˈkiːrən hoʊlt/" }).project;
    expect(bibleSayings(ipa)).toEqual([
      { word: "Ciaran", as: "/ˈkiːrən/" },
      { word: "Holt", as: "/hoʊlt/" },
    ]);
    expect(bibleSayings(project)).toEqual([
      { word: "Ciaran", as: "KEER-an" },
      { word: "Holt", as: "HOLT" },
      { word: "Niamh", as: "NEEV" },
    ]);
    expect(sayingFits(bible(project).entries[2])).toBe(false);
    project = { ...project, sayings: [{ word: "Niamh", as: "NEE-av" }] };
    expect(allSayings(project)!.at(-1)).toEqual({ word: "Niamh", as: "NEE-av" });
  });
});

describe("a mention in context", () => {
  it("cuts the sentence around it at whole words", () => {
    const text = "The river was cold, and the river kept the cold long after the sun had gone. Mara stood on the bank and watched the water take the last of the light.";
    const at = text.indexOf("Mara");
    expect(mentionContext({ chapterId: "c", text, at, length: 4 }, 30)).toEqual({ before: "…long after the sun had gone. ", name: "Mara", after: " stood on the bank and watched…" });
  });
});
