import { describe, expect, it } from "vitest";
import { outlineReport } from "./outlineReport";
import { parseOutline, planFromOutline } from "./outlinePlan";
import { createEmptyProject, manuscriptOrder } from "./project";
import type { Project } from "./types";

const shape = (outline: ReturnType<typeof parseOutline>) =>
  outline.map((act) => [act.title, act.chapters.map((chapter) => chapter.title)]);

describe("reading an outline", () => {
  it("takes headings as acts and chapters, lists as beats and paragraphs as the synopsis", () => {
    const outline = parseOutline(`# Act One: Setup

## Chapter 1: The Ferry
Mara crosses at night.
She sees the letter.

- The ferryman warns her
- The letter is gone

## Chapter 2: The Bank

# Act Two
## Chapter 3: The Storm
`);
    expect(shape(outline)).toEqual([
      ["Act One: Setup", ["Chapter 1: The Ferry", "Chapter 2: The Bank"]],
      ["Act Two", ["Chapter 3: The Storm"]],
    ]);
    expect(outline[0].chapters[0]).toMatchObject({ synopsis: "Mara crosses at night. She sees the letter.", beats: ["The ferryman warns her", "The letter is gone"] });
  });

  it("reads one level of headings as chapters", () => {
    expect(shape(parseOutline("## Prologue\n\n## The Ferry\n- beat\n## The Bank"))).toEqual([[null, ["Prologue", "The Ferry", "The Bank"]]]);
  });

  it("reads nested lists", () => {
    const outline = parseOutline("- Part One\n  - The Ferry\n    - a beat\n  - The Bank\n- Part Two\n  - The Storm\n");
    expect(shape(outline)).toEqual([
      ["Part One", ["The Ferry", "The Bank"]],
      ["Part Two", ["The Storm"]],
    ]);
    expect(outline[0].chapters[0].beats).toEqual(["a beat"]);
    expect(shape(parseOutline("1. The Ferry\n   - a beat\n2. The Bank"))).toEqual([[null, ["The Ferry", "The Bank"]]]);
  });

  it("reads plain lines that say what they are", () => {
    const outline = parseOutline("Prologue\nThe night before.\n\nAct One\nChapter 1: The Ferry\n- beat\nChapter 2\n\nAct Two\nChapter 3\n");
    expect(shape(outline)).toEqual([
      ["Act One", ["Prologue", "Chapter 1: The Ferry", "Chapter 2"]],
      ["Act Two", ["Chapter 3"]],
    ]);
    expect(outline[0].chapters[0].synopsis).toBe("The night before.");
  });

  it("reads the app's own outline export back", () => {
    const { project, texts } = createEmptyProject("Ferry");
    const book: Project = {
      ...project,
      acts: [{ ...project.acts[0], title: "Act One" }],
      chapters: [{ ...project.chapters[0], title: "The Ferry", synopsis: "Mara crosses.", beats: [{ id: "b1", text: "Warned" }] }],
    };
    const report = outlineReport(book, texts);
    const markdown = [`# ${report.title}`, report.subtitle, ...report.blocks.map((block) =>
      block.type === "heading" ? `${"#".repeat(block.level + 1)} ${block.text}` : block.type === "list" ? block.items.map((item) => `- ${item}`).join("\n") : block.type === "text" ? block.text : "",
    )].join("\n\n");
    const outline = parseOutline(markdown, "Ferry");
    expect(outline).toEqual([{ title: "Act One", chapters: [{ title: "The Ferry", synopsis: "Mara crosses.", beats: ["Warned"] }] }]);
  });
});

function book(chapters: [string, string][], acts: [string, number[]][]): { project: Project; texts: Record<string, string> } {
  const { project } = createEmptyProject("Ferry");
  const made = chapters.map(([title], index) => ({ id: `ch${index}`, title, filename: "", colorTagId: null, synopsis: "", beats: [] }));
  return {
    project: { ...project, autoNumber: false, chapters: made, acts: acts.map(([title, ids], index) => ({ id: `act${index}`, title, chapterIds: ids.map((id) => `ch${id}`) })) },
    texts: Object.fromEntries(chapters.map(([, text], index) => [`ch${index}`, text])),
  };
}

describe("laying the manuscript out from an outline", () => {
  it("builds stubs in a new book, leaving out its empty first chapter", () => {
    const { project, texts } = createEmptyProject("Ferry");
    const plan = planFromOutline(project, texts, parseOutline("# Act One\n## The Ferry\nMara crosses.\n## The Bank\n# Act Two\n## The Storm"));
    expect(plan.hasWriting).toBe(false);
    expect(plan.cut).toEqual([]);
    expect(plan.dropped.map((item) => item.title)).toEqual(["Chapter One"]);
    expect(plan.project.acts.map((act) => act.title)).toEqual(["Act One", "Act Two"]);
    const order = manuscriptOrder(plan.project);
    expect(order.map((id) => plan.project.chapters.find((chapter) => chapter.id === id)!.title)).toEqual(["The Ferry", "The Bank", "The Storm"]);
    expect(plan.project.chapters.find((chapter) => chapter.title === "The Ferry")!.synopsis).toBe("Mara crosses.");
    expect(order.every((id) => plan.texts[id] === "")).toBe(true);
    expect(plan.project.chapters.every((chapter) => chapter.filename)).toBe(true);
  });

  it("moves and renumbers chapters with their words, and cuts the ones the outline drops", () => {
    const { project, texts } = book(
      [["Chapter 1: The Ferry", "Mara crossed."], ["Chapter 2: The Bank", "Cold money."], ["Chapter 3: The Storm", "Rain."], ["Chapter 4", ""]],
      [["Draft", [0, 1, 2, 3]]],
    );
    const plan = planFromOutline(project, texts, parseOutline("# Act One\n## Chapter 1: The Storm\n## Chapter 2: The Ferry\n## Chapter 3: A Flood\n"));
    const titles = manuscriptOrder(plan.project).map((id) => [plan.project.chapters.find((chapter) => chapter.id === id)!.title, plan.texts[id]]);
    expect(titles).toEqual([["Chapter 1: The Storm", "Rain."], ["Chapter 2: The Ferry", "Mara crossed."], ["Chapter 3: A Flood", ""]]);
    expect(plan.cut.map((item) => item.title)).toEqual(["Chapter 2: The Bank"]);
    expect(plan.project.cut).toEqual(["ch1"]);
    expect(plan.texts.ch1).toBe("Cold money.");
    expect(plan.dropped.map((item) => item.title)).toEqual(["Chapter 4"]);
    expect(plan.counts).toMatchObject({ added: 1, kept: 2, renamed: 2 });
    expect(plan.hasWriting).toBe(true);
  });

  it("keeps acts it can match, and a titles-only outline leaves synopses alone", () => {
    const { project, texts } = book([["The Ferry", "Words."], ["The Bank", "More."]], [["Act One", [0]], ["Act Two", [1]]]);
    const withSynopsis = { ...project, chapters: project.chapters.map((chapter) => ({ ...chapter, synopsis: "kept" })) };
    const plan = planFromOutline(withSynopsis, texts, parseOutline("# Act Two\n## The Bank\n## The Ferry"));
    expect(plan.project.acts).toEqual([{ id: "act1", title: "Act Two", chapterIds: ["ch1", "ch0"] }]);
    expect(plan.project.chapters.every((chapter) => chapter.synopsis === "kept")).toBe(true);
    expect(plan.cut).toEqual([]);
  });

  it("goes to Cut Content for a chapter with only planning in it", () => {
    const { project, texts } = book([["The Ferry", ""]], [["Draft", [0]]]);
    const planned = { ...project, chapters: [{ ...project.chapters[0], synopsis: "An idea" }] };
    const plan = planFromOutline(planned, texts, parseOutline("## The Bank"));
    expect(plan.cut.map((item) => item.title)).toEqual(["The Ferry"]);
    expect(plan.project.acts[0]).toMatchObject({ id: "act0", title: "Draft" });
  });
});

describe("the book's outline to edit", () => {
  it("reads back as the same layout, so laying it out changes nothing", async () => {
    const { outlineMarkdown } = await import("./outlinePlan");
    const { project, texts } = book([["The Ferry", "Words."], ["The Bank", ""]], [["Act One", [0]], ["Act Two", [1]]]);
    const planned = { ...project, chapters: project.chapters.map((chapter) => ({ ...chapter, synopsis: "Line one.\n\nLine two.", beats: [{ id: `b${chapter.id}`, text: "beat" }] })) };
    const plan = planFromOutline(planned, texts, parseOutline(outlineMarkdown(planned)));
    expect(plan.counts).toMatchObject({ added: 0, moved: 0, renamed: 0 });
    expect(plan.cut).toEqual([]);
    expect(plan.project.acts).toEqual(planned.acts);
    expect(plan.project.chapters.map((chapter) => [chapter.synopsis, chapter.beats])).toEqual(planned.chapters.map((chapter) => [chapter.synopsis, chapter.beats]));
  });
});
