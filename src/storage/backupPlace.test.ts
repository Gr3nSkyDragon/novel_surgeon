import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ListedBackup } from "../../server/backups";
import { answerLibrary, backUpSession } from "../../server/library";

let dir = "";
let root = "";
let drive = "";
const before = process.env.NOVEL_SURGEON_LIBRARY;
const call = async (method: string, path: string, body?: object) => {
  const reply = await answerLibrary({ method, url: `/api/library${path}`, body: async () => (body ? JSON.stringify(body) : "") });
  return { status: reply.status, body: JSON.parse(String(reply.body)) };
};
const at = (id: string) => `/${encodeURIComponent(id)}`;
const write = (id: string, words: string) => call("PUT", `${at(id)}/text`, { path: "chapters/01.md", contents: words });
const make = async (id: string, reason = "asked") => (await call("POST", `${at(id)}/backups`, { action: "make", reason })).body.backup;
const list = async (id: string) => (await call("GET", `${at(id)}/backups`)).body.backups as ListedBackup[];
const place = (folder: string | null) => call("PUT", "/backup-place", { folder });
const kept = (id: string) => join(drive, "Novel Surgeon Backups", id);
const book = (folder: string, title: string) => {
  mkdirSync(join(folder, "chapters"), { recursive: true });
  writeFileSync(join(folder, "project.json"), JSON.stringify({ title, chapters: [{ id: "a", title: "One", filename: "01.md" }] }));
  writeFileSync(join(folder, "chapters", "01.md"), "Outside words");
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "places-"));
  root = join(dir, "Books");
  drive = join(dir, "Drive");
  mkdirSync(drive);
  process.env.NOVEL_SURGEON_LIBRARY = root;
  book(join(root, "Ferry"), "Ferry");
});
afterEach(() => {
  backUpSession();
  rmSync(dir, { recursive: true, force: true });
  if (before === undefined) delete process.env.NOVEL_SURGEON_LIBRARY;
  else process.env.NOVEL_SURGEON_LIBRARY = before;
});

describe("a backup folder of the writer's own", () => {
  it("takes new copies, while the old ones can still be restored", async () => {
    await make("Ferry");
    expect((await place(drive)).body).toEqual({ folder: join(drive, "Novel Surgeon Backups"), found: true });
    // Nothing has changed, but the new place has no copy yet.
    expect(await make("Ferry", "daily")).not.toBeNull();
    expect(readdirSync(kept("Ferry"))).toHaveLength(1);
    await write("Ferry", "Changed");
    await make("Ferry");
    const copies = await list("Ferry");
    // The two of the same second share a stamp only if they are the same copy.
    expect(copies.filter((copy) => !copy.beside)).toHaveLength(2);
    expect((await call("POST", "/Ferry/backups", { action: "restore", stamp: copies[copies.length - 1].stamp })).status).toBe(200);
    expect(readFileSync(join(root, "Ferry", "chapters", "01.md"), "utf8")).toBe("Outside words");
    expect(readdirSync(kept("Ferry")).filter((name) => name.startsWith("."))).toEqual([]);
    expect((await call("GET", "")).body.projects).toHaveLength(1);
  });

  it("backs up beside the books while the drive is unplugged, and on closing", async () => {
    await place(drive);
    renameSync(drive, `${drive}-away`);
    expect((await call("GET", "/backup-place")).body.found).toBe(false);
    await write("Ferry", "On the train");
    backUpSession();
    expect(existsSync(drive)).toBe(false);
    expect(readdirSync(join(root, "Backups", "Ferry"))).toHaveLength(1);
    renameSync(`${drive}-away`, drive);
    expect(await make("Ferry")).not.toBeNull();
    expect(await list("Ferry")).toHaveLength((await list("Ferry")).some((copy) => copy.beside) ? 2 : 1);
  });

  it("turns away folders that can't do the job", async () => {
    for (const folder of [root, join(root, "Ferry"), join(dir, "nowhere"), "relative"]) expect((await place(folder)).status).toBe(500);
    book(join(dir, "Loose"), "Loose");
    mkdirSync(join(dir, "Loose", "deep"));
    expect((await place(join(dir, "Loose", "deep"))).body.error).toContain("inside a book");
    expect((await place(null)).body).toEqual({ folder: null, found: true });
  });

  it("follows a deleted book, back or away for good", async () => {
    await place(drive);
    await make("Ferry");
    const gone = (await call("DELETE", "/Ferry")).body.entry.id;
    expect(existsSync(kept("Ferry"))).toBe(false);
    await call("POST", "/bin", { action: "restore", ids: [gone] });
    expect(await list("Ferry")).toHaveLength(1);
    const again = (await call("DELETE", "/Ferry")).body.entry.id;
    await call("POST", "/bin", { action: "purge", ids: [again] });
    expect(readdirSync(join(drive, "Novel Surgeon Backups", "Deleted"))).toEqual([]);
  });
});

describe("a book in a folder outside the library", () => {
  it("is saved where it is, and backed up like any other", async () => {
    const folder = join(dir, "Elsewhere", "My Book");
    book(folder, "Mine");
    const opened = (await call("POST", "/outside", { folder })).body;
    expect(opened).toMatchObject({ title: "Mine", folder });
    expect((await call("POST", "/outside", { folder })).body.id).toBe(opened.id);
    await write(opened.id, "Newer");
    expect(readFileSync(join(folder, "chapters", "01.md"), "utf8")).toBe("Newer");
    // Closing the app, not the book.
    backUpSession();
    const [copy] = await list(opened.id);
    expect(copy).toMatchObject({ title: "Mine", reason: "close" });
    await write(opened.id, "Worse");
    await call("POST", `${at(opened.id)}/backups`, { action: "restore", stamp: copy.stamp });
    expect(readFileSync(join(folder, "chapters", "01.md"), "utf8")).toBe("Newer");
    expect(readdirSync(join(dir, "Elsewhere"))).toEqual(["My Book"]);
    // It is not on the shelf, and can't be thrown away from there.
    expect((await call("GET", "")).body.projects).toHaveLength(1);
    expect((await call("DELETE", at(opened.id))).status).toBe(405);
    expect(existsSync(folder)).toBe(true);
  });

  it("knows a book of the library when it sees one, and what is no book", async () => {
    expect((await call("POST", "/outside", { folder: join(root, "Ferry") })).body.id).toBe("Ferry");
    expect((await call("POST", "/outside", { folder: drive })).status).toBe(500);
  });

  it("sends its deleted chapters to the bin and takes them back", async () => {
    const folder = join(dir, "Mine");
    book(folder, "Mine");
    const { id } = (await call("POST", "/outside", { folder })).body;
    await call("POST", `${at(id)}/trash`, { path: "chapters/01.md", title: "One", chapterId: "a" });
    const [entry] = (await call("GET", "/bin")).body.entries;
    expect(entry).toMatchObject({ book: "Mine", title: "One" });
    expect((await call("POST", "/bin", { action: "restore", ids: [entry.id] })).body.restored[0].ok).toBe(true);
    expect(readdirSync(join(folder, "chapters", "cut"))).toHaveLength(1);
  });
});
