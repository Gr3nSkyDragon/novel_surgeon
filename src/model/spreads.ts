import { t, tn } from "../i18n";
/**
 * The printed book held open: two facing pages at a time.
 *
 * Page 1 is a right-hand page with nothing facing it, then 2 and 3 face each
 * other, and so on. Openings count from 0 (page 1); the ebook cover, when the
 * PDF has one, is the opening before that.
 */
export const COVER_OPENING = -1;

export function lastOpening(pages: number): number {
  return Math.floor(Math.max(pages, 0) / 2);
}

/** The left and right pages of an opening, counted from 0. Null where there is no page. */
export function facingPages(opening: number, pages: number): [left: number | null, right: number | null] {
  const real = (page: number) => (page >= 0 && page < pages ? page : null);
  return [real(opening * 2 - 1), real(opening * 2)];
}

/** The opening a page (counted from 0) is in. */
export function openingOf(page: number): number {
  return Math.ceil(page / 2);
}

export function clampOpening(opening: number, pages: number, cover: boolean): number {
  return Math.min(Math.max(opening, cover ? COVER_OPENING : 0), lastOpening(pages));
}

/** "PDF page 1 of 240", "PDF pages 12 and 13 of 240", or "Cover". Counted as the PDF does; the printed numbers skip the title page. */
export function openingLabel(opening: number, pages: number): string {
  if (opening === COVER_OPENING) return t("Cover");
  const shown = facingPages(opening, pages).filter((page) => page !== null).map((page) => page + 1);
  return tn(shown.length, "PDF page {shown} of {pages}", "PDF pages {shown} of {pages}", { shown: shown.join(" and "), pages });
}
