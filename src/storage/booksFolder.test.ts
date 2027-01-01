import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { linuxDocuments, moveBooks } from "../../server/booksFolder";
import { answerLibrary } from "../../server/library";

let dir = "";
let root = "";
let drive = "";
const before = { ...process.env };
const call = async (method: string, path: string, body?: object) => {
  const reply = await answerLibrary({ method, url: `/api/library${path}`, body: async () => (body ? JSON.stringify(body) : "") });
  return { status: reply.status, body: JSON.parse(String(reply.body)) };
};
const ask = (action: string, folder: string | null) => call("POST", "/books-folder", { action, folder });
const book = (folder: string, words = "Words") => {
  mkdirSync(join(folder, "chapters"), { recursive: true });
  writeFileSync(join(folder, "project.json"), JSON.stringify({ title: "Ferry", chapters: [{ id: "a", title: "One", filename: "01.md" }] }));
  writeFileSync(join(folder, "chapters", "01.md"), words);
};
const words = (at: string) => readFileSync(join(at, "Ferry", "chapters", "01.md"), "utf8");
/** What a rename between drives does. */
const otherDrive = () => {
  throw Object.assign(new Error("cross-device"), { code: "EXDEV" });
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "books-"));
  root = join(dir, "Documents", "Novel Surgeon");
  drive = join(dir, "Drive");
  mkdirSync(drive);
  process.env.NOVEL_SURGEON_LIBRARY = root;
  process.env.NOVEL_SURGEON_PLACE = join(dir, "settings", "books-folder.json");
  book(join(root, "Ferry"));
});
afterEach(() => {
  process.env = { ...before };
  rmSync(dir, { recursive: true, force: true });
});

it("moves the books, and back", async () => {
  const home = join(drive, "Novel Surgeon");
  expect((await ask("plan", drive)).body).toEqual({ folder: home, there: 0, library: false, here: 1 });
  expect((await ask("move", drive)).body).toEqual({ folder: home, found: true, usual: false });
  expect(existsSync(root)).toBe(false);
  expect((await call("GET", "")).body).toMatchObject({ root: home, projects: [{ id: "Ferry" }] });
  expect((await ask("move", null)).body).toEqual({ folder: root, found: true, usual: true });
  expect(words(root)).toBe("Words");
  expect(readdirSync(drive)).toEqual([]);
});

it("copies to another drive, checks it, and only then clears the old folder", async () => {
  utimesSync(join(root, "Ferry", "project.json"), 1000, 1000);
  expect(await moveBooks(drive, otherDrive)).toMatchObject({ found: true });
  expect(words(join(drive, "Novel Surgeon"))).toBe("Words");
  expect(statSync(join(drive, "Novel Surgeon", "Ferry", "project.json")).mtimeMs).toBe(1_000_000);
  expect(existsSync(root)).toBe(false);
  expect(readdirSync(drive)).toEqual(["Novel Surgeon"]);
});

it("leaves everything as it was when the choice can’t be remembered", async () => {
  writeFileSync(join(dir, "settings"), "in the way");
  for (const rename of [renameSync, otherDrive]) await expect(moveBooks(drive, rename)).rejects.toThrow();
  expect(words(root)).toBe("Words");
  expect(readdirSync(drive)).toEqual([]);
});

it("makes a save wait for the move, so it lands in the new folder", async () => {
  const [moved, saved] = await Promise.all([ask("move", drive), call("PUT", "/Ferry/text", { path: "chapters/01.md", contents: "Typed since" })]);
  expect([moved.status, saved.status]).toEqual([200, 200]);
  expect(words(join(drive, "Novel Surgeon"))).toBe("Typed since");
  expect(existsSync(root)).toBe(false);
});

it("opens books that are already there and leaves the others alone", async () => {
  book(join(drive, "Ferry"), "Another");
  expect((await ask("plan", drive)).body).toEqual({ folder: drive, there: 1, library: true, here: 1 });
  expect((await ask("move", drive)).body.error).toContain("already books");
  await ask("use", drive);
  expect((await call("GET", "")).body.root).toBe(drive);
  expect([words(root), words(drive)]).toEqual(["Words", "Another"]);
});

it("says so when the drive is unplugged, instead of starting an empty library", async () => {
  await ask("move", drive);
  renameSync(drive, `${drive}-away`);
  expect((await call("GET", "/books-folder")).body).toMatchObject({ found: false });
  const listed = await call("GET", "");
  expect(listed.status).toBe(500);
  expect(listed.body.error).toContain("Can’t reach your books");
  expect(existsSync(drive)).toBe(false);
  renameSync(`${drive}-away`, drive);
  expect((await call("GET", "")).body.projects).toHaveLength(1);
});

it("turns away folders that can’t hold the books", async () => {
  mkdirSync(join(drive, "Novel Surgeon"));
  writeFileSync(join(drive, "Novel Surgeon", "taxes.txt"), "");
  await call("PUT", "/backup-place", { folder: drive });
  for (const [folder, says] of [[join(dir, "Documents"), "already there"], [join(root, "Ferry"), "inside your books"], [drive, "other files"], [join(drive, "Novel Surgeon Backups"), "backups are kept"], [join(dir, "nowhere"), "can’t be found"]]) {
    expect((await ask("plan", folder)).body.error).toContain(says);
    expect((await ask("move", folder)).status).toBe(500);
  }
  expect(words(root)).toBe("Words");
});

describe("the Documents folder on Linux", () => {
  const noted = (text: string) => {
    const config = mkdtempSync(join(tmpdir(), "config-"));
    writeFileSync(join(config, "user-dirs.dirs"), text);
    return linuxDocuments("/home/ana", config);
  };
  it("is the one the system names, in any language", () => {
    expect(noted('# comment\nXDG_DESKTOP_DIR="$HOME/Schreibtisch"\nXDG_DOCUMENTS_DIR="$HOME/Dokumente"\n')).toBe("/home/ana/Dokumente");
    expect(noted('XDG_DOCUMENTS_DIR="/data/Mes documents"')).toBe("/data/Mes documents");
  });
  it("is left to the usual name when there is none", () => {
    expect(noted('XDG_DOCUMENTS_DIR="$HOME/"')).toBeNull();
    expect(noted("")).toBeNull();
    expect(linuxDocuments("/home/ana", "/nowhere")).toBeNull();
  });
});
