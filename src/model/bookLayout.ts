import { t } from "../i18n";
import { INK, type PageHeaders } from "./exportPrint";
import { BESIDE, INSET, MARGINS, PX, openColumn, pageSlices } from "./fastPages";

/**
 * The printed book, page by page, from the same single-column layout that
 * finds the page numbers (see fastPages).
 *
 * The book is laid out once, as wide as a page's text, and cut into pages by
 * height. Each page then shows its slice of that column: the blocks that fall
 * on it, each where it was measured, inside a box as tall as the slice. A
 * paragraph that runs over is on both pages, each showing its own lines, so
 * the words wrap exactly as they were measured and the contents page always
 * matches. The pages use Paged.js's class names, so the preview's spreads,
 * margins and print rules apply to them as they do to its pages.
 */
export async function layOutBook(html: string, into: HTMLElement): Promise<number> {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const source = parsed.querySelector(".book-print");
  if (!source) throw new Error(t("This page has no book in it."));
  const css = parsed.querySelector("style")?.textContent ?? "";
  const size = /@page\s*\{\s*size:\s*([^;]+);/.exec(css)?.[1].trim() ?? "6in 9in";
  const [width, height] = size.split(/\s+/).map((part) => Number.parseFloat(part));
  const column = openColumn(document.importNode(source, true), css, size);
  try {
    // Laying the column out asks for its fonts; measure once they are in.
    column.measure();
    await document.fonts.ready;
    const { sections, parts, pageHeight } = column.measure();
    const slices = pageSlices(sections, pageHeight);
    // A prologue numbered in roman numerals has no running head (see printCss).
    const headlessPrologues = /@page\s+prologue\b/.test(css);
    const headers = source.getAttribute("data-headers") as PageHeaders | null;
    const bookTitle = source.querySelector("h1.book")?.textContent ?? "";
    const textWidth = width - MARGINS.inner - MARGINS.outer;
    const titleTop = (height * 0.35 - MARGINS.top) * PX;

    const pages = document.createElement("div");
    pages.className = "pagedjs_pages";
    slices.forEach((slice, index) => {
      const right = index % 2 === 0;
      const page = box(`pagedjs_page fast-page ${right ? "pagedjs_right_page" : "pagedjs_left_page"}${index === 0 ? " pagedjs_first_page" : ""}${slice.section === null ? " pagedjs_blank_page" : ""}`);
      const sheet = box("pagedjs_sheet book-print");
      page.appendChild(sheet);
      pages.appendChild(page);
      const left = right ? MARGINS.inner : MARGINS.outer;
      const area = box("pagedjs_area");
      area.style.cssText = `top: ${MARGINS.top}in; left: ${left}in; width: ${textWidth}in; height: ${pageHeight}px;`;
      sheet.appendChild(area);
      if (slice.section === null) return;

      const part = parts[slice.section];
      const { blocks } = sections[slice.section];
      const element = part.element;
      const title = element.matches("h1.book");
      const first = index === 0 || slices[index - 1].section !== slice.section;
      const cut = box("fast-slice");
      // The title hangs partway down its page, so it needs the whole page: a box only as tall as the title would clip it away.
      cut.style.height = `${title ? pageHeight : slice.bottom - slice.top}px`;
      const holder = title ? box("") : (element.cloneNode(false) as HTMLElement);
      // The section's own spacing is already in where its blocks were measured.
      holder.style.cssText += ";position: relative; height: 100%; margin: 0; padding: 0;";
      if (!first) holder.removeAttribute("id");
      const floats = part.blocks.filter((item) => item.matches(BESIDE));
      blocks.forEach((block, at) => {
        // One inside a paragraph is drawn with it.
        if (part.blocks[at].matches(INSET)) return;
        if (block.top >= slice.bottom || block.top + block.height <= slice.top) return;
        const copy = part.blocks[at].cloneNode(true) as HTMLElement;
        copy.style.position = "absolute";
        copy.style.top = `${title ? titleTop : block.top - slice.top}px`;
        copy.style.left = "0";
        copy.style.right = "0";
        const picture = copy.matches(BESIDE);
        if (picture) copy.style[copy.matches(".right") ? "left" : "right"] = "auto";
        else keepClear(copy, part.blocks[at], floats);
        if (copy.matches(".verse")) {
          // A poem stands beside a picture as a block, so it keeps the place it was measured in.
          const [own, all, edge] = [part.blocks[at].getBoundingClientRect(), element.getBoundingClientRect(), getComputedStyle(part.blocks[at])];
          copy.style.left = `${own.left - all.left - Number.parseFloat(edge.marginLeft)}px`;
          copy.style.right = `${all.right - own.right - Number.parseFloat(edge.marginRight)}px`;
        }
        if (!picture) copy.style.marginTop = "0";
        copy.style.marginBottom = "0";
        holder.appendChild(copy);
      });
      cut.appendChild(holder);
      area.appendChild(cut);

      const chapter = element.matches("article.chapter");
      if (chapter && !first && headers !== "none" && !(headlessPrologues && element.classList.contains("prologue"))) {
        sheet.appendChild(margin("top", left, textWidth, headers === "both" && !right ? bookTitle : (element.querySelector("h1")?.textContent ?? "")));
      }
      // fillBookPages writes the numbers; front pages and the title page have none.
      if (!title && !element.matches(".front-page")) sheet.appendChild(margin("bottom", left, textWidth, ""));
    });

    into.classList.add("fast-book");
    into.style.setProperty("--pagedjs-width", `${width}in`);
    into.style.setProperty("--pagedjs-height", `${height}in`);
    const style = document.createElement("style");
    style.textContent = pageCss(css, width, height);
    into.replaceChildren(style, pages);
    return slices.length;
  } finally {
    column.close();
  }
}

/**
 * On a page every block stands by itself, so one beside a picture is given a
 * gap of the same size and place, and its words wrap as they were measured.
 */
function keepClear(copy: HTMLElement, measured: Element, floats: Element[]): void {
  const own = measured.getBoundingClientRect();
  const style = getComputedStyle(measured);
  const px = (value: string) => Number.parseFloat(value) || 0;
  const left = own.left + px(style.borderLeftWidth) + px(style.paddingLeft);
  const right = own.right - px(style.borderRightWidth) - px(style.paddingRight);
  let above = own.top;
  const gaps: HTMLElement[] = [];
  for (const picture of floats) {
    const at = picture.getBoundingClientRect();
    const edge = getComputedStyle(picture);
    const top = Math.max(own.top, at.top - px(edge.marginTop));
    const bottom = at.bottom + px(edge.marginBottom);
    if (bottom <= own.top || top >= own.bottom || measured.contains(picture)) continue;
    const side = picture.matches(".right") ? "right" : "left";
    const width = side === "right" ? right - at.left + px(edge.marginLeft) : at.right + px(edge.marginRight) - left;
    if (width <= 0) continue;
    const gap = document.createElement("span");
    gap.style.cssText = `float: ${side}; clear: both; width: ${width}px; height: ${bottom - top}px; margin-top: ${Math.max(0, top - above)}px; shape-outside: border-box;`;
    gaps.push(gap);
    above = bottom;
  }
  copy.prepend(...gaps);
}

function box(className: string): HTMLElement {
  const element = document.createElement("div");
  if (className) element.className = className;
  return element;
}

function margin(where: "top" | "bottom", left: number, width: number, text: string): HTMLElement {
  const outer = box(`pagedjs_margin-${where}-center`);
  outer.style.cssText = `left: ${left}in; width: ${width}in; ${where}: 0; height: ${where === "top" ? MARGINS.top : MARGINS.bottom}in;`;
  const content = box("pagedjs_margin-content");
  content.textContent = text;
  outer.appendChild(content);
  return outer;
}

/** The book's own styles, kept to the pages, and the pages' size on screen and on paper. */
function pageCss(css: string, width: number, height: number): string {
  return `@scope (.fast-book) {
${withoutPageRules(css)}
}
.fast-book .fast-page { width: ${width}in; height: ${height}in; position: relative; }
.fast-book .pagedjs_sheet { position: absolute; inset: 0; overflow: hidden; background: #fff; }
.fast-book .pagedjs_area { position: absolute; }
.fast-book .fast-slice { position: relative; overflow: hidden; }
.fast-book [class^="pagedjs_margin-"] { position: absolute; display: flex; align-items: center; justify-content: center; text-align: center; color: ${INK}; }
.fast-book .pagedjs_margin-top-center { font-size: 8.5pt; font-variant: small-caps; letter-spacing: 0.05em; }
.fast-book .pagedjs_margin-bottom-center { font-size: 9pt; }
@media screen { .fast-book .fast-page { content-visibility: auto; contain-intrinsic-size: ${width}in ${height}in; } }
@media print {
  @page { size: ${width}in ${height}in; margin: 0; }
  .fast-book .fast-page { break-after: page; }
  .fast-book .fast-page:last-child { break-after: auto; }
}`;
}

/** The stylesheet less its @page rules: the pages draw their own margins, heads and numbers. */
export function withoutPageRules(css: string): string {
  let out = "";
  let at = 0;
  for (;;) {
    const start = css.indexOf("@page", at);
    if (start < 0) return out + css.slice(at);
    out += css.slice(at, start);
    let depth = 0;
    let end = css.indexOf("{", start);
    if (end < 0) return out;
    for (; end < css.length; end += 1) {
      if (css[end] === "{") depth += 1;
      else if (css[end] === "}" && --depth === 0) break;
    }
    at = end + 1;
  }
}
