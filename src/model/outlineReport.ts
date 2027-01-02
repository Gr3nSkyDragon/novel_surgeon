import { many, t } from "../i18n";
import { manuscriptOrder } from "./project";
import type { Report, ReportBlock } from "./report";
import type { Project } from "./types";
import { cachedWordCount } from "./wordcache";

/** The Outline page as a document: acts, chapters, synopses and beats, in order. */
export function outlineReport(project: Project, texts: Record<string, string>, now = new Date()): Report {
  const order = manuscriptOrder(project);
  const words = (ids: string[]) => ids.reduce((sum, id) => sum + cachedWordCount(texts[id] ?? ""), 0);
  const blocks: ReportBlock[] = [
    { type: "text", muted: true, text: `${many(project.acts.length, "act")} · ${many(order.length, "chapter")} · ${many(words(order), "word")}` },
  ];
  for (const act of project.acts) {
    const chapters = act.chapterIds.flatMap((id) => project.chapters.find((chapter) => chapter.id === id) ?? []);
    // Acts flow on from one another: an outline reads best with as much as possible on a page.
    blocks.push({ type: "heading", level: 1, flow: true, text: act.title || t("Untitled Act") });
    blocks.push({ type: "text", muted: true, text: `${many(chapters.length, "chapter")} · ${many(words(act.chapterIds), "word")}` });
    for (const chapter of chapters) {
      const tag = project.colorTags.find((item) => item.id === chapter.colorTagId);
      blocks.push({ type: "heading", level: 2, dot: tag?.hex, text: `${order.indexOf(chapter.id) + 1}. ${chapter.title || t("Untitled Chapter")}` });
      blocks.push({ type: "text", muted: true, text: [tag?.name, many(words([chapter.id]), "word")].filter(Boolean).join(" · ") });
      const synopsis = chapter.synopsis.trim();
      if (synopsis) blocks.push(...synopsis.split(/\n\s*\n/).map((text): ReportBlock => ({ type: "text", text })));
      const beats = chapter.beats.map((beat) => beat.text.trim()).filter(Boolean);
      if (beats.length) blocks.push({ type: "list", items: beats });
    }
  }
  return { title: project.title, subtitle: t("Outline · {now}", { now: now.toLocaleDateString(undefined, { dateStyle: "long" }) }), blocks };
}
