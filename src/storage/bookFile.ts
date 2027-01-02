import { t, tn } from "../i18n";
import { parseProject } from "../model/project";
import { HISTORY_FILE } from "../model/history";
import { ASSETS_DIR, BLUEPENCIL_FILE, CHAPTERS_DIR, PROJECT_FILE, type Project } from "../model/types";
import { RESEARCH_DIR, researchOf } from "../model/research";
import { SNAPSHOTS_DIR, snapshotFiles } from "./snapshots";
import type { ProjectStore } from "./store";

/**
 * A whole book in one file, for opening in another copy of Novel Surgeon: its
 * folder, zipped. Unzipped by hand it is the same folder of Markdown chapters.
 */
export const BOOK_FILE_EXTENSION = ".novelsurgeon";

/** The only files a book has. Anything else in a zip is left out. */
const BELONGS = new RegExp(`^(?:${[PROJECT_FILE, BLUEPENCIL_FILE, HISTORY_FILE].map((name) => name.replace(".", "\\.")).join("|")}|${CHAPTERS_DIR}/(?:cut/)?[^/\\\\:]+\\.md|${ASSETS_DIR}/[^/\\\\:]+|${SNAPSHOTS_DIR}/[\\w-]+/[\\w-]+\\.md|${RESEARCH_DIR}/[0-9a-f]{24}\\.[a-z0-9]+)$`);

const TOO_BIG = 2 * 1024 * 1024 * 1024;

/** Reads everything the book has saved. Save it first. A copy for the phone goes without what only the desktop has a use for. `desk` is the desktop it leaves from. */
export async function packBook(store: ProjectStore, project: Project, { phone = false, desk, without = [] }: { phone?: boolean; desk?: string; /** Pictures and fonts not to send. */ without?: string[] } = {}): Promise<Uint8Array> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const texts = [PROJECT_FILE, BLUEPENCIL_FILE, HISTORY_FILE, ...project.chapters.map((chapter) => `${CHAPTERS_DIR}/${chapter.filename}`)];
  for (const path of texts) {
    const text = await store.readText(path);
    if (text !== null) zip.file(path, path === PROJECT_FILE ? leaving(text, phone, desk) : text);
    else if (path.startsWith(CHAPTERS_DIR) || path === PROJECT_FILE) throw new Error(t("{path} could not be read, so the project was not exported.", { path }));
  }
  for (const name of await store.list(ASSETS_DIR)) {
    const path = `${ASSETS_DIR}/${name}`;
    if (!BELONGS.test(path) || without.includes(path)) continue;
    const contents = (await store.readBytes(path)) ?? (await store.readText(path));
    if (contents !== null) zip.file(path, contents);
  }
  for (const { path, text } of await snapshotFiles(store, project.chapters.map((chapter) => chapter.id))) if (BELONGS.test(path)) zip.file(path, text);
  if (!phone) {
    for (const { file } of researchOf(project)) {
      const bytes = file ? await store.readBytes(file) : null;
      if (bytes) zip.file(file!, bytes);
    }
  }
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

/** The project file as it leaves. For the phone it goes without the earlier words that revision passes and other versions keep: those stay on the desktop. */
function leaving(raw: string, phone: boolean, desk: string | undefined): string {
  if (!phone && !desk) return raw;
  const { revision, versions, ...rest } = JSON.parse(raw) as Project;
  return JSON.stringify({ ...rest, ...(phone ? {} : { revision, versions }), ...(desk ? { phone: { brought: rest.phone?.brought, desk } } : {}) }, null, 2);
}

export type BookFile = { project: Project; files: { path: string; bytes: Uint8Array }[] };

/** Opens an exported book, or a zip of a book's folder, and checks that it is all there. */
export async function unpackBook(data: ArrayBuffer | Uint8Array): Promise<BookFile> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(data).catch(() => {
    throw new Error(t("That file is not a Novel Surgeon project."));
  });
  const entries = Object.values(zip.files).filter((entry) => !entry.dir);
  // A folder zipped by hand may have everything one level down.
  const main = entries.filter((entry) => entry.name.split("/").pop() === PROJECT_FILE).sort((left, right) => left.name.length - right.name.length)[0];
  if (!main) throw new Error(t("That file is not a Novel Surgeon project."));
  const root = main.name.slice(0, -PROJECT_FILE.length);
  const files: BookFile["files"] = [];
  let size = 0;
  for (const entry of entries) {
    if (!entry.name.startsWith(root)) continue;
    const path = entry.name.slice(root.length);
    if (!BELONGS.test(path) || path.split("/").includes("..")) continue;
    const bytes = await entry.async("uint8array");
    size += bytes.length;
    if (size > TOO_BIG) throw new Error(t("That project is too large to import."));
    files.push({ path, bytes });
  }
  const read = (path: string) => files.find((file) => file.path === path);
  const project = parseProject(new TextDecoder().decode(read(PROJECT_FILE)!.bytes));
  const missing = project.chapters.filter((chapter) => !read(`${CHAPTERS_DIR}/${chapter.filename}`));
  if (missing.length) throw new Error(t("That project is missing {x}, so it was not imported.", { x: tn(missing.length, "the chapter “{title}”", "{missing} chapters", { title: missing[0].title, missing: missing.length }) }));
  return { project, files };
}

export async function writeBook(store: ProjectStore, files: BookFile["files"]): Promise<void> {
  // The project file goes last: until then the folder does not count as a book.
  const ordered = [...files].sort((left, right) => Number(left.path === PROJECT_FILE) - Number(right.path === PROJECT_FILE));
  for (const { path, bytes } of ordered) {
    if (path.startsWith(`${ASSETS_DIR}/`) || path.startsWith(`${RESEARCH_DIR}/`)) await store.writeBytes(path, bytes);
    else await store.writeText(path, new TextDecoder().decode(bytes));
  }
}
