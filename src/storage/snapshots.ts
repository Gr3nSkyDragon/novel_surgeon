import { t } from "../i18n";
import { createId } from "../model/ids";
import { wordCount } from "../model/markdown";
import type { ProjectStore } from "./store";

/**
 * Snapshots: a chapter's words as they were at a moment, under a name. Each is
 * a Markdown file of its own, snapshots/<chapter>/<snapshot>.md, so taking one
 * never touches another, and they can be read without the app. They are not in
 * project.json: undo never removes one, and a big book saves as fast as ever.
 */
export const SNAPSHOTS_DIR = "snapshots";
/** The name of the ones taken when a copy goes out for review. */
export const REVIEW_SNAPSHOT = t("Sent for review");

export type Snapshot = { id: string; name: string; /** Milliseconds since the epoch. */ at: number; words: number; prose: string };

/** Only what is safe in a file name on every system. */
const safe = (id: string) => id.replace(/[^\w-]/g, "_");
const folder = (chapterId: string) => `${SNAPSHOTS_DIR}/${safe(chapterId)}`;
export const snapshotPath = (chapterId: string, id: string) => `${folder(chapterId)}/${safe(id)}.md`;

const HEAD = /^\uFEFF?<!--\s*snapshot:\s*(\{.*?\})\s*-->\r?\n?/;

export function writeSnapshotFile({ name, at, prose }: Pick<Snapshot, "name" | "at" | "prose">): string {
  // Escaped so that a name can't end the comment it is in.
  const head = JSON.stringify({ name, at }).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/\}(?!$)/g, "\\u007d");
  return `<!-- snapshot: ${head} -->\n\n${prose.trim()}\n`;
}

/** Null for a file that is not a snapshot. */
export function readSnapshotFile(id: string, raw: string): Snapshot | null {
  const head = HEAD.exec(raw);
  if (!head) return null;
  try {
    const { name, at } = JSON.parse(head[1]) as { name?: unknown; at?: unknown };
    const prose = raw.slice(head[0].length).trim();
    return { id, name: typeof name === "string" ? name : "", at: typeof at === "number" ? at : 0, words: wordCount(prose), prose };
  } catch {
    return null;
  }
}

/** A chapter's snapshots, newest first. */
export async function listSnapshots(store: ProjectStore, chapterId: string): Promise<Snapshot[]> {
  const names = (await store.list(folder(chapterId))).filter((name) => name.endsWith(".md"));
  const read = await Promise.all(
    names.map(async (name) => {
      const raw = await store.readText(`${folder(chapterId)}/${name}`);
      return raw === null ? null : readSnapshotFile(name.slice(0, -3), raw);
    }),
  );
  return read.filter((item): item is Snapshot => !!item).sort((left, right) => right.at - left.at);
}

export async function saveSnapshot(store: ProjectStore, chapterId: string, name: string, prose: string, at = Date.now()): Promise<Snapshot> {
  const snapshot = { id: createId("snap"), name: name.trim(), at, words: wordCount(prose), prose: prose.trim() };
  await store.writeText(snapshotPath(chapterId, snapshot.id), writeSnapshotFile(snapshot));
  return snapshot;
}

/** Saves several chapters at once, leaving out empty ones and any whose newest snapshot already says the same. Returns how many were saved. `always` saves one under this name even where another says the same. */
export async function snapshotChapters(store: ProjectStore, texts: Record<string, string>, chapterIds: string[], name: string, always = false): Promise<number> {
  const at = Date.now();
  const saved = await Promise.all(
    chapterIds.map(async (id) => {
      const prose = (texts[id] ?? "").trim();
      if (!prose) return 0;
      const last = (await listSnapshots(store, id))[0];
      if (last?.prose === prose && (!always || last.name === name)) return 0;
      await saveSnapshot(store, id, name, prose, at);
      return 1;
    }),
  );
  return saved.reduce<number>((sum, one) => sum + one, 0);
}

export async function renameSnapshot(store: ProjectStore, chapterId: string, snapshot: Snapshot, name: string): Promise<Snapshot> {
  const next = { ...snapshot, name: name.trim() };
  await store.writeText(snapshotPath(chapterId, snapshot.id), writeSnapshotFile(next));
  return next;
}

export async function deleteSnapshot(store: ProjectStore, chapterId: string, id: string): Promise<void> {
  await store.remove(snapshotPath(chapterId, id));
}

/** Every snapshot file of these chapters, by its path in the book's folder. */
export async function snapshotFiles(store: ProjectStore, chapterIds: string[]): Promise<{ path: string; text: string }[]> {
  const files: { path: string; text: string }[] = [];
  for (const id of chapterIds) {
    for (const name of await store.list(folder(id))) {
      const path = `${folder(id)}/${name}`;
      const text = name.endsWith(".md") ? await store.readText(path) : null;
      if (text !== null) files.push({ path, text });
    }
  }
  return files;
}
