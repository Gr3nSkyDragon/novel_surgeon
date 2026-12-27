import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { answerPages } from "./pages.ts";

let root: string;
beforeEach(() => void (root = fs.mkdtempSync(path.join(os.tmpdir(), "pages-"))));
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const jpeg = (last: number) => Buffer.from([0xff, 0xd8, last]).toString("base64");
const ask = (method: string, id: string, body: unknown = {}) => answerPages(root, method, id, async () => body);
const list = async () => JSON.parse(String((await ask("GET", "")).body)).pages;

it("keeps pages with their words, and a photo sent again keeps the words", async () => {
  expect(await list()).toEqual([]);
  await ask("PUT", "page-2", { jpeg: jpeg(2), at: 20 });
  await ask("PUT", "page-1", { jpeg: jpeg(1), at: 10 });
  const words = { written: "a\nb", joined: "a b" };
  await ask("PUT", "page-1", { words });
  await ask("PUT", "page-1", { jpeg: jpeg(3), at: 99 });
  expect(await list()).toMatchObject([{ id: "page-1", at: 10, words }, { id: "page-2", at: 20 }]);
  expect([...((await ask("GET", "page-1")).body as Uint8Array)]).toEqual([0xff, 0xd8, 3]);
  await ask("DELETE", "page-1");
  expect(await list()).toHaveLength(1);
});

it("keeps a page where it was sorted, even when its photo is sent again", async () => {
  await ask("PUT", "one", { jpeg: jpeg(1), at: 10, stack: "The Harbor" });
  await ask("PUT", "two", { jpeg: jpeg(2), at: 20 });
  expect(await list()).toMatchObject([{ id: "one", stack: "The Harbor" }, { id: "two" }]);
  await ask("PUT", "one", { stack: "", order: 2 });
  await ask("PUT", "two", { stack: "Attic", order: 1 });
  await ask("PUT", "two", { jpeg: jpeg(3), at: 99, stack: "The Harbor" });
  await ask("PUT", "two", { words: { written: "a", joined: "a" } });
  const [two, one] = await list();
  expect([two.id, two.stack, two.order, two.words.written, one.id, one.stack]).toEqual(["two", "Attic", 1, "a", "one", undefined]);
});

it("refuses names that lead elsewhere and files that aren't photos", async () => {
  expect((await ask("PUT", "../up", { jpeg: jpeg(1) })).status).toBe(400);
  expect((await ask("PUT", "page", { jpeg: Buffer.from("hello").toString("base64") })).status).toBe(400);
  expect((await ask("PUT", "none", { words: { written: "", joined: "" } })).status).toBe(404);
});
