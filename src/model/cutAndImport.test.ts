import { describe, expect, it } from "vitest";
import type { Block } from "./blocks";
import { naturalOrder, pieceFromBlocks, titleFromFilename } from "./importPlan";
import { addAct, addChapter, addLoosePage, createEmptyProject, cutChapter, cutOrder, dropChapter, importPiecesIntoProject, isLoose, looseOrder, manuscriptOrder, parseProject, restoreChapter } from "./project";
import type { Project } from "./types";

function bookWith(titles: string[]): Project {
  let project = createEmptyProject("Test").project;
  project = { ...project, chapters: [], acts: [{ id: "act-1", title: "Draft", chapterIds: [] }] };
  for (const title of titles) project = addChapter(project, title).project;
  return project;
}

const ids = (project: Project) => manuscriptOrder(project).map((id) => project.chapters.find((chapter) => chapter.id === id)?.title);
const cutTitles = (project: Project) => cutOrder(project).map((id) => project.chapters.find((chapter) => chapter.id === id)?.title);

describe("Loose Pages", () => {
  const looseTitles = (project: Project) => looseOrder(project).map((id) => project.chapters.find((chapter) => chapter.id === id)?.title);

  it("are outside the manuscript, apart from Cut Content, and survive a save and load", () => {
    const book = bookWith(["One", "Two"]);
    let next = addLoosePage(cutChapter(book, book.chapters[0].id), "").project;
    next = addLoosePage(next, "").project;
    next = addLoosePage(next, "Harbor").project;
    const again = parseProject(JSON.stringify(next))!;
    expect(ids(again)).toEqual(["Two"]);
    expect(looseTitles(again)).toEqual(["Loose Page", "Loose Page 2", "Harbor"]);
    expect(cutTitles(again)).toEqual(["One", "Loose Page", "Loose Page 2", "Harbor"]);
  });

  it("drag into the book, into Cut Content, and among themselves", () => {
    const book = bookWith(["One", "Two"]);
    const { project: first, id: a } = addLoosePage(book, "A");
    const { project: both, id: b } = addLoosePage(first, "B");
    expect(looseTitles(dropChapter(both, b, { kind: "loose", index: 0 }))).toEqual(["B", "A"]);
    expect(dropChapter(both, a, { kind: "loose", index: 0 })).toBe(both);

    const placed = dropChapter(both, a, { kind: "act", actId: "act-1", index: 1 });
    expect(ids(placed)).toEqual(["One", "A", "Two"]);
    expect(looseTitles(placed)).toEqual(["B"]);
    // Cut later, it is Cut Content like any other chapter.
    expect(isLoose(cutChapter(placed, a), a)).toBe(false);

    const cut = dropChapter(both, a, { kind: "cut", index: 0 });
    expect(looseTitles(cut)).toEqual(["B"]);
    expect(cutTitles(cut)).toEqual(["A", "B"]);
    expect(looseTitles(dropChapter(both, both.chapters[0].id, { kind: "loose", index: 1 }))).toEqual(["A", "One", "B"]);
  });
});

describe("Cut Content", () => {
  it("takes a chapter out of the manuscript and keeps it", () => {
    const book = bookWith(["One", "Two", "Three"]);
    const two = book.chapters[1].id;
    const cut = cutChapter(book, two);
    expect(ids(cut)).toEqual(["One", "Three"]);
    expect(cutTitles(cut)).toEqual(["Two"]);
    expect(cut.chapters).toHaveLength(3);
    expect(cut.chapters.find((chapter) => chapter.id === two)?.filename).toMatch(/^cut\//);
    expect(cut.chapters.find((chapter) => chapter.title === "Three")?.filename).toMatch(/^002-/);
  });

  it("puts a chapter back at the end, and survives a save and load", () => {
    const start = bookWith(["One", "Two", "Three"]);
    const book = cutChapter(start, start.chapters[0].id);
    const reloaded = parseProject(JSON.stringify(book));
    expect(cutTitles(reloaded)).toEqual(["One"]);
    const restored = restoreChapter(reloaded, reloaded.cut![0]);
    expect(ids(restored)).toEqual(["Two", "Three", "One"]);
    expect(cutTitles(restored)).toEqual([]);
  });
});

describe("adding chapters", () => {
  it("puts a new chapter at the end of the act asked for, not always the last act", () => {
    let book = addAct(addAct(createEmptyProject("Acts").project, "One"), "Two");
    const [one, two] = book.acts.map((act) => act.id).slice(-2);
    const first = addChapter(book, "In one", one);
    book = first.project;
    expect(book.acts.find((act) => act.id === one)!.chapterIds).toEqual([first.id]);
    expect(book.acts[0].chapterIds).not.toContain(first.id);
    expect(book.acts.find((act) => act.id === two)!.chapterIds).toEqual([]);
    // No act, or one that is gone: the last act, as before.
    expect(addChapter(book, "Anywhere").project.acts.at(-1)!.chapterIds).toHaveLength(1);
    expect(addChapter(book, "Lost", "act-gone").project.acts.at(-1)!.chapterIds).toHaveLength(1);
  });
});

describe("dragging chapters", () => {
  it("moves within the manuscript using insert-before positions", () => {
    const book = bookWith(["One", "Two", "Three"]);
    const one = book.chapters[0].id;
    expect(ids(dropChapter(book, one, { kind: "act", actId: "act-1", index: 3 }))).toEqual(["Two", "Three", "One"]);
    expect(ids(dropChapter(book, one, { kind: "act", actId: "act-1", index: 1 }))).toEqual(["One", "Two", "Three"]);
  });

  it("drags into and out of Cut Content", () => {
    const book = bookWith(["One", "Two", "Three"]);
    const three = book.chapters[2].id;
    const cut = dropChapter(book, three, { kind: "cut", index: 0 });
    expect(cutTitles(cut)).toEqual(["Three"]);
    const back = dropChapter(cut, three, { kind: "act", actId: "act-1", index: 0 });
    expect(ids(back)).toEqual(["Three", "One", "Two"]);
  });
});

const heading = (text: string, level = 2): Block => ({ type: "heading", level, text }) as Block;
const para = (markdown: string): Block => ({ type: "paragraph", markdown }) as Block;

describe("importing several files", () => {
  it("orders files the way people number them", () => {
    expect(naturalOrder([{ name: "Chapter 10.md" }, { name: "Chapter 2.md" }, { name: "chapter 1.md" }]).map((file) => file.name)).toEqual([
      "chapter 1.md",
      "Chapter 2.md",
      "Chapter 10.md",
    ]);
    expect(titleFromFilename("03_the_long_road.docx")).toBe("03 the long road");
  });

  it("makes a chapter of a plain file and an act of a file with chapter headings", () => {
    const plain = pieceFromBlocks("prologue.md", [para("It began.")]);
    expect(plain).toMatchObject({ kind: "chapter", title: "prologue" });
    const part = pieceFromBlocks("part-two.docx", [heading("Part Two", 1), heading("The Mill"), para("a"), heading("The Ford"), para("b")]);
    expect(part.kind).toBe("act");
    if (part.kind === "act") {
      expect(part.title).toBe("Part Two");
      expect(part.chapters.map((chapter) => chapter.title)).toEqual(["The Mill", "The Ford"]);
    }
  });

  it("adds the pieces in order, acts as new acts", () => {
    const book = bookWith(["Existing"]);
    const result = importPiecesIntoProject(
      book,
      [
        { kind: "chapter", source: "a.md", title: "Alone", markdown: "x" },
        { kind: "act", source: "b.md", title: "Part Two", chapters: [{ title: "Mill", markdown: "m", filename: "" }, { title: "Ford", markdown: "f", filename: "" }] },
      ],
      {},
      false,
    );
    expect(result.acts).toBe(1);
    expect(result.chapters).toBe(3);
    expect(result.project.acts.map((act) => act.title)).toEqual(["Draft", "Part Two"]);
    expect(ids(result.project)).toEqual(["Existing", "Alone", "Mill", "Ford"]);
  });
});
