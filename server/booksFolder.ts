import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chosenHomes, isFolder, within } from "./places.ts";

/**
 * Where the books are kept: in Documents, or in a folder the writer chose.
 * The choice can't be remembered beside the books, so it has a small file of
 * its own among this computer's app settings.
 */
const NAME = "Novel Surgeon";

/** NOVEL_SURGEON_PLACE names another file (for testing). With only NOVEL_SURGEON_LIBRARY set, the folder can't be changed. */
function choiceFile(): string | null {
  if (process.env.NOVEL_SURGEON_PLACE) return process.env.NOVEL_SURGEON_PLACE;
  if (process.env.NOVEL_SURGEON_LIBRARY) return null;
  const home =
    process.platform === "win32"
      ? process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming")
      : process.platform === "darwin"
        ? path.join(os.homedir(), "Library", "Application Support")
        : process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  return path.join(home, "Novel Surgeon Books", "books-folder.json");
}

function chosen(): string | null {
  const file = choiceFile();
  if (!file || !fs.existsSync(file)) return null;
  // One that is there but can't be read is a problem to hear about, not a reason to show an empty library.
  const { folder } = JSON.parse(fs.readFileSync(file, "utf8")) as { folder?: unknown };
  return typeof folder === "string" ? folder : null;
}

function remember(folder: string | null): void {
  const file = choiceFile();
  if (!file) throw new Error("The books folder can’t be changed here.");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify({ folder }, null, 2)}\n`);
  fs.renameSync(`${file}.tmp`, file);
}

/** Without a choice. NOVEL_SURGEON_LIBRARY points the desk at another folder (for testing with throwaway books). */
function usual(): string {
  if (process.env.NOVEL_SURGEON_LIBRARY) return process.env.NOVEL_SURGEON_LIBRARY;
  const root = path.join(documentsDir(), NAME);
  // The app used to be called Bookplate. Books already in that folder stay where they are.
  const old = path.join(documentsDir(), "Bookplate");
  return !fs.existsSync(root) && fs.existsSync(old) ? old : root;
}

function documentsDir(): string {
  const oneDrive = process.env.OneDrive;
  if (oneDrive) {
    const oneDriveDocs = path.join(oneDrive, "Documents");
    if (fs.existsSync(oneDriveDocs)) return oneDriveDocs;
  }
  return (process.platform === "linux" && linuxDocuments()) || path.join(os.homedir(), "Documents");
}

/** Linux names the folder in the writer's language, and notes where it is. */
export function linuxDocuments(home = os.homedir(), config = process.env.XDG_CONFIG_HOME || path.join(home, ".config")): string | null {
  let noted: string;
  try {
    noted = fs.readFileSync(path.join(config, "user-dirs.dirs"), "utf8");
  } catch {
    return null;
  }
  const folder = /^\s*XDG_DOCUMENTS_DIR="(.+)"\s*$/m.exec(noted)?.[1].replace(/^\$HOME(?=\/|$)/, home).replace(/\\(.)/g, "$1");
  // The home folder itself stands for having none.
  return folder && path.isAbsolute(folder) && path.resolve(folder) !== path.resolve(home) ? folder : null;
}

export const libraryRoot = (): string => chosen() ?? usual();

/** The books folder, made if it is the usual one. A chosen one that is gone is most likely on a drive that isn't connected, so no empty one takes its place. */
export function openRoot(): string {
  const root = libraryRoot();
  if (chosen() && !isFolder(root)) throw new Error(`Can’t reach your books in ${root}. Connect that drive, or choose the folder again in Settings.`);
  fs.mkdirSync(root, { recursive: true });
  return root;
}

export type BooksFolder = { folder: string; found: boolean; usual: boolean };

export const booksFolder = (): BooksFolder => ({ folder: libraryRoot(), found: !chosen() || isFolder(libraryRoot()), usual: !chosen() });

const booksIn = (folder: string): number =>
  isFolder(folder) ? fs.readdirSync(folder, { withFileTypes: true }).filter((entry) => entry.isDirectory() && fs.existsSync(path.join(folder, entry.name, "project.json"))).length : 0;

/** Whether a folder has been a books folder, even one with no books in it now. */
const isLibrary = (folder: string): boolean => booksIn(folder) > 0 || ["shelves.json", "settings.json"].some((name) => fs.existsSync(path.join(folder, name)));

/** The folder that would hold the books, how many are already there, and how many would move. */
export type BooksPlan = { folder: string; there: number; library: boolean; here: number };

export function planBooks(picked: string | null): BooksPlan {
  const root = libraryRoot();
  let folder = usual();
  if (picked !== null) {
    if (!isFolder(picked)) throw new Error("That folder can’t be found.");
    const real = fs.realpathSync(picked);
    folder = path.basename(real) === NAME || isLibrary(real) ? real : path.join(real, NAME);
  }
  if (path.resolve(folder) === path.resolve(root) || (fs.existsSync(folder) && fs.existsSync(root) && fs.realpathSync(folder) === fs.realpathSync(root))) throw new Error("Your books are already there.");
  if (within(folder, root)) throw new Error("That is inside your books folder. Choose one somewhere else.");
  if (within(root, folder) && fs.existsSync(folder)) throw new Error("Your books folder is inside that one. Choose another folder.");
  for (let at = path.resolve(folder); ; at = path.dirname(at)) {
    if (fs.existsSync(path.join(at, "project.json"))) throw new Error("That is inside a book. Choose another folder.");
    if (at === path.dirname(at)) break;
  }
  const { now, before } = chosenHomes(root);
  if ([...(now ? [now] : []), ...before].some((home) => within(folder, home) || (fs.existsSync(folder) && within(home, folder)))) throw new Error("Your backups are kept there. Choose another folder.");
  const library = isFolder(folder) && isLibrary(folder);
  if (!library && fs.existsSync(folder) && (!isFolder(folder) || fs.readdirSync(folder).length)) throw new Error(`There are other files in ${folder}. Choose another folder.`);
  return { folder, there: booksIn(folder), library, here: booksIn(root) };
}

/** Uses a folder that already holds books, or starts an empty one. The books in use until now stay where they are. */
export function useBooks(picked: string | null): BooksFolder {
  const { folder } = planBooks(picked);
  makeWritable(folder);
  remember(picked === null ? null : folder);
  return booksFolder();
}

function makeWritable(folder: string): void {
  try {
    fs.mkdirSync(folder, { recursive: true });
    const trial = path.join(folder, `.trial-${process.pid}`);
    fs.writeFileSync(trial, "");
    fs.rmSync(trial);
  } catch {
    throw new Error("Novel Surgeon can’t write in that folder. Choose another.");
  }
}

const codeOf = (reason: unknown): string | undefined => (reason as NodeJS.ErrnoException).code;

/**
 * Moves everything to another folder. On the same drive that is one rename.
 * To another drive, every file is copied and compared before the new folder is
 * used, and only then is the old one removed. Nothing may be saved meanwhile.
 */
export async function moveBooks(picked: string | null, rename: (from: string, to: string) => void = fs.renameSync): Promise<BooksFolder & { left?: string }> {
  const root = openRoot();
  const { folder, library } = planBooks(picked);
  if (library) throw new Error("There are already books in that folder.");
  makeWritable(path.dirname(folder));
  // Empty, or it would have been turned away.
  if (fs.existsSync(folder)) fs.rmdirSync(folder);
  const choice = picked === null ? null : folder;
  try {
    rename(root, folder);
    try {
      remember(choice);
    } catch (reason) {
      rename(folder, root);
      throw reason;
    }
    return booksFolder();
  } catch (reason) {
    if (["EBUSY", "EPERM", "EACCES"].includes(codeOf(reason) ?? "")) throw new Error("Another program is using a file in your books folder. Close it, then try again.");
    if (codeOf(reason) !== "EXDEV") throw reason;
  }
  const partial = `${folder} (moving)`;
  await fs.promises.rm(partial, { recursive: true, force: true });
  try {
    await copyChecked(root, partial);
    await fs.promises.rename(partial, folder);
    try {
      remember(choice);
    } catch (reason) {
      await fs.promises.rename(folder, partial);
      throw reason;
    }
  } catch (reason) {
    await fs.promises.rm(partial, { recursive: true, force: true });
    throw codeOf(reason) === "ENOSPC" ? new Error("There isn’t enough room on that drive. Your books are still where they were.") : reason;
  }
  try {
    await fs.promises.rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    return booksFolder();
  } catch {
    // The books are safely in their new place: what is left is a spare copy.
    return { ...booksFolder(), left: root };
  }
}

async function digest(file: string): Promise<string> {
  const hash = crypto.createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}

async function copyChecked(from: string, to: string): Promise<void> {
  await fs.promises.mkdir(to, { recursive: true });
  for (const entry of await fs.promises.readdir(from, { withFileTypes: true })) {
    const [source, target] = [path.join(from, entry.name), path.join(to, entry.name)];
    if (entry.isDirectory()) await copyChecked(source, target);
    else if (entry.isSymbolicLink()) await fs.promises.symlink(await fs.promises.readlink(source), target);
    else {
      await fs.promises.copyFile(source, target);
      if ((await digest(source)) !== (await digest(target))) throw new Error(`${entry.name} could not be copied. Your books are still where they were.`);
      // The shelf goes by when each file was last changed.
      const { atime, mtime } = await fs.promises.stat(source);
      await fs.promises.utimes(target, atime, mtime);
    }
  }
}
