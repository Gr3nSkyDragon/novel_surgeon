import fs from "node:fs";
import path from "node:path";
import { backUp, backupsFolder, forgetSession, isReserved, listBackups, moveBackups, purgeBackups, restoreBackup, touched, type BackupReason } from "./backups.ts";
import { answerCovers, backUpCovers, binCover, coverFile, unbinCover } from "./covers.ts";
import { booksFolder, libraryRoot, moveBooks, openRoot, planBooks, useBooks } from "./booksFolder.ts";
import { commitWaiting, gitSaw, gitStatus, setGit, type GitMode } from "./git.ts";
import { answerGrammar } from "./grammar.ts";
import { answerPages } from "./pages.ts";
import { backupPlace, bookFolder, choosePlace, isOutside, openOutside } from "./places.ts";

type ProjectListing = {
  id: string;
  title: string;
  folder: string;
  updatedAt?: number;
  words?: number;
  chapters?: number;
  cover?: number;
  hideShelfTitle?: boolean;
  /** Screenplays have a page of their own. */
  kind?: "screenplay";
  author?: string;
  pages?: number;
  scenes?: number;
};

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

/** The bin: deleted books, chapters and spare covers wait here, beside the books, until emptied. */
const BIN = "Deleted";

type BinEntry = {
  id: string;
  kind: "book" | "chapter" | "cover";
  title: string;
  /** For a chapter: the book it came from. */
  book?: string;
  bookId?: string;
  chapterId?: string;
  deletedAt: number;
  words: number;
  /** For a chapter or a cover: its file name inside the entry folder. */
  file?: string;
};

/** A request for the books folder, from the dev server or the desktop app's window. */
export type LibraryRequest = {
  method: string;
  /** Path and query, starting with /api/library. */
  url: string;
  body: () => Promise<string>;
};

export type LibraryReply = { status: number; headers: Record<string, string>; body: string | Uint8Array };

/** Answer one request. Never throws: problems come back as an error reply. */
export async function answerLibrary(request: LibraryRequest): Promise<LibraryReply> {
  // It touches no books, so it neither waits for them nor holds them up.
  if (request.url.startsWith("/api/library/grammar/")) return answerGrammar(request);
  // While the books move to another folder everything else waits, or a save could land in the old one.
  while (moving) await moving;
  answering += 1;
  try {
    return await handleLibrary(request);
  } catch (reason) {
    return json(500, { error: reason instanceof Error ? reason.message : "The projects folder could not be read." });
  } finally {
    answering -= 1;
  }
}

/** Keeps the books where they are while something is done with them outside a request. */
async function hold(work: () => Promise<void>): Promise<void> {
  while (moving) await moving;
  answering += 1;
  try {
    await work();
  } finally {
    answering -= 1;
  }
}

let moving: Promise<void> | null = null;
let answering = 0;

/** Runs once every other request has been answered, and keeps new ones waiting until it is done. */
async function alone<T>(work: () => Promise<T>): Promise<T> {
  if (moving) throw new Error("Your books are already being moved.");
  let done = () => {};
  moving = new Promise((resolve) => (done = resolve));
  try {
    // This one counts too.
    while (answering > 1) await new Promise((resolve) => setTimeout(resolve, 20));
    return await work();
  } finally {
    moving = null;
    done();
  }
}

/**
 * Back up every book worked on since the app opened. The desktop app calls
 * this once its window is hidden and the last saves are in. One book that
 * can't be copied never stops the rest, or the app from closing.
 */
export function backUpSession(): void {
  commitWaiting();
  const root = libraryRoot();
  for (const id of forgetSession()) {
    try {
      const folder = projectFolder(root, id);
      backUp(root, id, "close", { title: projectTitle(folder, id), ...projectSummary(folder, path.join(folder, "project.json")) });
    } catch {
      // The book is safe where it is; the next open makes a copy.
    }
  }
  backUpCovers(root);
}

async function handleLibrary(req: LibraryRequest): Promise<LibraryReply> {
  const url = new URL(req.url, "http://127.0.0.1");

  // Where the books are kept. Answered even when that folder can't be reached.
  if (url.pathname === "/api/library/books-folder") {
    if (req.method === "GET") return json(200, booksFolder());
    const { folder, action } = (await readJson(req)) as { folder?: string | null; action?: string };
    const picked = typeof folder === "string" ? folder : null;
    if (req.method === "POST" && action === "plan") return json(200, planBooks(picked));
    if (req.method === "POST" && action === "move") return json(200, await alone(() => moveBooks(picked)));
    if (req.method === "POST" && action === "use") {
      return json(200, await alone(async () => {
        if (booksFolder().found) backUpSession();
        return useBooks(picked);
      }));
    }
    return json(405, { error: "That projects request is not allowed." });
  }

  const root = openRoot();

  if (req.method === "GET" && url.pathname === "/api/library") {
    return json(200, { root, projects: listProjects(root) });
  }

  // The words in every book but the open one, a few from each.
  if (req.method === "GET" && url.pathname === "/api/library/search") {
    return json(200, { books: searchLibrary(root, url.searchParams.get("q") ?? "", url.searchParams.get("but") ?? "") });
  }

  if (req.method === "POST" && url.pathname === "/api/library") {
    const body = (await readJson(req)) as { title?: string };
    const created = createProjectFolder(root, body.title ?? "Untitled");
    return json(200, created);
  }

  // A book the writer opened from a folder outside the library. From here on it answers to its id like any other.
  if (req.method === "POST" && url.pathname === "/api/library/outside") {
    const body = (await readJson(req)) as { folder?: string };
    const id = openOutside(root, body.folder ?? "");
    const folder = projectFolder(root, id);
    return json(200, { id, title: projectTitle(folder, path.basename(folder)), folder });
  }

  if (url.pathname === "/api/library/backup-place") {
    if (req.method === "GET") return json(200, backupPlace(root));
    if (req.method === "PUT") {
      const { folder } = (await readJson(req)) as { folder?: string | null };
      return json(200, choosePlace(root, typeof folder === "string" ? folder : null));
    }
    return json(405, { error: "That projects request is not allowed." });
  }

  if (url.pathname === "/api/library/shelves") {
    if (req.method === "GET") return json(200, readShelfState(root));
    if (req.method === "PUT") {
      const body = await readJson(req);
      return json(200, writeShelfState(root, body));
    }
    return json(405, { error: "That projects request is not allowed." });
  }

  // Not under /api/library/, where a book could have the same name.
  if (/^\/api\/library-covers(\/|$)/.test(url.pathname)) {
    const name = decodeURIComponent(url.pathname.slice("/api/library-covers/".length));
    if (req.method !== "DELETE") return answerCovers(root, req.method, name, () => readJson(req), { worn: () => coversWorn(root), renamed: (from, to) => renameWorn(root, from, to) });
    if (!coverFile(root, name)) return json(404, { error: "That cover is gone." });
    const entry: BinEntry = { id: binId(), kind: "cover", title: path.parse(name).name, deletedAt: Date.now(), words: 0, file: name };
    const target = path.join(root, BIN, entry.id);
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(path.join(target, "entry.json"), JSON.stringify(entry, null, 2));
    try {
      await whenFree(() => binCover(root, name, entry.id, path.join(target, name)));
    } catch (reason) {
      fs.rmSync(target, { recursive: true, force: true });
      if (!inUse(reason)) throw reason;
      return json(409, { error: `Another program is using “${entry.title}”. Close it, then delete the cover again.` });
    }
    return json(200, { ok: true, entry });
  }

  if (/^\/api\/library\/pages(\/|$)/.test(url.pathname)) return answerPages(root, req.method, decodeURIComponent(url.pathname.slice("/api/library/pages".length + 1)), () => readJson(req));

  // The writer's mood log sits beside the books, not in any one of them.
  if (url.pathname === "/api/library/mood-log") {
    const file = path.join(root, "mood-log.json");
    if (req.method === "GET") return json(200, fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {});
    if (req.method === "PUT") {
      fs.writeFileSync(file, `${JSON.stringify(await readJson(req), null, 2)}\n`);
      return json(200, { ok: true });
    }
    return json(405, { error: "That projects request is not allowed." });
  }

  // A copy of the desk's settings, so an update or a new install that empties the window's storage loses nothing.
  if (url.pathname === "/api/library/settings") {
    const file = path.join(root, "settings.json");
    if (req.method === "GET") {
      try {
        return json(200, fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {});
      } catch {
        // A damaged copy is as good as none: the window's own settings stand.
        return json(200, {});
      }
    }
    if (req.method === "PUT") {
      const body = await readJson(req);
      if (!body || typeof body !== "object" || Array.isArray(body)) return json(400, { error: "Settings must be an object." });
      // Written whole, then moved into place, so a crash never leaves half a file.
      const temp = `${file}.tmp`;
      fs.writeFileSync(temp, `${JSON.stringify(body, null, 2)}\n`);
      fs.renameSync(temp, file);
      return json(200, { ok: true });
    }
    return json(405, { error: "That projects request is not allowed." });
  }

  // Whether a book's folder is committed to Git by itself (see git.ts).
  if (url.pathname === "/api/library/git" && (req.method === "GET" || req.method === "POST")) {
    const body = req.method === "POST" ? ((await readJson(req)) as { id?: string; mode?: GitMode }) : { id: url.searchParams.get("id") ?? "" };
    const folder = projectFolder(root, body.id ?? "");
    if (req.method === "GET") return json(200, await gitStatus(root, body.id!, folder));
    const mode = (body as { mode?: GitMode }).mode;
    if (mode !== "off" && mode !== "snapshots" && mode !== "saves") return json(400, { error: "That isn’t a way to use Git." });
    return json(200, await setGit(root, body.id!, folder, mode));
  }

  if (url.pathname === "/api/library/bin") {
    if (req.method === "GET") {
      return json(200, { entries: listBin(root) });
    }
    const body = (await readJson(req)) as { action?: string; ids?: string[] };
    const ids = Array.isArray(body.ids) ? body.ids.filter((id) => typeof id === "string") : [];
    if (req.method === "POST" && body.action === "restore") {
      const restored = ids.map((id) => restoreEntry(root, id));
      return json(200, { restored });
    }
    if (req.method === "POST" && body.action === "purge") {
      for (const id of ids) {
        fs.rmSync(binEntryFolder(root, id), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
        purgeBackups(root, id);
      }
      return json(200, { ok: true });
    }
  }

  // Dated copies of a whole book (see backups.ts).
  const copies = /^\/api\/library\/([^/]+)\/backups$/.exec(url.pathname);
  if (copies) {
    const id = decodeURIComponent(copies[1]);
    const folder = projectFolder(root, id);
    if (req.method === "GET") return json(200, { backups: listBackups(root, id) });
    const body = (await readJson(req)) as { action?: string; reason?: string; stamp?: string };
    const describe = () => ({ title: projectTitle(folder, id), ...projectSummary(folder, path.join(folder, "project.json")) });
    if (req.method === "POST" && body.action === "make") {
      const reason: BackupReason = body.reason === "daily" || body.reason === "close" ? body.reason : "asked";
      return json(200, { backup: backUp(root, id, reason, describe()) });
    }
    if (req.method === "POST" && body.action === "restore") {
      restoreBackup(root, id, body.stamp ?? "", describe());
      return json(200, { ok: true });
    }
    if (req.method === "POST" && body.action === "copy") {
      const from = backupsFolder(root, id, body.stamp ?? "");
      const title = `${projectTitle(from, id)} (backup)`;
      const created = createProjectFolder(root, title);
      fs.cpSync(from, created.folder, { recursive: true });
      const file = path.join(created.folder, "project.json");
      fs.writeFileSync(file, `${JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), title }, null, 2)}\n`);
      return json(200, created);
    }
    return json(405, { error: "That projects request is not allowed." });
  }

  // Deleting a book moves its folder into the bin; only emptying the bin removes it for good.
  const doomed = /^\/api\/library\/([^/]+)$/.exec(url.pathname);
  if (req.method === "PUT" && doomed) {
    const id = decodeURIComponent(doomed[1]);
    const folder = projectFolder(root, id);
    const projectFile = path.join(folder, "project.json");
    const body = (await readJson(req)) as { title?: string };
    const title = body.title?.trim();
    if (!title) return json(400, { error: "A book needs a title." });
    const project = JSON.parse(fs.readFileSync(projectFile, "utf8")) as { title?: string };
    project.title = title;
    fs.writeFileSync(projectFile, `${JSON.stringify(project, null, 2)}\n`);
    return json(200, { ok: true, title });
  }
  if (req.method === "DELETE" && doomed) {
    const id = decodeURIComponent(doomed[1]);
    if (isOutside(id)) return json(405, { error: "That book isn’t in the library." });
    const folder = projectFolder(root, id);
    const target = path.join(root, BIN, binId());
    const entry: BinEntry = { id: path.basename(target), kind: "book", title: id, bookId: id, deletedAt: Date.now(), words: 0 };
    try {
      await whenFree(() => {
        entry.title = projectTitle(folder, id);
        entry.words = projectSummary(folder, path.join(folder, "project.json")).words;
        fs.mkdirSync(target, { recursive: true });
        // Written first: a book in the bin without it could not be listed or restored.
        fs.writeFileSync(path.join(target, "entry.json"), JSON.stringify(entry, null, 2));
        fs.renameSync(folder, path.join(target, "book"));
      });
    } catch (reason) {
      fs.rmSync(path.join(target, "entry.json"), { force: true });
      if (fs.existsSync(target)) fs.rmdirSync(target);
      if (!inUse(reason)) throw reason;
      return json(409, { error: `Another program is using the folder of “${entry.title}”. Close it, then delete the book again.` });
    }
    // Its backups go where it goes: back with it if it is restored, erased with it if the bin is emptied.
    try {
      moveBackups(root, id, path.join(target, "backups"), entry.id);
    } catch {
      // Copies that are in use stay where they are. The book itself is safely in the bin.
    }
    forgetSession(id);
    return json(200, { ok: true, entry });
  }

  const match = /^\/api\/library\/([^/]+)\/(text|bytes|list|rename|file|raw|trash|untrash)$/.exec(url.pathname);
  if (!match) {
    return json(404, { error: "Unknown projects request." });
  }
  const projectRoot = projectFolder(root, decodeURIComponent(match[1]));
  const action = match[2];
  if (req.method !== "GET") {
    touched(decodeURIComponent(match[1]));
    gitSaw(root, decodeURIComponent(match[1]), projectRoot, "", "", hold);
  }
  const rel = url.searchParams.get("path") ?? url.searchParams.get("dir") ?? "";

  if (req.method === "GET" && action === "text") {
    const file = safeJoin(projectRoot, rel);
    return json(200, { text: fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null });
  }
  if (req.method === "PUT" && action === "text") {
    const body = (await readJson(req)) as { path?: string; contents?: string };
    const file = safeJoin(projectRoot, body.path ?? "");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body.contents ?? "", "utf8");
    if (/^snapshots[\\/]/.test(body.path ?? "")) gitSaw(root, decodeURIComponent(match[1]), projectRoot, body.path!, body.contents ?? "", hold);
    return json(200, { ok: true });
  }
  if (req.method === "GET" && action === "raw") {
    const file = safeJoin(projectRoot, rel);
    if (!fs.existsSync(file)) {
      return json(404, { error: "That file is not in the project." });
    }
    return {
      status: 200,
      headers: {
        "Content-Type": MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream",
        "Cache-Control": "private, max-age=31536000, immutable",
      },
      body: fs.readFileSync(file),
    };
  }
  if (req.method === "GET" && action === "bytes") {
    const file = safeJoin(projectRoot, rel);
    return json(200, { bytes: fs.existsSync(file) ? fs.readFileSync(file).toString("base64") : null });
  }
  if (req.method === "PUT" && action === "bytes") {
    const body = (await readJson(req)) as { path?: string; contents?: string };
    const file = safeJoin(projectRoot, body.path ?? "");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(body.contents ?? "", "base64"));
    return json(200, { ok: true });
  }
  if (req.method === "GET" && action === "list") {
    const dir = safeJoin(projectRoot, rel);
    const names = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
    return json(200, { files: names });
  }
  if (req.method === "POST" && action === "rename") {
    const body = (await readJson(req)) as { from?: string; to?: string };
    const from = safeJoin(projectRoot, body.from ?? "");
    const to = safeJoin(projectRoot, body.to ?? "");
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
    return json(200, { ok: true });
  }
  // A chapter the writer deleted: move its file into the bin instead of erasing it.
  if (req.method === "POST" && action === "trash") {
    const body = (await readJson(req)) as { path?: string; title?: string; chapterId?: string };
    const file = safeJoin(projectRoot, body.path ?? "");
    if (!fs.existsSync(file)) {
      return json(200, { ok: true });
    }
    const bookId = decodeURIComponent(match[1]);
    const text = fs.readFileSync(file, "utf8");
    const entry: BinEntry = {
      id: binId(),
      kind: "chapter",
      title: body.title?.trim() || path.basename(file, ".md"),
      book: projectTitle(projectRoot, bookId),
      bookId,
      chapterId: body.chapterId,
      deletedAt: Date.now(),
      words: countWords(text),
      file: path.basename(file),
    };
    const target = path.join(root, BIN, entry.id);
    fs.mkdirSync(target, { recursive: true });
    // Copied, then removed: a book from another folder may be on another drive.
    fs.copyFileSync(file, path.join(target, entry.file!));
    fs.rmSync(file);
    fs.writeFileSync(path.join(target, "entry.json"), JSON.stringify(entry, null, 2));
    return json(200, { ok: true });
  }
  // The writer undid a chapter delete after it was saved: the bin copy is no longer needed.
  if (req.method === "POST" && action === "untrash") {
    const body = (await readJson(req)) as { chapterId?: string };
    const bookId = decodeURIComponent(match[1]);
    for (const entry of listBin(root)) {
      if (entry.kind === "chapter" && entry.bookId === bookId && entry.chapterId && entry.chapterId === body.chapterId) {
        fs.rmSync(binEntryFolder(root, entry.id), { recursive: true, force: true });
      }
    }
    return json(200, { ok: true });
  }
  if (req.method === "DELETE" && action === "file") {
    const file = safeJoin(projectRoot, rel);
    fs.rmSync(file, { force: true });
    return json(200, { ok: true });
  }
  return json(405, { error: "That projects request is not allowed." });
}

/**
 * What was read from each file, kept until the file changes on disk. The
 * library is listed at every launch, open and close, and reading every chapter
 * of every book each time holds up everything else the app asks for.
 */
class FileFacts<T> {
  private known = new Map<string, { stamp: string; fact: T }>();
  read(file: string, work: (text: string) => T, stat = fs.statSync(file)): T {
    const stamp = `${stat.mtimeMs}|${stat.ctimeMs}|${stat.size}`;
    const hit = this.known.get(file);
    if (hit?.stamp === stamp) return hit.fact;
    const fact = work(fs.readFileSync(file, "utf8"));
    if (this.known.size >= 20_000) this.known.clear();
    this.known.set(file, { stamp, fact });
    return fact;
  }
}

const knownWords = new FileFacts<number>();
const knownTitles = new FileFacts<Partial<Pick<ProjectListing, "title" | "kind" | "pages" | "scenes" | "author">>>();

/** What the shelf shows from a project.json. Nothing when it can't be read. */
function titleOf(raw: string): Partial<Pick<ProjectListing, "title" | "kind" | "pages" | "scenes" | "author">> {
  try {
    const parsed = JSON.parse(raw) as { title?: string; kind?: string; script?: { pages?: number; scenes?: number; titlePage?: { author?: string } } };
    const title = parsed.title?.trim();
    return parsed.kind === "screenplay" ? { title, kind: "screenplay", pages: parsed.script?.pages, scenes: parsed.script?.scenes, author: parsed.script?.titlePage?.author } : { title };
  } catch {
    return {};
  }
}

function titleIn(projectFile: string): ReturnType<typeof titleOf> {
  try {
    return knownTitles.read(projectFile, titleOf);
  } catch {
    // Another program has it for a moment: the shelf still shows the book.
    return {};
  }
}

function listProjects(root: string): ProjectListing[] {
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry): ProjectListing | null => {
      const folder = path.join(root, entry.name);
      const projectFile = path.join(folder, "project.json");
      if (!fs.existsSync(projectFile)) return null;
      const { title, ...script } = titleIn(projectFile);
      return { id: entry.name, title: title || entry.name, folder, ...projectSummary(folder, projectFile), ...script };
    })
    .filter((entry): entry is ProjectListing => Boolean(entry))
    .sort((left, right) => left.title.localeCompare(right.title));
}

/** The books that have these words somewhere, as they are saved, with the chapters that have them. The window reads them and says where. */
function searchLibrary(root: string, query: string, but: string): { id: string; title: string; project: string; chapters: Record<string, string> }[] {
  // Without the marks of bold and italics, which may stand inside a word, and with one kind of quotation mark.
  const bare = (text: string) => text.replace(/\\?["“”]/g, '"').replace(/[*_\\]/g, "").replace(/[‘’]/g, "'").replace(/\s+/g, " ").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const sought = bare(query).trim();
  if (sought.length < 2) return [];
  // A name may be typed by parts of its words, so the plan of the book only has to have each of them.
  const parts = sought.split(" ");
  const found: { id: string; title: string; project: string; chapters: Record<string, string> }[] = [];
  for (const { id, title, kind } of listProjects(root)) {
    if (id === but || kind === "screenplay") continue;
    try {
      const folder = projectFolder(root, id);
      const project = fs.readFileSync(path.join(folder, "project.json"), "utf8");
      const names = fs.existsSync(path.join(folder, "chapters")) ? fs.readdirSync(path.join(folder, "chapters")) : [];
      const chapters: Record<string, string> = {};
      for (const name of [...names.filter((name) => name.endsWith(".md")), ...(names.includes("cut") ? fs.readdirSync(path.join(folder, "chapters", "cut")).map((name) => `cut/${name}`) : [])]) {
        const text = fs.readFileSync(path.join(folder, "chapters", name), "utf8");
        if (bare(text).includes(sought)) chapters[name] = text;
      }
      const plan = bare(project);
      if (Object.keys(chapters).length || parts.every((part) => plan.includes(part))) found.push({ id, title, project, chapters });
    } catch {
      // A book that can't be read is no reason not to look in the others.
    }
    if (found.length >= 40) break;
  }
  return found;
}

function projectSummary(folder: string, projectFile: string): { updatedAt: number; words: number; chapters: number; cover?: number; hideShelfTitle?: boolean } {
  let updatedAt = fs.statSync(projectFile).mtimeMs;
  let words = 0;
  let chapters = 0;
  const chaptersDir = path.join(folder, "chapters");
  if (fs.existsSync(chaptersDir)) {
    for (const name of fs.readdirSync(chaptersDir)) {
      if (!name.endsWith(".md")) continue;
      const file = path.join(chaptersDir, name);
      const stat = fs.statSync(file);
      updatedAt = Math.max(updatedAt, stat.mtimeMs);
      chapters += 1;
      words += knownWords.read(file, countWords, stat);
    }
  }
  const coverFile = path.join(folder, "assets", "cover.jpg");
  const cover = fs.existsSync(coverFile) ? Math.round(fs.statSync(coverFile).mtimeMs) : undefined;
  const hideShelfTitle = cover ? readHideShelfTitle(path.join(folder, "assets", "cover.json")) : undefined;
  return { updatedAt: Math.round(updatedAt), words, chapters, cover, hideShelfTitle };
}

/** Each book's settings for its cover, and the spare cover it wears, if any. */
function wearers(root: string): { file: string; title: string; spare: string }[] {
  return listProjects(root).flatMap(({ folder, title, cover }) => {
    const file = path.join(folder, "assets", "cover.json");
    if (!cover || !fs.existsSync(file)) return [];
    try {
      const { spare } = JSON.parse(fs.readFileSync(file, "utf8")) as { spare?: unknown };
      return typeof spare === "string" ? [{ file, title, spare }] : [];
    } catch {
      return [];
    }
  });
}

const coversWorn = (root: string): Map<string, string> => new Map(wearers(root).map(({ spare, title }) => [spare, title]));

function renameWorn(root: string, from: string, to: string): void {
  for (const { file, spare } of wearers(root)) {
    if (spare === from) fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), spare: to }));
  }
}

function readHideShelfTitle(file: string): boolean | undefined {
  if (!fs.existsSync(file)) return undefined;
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8")) as { hideShelfTitle?: unknown };
    return raw.hideShelfTitle === true ? true : undefined;
  } catch {
    return undefined;
  }
}

function createProjectFolder(root: string, title: string): ProjectListing {
  const base = slugFolder(title);
  let id = base;
  let n = 2;
  while (fs.existsSync(path.join(root, id)) || id.toLowerCase() === BIN.toLowerCase() || isReserved(root, id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  const folder = path.join(root, id);
  fs.mkdirSync(folder, { recursive: true });
  return { id, title: title.trim() || "Untitled", folder };
}

function projectFolder(root: string, id: string): string {
  if (!id || id !== path.basename(id) || id === "." || id === ".." || id.toLowerCase() === BIN.toLowerCase() || isReserved(root, id, true)) {
    throw new Error("That project name is not allowed.");
  }
  const folder = bookFolder(root, id);
  if (!fs.existsSync(folder)) throw new Error("That project folder is missing.");
  return folder;
}

function safeJoin(root: string, rel: string): string {
  const cleaned = rel.replace(/\\/g, "/").replace(/^\/+/, "");
  if (cleaned.split("/").some((part) => part === ".." || part === "")) {
    if (cleaned !== "") throw new Error("That path is outside the project.");
  }
  const resolved = path.resolve(root, cleaned);
  const base = path.resolve(root);
  if (resolved !== base && !resolved.startsWith(base + path.sep)) {
    throw new Error("That path is outside the project.");
  }
  return resolved;
}

function projectTitle(folder: string, fallback: string): string {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(folder, "project.json"), "utf8")) as { title?: string };
    return parsed.title?.trim() || fallback;
  } catch {
    return fallback;
  }
}

/** Words are runs of letters, digits, apostrophes and hyphens with a letter or digit in them. Comments don't count. */
const CHARACTER = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\ud840-\ud87f]/;
const OTHER_LETTER = /[\p{L}\p{M}\p{N}]/u;
export function countWords(raw: string): number {
  let count = 0;
  let counted = false;
  let comments = true;
  for (let at = 0; at < raw.length; at += 1) {
    const code = raw.charCodeAt(at);
    if ((code >= 97 && code <= 122) || (code >= 65 && code <= 90) || (code >= 48 && code <= 57) || (code >= 0xc0 && code <= 0x24f)) {
      if (!counted) count += 1;
      counted = true;
    } else if (code > 0x24f && CHARACTER.test(raw[at])) {
      // Chinese and Japanese have no spaces, so each character is counted.
      count += 1;
      counted = false;
    } else if (code > 0x24f && OTHER_LETTER.test(raw[at])) {
      if (!counted) count += 1;
      counted = true;
    } else if (code !== 0x27 && code !== 0x2019 && code !== 0x2d) {
      counted = false;
      if (code === 0x3c && comments && raw.startsWith("<!--", at)) {
        const end = raw.indexOf("-->", at + 4);
        if (end < 0) comments = false;
        else at = end + 2;
      }
    }
  }
  return count;
}

const inUse = (reason: unknown) => ["EPERM", "EBUSY", "EACCES"].includes((reason as NodeJS.ErrnoException)?.code ?? "");

/** Windows refuses to move a folder while a virus scan or OneDrive has a file in it open, which is usually over in a moment. */
async function whenFree(run: () => void): Promise<void> {
  for (let tries = 0; ; tries += 1) {
    try {
      return run();
    } catch (reason) {
      if (tries >= 8 || !inUse(reason)) throw reason;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }
}

function binId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function binEntryFolder(root: string, id: string): string {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error("That deleted item is not valid.");
  return path.join(root, BIN, id);
}

function listBin(root: string): BinEntry[] {
  const bin = path.join(root, BIN);
  if (!fs.existsSync(bin)) return [];
  const entries: BinEntry[] = [];
  for (const name of fs.readdirSync(bin)) {
    try {
      const entry = JSON.parse(fs.readFileSync(path.join(bin, name, "entry.json"), "utf8")) as BinEntry;
      if (entry.id === name) entries.push(entry);
    } catch {
      // Not one of ours; leave it alone.
    }
  }
  return entries.sort((left, right) => right.deletedAt - left.deletedAt);
}

/**
 * Put a deleted item back. A book returns to the shelf (renamed if its old
 * name is taken). A chapter goes back into its book's Cut Content, so it never
 * lands in the middle of the manuscript unannounced.
 */
function restoreEntry(root: string, id: string): { id: string; ok: boolean; message?: string } {
  const folder = binEntryFolder(root, id);
  const entry = JSON.parse(fs.readFileSync(path.join(folder, "entry.json"), "utf8")) as BinEntry;
  if (entry.kind === "book") {
    const base = entry.bookId || slugFolder(entry.title);
    let target = base;
    let n = 2;
    while (fs.existsSync(path.join(root, target)) || target.toLowerCase() === BIN.toLowerCase() || isReserved(root, target)) {
      target = `${base}-${n}`;
      n += 1;
    }
    fs.renameSync(path.join(folder, "book"), path.join(root, target));
    moveBackups(root, target, path.join(folder, "backups"), id, true);
    fs.rmSync(folder, { recursive: true, force: true });
    return { id, ok: true };
  }
  if (entry.kind === "cover") {
    unbinCover(root, path.join(folder, entry.file!), entry.file!, id);
    fs.rmSync(folder, { recursive: true, force: true });
    return { id, ok: true };
  }
  const book = entry.bookId ? bookFolder(root, entry.bookId) : "";
  const projectFile = book ? path.join(book, "project.json") : "";
  if (!projectFile || !fs.existsSync(projectFile)) {
    return { id, ok: false, message: `“${entry.book ?? "Its book"}” is not on the shelf. Restore the book first.` };
  }
  const project = JSON.parse(fs.readFileSync(projectFile, "utf8")) as {
    chapters: { id: string; title: string; filename: string }[];
    cut?: string[];
  };
  const raw = fs.readFileSync(path.join(folder, entry.file!), "utf8");
  let chapterId = entry.chapterId || /<!-- studio:id=([A-Za-z0-9_-]+) -->/.exec(raw)?.[1] || binId();
  if (project.chapters.some((chapter) => chapter.id === chapterId)) chapterId = `${chapterId}-${binId()}`;
  const filename = `cut/restored-${binId()}.md`;
  const body = raw.replace(/^\uFEFF?<!-- studio:id=[^>]*-->\s*/, "");
  fs.mkdirSync(path.join(book, "chapters", "cut"), { recursive: true });
  fs.writeFileSync(path.join(book, "chapters", filename), `<!-- studio:id=${chapterId} -->\n\n${body}`);
  project.chapters.push({ id: chapterId, title: entry.title, filename });
  project.cut = [...(project.cut ?? []), chapterId];
  fs.writeFileSync(projectFile, `${JSON.stringify(project, null, 2)}\n`);
  fs.rmSync(folder, { recursive: true, force: true });
  return { id, ok: true };
}

function slugFolder(title: string): string {
  const cleaned = title
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .slice(0, 80);
  return cleaned || "Untitled";
}

type Shelf = { id: string; name: string; bookIds: string[]; synced?: boolean; story?: string[]; hidden?: string[] };

const strings = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === "string" && !!item))] : []);

function shelvesFile(root: string): string {
  return path.join(root, "shelves.json");
}

function readShelfState(root: string): { shelves: Shelf[]; order: string[] } {
  const file = shelvesFile(root);
  if (!fs.existsSync(file)) return { shelves: [], order: [] };
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    return { shelves: parseShelves(raw), order: parseOrder(raw) };
  } catch {
    return { shelves: [], order: [] };
  }
}

function writeShelfState(root: string, value: unknown): { shelves: Shelf[]; order: string[] } {
  const current = readShelfState(root);
  const shelves = parseShelves(value);
  const order = value && typeof value === "object" && "order" in value ? parseOrder(value) : current.order;
  const next = { shelves, order };
  fs.writeFileSync(shelvesFile(root), `${JSON.stringify(next, null, 2)}\n`);
  return next;
}

function parseOrder(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const list = Array.isArray(value) ? value : (value as { order?: unknown }).order;
  if (!Array.isArray(list)) return [];
  return list.filter((id): id is string => typeof id === "string" && !!id);
}

function parseShelves(value: unknown): Shelf[] {
  if (!value || typeof value !== "object") return [];
  const list = Array.isArray(value) ? value : (value as { shelves?: unknown }).shelves;
  if (!Array.isArray(list)) return [];
  const shelves: Shelf[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const raw = item as { id?: unknown; name?: unknown; bookIds?: unknown; synced?: unknown; story?: unknown; hidden?: unknown };
    const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const bookIds = Array.isArray(raw.bookIds) ? raw.bookIds.filter((book): book is string => typeof book === "string" && !!book) : [];
    shelves.push({
      id,
      name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "Shelf",
      bookIds: [...new Set(bookIds)],
      ...(raw.synced === true ? { synced: true } : {}),
      ...(strings(raw.story).length ? { story: strings(raw.story) } : {}),
      ...(strings(raw.hidden).length ? { hidden: strings(raw.hidden) } : {}),
    });
  }
  return shelves;
}

async function readJson(req: LibraryRequest): Promise<unknown> {
  const raw = await req.body();
  return raw ? JSON.parse(raw) : {};
}

function json(status: number, body: unknown): LibraryReply {
  return { status, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}
