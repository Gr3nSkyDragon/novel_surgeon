import { manuscriptOrder } from "./project";
import type { Report, ReportBlock } from "./report";
import type { Project } from "./types";
import { cachedWordCount } from "./wordcache";

/** The Outline page as a document: acts, chapters, synopses and beats, in order. */
export function outlineReport(project: Project, texts: Record<string, string>, now = new Date()): Report {
  const order = manuscriptOrder(project);
  const words = (ids: string[]) => ids.reduce((sum, id) => sum + cachedWordCount(texts[id] ?? ""), 0);
  const count = (value: number, unit: string) => `${value.toLocaleString()} ${unit}${value === 1 ? "" : "s"}`;
  const blocks: ReportBlock[] = [
    { type: "text", muted: true, text: `${count(project.acts.length, "act")} · ${count(order.length, "chapter")} · ${count(words(order), "word")}` },
  ];
  for (const act of project.acts) {
    const chapters = act.chapterIds.flatMap((id) => project.chapters.find((chapter) => chapter.id === id) ?? []);
    // Acts flow on from one another: an outline reads best with as much as possible on a page.
    blocks.push({ type: "heading", level: 1, flow: true, text: act.title || "Untitled act" });
    blocks.push({ type: "text", muted: true, text: `${count(chapters.length, "chapter")} · ${count(words(act.chapterIds), "word")}` });
    for (const chapter of chapters) {
      const tag = project.colorTags.find((item) => item.id === chapter.colorTagId);
      blocks.push({ type: "heading", level: 2, dot: tag?.hex, text: `${order.indexOf(chapter.id) + 1}. ${chapter.title || "Untitled chapter"}` });
      blocks.push({ type: "text", muted: true, text: [tag?.name, count(words([chapter.id]), "word")].filter(Boolean).join(" · ") });
      const synopsis = chapter.synopsis.trim();
      if (synopsis) blocks.push(...synopsis.split(/\n\s*\n/).map((text): ReportBlock => ({ type: "text", text })));
      const beats = chapter.beats.map((beat) => beat.text.trim()).filter(Boolean);
      if (beats.length) blocks.push({ type: "list", items: beats });
    }
  }
  return { title: project.title, subtitle: `Outline · ${now.toLocaleDateString(undefined, { dateStyle: "long" })}`, blocks };
}
