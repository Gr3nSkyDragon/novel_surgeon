import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { answerLibrary, backUpSession } from "../../server/library";

let dir = "";
let root = "";
let drive = "";
const before = process.env.NOVEL_SURGEON_LIBRARY;
const call = async (method: string, url: string, body?: object) => {
  const reply = await answerLibrary({ method, url, body: async () => (body ? JSON.stringify(body) : "") });
  return { status: reply.status, body: JSON.parse(String(reply.body)) };
};
const covers = "/api/library-covers";
const at = (name: string) => `${covers}/${encodeURIComponent(name)}`;
const add = async (name: string, contents: string) => (await call("POST", covers, { name, contents: Buffer.from(contents).toString("base64") })).body;
const list = async () => (await call("GET", covers)).body.covers.map(({ name, book }: { name: string; book?: string }) => (book ? `${name} on ${book}` : name));
const folder = () => join(root, "Spare Covers");
const copies = () => join(drive, "Novel Surgeon Backups", "Spare Covers");

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "covers-"));
  root = join(dir, "Books");
  drive = join(dir, "Drive");
  mkdirSync(drive);
  process.env.NOVEL_SURGEON_LIBRARY = root;
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  if (before === undefined) delete process.env.NOVEL_SURGEON_LIBRARY;
  else process.env.NOVEL_SURGEON_LIBRARY = before;
});

it("keeps each file as it came, once, and those put in the folder by hand", async () => {
  expect(await add("Harbor.final.PNG", "one")).toEqual({ name: "Harbor.final.PNG" });
  expect(await add("Copy of harbor.png", "one")).toEqual({ name: "Harbor.final.PNG", known: true });
  expect(await add("Harbor.final.PNG", "two")).toEqual({ name: "Harbor.final (2).PNG" });
  expect((await call("POST", covers, { name: "notes.txt", contents: "b25l" })).status).toBe(400);
  writeFileSync(join(folder(), "By hand.jpg"), "three");
  writeFileSync(join(folder(), "Thumbs.db"), "x");
  expect(await list()).toEqual(["By hand.jpg", "Harbor.final (2).PNG", "Harbor.final.PNG"]);
  expect(readFileSync(join(folder(), "Harbor.final.PNG"), "utf8")).toBe("one");
  // It isn't a book.
  expect((await call("GET", "/api/library")).body.projects).toEqual([]);
});

it("reaches nothing outside its folder", async () => {
  writeFileSync(join(dir, "secret.png"), "x");
  for (const name of ["../../secret.png", "..\\secret.png", ".hidden.png"]) expect((await call("DELETE", at(name))).status).toBe(404);
  await add("a.png", "one");
  expect((await call("PUT", at("a.png"), { title: "../../Out: there?" })).body).toEqual({ name: "Out there.png" });
  expect(await list()).toEqual(["Out there.png"]);
});

it("knows which book wears a cover, also under a new name", async () => {
  await add("Ferry.png", "one");
  const { id } = (await call("POST", "/api/library", { title: "Night Boat" })).body;
  mkdirSync(join(root, id, "assets"));
  writeFileSync(join(root, id, "project.json"), JSON.stringify({ title: "Night Boat", chapters: [] }));
  writeFileSync(join(root, id, "assets", "cover.jpg"), "one");
  writeFileSync(join(root, id, "assets", "cover.json"), JSON.stringify({ source: "assets/cover-original.png", spare: "Ferry.png" }));
  expect(await list()).toEqual(["Ferry.png on Night Boat"]);
  await call("PUT", at("Ferry.png"), { title: "ferry" });
  expect(await list()).toEqual(["ferry.png on Night Boat"]);
  await call("DELETE", `/api/library/${encodeURIComponent(id)}`);
  expect(await list()).toEqual(["ferry.png"]);
});

it("deletes to the bin, and comes back beside a cover that took the name", async () => {
  await add("Ferry.png", "one");
  const { entry } = (await call("DELETE", at("Ferry.png"))).body;
  expect(await list()).toEqual([]);
  await add("Ferry.png", "two");
  expect((await call("GET", "/api/library/bin")).body.entries).toMatchObject([{ kind: "cover", title: "Ferry" }]);
  await call("POST", "/api/library/bin", { action: "restore", ids: [entry.id] });
  expect(await list()).toEqual(["Ferry (2).png", "Ferry.png"]);
  expect(readFileSync(join(folder(), "Ferry (2).png"), "utf8")).toBe("one");
});

it("copies the covers to the writer's backup folder", async () => {
  await add("Old.png", "old");
  await call("PUT", "/api/library/backup-place", { folder: drive });
  await add("New.png", "new");
  expect(readdirSync(copies())).toEqual(["New.png"]);
  backUpSession();
  expect(readdirSync(copies()).sort()).toEqual(["New.png", "Old.png"]);
  await call("PUT", at("New.png"), { title: "Newer" });
  expect(readdirSync(copies()).sort()).toEqual(["Newer.png", "Old.png"]);
  const { entry } = (await call("DELETE", at("Old.png"))).body;
  expect(readdirSync(copies())).toEqual(["Newer.png"]);
  // The copy waits as well, until the bin is emptied.
  const away = join(drive, "Novel Surgeon Backups", "Deleted", entry.id);
  expect(existsSync(join(away, "Old.png"))).toBe(true);
  await call("POST", "/api/library/bin", { action: "purge", ids: [entry.id] });
  expect(existsSync(away)).toBe(false);
});

it("leaves a book whose name begins with pages alone", async () => {
  const { id } = (await call("POST", "/api/library", { title: "pages of summer" })).body;
  expect((await call("GET", `/api/library/${encodeURIComponent(id)}/text?path=project.json`)).body).toEqual({ text: null });
});

it("keeps the order, groups and stacks, through renames, the bin and the backup folder", async () => {
  await call("PUT", "/api/library/backup-place", { folder: drive });
  for (const [name, contents] of [["a.png", "1"], ["b.png", "2"], ["c.png", "3"]]) await add(name, contents);
  const arrangement = { loose: [["c.png"]], groups: [{ id: "g", name: "Trilogy", stacks: [["b.png", "a.png"]] }] };
  expect((await call("PUT", covers, { arrangement })).status).toBe(200);
  const arranged = async () => (await call("GET", covers)).body.arrangement;
  expect(await arranged()).toEqual(arrangement);
  await call("PUT", at("a.png"), { title: "Alt" });
  expect((await arranged()).groups[0].stacks).toEqual([["b.png", "Alt.png"]]);
  const { entry } = (await call("DELETE", at("b.png"))).body;
  expect((await arranged()).groups[0].stacks).toEqual([["Alt.png"]]);
  await call("POST", "/api/library/bin", { action: "restore", ids: [entry.id] });
  expect((await arranged()).groups[0].stacks).toEqual([["b.png", "Alt.png"]]);
  expect(readFileSync(join(copies(), "arrangement.json"), "utf8")).toBe(readFileSync(join(folder(), "arrangement.json"), "utf8"));
  await add("new.png", "4");
  expect((await arranged()).loose).toEqual([["c.png"], ["new.png"]]);
  writeFileSync(join(folder(), "arrangement.json"), "{broken");
  expect((await arranged()).loose.flat()).toEqual(["Alt.png", "b.png", "c.png", "new.png"]);
});
