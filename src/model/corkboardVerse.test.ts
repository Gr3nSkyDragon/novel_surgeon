import { expect, it } from "vitest";
import { createEmptyProject, importIntoProject } from "./project";
import { moveScene } from "./corkboard";
import { parseProse, serializeProse } from "./markdown";
it("moves a scene of poetry whole", () => {
  const a = "One.\n\n---\n\nHe read:\n\n| The river ran cold\n\n| and slow\n\n|\n\n| to the sea\n\n---\n\n| Last line";
  const start = createEmptyProject("B");
  const { project, texts } = importIntoProject(start.project, [{ title: "A", filename: "a.md", markdown: a }, { title: "C", filename: "c.md", markdown: "Two.\n\n| x" }] as never, {}, true);
  const [x, y] = project.acts.flatMap((act) => act.chapterIds);
  for (let from = 0; from < 3; from++) for (let to = 0; to <= 1; to++) {
    const moved = moveScene(project, texts, { chapterId: x, index: from } as never, { chapterId: y, index: to } as never)!;
    const all = [x, y].map((id) => moved.chapters[id]?.text ?? texts[id]);
    const lines = (t: string[]) => t.flatMap((s) => parseProse(s)).filter((b) => b.type !== "scene").map((b) => JSON.stringify(b)).sort();
    expect(lines(all)).toEqual(lines([texts[x], texts[y]]));
    for (const t of all) expect(serializeProse(parseProse(t))).toBe(t.trim());
  }
});
