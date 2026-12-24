import { describe, expect, it } from "vitest";
import { unpackBook } from "../../../src/storage/bookFile";
import { readBook } from "./book";
import { contentsOf, copyName, folderName, isDue, isFolderOf, pagesOf, readCopy, readCopyName, writeCopy, worthKeeping, type Copy } from "./copies";
import { newDoc, type Doc, type NotesDoc, type ScratchDoc, type WriteDoc } from "./docs";
import { LOOSE, settled } from "./projects";

const book = { ...(newDoc("write") as WriteDoc), title: "The Weir" };
book.texts = { [book.at]: "The bell rang twice." };
const { docs: started } = settled({ mode: "write", project: book.id, opens: {}, docs: [book] });
const docs: Doc[] = [
  ...started.map((doc) => (doc.mode === "scratch" ? { ...doc, text: "Why twice?" } : doc)),
  { ...(newDoc("scratch") as ScratchDoc), text: "A book about eels" },
];
const at = new Date(2026, 11, 24, 14, 5, 33).getTime();
const copy: Copy = { project: book.id, title: "The Weir", at, docs: pagesOf(docs, book.id), snapshots: { "snapshots/a/b.md": null } };
const picture = { path: "assets/0a1b2c.jpg", bytes: new Uint8Array([1, 2, 3]) };
const asFile = (bytes: Uint8Array<ArrayBuffer>) => new Blob([bytes]);

describe("a phone backup", () => {
  it("gives every page back exactly, with its pictures and snapshots", async () => {
    const back = await readCopy(asFile(await writeCopy(copy, [picture])));
    expect(back).toEqual({ ...JSON.parse(JSON.stringify(copy)), pictures: [picture] });
  });

  it("is also a book the desktop can open, with the project's other pages in it", async () => {
    const { project, files } = await unpackBook(await writeCopy(copy, [picture]));
    expect(project).toMatchObject({ title: "The Weir", pad: "Why twice?" });
    expect(files.some((file) => new TextDecoder().decode(file.bytes).includes("The bell rang twice."))).toBe(true);
    expect(files.map((file) => file.path)).toContain(picture.path);
    expect((await readBook(asFile(await writeCopy(copy, [])))).texts[book.at]).toContain("The bell rang twice.");
  });

  it("keeps loose pages on their own", async () => {
    expect(worthKeeping(docs)).toEqual([book.id, LOOSE]);
    const loose: Copy = { project: LOOSE, title: "Loose pages", at, docs: pagesOf(docs, LOOSE), snapshots: {} };
    const back = await readCopy(asFile(await writeCopy(loose, [])));
    expect(back?.docs).toEqual(loose.docs);
    expect(copyName(loose)).toBe("2026-12-24 14-05-33 (1 page).novelsurgeon");
  });

  it("leaves other files alone, and refuses one whose pages belong to something else", async () => {
    expect(await readCopy(new Blob(["# Chapter"]))).toBeNull();
    await expect(writeCopy({ ...copy, docs: [...copy.docs, { ...(newDoc("notes") as NotesDoc) }] }, []).then((bytes) => readCopy(asFile(bytes)))).rejects.toThrow("can't be read");
  });

  it("has a name that says when it was made and how long the book is", () => {
    expect(copyName(copy)).toBe("2026-12-24 14-05-33 (4 words).novelsurgeon");
    expect(readCopyName(copyName(copy))).toEqual({ at, count: 4, of: "words" });
    expect(readCopyName("holiday.jpg")).toBeNull();
  });

  it("finds a project's folder again after it is renamed", () => {
    const folder = folderName("The Weir: a/b?", book.id);
    expect(folder).toMatch(/^The Weir ab \([^()]{8}\)$/);
    expect(isFolderOf(folder, book.id)).toBe(true);
    expect(isFolderOf(folder, LOOSE)).toBe(false);
    expect(isFolderOf(folderName("Loose pages", LOOSE), LOOSE)).toBe(true);
  });

  it("is only made for something new, and not too often", () => {
    const looked = { ...copy, docs: copy.docs.map((doc) => (doc.mode === "write" ? { ...doc, at: "elsewhere" } : doc)) };
    expect(contentsOf(looked)).toBe(contentsOf(copy));
    expect(contentsOf({ ...copy, docs: copy.docs.slice(1) })).not.toBe(contentsOf(copy));
    expect(isDue(undefined, at)).toBe(true);
    expect(isDue(at, at + 59 * 60_000)).toBe(false);
    expect(isDue(at, at + 60 * 60_000)).toBe(true);
    expect(isDue(new Date(2026, 11, 24, 23, 50).getTime(), new Date(2026, 11, 25, 0, 5).getTime())).toBe(true);
  });
});
