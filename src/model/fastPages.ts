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
  /** A tailpiece: never alone on a page. */
  keepWithPrevious?: boolean;
  /**
   * Where its lines meet, from its top: 0, each place between two lines, then its height. Read only for a block
   * that has to break, so a page always ends between two lines even when one is taller than the rest.
   */
  edges?: () => number[];
};

/** A run of the book that starts a page of its own: the title page, a front or back page, or a chapter. */
export type FlowSection = { chapter: string | null; startsRight: boolean; blocks: FlowBlock[] };

/** One printed page: the part of its section's column it shows, in pixels from the section's top. A blank page has no section. */
export type PageSlice = { section: number | null; top: number; bottom: number };

/** Fewest lines of a paragraph left at the foot of a page or carried to the top of the next. */
const ORPHANS = 2;
const WIDOWS = 2;

/** The chapter each page of the book belongs to (null for pages that aren't a chapter's), in order. */
export function paginate(sections: FlowSection[], pageHeight: number): (string | null)[] {
  return pageSlices(sections, pageHeight).map((slice) => (slice.section === null ? null : sections[slice.section].chapter));
}

/** Cut each section's column into pages, the way a printer would. */
export function pageSlices(sections: FlowSection[], pageHeight: number): PageSlice[] {
  const pages: PageSlice[] = [];
  sections.forEach((section, at) => {
    // Pages are counted from a right-hand first page, so right-hand pages are the even ones.
    if (section.startsRight && pages.length % 2 === 1) pages.push({ section: null, top: 0, bottom: 0 });
    const { blocks } = section;
    let pageTop = 0;
    let page: PageSlice = { section: at, top: 0, bottom: 0 };
    pages.push(page);
    for (let index = 0; index < blocks.length; index += 1) {
      const block = blocks[index];
      const bottom = block.top + block.height;
      while (bottom > pageTop + pageHeight) {
        const from = Math.max(block.top, pageTop);
        let next: number;
        if (block.line > 0 && block.edges) {
          next = block.top + lineCut(block.edges(), from - block.top, pageTop + pageHeight - block.top, from === pageTop);
        } else if (block.line > 0) {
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
        let first = index;
        // A tailpiece that has to go over takes the end of the text with it.
        if (next === block.top && block.keepWithPrevious) ({ first, next } = withLastLines(blocks, index, pageTop));
        // A heading at the foot of a page goes over with what it leads into.
        if (next === blocks[first].top) {
          let lead = first - 1;
          while (lead >= 0 && blocks[lead].keepWithNext && blocks[lead].top > pageTop) lead -= 1;
          if (lead < first - 1) next = blocks[lead + 1].top;
        }
        page.bottom = next;
        pageTop = next;
        page = { section: at, top: next, bottom: next };
        pages.push(page);
      }
    }
    page.bottom = Math.max(pageTop, ...blocks.map((block) => block.top + block.height));
  });
  return pages;
}

/**
 * Where to end the page so that the last lines of text go over with the
 * tailpiece at `index`: between two lines of a paragraph that leaves enough
 * of itself behind, or else above a whole one. Short paragraphs go over
 * together until there are enough lines. When a page has too few to go round,
 * fewer go over, but always some.
 */
function withLastLines(blocks: FlowBlock[], index: number, pageTop: number): { first: number; next: number } {
  let need = WIDOWS;
  let fewer = { first: index, next: blocks[index].top };
  for (let at = index - 1; at >= 0 && !blocks[at].keepWithNext && blocks[at].top + blocks[at].height > pageTop; at -= 1) {
    const { top, height, line, edges } = blocks[at];
    if (line > 0) {
      const meets = edges?.() ?? Array.from({ length: Math.max(1, Math.round(height / line)) + 1 }, (_, count) => count * line);
      const here = meets.filter((edge) => edge > 0.5 && top + edge > pageTop + 0.5 && edge < height - 0.5).length + 1;
      const take = Math.max(need, WIDOWS);
      if (here - take >= ORPHANS) return { first: at, next: top + meets[meets.length - 1 - take] };
      need -= here;
      if (top > pageTop + 0.5) fewer = { first: at, next: top };
      else if (fewer.first === index && here > 1) return { first: at, next: top + meets[meets.length - 1 - Math.min(WIDOWS, here - 1)] };
    }
    // What starts the page can't leave it, or the page would be empty.
    if (top <= pageTop + 0.5) break;
    if (need <= 0) return { first: at, next: top };
  }
  return fewer;
}

/**
 * Where a paragraph breaks, from its top, given where its lines meet: the
 * part still to place starts at `from`, and the page ends at `limit`.
 */
function lineCut(edges: number[], from: number, limit: number, pageIsEmpty: boolean): number {
  const lines = edges.length - 1;
  let first = 0;
  while (first < lines && edges[first] < from - 0.5) first += 1;
  let room = 0;
  while (first + room < lines && edges[first + room + 1] <= limit + 0.5) room += 1;
  const left = lines - first;
  let take = Math.min(room, left);
  if (left - take < WIDOWS) take = left - WIDOWS;
  if (take < ORPHANS) take = 0;
  if (take === 0 && pageIsEmpty) take = Math.max(1, room);
  return edges[first + take];
}

/** A picture with words around it. */
export const BESIDE = ".picture.left, .picture.right";
/** One inside a paragraph. */
export const INSET = "span.picture";

/** Print sizes are in inches; the column is laid out in CSS pixels. */
export const PX = 96;
/** The page's margins, in inches (see @page in exportPrint): the inner one is by the spine. */
export const MARGINS = { top: 0.75, bottom: 0.85, inner: 0.85, outer: 0.6 };
const MARGIN_TOP = MARGINS.top;
const MARGIN_BOTTOM = MARGINS.bottom;
const MARGIN_SIDES = MARGINS.inner + MARGINS.outer;

/** The book laid out as one column: each part of it, and the elements its blocks were measured from. */
export type Column = {
  sections: FlowSection[];
  pageHeight: number;
  parts: { element: Element; blocks: Element[] }[];
};

/**
 * Lay out the book once as a single column, as wide as a printed page's text.
 * `book` is the `.book-print` element of buildPrintHtml's document, `css` its
 * stylesheet and `size` its trim ("6in 9in"). Runs in a shadow root, so neither
 * the desk's styles nor the book's reach the other. Measure while it is open:
 * line edges are read from the live layout.
 */
export function openColumn(book: Element, css: string, size: string): { measure: () => Column; close: () => void } {
  const [width, height] = size.split(/\s+/).map((part) => Number.parseFloat(part));
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = `position:absolute;left:-100000px;top:0;width:${(width - MARGIN_SIDES) * PX}px;visibility:hidden;pointer-events:none;contain:layout style;`;
  const root = host.attachShadow({ mode: "open" });
  // Each part of the book is its own box, so the margins of its first block stay inside it, as they do at the top of a page.
  root.innerHTML = `<style>${css}\n.book-print > * { display: flow-root; }\n.book-print h1.book { margin-top: 0; }</style>`;
  root.appendChild(book);
  document.body.appendChild(host);
  const measure = (): Column => {
    const sections: FlowSection[] = [];
    const parts: Column["parts"] = [];
    for (const part of [...book.children]) {
      const isChapter = part.matches("article.chapter");
      // What the print stylesheet opens on a right-hand page: chapter one after front pages, the dedication, the first back page.
      const startsRight = part.matches(".opens-right, .front-page.dedication");
      const top = part.getBoundingClientRect().top;
      // A picture inside a paragraph is measured after it, as something that can't be cut in two.
      const children = part.matches("h1.book") ? [part] : [...part.children].flatMap((child) => [child, ...child.querySelectorAll(INSET)]);
      const blocks: FlowBlock[] = children.map((child) => {
        const rect = child.getBoundingClientRect();
        const style = getComputedStyle(child.matches("blockquote") ? (child.querySelector("p") ?? child) : child);
        const breakable = child.matches("p:not(.scene, .box-text, .chapter-subtitle), blockquote");
        // A table breaks between its rows, and the line between them stays with the one above.
        const rows = child.matches(".table") ? [...child.querySelectorAll("tr")].map((row) => row.getBoundingClientRect()) : [];
        const line = rows.length > 1 ? rect.height / rows.length : breakable ? Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2 : 0;
        // The words beside a picture start level with its margin, so a page that ends above it has to end there.
        const above = child.matches(BESIDE) || child.matches(INSET) ? Number.parseFloat(style.marginTop) || 0 : 0;
        return {
          top: rect.top - top - above,
          height: rect.height + above,
          line,
          keepWithNext: child.matches("h1, h2, h3, .headpiece, .titled-headpiece, .chapter-subtitle, .epigraph"),
          keepWithPrevious: child.matches(".tailpiece"),
          edges: rows.length > 1 ? () => [0, ...rows.slice(1).map((row) => row.top - rect.top + 1), rect.height] : breakable ? lineEdges(child, rect.top, rect.height, line) : undefined,
        };
      });
      sections.push({ chapter: isChapter ? ((part as HTMLElement).dataset.chapter ?? null) : null, startsRight, blocks });
      parts.push({ element: part, blocks: children });
    }
    return { sections, parts, pageHeight: (height - MARGIN_TOP - MARGIN_BOTTOM) * PX };
  };
  return { measure, close: () => host.remove() };
}

/** Where the lines of a laid-out paragraph meet, read from its text the first time they are asked for. */
function lineEdges(element: Element, top: number, height: number, line: number): () => number[] {
  let edges: number[] | null = null;
  return () => {
    if (edges) return edges;
    const range = document.createRange();
    range.selectNodeContents(element);
    // A drop cap is taller than a line, and spans several: the lines are read from the rest of the text.
    const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0 && rect.height < line * 1.6).sort((a, b) => a.top - b.top);
    const rows: { top: number; bottom: number }[] = [];
    for (const rect of rects) {
      const row = rows[rows.length - 1];
      if (row && rect.top < row.top + line / 2) row.bottom = Math.max(row.bottom, rect.bottom);
      else rows.push({ top: rect.top, bottom: rect.bottom });
    }
    const whole = [...element.querySelectorAll(INSET)].map((picture) => picture.getBoundingClientRect());
    const cuts = (at: number) => whole.some((box) => at > box.top + 1 && at < box.bottom - 1);
    edges = [0];
    for (let at = 1; at < rows.length; at += 1) {
      const between = (rows[at - 1].bottom + rows[at].top) / 2;
      if (!cuts(between)) edges.push(between - top);
    }
    edges.push(height);
    return edges;
  };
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
  const column = openColumn(document.importNode(book, true), css, size);
  let pages: (string | null)[];
  try {
    const { sections, pageHeight } = column.measure();
    pages = paginate(sections, pageHeight);
  } finally {
    column.close();
  }
  const start = plan.pageOneId ? pages.indexOf(plan.pageOneId) : 0;
  const labels = pageLabels(pages, plan, start);
  const out: Record<string, { text: string; roman: boolean }> = {};
  pages.forEach((id, index) => {
    if (id && !(id in out)) out[id] = labels[index];
  });
  return out;
}
