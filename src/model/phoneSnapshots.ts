import { readSnapshotFile } from "../storage/snapshots";
import { hash } from "./phone";
import { weigh } from "./phoneBible";
import type { PhoneMarks } from "./types";

/** Snapshot files by their path in the book's folder. */
export type SnapshotFiles = Record<string, string>;
export const filesByPath = (files: { path: string; text: string }[]): SnapshotFiles => Object.fromEntries(files.map(({ path, text }) => [path, text]));

/** Marks a book whose snapshots the phone has seen. */
const SNAPSHOTS = "snapshots";
const mark = (path: string) => `snapshot:${path.split("/").pop()!.replace(/\.md$/, "")}`;
const nameOf = (path: string, text: string) => readSnapshotFile(path, text)?.name;

/** The words in a snapshot never change, so its name is all there is to compare. */
export function snapshotMarks(files: SnapshotFiles): PhoneMarks {
  return { [SNAPSHOTS]: { text: "1", title: "" }, ...Object.fromEntries(Object.entries(files).map(([path, text]) => [mark(path), { text: hash((nameOf(path, text) ?? "").trim()), title: "" }])) };
}

/** Snapshots taken or renamed in the other place: the files to write here. One deleted here stays deleted, and none is ever removed. */
export function takeSnapshots(here: SnapshotFiles, theirs: SnapshotFiles, base: PhoneMarks, brought: PhoneMarks): { write: SnapshotFiles; news: string[] } {
  const write: SnapshotFiles = {};
  let [added, renamed] = [0, 0];
  if (!base[SNAPSHOTS]) return { write, news: [] };
  for (const [path, text] of Object.entries(theirs)) {
    const name = nameOf(path, text);
    if (name === undefined) continue;
    if (here[path] === undefined) {
      if (base[mark(path)] || brought[mark(path)]) continue;
      write[path] = text;
      brought[mark(path)] = { text: hash(name.trim()), title: "" };
      added += 1;
    } else if (weigh(mark(path), name, nameOf(path, here[path]) ?? "", base, brought, hash) === "take") {
      write[path] = text;
      renamed += 1;
    }
  }
  const many = (count: number, done: string) => (count ? [`${count} snapshot${count === 1 ? "" : "s"} ${done}`] : []);
  return { write, news: [...many(added, "added"), ...many(renamed, "renamed")] };
}
