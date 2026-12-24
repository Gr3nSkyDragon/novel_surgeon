import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Automatic backups: dated copies of a whole book, made once a day when it is
 * opened and whenever it is closed after changes. They wait in a "Backups"
 * folder beside the books, one folder per book and one inside it per copy, and
 * each copy is an ordinary book folder that can be opened without the app.
 */
const BACKUPS = "Backups";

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

type About = { title: string; words: number; chapters: number };

const DAY = 24 * 60 * 60 * 1000;
/** The newest few are always kept, then one a day for a week and one a week for two months. */
const KEEP_NEWEST = 5;
const KEEP_DAYS = 7;
const KEEP_WEEKS = 8;

/** Where the backups are. A book already called "Backups" keeps its folder. */
function home(root: string): string {
  return fs.existsSync(path.join(root, BACKUPS, "project.json")) ? "Automatic Backups" : BACKUPS;
}

/** Names a book can't have: the backups' own folder, and one whose old backups are still there. `open` asks only about the first. */
export function isReserved(root: string, id: string, open = false): boolean {
  return id.toLowerCase() === home(root).toLowerCase() || (!open && fs.existsSync(path.join(root, home(root), id)));
}

function shelfOf(root: string, id: string): string {
  return path.join(root, home(root), id);
}

/** One copy's book folder. */
export function backupsFolder(root: string, id: string, stamp: string): string {
  if (!/^\d{4}-\d{2}-\d{2} \d{2}-\d{2}-\d{2}(?:-\d+)?$/.test(stamp)) throw new Error("That backup is not valid.");
  const folder = path.join(shelfOf(root, id), stamp, "book");
  if (!fs.existsSync(path.join(folder, "project.json"))) throw new Error("That backup is no longer there.");
  return folder;
}

export function listBackups(root: string, id: string): Backup[] {
  const shelf = shelfOf(root, id);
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
  // Two made in the same moment are told apart by the number after the second one's stamp.
  return found.sort((left, right) => right.at - left.at || right.stamp.localeCompare(left.stamp, undefined, { numeric: true }));
}

/** Changes whenever any file of the book does. */
function printOf(folder: string): string {
  const hash = crypto.createHash("sha256");
  const walk = (dir: string, rel: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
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

const dayOf = (at: number) => new Date(at).toDateString();

/** Copies a book. Null when there is nothing new since the last copy, or the day already has its daily one. */
export function backUp(root: string, id: string, reason: BackupReason, about: About, now = Date.now()): Backup | null {
  const folder = path.join(root, id);
  if (!fs.existsSync(path.join(folder, "project.json"))) return null;
  const shelf = shelfOf(root, id);
  const [latest] = listBackups(root, id);
  if (reason === "daily" && latest && dayOf(latest.at) === dayOf(now)) return null;
  const print = printOf(folder);
  if (latest?.print === print) return null;
  fs.mkdirSync(shelf, { recursive: true });
  const stamp = stampFor(shelf, new Date(now));
  // Copied under another name first, so a crash never leaves half a backup that looks whole.
  const partial = path.join(shelf, `.partial-${stamp}`);
  try {
    fs.cpSync(folder, path.join(partial, "book"), { recursive: true });
    const backup: Backup = { stamp, title: about.title, at: now, reason, words: about.words, chapters: about.chapters, print };
    fs.writeFileSync(path.join(partial, "backup.json"), `${JSON.stringify(backup, null, 2)}\n`);
    fs.renameSync(partial, path.join(shelf, stamp));
    thinOut(shelf, listBackups(root, id), now);
    return backup;
  } catch (reason) {
    fs.rmSync(partial, { recursive: true, force: true });
    throw reason;
  }
}

/** Which copies stay. `backups` are newest first. */
export function keptBackups(backups: Pick<Backup, "stamp" | "at">[], now: number): Set<string> {
  const kept = new Set(backups.slice(0, KEEP_NEWEST).map((backup) => backup.stamp));
  const days = new Set<string>();
  const weeks = new Set<number>();
  for (const { stamp, at } of backups) {
    const age = now - at;
    const week = Math.floor(at / (7 * DAY));
    // The last copy of each day, then the last of each week.
    if (age < KEEP_DAYS * DAY && !days.has(dayOf(at))) kept.add(stamp);
    if (age < KEEP_WEEKS * 7 * DAY && !weeks.has(week)) kept.add(stamp);
    days.add(dayOf(at));
    weeks.add(week);
  }
  return kept;
}

function thinOut(shelf: string, backups: Backup[], now: number): void {
  const kept = keptBackups(backups, now);
  for (const { stamp } of backups) if (!kept.has(stamp)) fs.rmSync(path.join(shelf, stamp), { recursive: true, force: true });
}

/** Puts a book back to a copy. The book as it is now is backed up first, so this can be taken back too. */
export function restoreBackup(root: string, id: string, stamp: string, about: About): void {
  const from = backupsFolder(root, id, stamp);
  const shelf = shelfOf(root, id);
  const live = path.join(root, id);
  const incoming = path.join(shelf, ".restoring");
  const outgoing = path.join(shelf, ".replaced");
  // The copy is taken before the backup below, which may thin out the one being restored.
  fs.rmSync(incoming, { recursive: true, force: true });
  fs.cpSync(from, incoming, { recursive: true });
  try {
    backUp(root, id, "restore", about);
    fs.rmSync(outgoing, { recursive: true, force: true });
    fs.renameSync(live, outgoing);
    try {
      fs.renameSync(incoming, live);
    } catch (reason) {
      fs.renameSync(outgoing, live);
      throw reason;
    }
    fs.rmSync(outgoing, { recursive: true, force: true });
  } finally {
    fs.rmSync(incoming, { recursive: true, force: true });
  }
}

/** Moves a book's backups to its place in the Deleted bin, or back from it. */
export function moveBackups(root: string, id: string, binned: string, back = false): void {
  const shelf = shelfOf(root, id);
  const [from, to] = back ? [binned, shelf] : [shelf, binned];
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(from, to);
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
