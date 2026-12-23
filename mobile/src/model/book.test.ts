import { expect, test } from "vitest";
import { blocksFromMarkdown } from "../../../src/model/blocks";
import { previewSplit, splitBlocks } from "../../../src/model/importPlan";
import { memoryStore } from "../../../src/storage/memory";
import { unpackBook, writeBook } from "../../../src/storage/bookFile";
import { loadStudio } from "../../../src/storage/projectIO";
import { addAfter, bookFile, bookMarkdown, chapters, dropChapter, newBook, shiftChapter, titleChapter } from "./book";

const titles = (book: ReturnType<typeof newBook>) => chapters(book).map((chapter) => chapter.title);

function sample() {
  let book = newBook();
  book.texts[book.at] = "The bell *rings*.\n\n---\n\nMara **runs**.";
  book = addAfter(book);
  book.texts[book.at] = "Nobody answers.";
  return book;
}

test("new chapters go after the open one and numbers stay in order", () => {
  let book = sample();
  expect(titles(book)).toEqual(["Chapter One", "Chapter Two"]);
  book = addAfter({ ...book, at: chapters(book)[0].id });
  expect(titles(book)).toEqual(["Chapter One", "Chapter Two", "Chapter Three"]);
  expect(book.at).toBe(chapters(book)[1].id);
  expect(book.texts[chapters(book)[2].id]).toBe("Nobody answers.");
});

test("a chapter's own title is kept when it moves", () => {
  let book = sample();
  book = titleChapter(book, book.at, "Chapter Two: The Ferry");
  book = shiftChapter(book, book.at, -1);
  expect(titles(book)).toEqual(["Chapter One: The Ferry", "Chapter Two"]);
});

test("deleting opens a neighbor, and the last chapter stays", () => {
  let book = sample();
  const [first] = chapters(book);
  book = dropChapter(book, book.at);
  expect(book.at).toBe(first.id);
  expect(Object.keys(book.texts)).toEqual([first.id]);
  expect(dropChapter(book, first.id)).toBe(book);
});

test("the desktop opens the book file with every word in place", async () => {
  const book = sample();
  const { files } = await unpackBook(await bookFile(book, "The Crossing"));
  const store = memoryStore();
  await writeBook(store, files);
  const opened = await loadStudio(store);
  expect(opened.project.title).toBe("The Crossing");
  expect(opened.project.chapters.map((chapter) => chapter.title)).toEqual(["Chapter One", "Chapter Two"]);
  expect(opened.texts).toEqual(book.texts);
});

test("the desktop's Import Files splits the Markdown back into the same chapters", () => {
  const book = sample();
  const read = (markdown: string) => {
    const blocks = blocksFromMarkdown(markdown);
    return splitBlocks(blocks, previewSplit(blocks).choices[0].level).map(({ title, markdown: text }) => [title, text]);
  };
  const [one, two] = chapters(book);
  expect(previewSplit(blocksFromMarkdown(bookMarkdown(book, "The Crossing"))).auto).toBe(true);
  expect(read(bookMarkdown(book, "The Crossing"))).toEqual([[one.title, book.texts[one.id]], [two.title, book.texts[two.id]]]);
  expect(read(bookMarkdown(book, "The Crossing", one.id))).toEqual([[one.title, book.texts[one.id]]]);
});

test("a title can be cleared, and the book still opens on the desktop", async () => {
  let book = sample();
  book = titleChapter(book, book.at, "The ");
  expect(titles(book)[1]).toBe("The ");
  book = titleChapter(book, book.at, "");
  const { project } = await unpackBook(await bookFile(book, "The Crossing"));
  expect(project.chapters).toHaveLength(2);
});
