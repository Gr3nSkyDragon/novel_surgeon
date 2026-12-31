import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Folders outside the books folder: books the writer opened from somewhere
 * else, and the place they chose for backups. Both are remembered in small
 * files beside the books.
 */
const OUTSIDE = "outside-books.json";
const PLACE = "backup-place.json";
/** The folder made inside the one the writer picks, so dated copies never lie loose among their other files. */
const NAME = "Novel Surgeon Backups";

/** Books from elsewhere have an id no book in the library can have. */
export const isOutside = (id: string): boolean => id.startsWith("~");

function read(file: string): Record<string, unknown> {
  try {
    const value = JSON.parse(fs.readFileSync(file, "utf8")) as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function write(file: string, value: object): void {
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(`${file}.tmp`, file);
}

/** Whether a folder is another one, or somewhere in it. */
export function within(folder: string, parent: string): boolean {
  const real = (at: string) => (fs.existsSync(at) ? fs.realpathSync(at) : path.resolve(at));
  const rel = path.relative(real(parent), real(folder));
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

export const isFolder = (folder: string) => path.isAbsolute(folder) && fs.existsSync(folder) && fs.statSync(folder).isDirectory();

/** Where a book is, in the library or not. */
export function bookFolder(root: string, id: string): string {
  if (!isOutside(id)) return path.join(root, id);
  const folder = read(path.join(root, OUTSIDE))[id];
  if (typeof folder !== "string") throw new Error("That project folder is missing.");
  return folder;
}

/** Remembers a book the writer opened from another folder. One that is in the library after all keeps its own id. */
export function openOutside(root: string, folder: string): string {
  if (!isFolder(folder) || !fs.existsSync(path.join(folder, "project.json"))) throw new Error("There is no Novel Surgeon book in that folder.");
  const real = fs.realpathSync(folder);
  if (path.dirname(real) === fs.realpathSync(root)) return path.basename(real);
  const name = path.basename(real).replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) || "Book";
  const id = `~${name}-${crypto.createHash("sha256").update(real).digest("hex").slice(0, 8)}`;
  const file = path.join(root, OUTSIDE);
  const known = read(file);
  if (known[id] !== real) write(file, { ...known, [id]: real });
  return id;
}

/* ---------- Where backups go ---------- */

type Place = {
  /** The folder the writer chose. Without one, backups stay beside the books. */
  folder: string | null;
  /** Folders chosen before, whose copies can still be restored. */
  before: string[];
};

function readPlace(root: string): Place {
  const { folder, before } = read(path.join(root, PLACE));
  return { folder: typeof folder === "string" ? folder : null, before: Array.isArray(before) ? before.filter((at): at is string => typeof at === "string") : [] };
}

const homeIn = (folder: string) => (path.basename(folder) === NAME ? folder : path.join(folder, NAME));

export type PlaceStatus = { folder: string | null; found: boolean };

export function backupPlace(root: string): PlaceStatus {
  const { folder } = readPlace(root);
  return { folder: folder && homeIn(folder), found: !folder || isFolder(folder) };
}

/** The chosen folder first, then the ones before it: only those that can be reached now. A drive may be unplugged. */
export function chosenHomes(root: string): { now: string | null; before: string[] } {
  const { folder, before } = readPlace(root);
  return { now: folder && isFolder(folder) ? homeIn(folder) : null, before: before.filter(isFolder).map(homeIn) };
}

export function choosePlace(root: string, folder: string | null): PlaceStatus {
  const { folder: old, before } = readPlace(root);
  if (folder !== null) {
    if (!isFolder(folder)) throw new Error("That folder can’t be found.");
    if (within(folder, root)) throw new Error("That is in your books folder. Choose one somewhere else.");
    for (let at = path.resolve(folder); ; at = path.dirname(at)) {
      if (fs.existsSync(path.join(at, "project.json"))) throw new Error("That is inside a book. Choose another folder.");
      if (at === path.dirname(at)) break;
    }
    // Better to hear now than after a week without backups that nothing can be written there.
    try {
      const home = homeIn(folder);
      fs.mkdirSync(home, { recursive: true });
      const trial = path.join(home, `.trial-${process.pid}`);
      fs.writeFileSync(trial, "");
      fs.rmSync(trial);
    } catch {
      throw new Error("Novel Surgeon can’t write in that folder. Choose another.");
    }
  }
  const earlier = [...new Set([...(old ? [old] : []), ...before])].filter((at) => at !== folder);
  write(path.join(root, PLACE), { folder, before: earlier });
  return backupPlace(root);
}
