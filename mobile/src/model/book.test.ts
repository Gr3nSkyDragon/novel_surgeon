import { expect, test } from "vitest";
import { blocksFromMarkdown } from "../../../src/model/blocks";
import { previewSplit, splitBlocks } from "../../../src/model/importPlan";
import { memoryStore } from "../../../src/storage/memory";
import { packBook, unpackBook, writeBook } from "../../../src/storage/bookFile";
import { loadStudio, saveStudio } from "../../../src/storage/projectIO";
import { bringHome } from "../../../src/model/phone";
import { addAfter, splitAfter, bookFile, bookMarkdown, chapters, dropChapter, catchUp, newBook, readBook, setAside, shiftChapter, titleChapter } from "./book";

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

/** A book on the desktop, with a cover, and the file it exports. */
async function onDesk(change: (texts: Record<string, string>, ids: string[]) => void = () => {}) {
  const { project, texts: words } = desk;
  const texts = { ...words };
  change(texts, chapters(desk).map((chapter) => chapter.id));
  const store = memoryStore();
  await store.writeBytes("assets/cover.jpg", new Uint8Array([1, 2, 250]));
  await saveStudio(store, project, texts);
  return { project, texts, file: new Blob([new Uint8Array(await packBook(store, project))]) };
}
const desk = sample();
const opened = async (data: Uint8Array) => {
  const store = memoryStore();
  await writeBook(store, (await unpackBook(data)).files);
  return { store, ...(await loadStudio(store)) };
};

test("a desktop book goes out and comes home with only the phone's changes, cover and all", async () => {
  const { file, project, texts } = await onDesk();
  const phone = await readBook(file);
  const [one, two] = chapters(phone);
  phone.texts[two.id] = "Somebody answers.";
  const back = await opened(await bookFile(phone, "The Crossing", file));
  expect(await back.store.readBytes("assets/cover.jpg")).toEqual(new Uint8Array([1, 2, 250]));
  const home = bringHome({ project, texts: { ...texts, [one.id]: "Meanwhile." } }, back);
  expect(home.texts).toEqual({ [one.id]: "Meanwhile.", [two.id]: "Somebody answers." });
});

test("a book begun on the phone keeps taking phone work after it is opened as a new book", async () => {
  const phone = sample();
  const first = await opened(await bookFile(phone, "Mine"));
  const [one, two] = chapters(phone);
  phone.texts[two.id] = "More.";
  const home = bringHome({ ...first, texts: { ...first.texts, [one.id]: "Desk." } }, await opened(await bookFile(phone, "Mine")));
  expect(home.texts).toEqual({ [one.id]: "Desk.", [two.id]: "More." });
  expect(home.report.both).toEqual([]);
});

test("opening a newer desktop copy keeps the phone's work, both versions if need be", async () => {
  const phone = await readBook((await onDesk()).file);
  const [one, two] = chapters(phone);
  phone.texts[one.id] = "Phone one.";
  phone.texts[two.id] = "Phone two.";
  const { book, report } = catchUp(phone, await readBook((await onDesk((texts, ids) => (texts[ids[1]] = "Desk two."))).file));
  expect(book.texts).toMatchObject({ [one.id]: "Phone one.", [two.id]: "Desk two." });
  expect(setAside(book).map((chapter) => book.texts[chapter.id])).toEqual(["Phone two."]);
  expect(report.both).toHaveLength(1);
  // And the first chapter still counts as the phone's when it goes home.
  const home = bringHome(await onDesk((texts, ids) => (texts[ids[1]] = "Desk two.")), await opened(await bookFile(book, "X")));
  expect(home.texts[one.id]).toBe("Phone one.");
  expect(home.report).toMatchObject({ updated: ["Chapter One"], both: [] });
});

test("a newer desktop copy that already has the phone's work is not a conflict", async () => {
  const phone = await readBook((await onDesk()).file);
  const [one] = chapters(phone);
  phone.texts[one.id] = "Phone one.";
  const home = bringHome(await onDesk(), await opened(await bookFile(phone, "X")));
  const store = memoryStore();
  const texts = { ...home.texts, [one.id]: "Phone one, polished." };
  await saveStudio(store, home.project, texts);
  const { book, report } = catchUp(phone, await readBook(new Blob([new Uint8Array(await packBook(store, home.project))])));
  expect(book.texts[one.id]).toBe("Phone one, polished.");
  expect(report.both).toEqual([]);
});

test("splits the open chapter in two, keeping every word, its place and the numbering", () => {
  const one = addAfter({ ...newBook() });
  const [first, second] = chapters(one);
  const book = { ...one, at: first.id, texts: { ...one.texts, [first.id]: "One.\n\nTwo." } };
  const split = splitAfter(book, "One.", "Two.");
  const list = chapters(split);
  expect(list.map((chapter) => split.texts[chapter.id])).toEqual(["One.", "Two.", ""]);
  expect(list[1].id).toBe(split.at);
  expect(list[2].id).toBe(second.id);
  expect(new Set(list.map((chapter) => chapter.title)).size).toBe(3);
});
