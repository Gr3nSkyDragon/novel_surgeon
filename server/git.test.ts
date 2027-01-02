import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { commitMessage } from "./git.ts";
import { answerLibrary, backUpSession } from "./library.ts";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "git-books-"));
beforeAll(() => {
  vi.stubEnv("NOVEL_SURGEON_LIBRARY", root);
  // As on a computer where Git has never been set up.
  vi.stubEnv("GIT_CONFIG_GLOBAL", path.join(root, "none"));
  vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
});
afterAll(() => {
  vi.unstubAllEnvs();
  fs.rmSync(root, { recursive: true, force: true });
});

const ask = async (method: string, url: string, body?: object) => {
  const reply = await answerLibrary({ method, url: `/api/library${url}`, body: async () => JSON.stringify(body ?? {}) });
  const answer = JSON.parse(String(reply.body));
  if (reply.status !== 200) throw new Error(answer.error);
  return answer;
};
const git = (folder: string, ...args: string[]) => execFileSync("git", args, { cwd: folder, encoding: "utf8" }).trim();
const book = async (title: string) => {
  const made = (await ask("POST", "", { title })) as { id: string; folder: string };
  const put = (file: string, contents: string) => ask("PUT", `/${encodeURIComponent(made.id)}/text`, { path: file, contents });
  await put("project.json", JSON.stringify({ title, chapters: [{ id: "c", filename: "001-a.md", title: "The River" }] }));
  await put("chapters/001-a.md", "One.");
  return { ...made, put, git: (...args: string[]) => git(made.folder, ...args) };
};

it("keeps a book in a repository of its own, and commits what is waiting when the app closes", async () => {
  const { id, folder, put, git } = await book("River");
  expect(await ask("GET", `/git?id=${id}`)).toEqual({ mode: "off", last: null, trouble: "" });
  const { mode, last, trouble } = await ask("POST", "/git", { id, mode: "saves" });
  expect([mode, last.message, trouble]).toEqual(["saves", "Edit The River", ""]);
  // Its own folder is the repository, though the test may itself run inside one.
  expect(fs.existsSync(path.join(folder, ".git"))).toBe(true);
  await put("chapters/001-a.md", "Two.");
  expect(git("log", "--format=%s")).toBe("Edit The River");
  backUpSession();
  expect(git("log", "--format=%s|%an|%ae")).toBe("Edit The River|Novel Surgeon|novel-surgeon@localhost\nEdit The River|Novel Surgeon|novel-surgeon@localhost");
  expect(git("status", "--porcelain")).toBe("");
});

it("commits only with snapshots when asked, under the snapshot's name, and never runs a hook", async () => {
  const { id, folder, put, git } = await book("Lamp");
  await ask("POST", "/git", { id, mode: "snapshots" });
  fs.writeFileSync(path.join(folder, ".git", "hooks", "pre-commit"), `#!/bin/sh\ntouch "${path.join(root, "ran")}"\nexit 1\n`, { mode: 0o755 });
  await put("chapters/001-a.md", "Two.");
  backUpSession();
  expect(git("rev-list", "--count", "HEAD")).toBe("1");
  await put("snapshots/c/snap.md", '<!-- snapshot: {"name":"Before the \\"big\\" cut","at":1} -->\n\nTwo.\n');
  await vi.waitFor(() => expect(git("log", "-1", "--format=%s")).toBe('Snapshot: Before the "big" cut'), { timeout: 8000, interval: 200 });
  expect(fs.existsSync(path.join(root, "ran"))).toBe(false);
  await ask("POST", "/git", { id, mode: "off" });
  await put("snapshots/c/snap2.md", '<!-- snapshot: {"name":"Later","at":2} -->\n\nTwo.\n');
  backUpSession();
  expect(git("rev-list", "--count", "HEAD")).toBe("2");
}, 15_000);

it("leaves the rest of a larger repository alone", async () => {
  const { id, folder, put } = await book("Inside");
  const outer = path.join(root, "elsewhere");
  fs.mkdirSync(outer);
  git(outer, "init", "-q");
  const moved = path.join(outer, "book");
  fs.cpSync(folder, moved, { recursive: true });
  const opened = (await ask("POST", "/outside", { folder: moved })) as { id: string };
  fs.writeFileSync(path.join(outer, "mine.txt"), "x");
  git(outer, "add", "mine.txt");
  await ask("POST", "/git", { id: opened.id, mode: "saves" });
  expect(git(outer, "show", "--name-only", "--format=", "HEAD").split("\n").every((file) => file.startsWith("book/"))).toBe(true);
  expect(git(outer, "status", "--porcelain")).toBe("A  mine.txt");
  void id;
  void put;
});

it("keeps the history when a backup is put back, and out of the backups", async () => {
  const { id, folder, put, git } = await book("Road");
  const { backup } = await ask("POST", `/${id}/backups`, { action: "make" });
  await ask("POST", "/git", { id, mode: "saves" });
  await put("chapters/001-a.md", "Changed.");
  const again = await ask("POST", `/${id}/backups`, { action: "make" });
  expect(fs.existsSync(path.join(root, "Backups", id, again.backup.stamp, "book", ".git"))).toBe(false);
  await ask("POST", `/${id}/backups`, { action: "restore", stamp: backup.stamp });
  expect(fs.readFileSync(path.join(folder, "chapters/001-a.md"), "utf8")).toBe("One.");
  expect(git("log", "--format=%s")).toBe("Edit The River");
});

it("names a commit by the chapters in it", () => {
  const titles = new Map([["1.md", "One"], ["2.md", "Two"], ["3.md", "Three"]]);
  const of = (...files: string[]) => commitMessage(files, titles);
  expect([of("project.json"), of("project.json", "chapters/1.md"), of("chapters/1.md", "chapters/2.md"), of("chapters/1.md", "chapters/2.md", "chapters/3.md"), of("chapters/1.md", "chapters/2.md", "chapters/3.md", "chapters/4.md")]).toEqual(["Update the book’s details", "Edit One", "Edit One and Two", "Edit One, Two, and Three", "Edit 4 chapters"]);
});
