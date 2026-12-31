import type { Chapter, Project } from "./types";

/** What stands between a chapter's title and its first words: a subtitle, and a quotation with where it is from. */
export type Opening = Pick<Chapter, "subtitle" | "epigraph">;

/** A chapter with its opening changed. What is left empty is not kept. */
export function setOpening(project: Project, chapterId: string, patch: Partial<Pick<Chapter, "subtitle" | "epigraph" | "omitFromContents">>): Project {
  return {
    ...project,
    chapters: project.chapters.map((chapter) => {
      if (chapter.id !== chapterId) return chapter;
      const { subtitle: _, epigraph: __, omitFromContents: ___, ...rest } = chapter;
      return { ...rest, ...parseOpening({ ...chapter, ...patch }) };
    }),
  };
}

export function parseOpening({ subtitle, epigraph, omitFromContents }: { subtitle?: unknown; epigraph?: unknown; omitFromContents?: unknown }): Pick<Chapter, "subtitle" | "epigraph" | "omitFromContents"> {
  const { quote, source } = (epigraph && typeof epigraph === "object" ? epigraph : {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  return {
    ...(text(subtitle).trim() ? { subtitle: text(subtitle) } : {}),
    ...(text(quote).trim() || text(source).trim() ? { epigraph: { quote: text(quote), source: text(source) } } : {}),
    ...(omitFromContents === true ? { omitFromContents: true } : {}),
  };
}

/** A chapter's opening as printed: the lines of its quotation, and its source with the dash that goes before it. */
export function openingOf({ subtitle, epigraph }: Opening): { subtitle: string; quote: string[]; source: string } {
  const source = epigraph?.source.trim().replace(/^[-–—]+\s*/, "") ?? "";
  // A source with nothing quoted says nothing yet.
  const quote = (epigraph?.quote ?? "").split("\n").map((line) => line.trim());
  const said = quote.some(Boolean);
  return { subtitle: subtitle?.trim() ?? "", quote: said ? quote.join("\n").trim().split("\n") : [], source: said && source ? `— ${source}` : "" };
}
