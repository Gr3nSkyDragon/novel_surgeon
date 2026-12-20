import { parseProse, type Inline, type ProseBlock } from "./markdown";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

export type BookBlock =
  | { type: "paragraph"; inlines: Inline[]; opening: boolean }
  | { type: "quote"; inlines: Inline[]; opening: boolean }
  | { type: "scene" };

export type BookChapter = {
  id: string;
  title: string;
  blocks: BookBlock[];
};

export function bookFromProject(project: Project, texts: Record<string, string>): BookChapter[] {
  return manuscriptOrder(project).map((id) => {
    const chapter = project.chapters.find((item) => item.id === id);
    const blocks = markOpening(parseProse(texts[id] ?? ""));
    return { id, title: chapter?.title ?? "Chapter", blocks };
  });
}

function markOpening(blocks: ProseBlock[]): BookBlock[] {
  let openingUsed = false;
  return blocks.map((block) => {
    if (block.type === "scene") return { type: "scene" };
    const opening = !openingUsed;
    if (opening) openingUsed = true;
    return { ...block, opening };
  });
}
