import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { keptBackups } from "../../src/model/keptBackups";
import { hashBytes } from "../../src/storage/store";
import { contentsOf, copyName, folderName, isDue, isFolderOf, pagesOf, readCopy, readCopyName, titleOf, worthKeeping, writeCopy, type Copy } from "./model/copies";
import type { Doc } from "./model/docs";
import { pictureBytes, picturesNamed, returnPicture } from "./pictures";
import { allSnapshots, returnSnapshots } from "./snaps";
import { toBase64 } from "./voice/wav";

/**
 * Automatic backups, in a folder of their own that the phone's file app can
 * open. On Android it outlives the app. Before Android 11 that folder takes a
 * permission, so there the copies are in the app's own space instead.
 */
const HOME = "Apprentice Backups";
const PLACES = [Directory.Documents, Directory.Data];
/** Fewer than on the desktop: each has the pictures added here. */
const KEEP = { newest: 3, days: 7, weeks: 4 };

/** One in the list. */
export type Kept = { place: Directory; path: string; folder: string; title: string; stamp: string; at: number; count: number; of: string };

/** The last copy of each project, so an unchanged one isn't copied again. `writing` is a file that was cut short if it is still here at the next one. */
type Log = { last: Record<string, { at: number; print: string }>; writing?: { place: Directory; path: string }; failed?: boolean };
const KEY = "novel-surgeon-mobile.backups";
function log(): Log {
  try {
    return { last: {}, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Log>) };
  } catch {
    return { last: {} };
  }
}
function note(patch: Partial<Log>): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...log(), ...patch }));
  } catch {
    // Only means a copy may be made twice.
  }
}
export const lastFailed = () => !!log().failed;

const filesIn = async (place: Directory, path: string) => (await Filesystem.readdir({ directory: place, path }).catch(() => ({ files: [] }))).files;
const drop = ({ place, path }: { place: Directory; path: string }) => Filesystem.deleteFile({ directory: place, path }).catch(() => {});

/** Every copy on this phone, newest first. */
export async function listCopies(): Promise<Kept[]> {
  const found: Kept[] = [];
  for (const place of PLACES) {
    for (const { name: folder, type } of await filesIn(place, HOME)) {
      if (type !== "directory") continue;
      for (const { name } of await filesIn(place, `${HOME}/${folder}`)) {
        const about = readCopyName(name);
        const path = `${HOME}/${folder}/${name}`;
        if (about) found.push({ place, path, folder, title: folder.replace(/ \([^()]*\)$/, ""), stamp: path, ...about });
      }
    }
  }
  return found.sort((left, right) => right.at - left.at);
}
export const copiesOf = (list: Kept[], project: string) => list.filter((copy) => isFolderOf(copy.folder, project));

async function write(copy: Copy): Promise<void> {
  const data = await toBase64(new Blob([await writeCopy(copy, await pictureBytes(picturesNamed(copy.docs)))]));
  let trouble: unknown;
  for (const place of PLACES) {
    const folder = (await filesIn(place, HOME)).find((item) => item.type === "directory" && isFolderOf(item.name, copy.project))?.name ?? folderName(copy.title, copy.project);
    const path = `${HOME}/${folder}/${copyName(copy)}`;
    note({ writing: { place, path } });
    try {
      await Filesystem.writeFile({ directory: place, path, data, recursive: true });
      note({ writing: undefined });
      return;
    } catch (reason) {
      trouble = reason;
      await drop({ place, path });
    }
  }
  throw trouble;
}

let queue: Promise<unknown> = Promise.resolve();

/** Copies the projects that have changed since their last one, and are due. `now` doesn't wait until they are. Gives back how many it made. */
export function backUp(docs: Doc[], { now = false } = {}): Promise<number> {
  const run = queue.then(async () => {
    const { writing } = log();
    if (writing) {
      await drop(writing);
      note({ writing: undefined });
    }
    let made = 0;
    let trouble: unknown;
    for (const project of worthKeeping(docs)) {
      const at = Date.now();
      const last = log().last[project];
      if (!now && !isDue(last?.at, at)) continue;
      try {
        const copy: Copy = { project, title: titleOf(docs, project), at, docs: pagesOf(docs, project), snapshots: await allSnapshots(project) };
        const print = await hashBytes(new TextEncoder().encode(contentsOf(copy)));
        if (print === last?.print) continue;
        await write(copy);
        note({ last: { ...log().last, [project]: { at, print } } });
        made += 1;
        const all = copiesOf(await listCopies(), project);
        const kept = keptBackups(all, at, KEEP);
        for (const old of all) if (!kept.has(old.stamp)) await drop(old);
      } catch (reason) {
        trouble = reason;
      }
    }
    note({ failed: !!trouble });
    if (trouble) throw new Error("Couldn't save a backup. This phone may be out of room.");
    return made;
  });
  queue = run.catch(() => {});
  return run;
}

export async function openCopy({ place, path }: Kept) {
  const { data } = await Filesystem.readFile({ directory: place, path });
  const file = typeof data === "string" ? await (await fetch(`data:application/octet-stream;base64,${data}`)).blob() : data;
  const copy = await readCopy(file);
  if (!copy) throw new Error("That backup can't be read.");
  return copy;
}

/** What a copy has that isn't kept with the pages. Before its pages, so a picture is there when they show it. */
export async function returnRest(copy: NonNullable<Awaited<ReturnType<typeof readCopy>>>): Promise<void> {
  for (const { path, bytes } of copy.pictures) await returnPicture(path, bytes);
  if (Object.keys(copy.snapshots).length) await returnSnapshots(copy.project, copy.snapshots);
}

export const deleteCopy = async (copy: Kept) => {
  await Filesystem.deleteFile({ directory: copy.place, path: copy.path });
  // With its last copy gone, a project is copied again even if nothing has changed.
  const { last } = log();
  const left = await listCopies();
  note({ last: Object.fromEntries(Object.entries(last).filter(([project]) => copiesOf(left, project).length)) });
};

export async function shareCopy(copy: Kept): Promise<void> {
  const { uri } = await Filesystem.getUri({ directory: copy.place, path: copy.path });
  await Share.share({ title: copy.title, files: [uri] });
}

/** Where to look for them outside the app. */
export function whereKept(list: Kept[]): string {
  if (Capacitor.getPlatform() === "ios") return "They are in the Files app, under On My iPhone > Apprentice > Apprentice Backups. Deleting Apprentice deletes them too, so share one now and then to keep it somewhere else.";
  if (list.some((copy) => copy.place === Directory.Documents) || !list.length) return "They are in this phone's Documents folder, in Apprentice Backups, and stay there if Apprentice is deleted. Share one now and then to keep it off this phone.";
  return "They are inside the app on this phone, and go if Apprentice is deleted. Share one now and then to keep it somewhere else.";
}
