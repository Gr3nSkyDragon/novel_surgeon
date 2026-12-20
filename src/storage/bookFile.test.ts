import JSZip from "jszip";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { answerLibrary } from "../../server/library";
import { parseMoodLog, parseTemp } from "../model/mood";
import { createSample } from "../model/sample";
import { packBook, unpackBook, writeBook } from "./bookFile";
import { loadStudio, saveStudio } from "./projectIO";
import { memoryStore } from "./memory";

describe("project files", () => {
  const sample = async () => {
    const { project, texts } = createSample();
    const store = memoryStore();
    const book = { ...project, pad: "Loose words", autoNumber: true };
    await saveStudio(store, book, texts);
    await store.writeBytes("assets/cover.jpg", new Uint8Array([1, 2, 3, 250]));
    return { store, book: (await loadStudio(store)).project, texts };
  };

  it("bring a whole book back as it was, pictures and scratchpad included", async () => {
    const { store, book } = await sample();
    const before = await loadStudio(store);
    const { project, files } = await unpackBook(await packBook(store, book));
    expect(project.title).toBe(book.title);
    const copy = memoryStore();
    await writeBook(copy, files);
    const after = await loadStudio(copy);
    expect(after).toEqual(before);
    expect(after.project.pad).toBe("Loose words");
    expect(await copy.readBytes("assets/cover.jpg")).toEqual(new Uint8Array([1, 2, 3, 250]));
  });

  it("open a folder zipped by hand, and leave out anything that is not part of a book", async () => {
    const { store, book } = await sample();
    const inner = await JSZip.loadAsync(await packBook(store, book));
    const outer = new JSZip();
    for (const file of Object.values(inner.files)) if (!file.dir) outer.file(`My Book/${file.name}`, await file.async("uint8array"));
    outer.file("My Book/run.exe", "no");
    outer.file("My Book/assets/../../../evil.txt", "no");
    outer.file("My Book/chapters/deeper/one.md", "no");
    const { files } = await unpackBook(await outer.generateAsync({ type: "uint8array" }));
    expect(files.map((file) => file.path).sort()).toEqual(Object.values(inner.files).filter((file) => !file.dir).map((file) => file.name).sort());
  });

  it("say what is wrong with a file that is no use", async () => {
    await expect(unpackBook(new Uint8Array([1, 2, 3]))).rejects.toThrow("not a Novel Surgeon project");
    await expect(unpackBook(await new JSZip().file("a.txt", "hi").generateAsync({ type: "uint8array" }))).rejects.toThrow("not a Novel Surgeon project");
    const { store, book } = await sample();
    const zip = await JSZip.loadAsync(await packBook(store, book));
    zip.remove(`chapters/${book.chapters[0].filename}`);
    await expect(unpackBook(await zip.generateAsync({ type: "uint8array" }))).rejects.toThrow(`missing the chapter “${book.chapters[0].title}”`);
  });
});

describe("the mood log", () => {
  const root = mkdtempSync(join(tmpdir(), "novel-surgeon-mood-"));
  const before = process.env.NOVEL_SURGEON_LIBRARY;
  beforeAll(() => void (process.env.NOVEL_SURGEON_LIBRARY = root));
  afterAll(() => {
    if (before === undefined) delete process.env.NOVEL_SURGEON_LIBRARY;
    else process.env.NOVEL_SURGEON_LIBRARY = before;
    rmSync(root, { recursive: true, force: true });
  });
  const ask = async (method: string, body = "") => answerLibrary({ method, url: "/api/library/mood-log", body: async () => body });

  it("is kept beside the books", async () => {
    expect(JSON.parse((await ask("GET")).body as string)).toEqual({});
    const log = { "2026-12-20": { mood: 4, weather: "Snowy", temp: -3, unit: "C", note: "Good day", at: 5 } };
    expect((await ask("PUT", JSON.stringify(log))).status).toBe(200);
    expect(parseMoodLog(JSON.parse((await ask("GET")).body as string))).toEqual(log);
    expect(JSON.parse((await answerLibrary({ method: "GET", url: "/api/library", body: async () => "" })).body as string).projects).toEqual([]);
  });

  it("skips entries it cannot read", () => {
    expect(parseMoodLog({ someday: { mood: 3 }, "2026-12-19": { mood: 9 }, "2026-12-18": { mood: 2, temp: "warm", note: " " }, "2026-12-17": null })).toEqual({ "2026-12-18": { mood: 2, at: 0 } });
    expect(parseMoodLog("nonsense")).toEqual({});
    expect([" 21,5 ", "-4", "\u22124", "", "mild"].map(parseTemp)).toEqual([21.5, -4, -4, undefined, undefined]);
  });
});
