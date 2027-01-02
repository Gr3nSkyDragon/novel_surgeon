import { execFile, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Commits a book's folder to Git by itself, after saves or with snapshots.
 * Which books is kept beside them, in git.json, never in a book: a book from
 * someone else can't turn it on. Nothing is ever pushed.
 */
export type GitMode = "off" | "snapshots" | "saves";
export type GitStatus = { mode: GitMode; /** The newest commit of this book. */ last: { at: number; message: string } | null; trouble: string };

const FILE = "git.json";
/** How long the writing rests before a save is committed, and the longest one waits. */
const REST = 30_000;
const LONGEST = 5 * 60_000;
/** Saving a snapshot of every chapter writes many files, and they are one commit. */
const SOON = 1500;

const modes = (root: string): Record<string, GitMode> => {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, FILE), "utf8")) as Record<string, GitMode>;
  } catch {
    return {};
  }
};
const modeOf = (root: string, id: string): GitMode => {
  const mode = Object.hasOwn(modes(root), id) ? modes(root)[id] : "off";
  return mode === "snapshots" || mode === "saves" ? mode : "off";
};

/** Hooks and the like belong to a person at a terminal: none may run, or ask for anything, from here. */
const QUIET = ["-c", `core.hooksPath=${process.platform === "win32" ? "NUL" : "/dev/null"}`, "-c", "core.fsmonitor=false", "-c", "commit.gpgSign=false", "-c", "core.quotePath=false", "-c", "core.safecrlf=false"];
const environment = () => {
  const { GIT_DIR: _dir, GIT_WORK_TREE: _tree, GIT_INDEX_FILE: _index, ...rest } = process.env;
  return { ...rest, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" };
};
type Run = { ok: boolean; out: string; missing?: boolean };
const options = (folder: string) => ({ cwd: folder, env: environment(), encoding: "utf8" as const, maxBuffer: 64 * 1024 * 1024, windowsHide: true, timeout: 120_000 });
const git = (folder: string, args: string[]): Promise<Run> =>
  new Promise((resolve) => execFile("git", [...QUIET, ...args], options(folder), (reason, out, said) => resolve({ ok: !reason, out: reason ? said || reason.message : out, missing: (reason as NodeJS.ErrnoException | null)?.code === "ENOENT" })));
const gitNow = (folder: string, args: string[]): Run => {
  const { status, stdout, stderr, error } = spawnSync("git", [...QUIET, ...args], options(folder));
  return { ok: status === 0, out: status === 0 ? stdout : stderr || error?.message || "" };
};

/** What a commit of these files is called: the chapters in it, by their titles. */
export function commitMessage(files: string[], titles: Map<string, string>): string {
  const chapters = [...new Set(files.filter((file) => /^chapters\/[^/]+\.md$/.test(file)).map((file) => titles.get(file.slice("chapters/".length)) || path.basename(file, ".md")))];
  if (!chapters.length) return "Update the book’s details";
  if (chapters.length > 3) return `Edit ${chapters.length} chapters`;
  return `Edit ${chapters.length === 1 ? chapters[0] : chapters.length === 2 ? chapters.join(" and ") : `${chapters[0]}, ${chapters[1]}, and ${chapters[2]}`}`;
}

function titlesIn(folder: string): Map<string, string> {
  try {
    const { chapters } = JSON.parse(fs.readFileSync(path.join(folder, "project.json"), "utf8")) as { chapters?: { filename?: string; title?: string }[] };
    return new Map((chapters ?? []).flatMap(({ filename, title }) => (filename && title?.trim() ? [[path.basename(filename), title.trim()] as const] : [])));
  } catch {
    return new Map();
  }
}

/** The steps of one commit, run by whichever of the two ways of running Git it is given. Only this book's own files are in it, even in a larger repository. */
function* steps(folder: string, named: string): Generator<string[], string, Run> {
  const added = yield ["add", "-A", "--", "."];
  if (!added.ok) return added.out;
  const changed = yield ["diff", "--cached", "--name-only", "--relative", "-z", "--", "."];
  if (!changed.ok) return changed.out;
  const files = changed.out.split("\0").filter(Boolean);
  if (!files.length) return "";
  const known = yield ["config", "user.email"];
  const who = known.ok && known.out.trim() ? [] : ["-c", "user.name=Novel Surgeon", "-c", "user.email=novel-surgeon@localhost"];
  const made = yield [...who, "commit", "-q", "-m", named || commitMessage(files, titlesIn(folder)), "--", "."];
  return made.ok ? "" : made.out;
}

type Waiting = { folder: string; named: string; since: number; timer: NodeJS.Timeout };
const waiting = new Map<string, Waiting>();
const troubles = new Map<string, string>();
/** One commit at a time: Git locks a repository while it works in it. */
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const next = queue.then(work, work);
  queue = next.catch(() => {});
  return next;
};
const plain = (said: string) => said.trim().split("\n").filter(Boolean).at(-1)?.replace(/^(?:fatal|error):\s*/, "").slice(0, 300) ?? "";

async function commit(id: string, folder: string, named: string): Promise<void> {
  await inTurn(async () => {
    const work = steps(folder, named);
    let step = work.next();
    while (!step.done) step = work.next(await git(folder, step.value));
    if (step.value) troubles.set(id, plain(step.value));
    else troubles.delete(id);
  });
}

/** A file of the book was written. `hold` keeps the books where they are while it is committed. */
export function gitSaw(root: string, id: string, folder: string, file: string, text: string, hold: (work: () => Promise<void>) => Promise<void>): void {
  const mode = modeOf(root, id);
  if (mode === "off") return;
  const snapshot = file.replaceAll("\\", "/").startsWith("snapshots/");
  const before = waiting.get(id);
  if (!snapshot && mode === "snapshots") return;
  const since = before?.since ?? Date.now();
  let named = before?.named ?? "";
  if (snapshot) {
    const name = /^\uFEFF?<!--\s*snapshot:.*?"name"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(text)?.[1];
    named = `Snapshot${name && name !== '""' ? `: ${JSON.parse(name) as string}` : ""}`;
  }
  clearTimeout(before?.timer);
  const timer = setTimeout(
    () => {
      waiting.delete(id);
      void hold(() => commit(id, folder, named)).catch(() => {});
    },
    named ? SOON : Math.max(0, Math.min(REST, since + LONGEST - Date.now())),
  );
  timer.unref();
  waiting.set(id, { folder, named, since, timer });
}

/** Commits at once whatever is waiting, as the app closes. */
export function commitWaiting(): void {
  for (const [id, { folder, named, timer }] of waiting) {
    clearTimeout(timer);
    waiting.delete(id);
    const work = steps(folder, named);
    let step = work.next();
    while (!step.done) step = work.next(gitNow(folder, step.value));
  }
}

export async function gitStatus(root: string, id: string, folder: string): Promise<GitStatus> {
  const mode = modeOf(root, id);
  if (mode === "off") return { mode, last: null, trouble: "" };
  const log = await git(folder, ["log", "-1", "--format=%ct%x00%s", "--", "."]);
  const [at, message] = log.ok ? log.out.trim().split("\0") : [];
  return { mode, last: at ? { at: Number(at) * 1000, message: message ?? "" } : null, trouble: troubles.get(id) ?? "" };
}

/** Turns it on or off. Turning it on commits the book as it is, in a repository of its own unless it is already in one. */
export async function setGit(root: string, id: string, folder: string, mode: GitMode): Promise<GitStatus> {
  const before = modeOf(root, id);
  if (mode !== "off") {
    const inside = await git(folder, ["rev-parse", "--is-inside-work-tree"]);
    if (inside.missing) throw new Error("Git isn’t installed on this computer.");
    if (!inside.ok && !/not a git repository/i.test(inside.out)) throw new Error(plain(inside.out));
    if (!inside.ok) {
      const made = await git(folder, ["init", "-q"]);
      if (!made.ok) throw new Error(plain(made.out));
    }
  } else {
    clearTimeout(waiting.get(id)?.timer);
    waiting.delete(id);
    troubles.delete(id);
  }
  const { [id]: _old, ...others } = modes(root);
  const file = path.join(root, FILE);
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(mode === "off" ? others : { ...others, [id]: mode }, null, 2)}\n`);
  fs.renameSync(`${file}.tmp`, file);
  if (mode !== "off" && before === "off") await commit(id, folder, "");
  return gitStatus(root, id, folder);
}
