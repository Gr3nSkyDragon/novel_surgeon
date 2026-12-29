import fs from "node:fs";
import path from "node:path";
import type { LibraryReply } from "./library.ts";
import { arrangeCovers, parseArrangement, renameInArrangement, type Arrangement } from "../src/model/spareCovers.ts";
import { chosenHomes } from "./places.ts";

/**
 * Covers that wait for a book, in a folder beside the books. Each is the
 * writer's own file, untouched and under its own name, so pictures put in the
 * folder by hand show up too.
 */
const HOME = "Spare Covers";

/** The order, groups and stacks, in the same folder. */
const ARRANGEMENT = "arrangement.json";

const MIME: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif" };

const typeOf = (name: string): string | undefined => MIME[path.extname(name).toLowerCase()];

/** A book already called "Spare Covers" keeps its folder. */
function home(root: string): string {
  return path.join(root, fs.existsSync(path.join(root, HOME, "project.json")) ? "Spare Cover Pictures" : HOME);
}

const reply = (status: number, body: unknown): LibraryReply => ({ status, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

function coversIn(folder: string): string[] {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isFile() && !entry.name.startsWith(".") && typeOf(entry.name)).map((entry) => entry.name);
}

/** Written whole, then moved into place, so a crash never leaves half a picture. */
function place(file: string, fill: (temp: string) => void): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = path.join(path.dirname(file), `.${path.basename(file)}.tmp`);
  try {
    fill(temp);
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

/** A name any computer takes, with a number after it when another cover has it. */
function freeName(folder: string, wanted: string, old = ""): string {
  const ext = path.extname(wanted);
  const base = path.basename(wanted, ext).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "").replace(/\s+/g, " ").replace(/^[. ]+|[. ]+$/g, "").slice(0, 120) || "Cover";
  const safe = /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base) ? `${base} cover` : base;
  let name = `${safe}${ext}`;
  // Only the capitals changed: Windows and Mac say that name is taken, by the cover itself.
  for (let n = 2; name.toLowerCase() !== old.toLowerCase() && fs.existsSync(path.join(folder, name)); n += 1) name = `${safe} (${n})${ext}`;
  return name;
}

/** Where the covers are copied to when the writer has chosen a folder for backups. */
const mirrorOf = (root: string): string | null => {
  const { now } = chosenHomes(root);
  return now && path.join(now, HOME);
};

function mirror(root: string, name: string): void {
  const to = mirrorOf(root);
  if (!to) return;
  const [from, copy] = [path.join(home(root), name), path.join(to, name)];
  const live = fs.statSync(from);
  const kept = fs.existsSync(copy) ? fs.statSync(copy) : null;
  if (!live.size || (kept && kept.size === live.size && kept.mtimeMs >= live.mtimeMs)) return;
  place(copy, (temp) => fs.copyFileSync(from, temp));
}

function readArrangement(folder: string): Arrangement {
  try {
    return parseArrangement(JSON.parse(fs.readFileSync(path.join(folder, ARRANGEMENT), "utf8")));
  } catch {
    // None yet, or damaged: the covers are all still there, by name.
    return parseArrangement(null);
  }
}

function writeArrangement(root: string, arrangement: Arrangement): void {
  place(path.join(home(root), ARRANGEMENT), (temp) => fs.writeFileSync(temp, `${JSON.stringify(arrangement, null, 2)}\n`));
  try {
    mirror(root, ARRANGEMENT);
  } catch {
    // Copied when the app closes.
  }
}

/** Copies every cover that has no copy yet to the backup folder. One that can't be copied never stops the rest. */
export function backUpCovers(root: string): void {
  if (!mirrorOf(root)) return;
  const arranged = fs.existsSync(path.join(home(root), ARRANGEMENT)) ? [ARRANGEMENT] : [];
  for (const name of [...coversIn(home(root)), ...arranged]) {
    try {
      mirror(root, name);
    } catch {
      // Tried again the next time the app closes.
    }
  }
}

const binnedCopy = (root: string, entry: string, name: string): string | null => {
  const to = mirrorOf(root);
  return to && path.join(path.dirname(to), "Deleted", entry, name);
};

/** Moves a cover to its place in the Deleted bin, and its backup out of the way. */
export function binCover(root: string, name: string, entry: string, to: string): void {
  fs.renameSync(path.join(home(root), name), to);
  const [copy, away] = [mirrorOf(root), binnedCopy(root, entry, name)];
  try {
    if (!copy || !away || !fs.existsSync(path.join(copy, name))) return;
    fs.mkdirSync(path.dirname(away), { recursive: true });
    fs.renameSync(path.join(copy, name), away);
  } catch {
    // An extra copy does no harm.
  }
}

/** Puts a deleted cover back. */
export function unbinCover(root: string, from: string, wanted: string, entry: string): void {
  const folder = home(root);
  fs.mkdirSync(folder, { recursive: true });
  const name = freeName(folder, wanted);
  fs.renameSync(from, path.join(folder, name));
  try {
    mirror(root, name);
    const away = binnedCopy(root, entry, wanted);
    if (away) fs.rmSync(path.dirname(away), { recursive: true, force: true });
  } catch {
    // Copied when the app closes.
  }
}

/** The file of a cover, or null when there is none by that name. */
export function coverFile(root: string, name: string): string | null {
  if (!name || name.startsWith(".") || /[\\/]/.test(name) || !typeOf(name)) return null;
  const file = path.join(home(root), name);
  return fs.existsSync(file) ? file : null;
}

/** What the library knows about its books' covers. */
export type CoverBooks = {
  /** The title of the book that wears each spare cover, by the cover's name. */
  worn: () => Map<string, string>;
  /** Tells the books that wear a cover its new name. */
  renamed: (from: string, to: string) => void;
};

export async function answerCovers(root: string, method: string, name: string, body: () => Promise<unknown>, books: CoverBooks): Promise<LibraryReply> {
  const folder = home(root);
  if (!name) {
    if (method === "GET") {
      const worn = books.worn();
      const covers = coversIn(folder).map((file) => {
        const stat = fs.statSync(path.join(folder, file));
        return { name: file, at: Math.round(stat.mtimeMs), book: worn.get(file) };
      });
      covers.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
      return reply(200, { covers, arrangement: arrangeCovers(covers.map((cover) => cover.name), readArrangement(folder)) });
    }
    if (method === "PUT") {
      writeArrangement(root, parseArrangement(((await body()) as { arrangement?: unknown }).arrangement));
      return reply(200, { ok: true });
    }
    if (method === "POST") {
      const { name: wanted, contents } = (await body()) as { name?: string; contents?: string };
      const bytes = Buffer.from(contents ?? "", "base64");
      if (typeof wanted !== "string" || !typeOf(wanted) || !bytes.length) return reply(400, { error: "That is not a picture. Choose a JPEG, PNG, WebP or GIF." });
      const twin = coversIn(folder).find((file) => fs.statSync(path.join(folder, file)).size === bytes.length && fs.readFileSync(path.join(folder, file)).equals(bytes));
      if (twin) return reply(200, { name: twin, known: true });
      const added = freeName(folder, wanted);
      place(path.join(folder, added), (temp) => fs.writeFileSync(temp, bytes));
      try {
        mirror(root, added);
      } catch {
        // The backup folder is full or out of reach. It is copied when the app closes.
      }
      return reply(200, { name: added });
    }
    return reply(405, { error: "That request is not allowed." });
  }
  const file = coverFile(root, name);
  if (!file) return reply(404, { error: "That cover is gone." });
  if (method === "GET") return { status: 200, headers: { "Content-Type": typeOf(name)!, "Cache-Control": "private, max-age=31536000, immutable" }, body: fs.readFileSync(file) };
  if (method === "PUT") {
    const { title } = (await body()) as { title?: string };
    if (typeof title !== "string" || !title.trim()) return reply(400, { error: "A cover needs a name." });
    const next = freeName(folder, `${title}${path.extname(name)}`, name);
    if (next === name) return reply(200, { name });
    fs.renameSync(file, path.join(folder, next));
    books.renamed(name, next);
    if (fs.existsSync(path.join(folder, ARRANGEMENT))) writeArrangement(root, renameInArrangement(readArrangement(folder), name, next));
    try {
      const copies = mirrorOf(root);
      if (copies && fs.existsSync(path.join(copies, name))) fs.renameSync(path.join(copies, name), path.join(copies, next));
      else mirror(root, next);
    } catch {
      // Copied under the new name when the app closes.
    }
    return reply(200, { name: next });
  }
  return reply(405, { error: "That request is not allowed." });
}
