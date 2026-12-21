import { describe, expect, it } from "vitest";
import { autoNumbers, chapterToPrologue, firstCountedId, keepNumbered, nextChapterTitle, numberChapters, prologueId, prologueToChapter, readNumber } from "./chapterNumbers";
import { addChapter, createEmptyProject, manuscriptOrder, moveChapter, removeChapter } from "./project";
import type { Project } from "./types";

function book(...titles: string[]): Project {
  let { project } = createEmptyProject("Book");
  project = removeChapter(project, project.chapters[0].id);
  for (const title of titles) project = addChapter(project, title).project;
  return project;
}
const titles = (project: Project) => manuscriptOrder(project).map((id) => project.chapters.find((chapter) => chapter.id === id)!.title);

describe("chapter numbers", () => {
  it("reads digits, words and numerals, and leaves names alone", () => {
    expect(["Chapter 12: The Storm", "CHAPTER TWENTY-ONE", "Chapter iv", "7", "Ch. 3"].map((title) => readNumber(title)?.value)).toEqual([12, 21, 4, 7, 3]);
    expect(["The Storm", "1984", "Seven", "Chapter One Last Time", "Chapter Mix", "Chapter"].map(readNumber)).toEqual([null, null, null, null, null, null]);
  });

  it("recounts in the style each title is written in, skipping prologues and parts", () => {
    const project = book("Prologue", "Chapter 3", "Chapter Nine: The Storm", "The Quiet", "Interlude", "CHAPTER I", "Chapter twenty-two", "Epilogue");
    expect(titles(numberChapters(project))).toEqual(["Prologue", "Chapter 1", "Chapter Two: The Storm", "The Quiet", "Interlude", "CHAPTER IV", "Chapter five", "Epilogue"]);
  });

  it("keeps a book in order when chapters come, go and move", () => {
    const project = { ...book("Chapter One", "Chapter Two", "Chapter Three"), autoNumber: true };
    const [first, second] = manuscriptOrder(project);
    expect(titles(keepNumbered(project, removeChapter(project, first)))).toEqual(["Chapter One", "Chapter Two"]);
    expect(titles(keepNumbered(project, moveChapter(project, second, -1)))).toEqual(["Chapter One", "Chapter Two", "Chapter Three"]);
    expect(nextChapterTitle(project)).toBe("Chapter Four");
  });

  it("does not touch a book the writer numbered another way until they ask", () => {
    const project = book("Chapter 1", "Chapter 2", "Chapter 1");
    expect(autoNumbers({ ...project, autoNumber: undefined })).toBe(false);
    expect(autoNumbers({ ...book("Chapter 1", "Chapter 2"), autoNumber: undefined })).toBe(true);
    const moved = moveChapter({ ...project, autoNumber: undefined }, manuscriptOrder(project)[0], 1);
    expect(titles(keepNumbered({ ...project, autoNumber: undefined }, moved))).toEqual(["Chapter 2", "Chapter 1", "Chapter 1"]);
  });

  it("turns a prologue into chapter 1 and shifts the numbered titles after it", () => {
    const project = book("Prologue: The River", "Chapter One", "Chapter Two: The Storm", "Epilogue");
    const id = prologueId(project)!;
    expect(titles(prologueToChapter(project, id))).toEqual(["Chapter One: The River", "Chapter Two", "Chapter Three: The Storm", "Epilogue"]);
  });

  it("turns chapter 1 into a prologue and shifts the numbered titles after it", () => {
    const project = book("Chapter 1: The River", "Chapter 2", "Chapter 3", "Epilogue");
    const id = firstCountedId(project)!;
    expect(titles(chapterToPrologue(project, id))).toEqual(["Prologue: The River", "Chapter 1", "Chapter 2", "Epilogue"]);
    expect(chapterToPrologue(project, manuscriptOrder(project)[1])).toBe(project);
  });
});
