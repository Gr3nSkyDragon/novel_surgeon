import { t, tn } from "../../../src/i18n";
import { wordCount } from "../../../src/model/markdown";
import { MODES, hasWork, type Doc, type WriteDoc } from "./docs";
import { foldIn } from "./pages";
import { bookFile } from "./book";
import { LOOSE, booksIn, projectOf } from "./projects";

/**
 * A backup: one project, as a file. The desktop opens it as the book it is.
 * Beside the book it has every page exactly as it was here, which is what the
 * phone puts back.
 */
export type Copy = { project: string; title: string; at: number; docs: Doc[]; snapshots: Record<string, string | null> };
type Picture = { path: string; bytes: Uint8Array };

/** The phone's own part of the file. The desktop takes no notice of it. */
const PAGES = "apprentice.json";
const PICTURE = /^assets\/[^/\\:]+\.jpg$/;
export const COPY_EXTENSION = ".novelsurgeon";

export const pagesOf = (docs: Doc[], project: string) => docs.filter((doc) => projectOf(doc) === project);
/** The projects with anything in them, and the loose pages when there are some. */
export const worthKeeping = (docs: Doc[]): string[] => [...new Set(docs.filter(hasWork).map(projectOf))];
export const titleOf = (docs: Doc[], project: string) => (project === LOOSE ? t("Loose pages") : booksIn(docs).find((book) => book.id === project)?.title.trim() || t("Untitled project"));

/** Changes when anything written does, and not when a chapter is only looked at. */
export const contentsOf = ({ docs, snapshots }: Pick<Copy, "docs" | "snapshots">): string =>
  JSON.stringify([docs.map((doc) => (doc.mode === "write" ? { ...doc, at: "" } : doc)).sort((a, b) => (a.id < b.id ? -1 : 1)), Object.entries(snapshots).sort(([a], [b]) => (a < b ? -1 : 1))]);

export async function writeCopy(copy: Copy, pictures: Picture[]): Promise<Uint8Array<ArrayBuffer>> {
  const { default: JSZip } = await import("jszip");
  const book = copy.docs.find((doc): doc is WriteDoc => doc.mode === "write");
  const snapshots = Object.fromEntries(Object.entries(copy.snapshots).filter((pair): pair is [string, string] => pair[1] !== null));
  // The pages themselves matter most: they are kept even if no book can be made of them.
  const made = book && (await bookFile(foldIn(book, copy.docs), copy.title, null, pictures, snapshots).catch(() => null));
  const zip = made ? await JSZip.loadAsync(made) : new JSZip();
  for (const { path, bytes } of pictures) if (!zip.file(path)) zip.file(path, bytes);
  zip.file(PAGES, JSON.stringify({ version: 1, ...copy }));
  return new Uint8Array(await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }));
}

/** What is in a backup. Null for any other file, such as a book from the desktop. */
export async function readCopy(file: Blob): Promise<(Copy & { pictures: { path: string; bytes: Uint8Array<ArrayBuffer> }[] }) | null> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await file.arrayBuffer()).catch(() => null);
  const pages = await zip?.file(PAGES)?.async("string");
  if (!zip || !pages) return null;
  const copy = JSON.parse(pages) as Copy;
  const whole = typeof copy.project === "string" && Array.isArray(copy.docs) && copy.docs.length > 0 && copy.docs.every((doc) => typeof doc?.id === "string" && MODES.includes(doc.mode) && projectOf(doc) === copy.project);
  if (!whole || (copy.project !== LOOSE && !booksIn(copy.docs).length)) throw new Error(t("That backup can't be read."));
  const pictures = await Promise.all(Object.values(zip.files).filter((entry) => !entry.dir && PICTURE.test(entry.name)).map(async (entry) => ({ path: entry.name, bytes: new Uint8Array(await entry.async("uint8array")) })));
  return { project: copy.project, title: String(copy.title), at: Number(copy.at), docs: copy.docs, snapshots: copy.snapshots ?? {}, pictures };
}

const two = (value: number) => String(value).padStart(2, "0");

/** One folder for each project. The end of its id tells it from another of the same name, and finds it again when it is renamed. */
export function folderName(title: string, project: string): string {
  const safe = title.replace(/[^\p{L}\p{N} _'’-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 60).trim() || t("Untitled project");
  return project === LOOSE ? safe : `${safe} (${project.slice(-8)})`;
}
export const isFolderOf = (folder: string, project: string) => (project === LOOSE ? folder === "Loose pages" : folder.endsWith(`(${project.slice(-8)})`));

/** When it was made and how much is in it, so a list needs no file opened. */
export function copyName({ docs, at }: Pick<Copy, "docs" | "at">): string {
  const day = new Date(at);
  const [book] = booksIn(docs);
  const pages = docs.filter(hasWork).length;
  const words = book ? book.project.chapters.reduce((sum, chapter) => sum + wordCount(book.texts[chapter.id] ?? ""), 0) : 0;
  const much = book ? tn(words, "{words} word", "{words} words", { words }) : tn(pages, "{pages} page", "{pages} pages", { pages });
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())} ${two(day.getHours())}-${two(day.getMinutes())}-${two(day.getSeconds())} (${much})${COPY_EXTENSION}`;
}
/** Null for a file that isn't one of ours. */
export function readCopyName(name: string): { at: number; count: number; of: string } | null {
  const found = /^(\d{4})-(\d\d)-(\d\d) (\d\d)-(\d\d)-(\d\d) \((\d+) (words?|pages?)\)\.novelsurgeon$/.exec(name);
  if (!found) return null;
  const [year, month, day, hour, minute, second, count] = found.slice(1, 8).map(Number);
  return { at: new Date(year, month - 1, day, hour, minute, second).getTime(), count, of: found[8] };
}

const HOUR = 60 * 60 * 1000;
/** A changed project gets a copy on a new day, or an hour after its last. */
export const isDue = (last: number | undefined, now: number) => !last || now - last >= HOUR || now < last || new Date(last).toDateString() !== new Date(now).toDateString();
