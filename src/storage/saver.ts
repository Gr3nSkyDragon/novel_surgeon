import { t } from "../i18n";
import { joinChapterFile } from "../model/markdown";
import { filenameRenames } from "../model/project";
import { upsertBluepencilToml } from "../model/toml";
import { BLUEPENCIL_FILE, CHAPTERS_DIR, PROJECT_FILE, type Project } from "../model/types";
import { applyRenames, type ProjectStore } from "./store";

export type SaveState = "saved" | "pending" | "saving" | "error";

type Snapshot = { project: Project; texts: Record<string, string> };

/**
 * Writes a project to its store in the background.
 *
 * Edits are coalesced: `schedule()` only marks the project dirty and the
 * latest snapshot is written after a short pause. Each write compares with
 * what was last written, so a board tweak sends one project.json and typing
 * sends one chapter file instead of rewriting the whole book. Writes are
 * serialized so an older save can never land after a newer one.
 */
export type Saver = {
  schedule: (delay?: number) => void;
  flush: () => Promise<void>;
  /** Marks a snapshot as already on disk (after loading or a full save). */
  prime: (snapshot: Snapshot) => void;
  dispose: () => void;
};

export function createSaver(
  store: ProjectStore,
  read: () => Snapshot | null,
  onState: (state: SaveState, error?: string) => void,
): Saver {
  let saved: Project | null = null;
  let savedProjectJson = "";
  const savedFiles = new Map<string, string>();
  let tomlChecked = false;
  let timer: number | null = null;
  let dirty = false;
  let chain: Promise<void> = Promise.resolve();
  let disposed = false;
  /** Chapters this session moved to the bin, so an undo can take them back out. */
  const trashed = new Set<string>();

  const prime = (snapshot: Snapshot) => {
    saved = snapshot.project;
    savedProjectJson = projectJson(snapshot.project);
    savedFiles.clear();
    for (const chapter of snapshot.project.chapters) {
      savedFiles.set(chapter.filename, joinChapterFile(chapter.id, snapshot.texts[chapter.id] ?? ""));
    }
    tomlChecked = true;
  };

  const write = async () => {
    if (!dirty || disposed) return;
    const snapshot = read();
    if (!snapshot) return;
    dirty = false;
    onState("saving");
    const { project, texts } = snapshot;
    if (saved) {
      // Deleted chapters leave first, before any renumbering can reuse their file names.
      for (const chapter of saved.chapters) {
        if (!project.chapters.some((item) => item.id === chapter.id)) {
          const file = `${CHAPTERS_DIR}/${chapter.filename}`;
          if (store.trash) {
            await store.trash(file, { title: chapter.title, chapterId: chapter.id });
            trashed.add(chapter.id);
          } else {
            await store.remove(file);
          }
          savedFiles.delete(chapter.filename);
        }
      }
      const renames = filenameRenames(saved, project);
      if (renames.length) {
        await applyRenames(store, renames);
        for (const rename of renames) {
          const from = rename.from.slice(CHAPTERS_DIR.length + 1);
          const to = rename.to.slice(CHAPTERS_DIR.length + 1);
          const contents = savedFiles.get(from);
          savedFiles.delete(from);
          if (contents !== undefined) savedFiles.set(to, contents);
        }
      }
    }
    for (const chapter of project.chapters) {
      if (trashed.has(chapter.id)) {
        trashed.delete(chapter.id);
        await store.untrash?.(chapter.id);
      }
      const contents = joinChapterFile(chapter.id, texts[chapter.id] ?? "");
      if (savedFiles.get(chapter.filename) === contents) continue;
      await store.writeText(`${CHAPTERS_DIR}/${chapter.filename}`, contents);
      savedFiles.set(chapter.filename, contents);
    }
    const json = projectJson(project);
    if (json !== savedProjectJson) {
      await store.writeText(PROJECT_FILE, json);
      savedProjectJson = json;
    }
    if (!tomlChecked) {
      const existing = await store.readText(BLUEPENCIL_FILE);
      const next = upsertBluepencilToml(existing);
      if (next !== existing) await store.writeText(BLUEPENCIL_FILE, next);
      tomlChecked = true;
    }
    saved = project;
    if (!dirty) onState("saved");
  };

  const run = () => {
    timer = null;
    chain = chain
      .then(write)
      .catch((reason: unknown) => {
        dirty = true;
        onState("error", reason instanceof Error ? reason.message : t("Could not save the project."));
        // Try again shortly; a locked file or a hiccup in the dev server usually clears.
        if (!disposed && timer === null) timer = window.setTimeout(run, 3000);
      });
    return chain;
  };

  return {
    prime,
    schedule(delay = 350) {
      if (disposed) return;
      dirty = true;
      onState("pending");
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(run, delay);
    },
    flush() {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      return dirty ? run() : chain;
    },
    dispose() {
      disposed = true;
      if (timer !== null) window.clearTimeout(timer);
    },
  };
}

function projectJson(project: Project): string {
  return `${JSON.stringify(project, null, 2)}\n`;
}
