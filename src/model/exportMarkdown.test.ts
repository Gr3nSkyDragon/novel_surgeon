import { describe, expect, it } from "vitest";
import { buildMarkdown } from "./exportMarkdown";
import { addChapter, createEmptyProject, renameChapter } from "./project";
import type { Project } from "./types";

function book(): { project: Project; texts: Record<string, string> } {
  const created = createEmptyProject("The River Road");
  let project = renameChapter(created.project, created.project.chapters[0].id, "Chapter One");
  const texts = { ...created.texts, [project.chapters[0].id]: "The river was cold.\n\n---\n\n> Come home." };
  const added = addChapter(project, "Chapter Two");
  project = added.project;
  texts[added.id] = "He walked the length of the room.";
  project = {
    ...project,
    front: {
      copyright: { author: "A. Writer", year: "2026", publisher: "", edition: "", isbn: "", credits: "", fiction: true, noAI: false },
      dedication: { text: "For the river." },
    },
    back: { about: { text: "A. Writer lives by the water." } },
  };
  return { project, texts };
}

describe("markdown export", () => {
  it("writes the title, front pages, chapters and back pages as one Markdown file", () => {
    const { project, texts } = book();
    const markdown = buildMarkdown(project, texts);
    expect(markdown.startsWith("# The River Road\n")).toBe(true);
    expect(markdown).toContain("A. Writer");
    expect(markdown).toContain("## Dedication\n\nFor the river.");
    expect(markdown).toContain("## Chapter One\n\nThe river was cold.\n\n---\n\n> Come home.");
    expect(markdown).toContain("## Chapter Two\n\nHe walked the length of the room.");
    expect(markdown).toContain("## About the Author\n\nA. Writer lives by the water.");
    expect(markdown.indexOf("## Chapter One")).toBeLessThan(markdown.indexOf("## Chapter Two"));
    expect(markdown.indexOf("## Dedication")).toBeLessThan(markdown.indexOf("## Chapter One"));
  });
});
