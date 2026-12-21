import { manuscriptOrder } from "./project";
import { isPrologueTitle } from "./prologue";
import type { Project } from "./types";

/** Where page 1 of the printed book begins, and how the prologues are numbered. */
export type PagePlan = {
  pageOneId: string | null;
  prologueIds: string[];
  /** Prologue pages use italic lowercase roman numerals when page 1 is chapter 1. */
  romanPrologue: boolean;
  /** The prologues numbered in roman numerals: the first, and in an omnibus the later ones too unless they take the book's page numbers. */
  romanIds: string[];
  /** carry: later prologues go on from the last roman numeral (iv, then v). pages: they take the book's own page numbers. */
  laterPrologues: "carry" | "pages";
};

export { isPrologueTitle };

export function pagePlan(project: Project): PagePlan {
  const chapters = manuscriptOrder(project)
    .map((id) => project.chapters.find((chapter) => chapter.id === id))
    .filter((chapter): chapter is NonNullable<typeof chapter> => !!chapter);
  const prologueIds = chapters.filter((chapter) => isPrologueTitle(chapter.title)).map((chapter) => chapter.id);
  const firstStory = chapters.find((chapter) => !isPrologueTitle(chapter.title)) ?? chapters[0];
  const wantsPrologue = project.print?.pageOne === "prologue";
  const pageOne = wantsPrologue && prologueIds[0] ? chapters.find((chapter) => chapter.id === prologueIds[0]) : firstStory;
  const romanPrologue = !wantsPrologue && prologueIds.length > 0;
  const laterPrologues = project.print?.laterPrologues === "pages" ? "pages" : "carry";
  return {
    pageOneId: pageOne?.id ?? null,
    prologueIds,
    romanPrologue,
    romanIds: !romanPrologue ? [] : laterPrologues === "carry" ? prologueIds : prologueIds.slice(0, 1),
    laterPrologues,
  };
}

/**
 * The number printed on each page, from the chapter each page belongs to (null
 * for a blank or front page) and where page 1 is. Roman pages are counted on
 * their own; when later prologues carry the numerals on, the book's own numbers
 * skip them, so neither count has a gap.
 */
export function pageLabels(chapters: (string | null)[], plan: PagePlan, start: number): { text: string; roman: boolean }[] {
  const romanIds = new Set(plan.romanIds);
  let romanCount = 0;
  let count = 0;
  return chapters.map((id, index) => {
    if (id && romanIds.has(id)) {
      romanCount += 1;
      return { text: roman(romanCount), roman: true };
    }
    if (start < 0 || index < start) return { text: "", roman: false };
    count += 1;
    return { text: String(plan.laterPrologues === "carry" ? count : index - start + 1), roman: false };
  });
}

export function roman(value: number): string {
  if (value <= 0) return "";
  const table: [number, string][] = [
    [1000, "m"],
    [900, "cm"],
    [500, "d"],
    [400, "cd"],
    [100, "c"],
    [90, "xc"],
    [50, "l"],
    [40, "xl"],
    [10, "x"],
    [9, "ix"],
    [5, "v"],
    [4, "iv"],
    [1, "i"],
  ];
  let left = value;
  let out = "";
  for (const [n, glyph] of table) {
    while (left >= n) {
      out += glyph;
      left -= n;
    }
  }
  return out;
}

export function chapterAnchor(id: string): string {
  return `ch-${id}`;
}

/** After Paged.js has laid the book out, write the printed page numbers and contents figures. */
export function fillBookPages(root: ParentNode, plan: PagePlan): void {
  const pages = [...root.querySelectorAll<HTMLElement>(".pagedjs_page")];
  if (pages.length === 0) return;
  const pageOf = (id: string) => {
    const node = root.querySelector(`[id="${chapterAnchor(id).replace(/"/g, "")}"]`);
    const page = node?.closest(".pagedjs_page");
    return page ? pages.indexOf(page as HTMLElement) : -1;
  };
  const start = plan.pageOneId ? pageOf(plan.pageOneId) : 0;
  const labels = pageLabels(
    pages.map((page) => page.querySelector<HTMLElement>("article.chapter[data-chapter]")?.dataset.chapter ?? null),
    plan,
    start,
  );

  pages.forEach((page, index) => {
    const box = page.querySelector(".pagedjs_margin-bottom-center .pagedjs_margin-content") ?? page.querySelector(".pagedjs_margin-bottom-center");
    if (box) {
      box.textContent = labels[index].text;
      (box as HTMLElement).style.fontStyle = labels[index].roman ? "italic" : "";
    }
  });

  for (const mark of root.querySelectorAll<HTMLElement>(".toc-pg")) {
    const id = mark.dataset.for?.replace(/^ch-/, "") ?? "";
    const label = labels[id ? pageOf(id) : -1];
    mark.textContent = label?.text ?? "";
    mark.style.fontStyle = label?.roman ? "italic" : "";
  }
}
