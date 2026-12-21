import { describe, expect, it } from "vitest";
import { bundleOmnibus } from "./omnibus";
import { addChapter, createEmptyProject, manuscriptOrder, renameChapter } from "./project";
import type { Project } from "./types";

function novel(title: string, chapters: [string, string][]): { project: Project; texts: Record<string, string> } {
  const created = createEmptyProject(title);
  let project = renameChapter(created.project, created.project.chapters[0].id, chapters[0][0]);
  const texts = { [project.chapters[0].id]: chapters[0][1] };
  for (const [name, prose] of chapters.slice(1)) {
    const added = addChapter(project, name);
    project = added.project;
    texts[added.id] = prose;
  }
  return { project: { ...project, autoNumber: true }, texts };
}

describe("omnibus", () => {
  it("puts each book in its own act, in the order given, and keeps the chapters", () => {
    const one = novel("Book One", [
      ["Chapter 1", "First."],
      ["Chapter 2", "Second."],
    ]);
    const two = novel("Book Two", [["Chapter 1", "Again."]]);
    one.project = {
      ...one.project,
      front: { dedication: { text: "For the start." } },
    };
    two.project = {
      ...two.project,
      back: { about: { text: "The author." } },
    };
    const bundled = bundleOmnibus("The Series", [one, two]);
    expect(bundled.project.title).toBe("The Series");
    expect(bundled.project.acts.map((act) => act.title)).toEqual(["Book One", "Book Two"]);
    const titles = manuscriptOrder(bundled.project).map((id) => bundled.project.chapters.find((chapter) => chapter.id === id)!.title);
    expect(titles).toEqual(["Chapter 1", "Chapter 2", "Chapter 1"]);
    expect(manuscriptOrder(bundled.project).map((id) => bundled.texts[id])).toEqual(["First.", "Second.", "Again."]);
    expect(bundled.project.front?.dedication?.text).toBe("For the start.");
    expect(bundled.project.back?.about?.text).toBe("The author.");
    expect(new Set(bundled.project.chapters.map((chapter) => chapter.id)).size).toBe(3);
  });

  it("keeps the given book order when the writer rearranges them", () => {
    const one = novel("Book One", [["Chapter 1", "A"]]);
    const two = novel("Book Two", [["Chapter 1", "B"]]);
    const bundled = bundleOmnibus("Swapped", [two, one]);
    expect(bundled.project.acts.map((act) => act.title)).toEqual(["Book Two", "Book One"]);
    expect(manuscriptOrder(bundled.project).map((id) => bundled.texts[id])).toEqual(["B", "A"]);
  });
});
