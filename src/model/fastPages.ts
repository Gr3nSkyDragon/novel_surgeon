import { pageLabels, type PagePlan } from "./pageNumbers";

/**
 * Page numbers without laying the book out page by page.
 *
 * Paged.js builds every page of the book to find where each chapter falls,
 * which takes minutes for a novel. Here the book is laid out once as a single
 * column, as wide as a printed page's text, each block is measured, and the
 * column is cut into pages by height: the rules a printer follows (a chapter
 * starts a new page, the first one on the right; a heading stays with what
 * follows it; no paragraph leaves a single line behind or carries one over)
 * are applied to the measurements instead.
 */

/** One block of a section, measured in the single column: where it starts and how tall it is, in pixels. */
export type FlowBlock = {
  top: number;
  height: number;
  /** The height of one line of it, for blocks that can break between lines; 0 for those that can't. */
  line: number;
  /** A heading or headpiece: never the last thing on a page. */
  keepWithNext: boolean;
};

/** A run of the book that starts a page of its own: the title page, a front or back page, or a chapter. */
export type FlowSection = { chapter: string | null; startsRight: boolean; blocks: FlowBlock[] };

/** Fewest lines of a paragraph left at the foot of a page or carried to the top of the next. */
const ORPHANS = 2;
const WIDOWS = 2;

/** The chapter each page of the book belongs to (null for pages that aren't a chapter's), in order. */
export function paginate(sections: FlowSection[], pageHeight: number): (string | null)[] {
  const pages: (string | null)[] = [];
  for (const section of sections) {
    // Pages are counted from a right-hand first page, so right-hand pages are the even ones.
    if (section.startsRight && pages.length % 2 === 1) pages.push(null);
    pages.push(section.chapter);
    let pageTop = 0;
    const { blocks } = section;
    for (let index = 0; index < blocks.length; index += 1) {
      const block = blocks[index];
      const bottom = block.top + block.height;
      while (bottom > pageTop + pageHeight) {
        const from = Math.max(block.top, pageTop);
        let next: number;
        if (block.line > 0) {
          const room = Math.floor((pageTop + pageHeight - from) / block.line + 0.01);
          const left = Math.max(1, Math.round((bottom - from) / block.line));
          let take = Math.min(room, left);
          if (left - take < WIDOWS) take = left - WIDOWS;
          if (take < ORPHANS) take = 0;
          // Nothing fits even on an empty page: it has to break anyway.
          if (take === 0 && from === pageTop) take = Math.max(1, room);
          next = from + take * block.line;
        } else {
          // Whole, on the next page; something taller than a page is cut where the page ends.
          next = from === pageTop ? pageTop + pageHeight : block.top;
        }
        // A heading at the foot of a page goes over with what it leads into.
        if (next === block.top) {
          let lead = index - 1;
          while (lead >= 0 && blocks[lead].keepWithNext && blocks[lead].top > pageTop) lead -= 1;
          if (lead < index - 1) next = blocks[lead + 1].top;
        }
        pageTop = next;
        pages.push(section.chapter);
      }
    }
  }
  return pages;
}

/** Print sizes are in inches; the column is laid out in CSS pixels. */
const PX = 96;
/** The page's margins, in inches (see @page in exportPrint): top and bottom, and the two sides together. */
const MARGIN_TOP = 0.75;
const MARGIN_BOTTOM = 0.85;
const MARGIN_SIDES = 1.45;

/**
 * Lay out the book once and read where each block falls. `book` is the
 * `.book-print` element of buildPrintHtml's document, `css` its stylesheet and
 * `size` its trim ("6in 9in"). Runs in a shadow root, so neither the desk's
 * styles nor the book's reach the other.
 */
export function measureBook(book: Element, css: string, size: string): { sections: FlowSection[]; pageHeight: number } {
  const [width, height] = size.split(/\s+/).map((part) => Number.parseFloat(part));
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:absolute;left:-100000px;top:0;width:${(width - MARGIN_SIDES) * PX}px;visibility:hidden;pointer-events:none;contain:layout style;`;
  const root = host.attachShadow({ mode: "open" });
  // Each part of the book is its own box, so the margins of its first block stay inside it, as they do at the top of a page.
  root.innerHTML = `<style>${css}\n.book-print > * { display: flow-root; }\n.book-print h1.book { margin-top: 0; }</style>`;
  root.appendChild(book);
  document.body.appendChild(host);
  try {
    const sections: FlowSection[] = [];
    for (const part of [...book.children]) {
      const isChapter = part.matches("article.chapter");
      // What the print stylesheet opens on a right-hand page: chapter one after front pages, the dedication, the first back page.
      const startsRight = part.matches(".opens-right, .front-page.dedication");
      const top = part.getBoundingClientRect().top;
      const children = part.matches("h1.book") ? [part] : [...part.children];
      const blocks: FlowBlock[] = children.map((child) => {
        const rect = child.getBoundingClientRect();
        const style = getComputedStyle(child.matches("blockquote") ? (child.querySelector("p") ?? child) : child);
        const breakable = child.matches("p:not(.scene), blockquote");
        const line = breakable ? Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2 : 0;
        return {
          top: rect.top - top,
          height: rect.height,
          line,
          keepWithNext: child.matches("h1, h2, .headpiece, .titled-headpiece"),
        };
      });
      sections.push({ chapter: isChapter ? ((part as HTMLElement).dataset.chapter ?? null) : null, startsRight, blocks });
    }
    return { sections, pageHeight: (height - MARGIN_TOP - MARGIN_BOTTOM) * PX };
  } finally {
    host.remove();
  }
}

/**
 * Where each chapter starts, as printed: its page number from the book's
 * print HTML (buildPrintHtml) and its trim size, quickly enough to redo after
 * every change.
 */
export function chapterPageNumbers(html: string, size: string, plan: PagePlan): Record<string, { text: string; roman: boolean }> {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const book = parsed.querySelector(".book-print");
  if (!book) return {};
  const css = parsed.querySelector("style")?.textContent ?? "";
  const { sections, pageHeight } = measureBook(document.importNode(book, true), css, size);
  const pages = paginate(sections, pageHeight);
  const start = plan.pageOneId ? pages.indexOf(plan.pageOneId) : 0;
  const labels = pageLabels(pages, plan, start);
  const out: Record<string, { text: string; roman: boolean }> = {};
  pages.forEach((id, index) => {
    if (id && !(id in out)) out[id] = labels[index];
  });
  return out;
}
