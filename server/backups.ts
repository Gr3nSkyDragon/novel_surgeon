import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { dayOf, keptBackups } from "../src/model/keptBackups.ts";
import { bookFolder, chosenHomes, isOutside, within } from "./places.ts";

/**
 * Automatic backups: dated copies of a whole book, made once a day when it is
 * opened and whenever it is closed after changes. They wait in a "Backups"
 * folder beside the books, or in a folder the writer chose (see places.ts),
 * one folder per book and one inside it per copy, and
 * each copy is an ordinary book folder that can be opened without the app.
 */
const BACKUPS = "Backups";

export { keptBackups };

export type BackupReason = "daily" | "close" | "asked" | "restore";

export type Backup = {
  /** The copy's folder name, which is when it was made: "2026-12-24 14-05-33". */
  stamp: string;
  title: string;
  at: number;
  reason: BackupReason;
  words: number;
  chapters: number;
  /** What was in the book, so an unchanged one is not copied again. */
  print: string;
};

/** A copy as the writer sees it: `beside` when it is with the books although they chose another place. */
export type ListedBackup = Backup & { beside?: boolean };

type About = { title: string; words: number; chapters: number };

/** The backups beside the books. A book already called "Backups" keeps its folder. */
function home(root: string): string {
  return fs.existsSync(path.join(root, BACKUPS, "project.json")) ? "Automatic Backups" : BACKUPS;
}

/** Names a book can't have: the backups' own folder, and one whose old backups are still there. `open` asks only about the first. */
export function isReserved(root: string, id: string, open = false): boolean {
  return id.toLowerCase() === home(root).toLowerCase() || (!open && allHomes(root).some((at) => fs.existsSync(path.join(at, id))));
}

/** Every folder that may hold backups and can be reached: the chosen one first. */
function allHomes(root: string): string[] {
  const { now, before } = chosenHomes(root);
  return [...(now ? [now] : []), path.join(root, home(root)), ...before];
}

/** The folders of one book's copies, the one new copies go to first. A folder inside the book itself would copy its own copies. */
function shelvesOf(root: string, id: string): string[] {
  const book = bookFolder(root, id);
  return allHomes(root).filter((at) => !within(at, book)).map((at) => path.join(at, id));
}

/** One copy's book folder. */
export function backupsFolder(root: string, id: string, stamp: string): string {
  if (!/^\d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2}(?:-\d+)?$/.test(stamp)) throw new Error("That backup is not valid.");
  const folder = shelvesOf(root, id).map((shelf) => path.join(shelf, stamp, "book")).find((at) => fs.existsSync(path.join(at, "project.json")));
  if (!folder) throw new Error("That backup is no longer there.");
  return folder;
}

/** Every copy of a book, wherever it is, newest first. */
export function listBackups(root: string, id: string): ListedBackup[] {
  const beside = path.join(root, home(root), id);
  const elsewhere = chosenHomes(root).now !== null;
  const seen = new Set<string>();
  return newestFirst(
    shelvesOf(root, id)
      .flatMap((shelf) => copiesIn(shelf).map((copy) => (elsewhere && shelf === beside ? { ...copy, beside: true } : copy)))
      // The stamp is what a restore asks for, so it must mean one copy.
      .filter(({ stamp }) => !seen.has(stamp) && seen.add(stamp)),
  );
}

function newestFirst<T extends Backup>(found: T[]): T[] {
  // Two made in the same moment are told apart by the number after the second one's stamp.
  return found.sort((left, right) => right.at - left.at || right.stamp.localeCompare(left.stamp, undefined, { numeric: true }));
}

function copiesIn(shelf: string): Backup[] {
  if (!fs.existsSync(shelf)) return [];
  const found: Backup[] = [];
  for (const name of fs.readdirSync(shelf)) {
    try {
      const backup = JSON.parse(fs.readFileSync(path.join(shelf, name, "backup.json"), "utf8")) as Backup;
      if (backup.stamp === name) found.push(backup);
    } catch {
      // Not one of ours; leave it alone.
    }
  }
  return newestFirst(found);
}

/** A book's Git history, which holds every version already. It isn't copied with the book, and stays with it when a copy is put back. */
const GIT = ".git";

/** Changes whenever any file of the book does. */
function printOf(folder: string): string {
  const hash = crypto.createHash("sha256");
  const walk = (dir: string, rel: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (!rel && entry.name === GIT) continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file, `${rel}${entry.name}/`);
      else if (entry.isFile()) hash.update(`${rel}${entry.name}\0`).update(fs.readFileSync(file)).update("\0");
    }
  };
  walk(folder, "");
  return hash.digest("hex");
}

function stampFor(shelf: string, at: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  const base = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}-${two(at.getMinutes())}-${two(at.getSeconds())}`;
  let stamp = base;
  for (let n = 2; fs.existsSync(path.join(shelf, stamp)); n += 1) stamp = `${base}-${n}`;
  return stamp;
}

/**
 * Copies a book. Null when there is nothing new since the last copy, or the day
 * already has its daily one. When the chosen folder is out of reach or full,
 * the copy goes beside the books: better there than nowhere.
 */
export function backUp(root: string, id: string, reason: BackupReason, about: About, now = Date.now()): Backup | null {
  const folder = bookFolder(root, id);
  if (!fs.existsSync(path.join(folder, "project.json"))) return null;
  const shelves = shelvesOf(root, id);
  const beside = path.join(root, home(root), id);
  if (shelves[0] && shelves[0] !== beside && chosenHomes(root).now) {
    try {
      return backUpTo(shelves[0], folder, reason, about, now);
    } catch (problem) {
      if (!shelves.includes(beside)) throw problem;
    }
  }
  return shelves.includes(beside) ? backUpTo(beside, folder, reason, about, now) : null;
}

/**
 * Research can be large and never changes: its files are named by their
 * contents. One that is in the last copy too is shared with it, not kept twice.
 */
const RESEARCH = "research";
function copyResearch(folder: string, to: string, last: string | undefined): void {
  const from = path.join(folder, RESEARCH);
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(path.join(to, RESEARCH), { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const [source, target] = [path.join(from, entry.name), path.join(to, RESEARCH, entry.name)];
    try {
      const twin = path.join(last ?? "", RESEARCH, entry.name);
      if (!last || fs.statSync(twin).size !== fs.statSync(source).size) throw new Error("Not in the last copy");
      fs.linkSync(twin, target);
    } catch {
      fs.copyFileSync(source, target);
    }
  }
}

function backUpTo(shelf: string, folder: string, reason: BackupReason, about: About, now: number): Backup | null {
  const [latest] = copiesIn(shelf);
  if (reason === "daily" && latest && dayOf(latest.at) === dayOf(now)) return null;
  const print = printOf(folder);
  if (latest?.print === print) return null;
  fs.mkdirSync(shelf, { recursive: true });
  const stamp = stampFor(shelf, new Date(now));
  // Copied under another name first, so a crash never leaves half a backup that looks whole.
  const partial = path.join(shelf, `.partial-${stamp}`);
  try {
    fs.cpSync(folder, path.join(partial, "book"), { recursive: true, filter: (from) => from !== path.join(folder, RESEARCH) && from !== path.join(folder, GIT) });
    copyResearch(folder, path.join(partial, "book"), latest && path.join(shelf, latest.stamp, "book"));
    const backup: Backup = { stamp, title: about.title, at: now, reason, words: about.words, chapters: about.chapters, print };
    fs.writeFileSync(path.join(partial, "backup.json"), `${JSON.stringify(backup, null, 2)}\n`);
    fs.renameSync(partial, path.join(shelf, stamp));
    thinOut(shelf, copiesIn(shelf), now);
    return backup;
  } catch (reason) {
    fs.rmSync(partial, { recursive: true, force: true });
    throw reason;
  }
}

function thinOut(shelf: string, backups: Backup[], now: number): void {
  const kept = keptBackups(backups, now);
  for (const { stamp } of backups) if (!kept.has(stamp)) fs.rmSync(path.join(shelf, stamp), { recursive: true, force: true });
}

/** Puts a book back to a copy. The book as it is now is backed up first, so this can be taken back too. */
export function restoreBackup(root: string, id: string, stamp: string, about: About): void {
  const from = backupsFolder(root, id, stamp);
  const live = bookFolder(root, id);
  // Folders are only swapped on the book's own drive: the backups may be on another.
  const aside = isOutside(id) ? path.join(path.dirname(live), `.${path.basename(live)}`) : path.join(root, home(root), id);
  const incoming = isOutside(id) ? `${aside}-restoring` : path.join(aside, ".restoring");
  const outgoing = isOutside(id) ? `${aside}-replaced` : path.join(aside, ".replaced");
  // The copy is taken before the backup below, which may thin out the one being restored.
  fs.rmSync(incoming, { recursive: true, force: true });
  fs.cpSync(from, incoming, { recursive: true });
  try {
    backUp(root, id, "restore", about);
    fs.rmSync(outgoing, { recursive: true, force: true });
    fs.renameSync(live, outgoing);
    try {
      if (fs.existsSync(path.join(outgoing, GIT))) {
        fs.rmSync(path.join(incoming, GIT), { recursive: true, force: true });
        fs.renameSync(path.join(outgoing, GIT), path.join(incoming, GIT));
      }
      fs.renameSync(incoming, live);
    } catch (reason) {
      if (fs.existsSync(path.join(incoming, GIT)) && !fs.existsSync(path.join(outgoing, GIT))) fs.renameSync(path.join(incoming, GIT), path.join(outgoing, GIT));
      fs.renameSync(outgoing, live);
      throw reason;
    }
    fs.rmSync(outgoing, { recursive: true, force: true });
  } finally {
    fs.rmSync(incoming, { recursive: true, force: true });
    // Nothing left behind where this book has no copies.
    if (!isOutside(id) && fs.existsSync(aside) && !fs.readdirSync(aside).length) fs.rmdirSync(aside);
  }
}

/** Where a deleted book's copies wait in a folder the writer chose. Those beside the books go into the bin with it. */
const binnedIn = (at: string, entry: string) => path.join(at, "Deleted", entry);

function move(from: string, to: string): void {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(from, to);
}

/** Moves a book's backups to its place in the Deleted bin, or back from it. */
export function moveBackups(root: string, id: string, binned: string, entry: string, back = false): void {
  const beside = path.join(root, home(root));
  for (const at of allHomes(root)) {
    const shelf = path.join(at, id);
    const away = at === beside ? binned : binnedIn(at, entry);
    try {
      if (back) move(away, shelf);
      else move(shelf, away);
    } catch (reason) {
      // Another drive that won't let go of its copies is no reason to keep the book.
      if (at === beside) throw reason;
    }
  }
}

/** Emptying the bin erases a book's copies too. */
export function purgeBackups(root: string, entry: string): void {
  const beside = path.join(root, home(root));
  for (const at of allHomes(root)) if (at !== beside) fs.rmSync(binnedIn(at, entry), { recursive: true, force: true });
}

/* ---------- Which books have been worked on since the app opened ---------- */

const session = new Set<string>();

export const touched = (id: string): void => void session.add(id);

/** Forgets one book, or all of them, and says which there were. */
export function forgetSession(id?: string): string[] {
  const ids = [...session];
  if (id === undefined) session.clear();
  else session.delete(id);
  return ids;
}
