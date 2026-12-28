import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { backUp, keptBackups, listBackups, type Backup } from "../../server/backups";
import { answerLibrary, backUpSession } from "../../server/library";

let root = "";
const before = process.env.NOVEL_SURGEON_LIBRARY;
const call = async (method: string, path: string, body?: object) => {
  const reply = await answerLibrary({ method, url: `/api/library${path}`, body: async () => (body ? JSON.stringify(body) : "") });
  return { status: reply.status, body: JSON.parse(String(reply.body)) };
};
const write = (words: string) => call("PUT", "/Ferry/text", { path: "chapters/01.md", contents: words });
const words = (book = "Ferry") => readFileSync(join(root, book, "chapters", "01.md"), "utf8");
const backups = async (book = "Ferry") => (await call("GET", `/${book}/backups`)).body.backups as Backup[];

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "backups-"));
  process.env.NOVEL_SURGEON_LIBRARY = root;
  await call("POST", "", { title: "Ferry" });
  writeFileSync(join(root, "Ferry", "project.json"), JSON.stringify({ title: "Ferry" }));
  await write("First words");
});
afterEach(() => {
  backUpSession();
  rmSync(root, { recursive: true, force: true });
  if (before === undefined) delete process.env.NOVEL_SURGEON_LIBRARY;
  else process.env.NOVEL_SURGEON_LIBRARY = before;
});

describe("automatic backups", () => {
  it("copies the whole book, but not twice when nothing changed, and only one daily a day", async () => {
    expect((await call("POST", "/Ferry/backups", { action: "make", reason: "close" })).body.backup).toMatchObject({ title: "Ferry", words: 2, reason: "close" });
    expect((await call("POST", "/Ferry/backups", { action: "make", reason: "close" })).body.backup).toBeNull();
    await write("Second words here");
    expect((await call("POST", "/Ferry/backups", { action: "make", reason: "daily" })).body.backup).toBeNull();
    expect((await call("POST", "/Ferry/backups", { action: "make", reason: "close" })).body.backup).not.toBeNull();
    const [newest, oldest] = await backups();
    expect(readFileSync(join(root, "Backups", "Ferry", oldest.stamp, "book", "chapters", "01.md"), "utf8")).toBe("First words");
    expect(newest.words).toBe(3);
    // The backups are not books on the shelf.
    expect((await call("GET", "")).body.projects.map((book: { id: string }) => book.id)).toEqual(["Ferry"]);
  });

  it("shares research that has not changed between copies, and gives it back whole", async () => {
    const file = "research/0123456789abcdef01234567.pdf";
    await call("PUT", "/Ferry/bytes", { path: file, contents: btoa("chart") });
    await call("POST", "/Ferry/backups", { action: "make" });
    await write("Later words");
    await call("POST", "/Ferry/backups", { action: "make" });
    const copies = (await backups()).map(({ stamp }) => join(root, "Backups", "Ferry", stamp, "book", file));
    expect(copies.map((copy) => readFileSync(copy, "utf8"))).toEqual(["chart", "chart"]);
    expect(statSync(copies[0]).ino).toBe(statSync(copies[1]).ino);
    expect(statSync(join(root, "Ferry", file)).ino).not.toBe(statSync(copies[0]).ino);
    rmSync(join(root, "Ferry", file));
    await call("POST", "/Ferry/backups", { action: "restore", stamp: (await backups())[0].stamp });
    expect(readFileSync(join(root, "Ferry", file), "utf8")).toBe("chart");
  });

  it("finds the books that have some words", async () => {
    await call("PUT", "/Ferry/text", { path: "chapters/02.md", contents: "The *lan*tern\nswung. Don’t." });
    const search = async (query: string, but = "") => (await call("GET", `/search?q=${encodeURIComponent(query)}&but=${but}`)).body.books.map((book: { id: string; chapters: object }) => [book.id, Object.keys(book.chapters)]);
    expect(await search("lantern swung")).toEqual([["Ferry", ["02.md"]]]);
    expect(await search("don't")).toEqual([["Ferry", ["02.md"]]]);
    expect(await search("lantern", "Ferry")).toEqual([]);
    expect(await search("nowhere")).toEqual([]);
  });

  it("restores a copy, keeping what was there as a backup of its own", async () => {
    await call("POST", "/Ferry/backups", { action: "make" });
    await write("A wrong turn");
    const [{ stamp }] = await backups();
    expect((await call("POST", "/Ferry/backups", { action: "restore", stamp })).status).toBe(200);
    expect(words()).toBe("First words");
    const [undo] = await backups();
    expect(undo.reason).toBe("restore");
    await call("POST", "/Ferry/backups", { action: "restore", stamp: undo.stamp });
    expect(words()).toBe("A wrong turn");
    expect(readdirSync(join(root, "Backups", "Ferry")).filter((name) => name.startsWith("."))).toEqual([]);
  });

  it("opens a copy beside the book, and turns away a stamp that is not one", async () => {
    await call("POST", "/Ferry/backups", { action: "make" });
    await write("Later");
    const [{ stamp }] = await backups();
    const made = (await call("POST", "/Ferry/backups", { action: "copy", stamp })).body;
    expect([words(), words(made.id)]).toEqual(["Later", "First words"]);
    expect(JSON.parse(readFileSync(join(root, made.id, "project.json"), "utf8")).title).toBe("Ferry (backup)");
    for (const bad of ["../../Ferry", "", ".."]) expect((await call("POST", "/Ferry/backups", { action: "restore", stamp: bad })).status).toBe(500);
    expect(words()).toBe("Later");
  });

  it("follow a deleted book into the bin and back, or away with it", async () => {
    await call("POST", "/Ferry/backups", { action: "make" });
    const deleted = (await call("DELETE", "/Ferry")).body.entry.id;
    expect(existsSync(join(root, "Backups", "Ferry"))).toBe(false);
    await call("POST", "/bin", { action: "restore", ids: [deleted] });
    expect(await backups()).toHaveLength(1);
    const again = (await call("DELETE", "/Ferry")).body.entry.id;
    await call("POST", "/bin", { action: "purge", ids: [again] });
    expect((await call("POST", "", { title: "Ferry" })).body.id).toBe("Ferry");
    expect(await backups()).toEqual([]);
  });

  it("never lends its folder's name, or old backups, to another book", async () => {
    expect((await call("POST", "", { title: "Backups" })).body.id).toBe("Backups-2");
    await call("POST", "/Ferry/backups", { action: "make" });
    // Someone took the book away in Explorer; its backups stayed.
    rmSync(join(root, "Ferry"), { recursive: true });
    expect((await call("POST", "", { title: "Ferry" })).body.id).toBe("Ferry-2");
  });

  it("leaves alone a book that was already called Backups", async () => {
    mkdirSync(join(root, "Backups"));
    writeFileSync(join(root, "Backups", "project.json"), JSON.stringify({ title: "Backups" }));
    await call("POST", "/Ferry/backups", { action: "make" });
    expect(existsSync(join(root, "Automatic Backups", "Ferry"))).toBe(true);
    expect((await call("GET", "/Backups/text?path=project.json")).body.text).toContain("Backups");
  });

  it("backs up what was worked on when the app closes, and nothing else", async () => {
    await call("POST", "", { title: "Idle" });
    writeFileSync(join(root, "Idle", "project.json"), "{}");
    backUpSession();
    expect(await backups()).toHaveLength(1);
    expect(listBackups(root, "Idle")).toEqual([]);
    backUpSession();
    expect(await backups()).toHaveLength(1);
  });

  it("thins out to the newest five, one a day for a week, and one a week after that", () => {
    const now = new Date(2026, 11, 24, 12).getTime();
    const day = 24 * 60 * 60 * 1000;
    const all = Array.from({ length: 200 }, (_, index) => ({ stamp: `b${index}`, at: now - index * (day / 2) }));
    const kept = keptBackups(all, now);
    for (const newest of ["b0", "b1", "b2", "b3", "b4"]) expect(kept.has(newest)).toBe(true);
    expect(kept.size).toBeGreaterThan(12);
    expect(kept.size).toBeLessThan(22);
    expect([...kept].every((stamp) => Number(stamp.slice(1)) <= 112)).toBe(true);
    // Working every day for two months never piles up more than that.
    for (let index = 60; index >= 0; index -= 1) {
      writeFileSync(join(root, "Ferry", "chapters", "01.md"), `Draft ${index}`);
      backUp(root, "Ferry", "close", { title: "Ferry", words: 2, chapters: 1 }, now - index * day);
    }
    const left = listBackups(root, "Ferry");
    expect(left.length).toBeLessThan(18);
    expect(left.at(-1)!.at).toBeLessThan(now - 40 * day);
  });
});
