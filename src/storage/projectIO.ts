import { t } from "../i18n";
import { joinChapterFile, splitChapterFile } from "../model/markdown";
import { parseProject } from "../model/project";
import { researchOf } from "../model/research";
import { upsertBluepencilToml } from "../model/toml";
import { ASSETS_DIR, BLUEPENCIL_FILE, CHAPTERS_DIR, PROJECT_FILE, type Project, type Rename } from "../model/types";
import { applyRenames, type ProjectStore } from "./store";

export async function loadStudio(store: ProjectStore): Promise<{ project: Project; texts: Record<string, string> }> {
  const raw = await store.readText(PROJECT_FILE);
  if (!raw) throw new Error(t("This folder has no project.json."));
  const project = parseProject(raw);
  const texts: Record<string, string> = {};
  const files = await Promise.all(project.chapters.map((chapter) => store.readText(`${CHAPTERS_DIR}/${chapter.filename}`)));
  project.chapters.forEach((chapter, index) => {
    texts[chapter.id] = splitChapterFile(files[index] ?? "").prose;
  });
  return { project, texts };
}

export async function saveStudio(
  store: ProjectStore,
  project: Project,
  texts: Record<string, string>,
  renames: Rename[] = [],
  previous?: Project,
): Promise<void> {
  await applyRenames(store, renames);
  if (previous) {
    for (const chapter of previous.chapters) {
      if (!project.chapters.some((item) => item.id === chapter.id)) {
        await store.remove(`${CHAPTERS_DIR}/${chapter.filename}`);
      }
    }
  }
  for (const chapter of project.chapters) {
    await store.writeText(
      `${CHAPTERS_DIR}/${chapter.filename}`,
      joinChapterFile(chapter.id, texts[chapter.id] ?? ""),
    );
  }
  await store.writeText(PROJECT_FILE, `${JSON.stringify(project, null, 2)}\n`);
  const existing = await store.readText(BLUEPENCIL_FILE);
  await store.writeText(BLUEPENCIL_FILE, upsertBluepencilToml(existing));
}

export async function saveChapter(store: ProjectStore, project: Project, id: string, prose: string): Promise<void> {
  const chapter = project.chapters.find((item) => item.id === id);
  if (!chapter) return;
  await store.writeText(`${CHAPTERS_DIR}/${chapter.filename}`, joinChapterFile(chapter.id, prose));
}

export async function copyProject(
  from: ProjectStore,
  to: ProjectStore,
  project: Project,
): Promise<void> {
  const projectFile = await from.readText(PROJECT_FILE);
  const toml = await from.readText(BLUEPENCIL_FILE);
  if (projectFile) await to.writeText(PROJECT_FILE, projectFile);
  if (toml) await to.writeText(BLUEPENCIL_FILE, toml);
  for (const chapter of project.chapters) {
    const text = await from.readText(`${CHAPTERS_DIR}/${chapter.filename}`);
    if (text !== null) await to.writeText(`${CHAPTERS_DIR}/${chapter.filename}`, text);
  }
  const assets = await from.list(ASSETS_DIR);
  for (const name of assets) {
    const bytes = await from.readBytes(`${ASSETS_DIR}/${name}`);
    if (bytes) await to.writeBytes(`${ASSETS_DIR}/${name}`, bytes);
  }
  for (const { file } of researchOf(project)) {
    const bytes = file ? await from.readBytes(file) : null;
    if (bytes) await to.writeBytes(file!, bytes);
  }
}
