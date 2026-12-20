import { manuscriptOrder } from "./project";
import type { Project } from "./types";

/** Where page 1 of the printed book begins, and how the prologue is numbered. */
export type PagePlan = {
  pageOneId: string | null;
  prologueIds: string[];
  /** Prologue pages use italic lowercase roman numerals when page 1 is chapter 1. */
  romanPrologue: boolean;
};

export function isPrologueTitle(title: string): boolean {
  return /^(prologue|preface)\b/i.test(title.trim());
}

export function pagePlan(project: Project): PagePlan {
  const chapters = manuscriptOrder(project)
    .map((id) => project.chapters.find((chapter) => chapter.id === id))
    .filter((chapter): chapter is NonNullable<typeof chapter> => !!chapter);
  const prologueIds = chapters.filter((chapter) => isPrologueTitle(chapter.title)).map((chapter) => chapter.id);
  const firstStory = chapters.find((chapter) => !isPrologueTitle(chapter.title)) ?? chapters[0];
  const wantsPrologue = project.print?.pageOne === "prologue";
  const pageOne = wantsPrologue && prologueIds[0] ? chapters.find((chapter) => chapter.id === prologueIds[0]) : firstStory;
  return {
    pageOneId: pageOne?.id ?? null,
    prologueIds,
    romanPrologue: !wantsPrologue && prologueIds.length > 0,
  };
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
  const prologueStart = plan.prologueIds[0] ? pageOf(plan.prologueIds[0]) : -1;
  const labelFor = (index: number, chapterId?: string | null) => {
    if (index < 0) return "";
    if (plan.romanPrologue && chapterId && plan.prologueIds.includes(chapterId) && prologueStart >= 0) {
      return roman(index - prologueStart + 1);
    }
    if (start >= 0 && index >= start) return String(index - start + 1);
    return "";
  };

  pages.forEach((page, index) => {
    const chapter = page.querySelector<HTMLElement>("article.chapter[data-chapter]");
    const id = chapter?.dataset.chapter ?? null;
    const text = labelFor(index, id);
    const box = page.querySelector(".pagedjs_margin-bottom-center .pagedjs_margin-content") ?? page.querySelector(".pagedjs_margin-bottom-center");
    if (box) {
      box.textContent = text;
      (box as HTMLElement).style.fontStyle = plan.romanPrologue && id && plan.prologueIds.includes(id) ? "italic" : "";
    }
  });

  for (const mark of root.querySelectorAll<HTMLElement>(".toc-pg")) {
    const id = mark.dataset.for?.replace(/^ch-/, "") ?? "";
    const index = id ? pageOf(id) : -1;
    mark.textContent = labelFor(index, id);
    mark.style.fontStyle = plan.romanPrologue && plan.prologueIds.includes(id) ? "italic" : "";
  }
}
