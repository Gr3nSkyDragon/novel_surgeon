/**
 * How a book's pages look on the desk: typeface, spacing, paragraphs,
 * alignment and drop caps. Saved with the book (inside project.theme.page).
 */

export type FontChoice = {
  id: string;
  name: string;
  /** The family checked to see whether it is installed. */
  probe: string;
  stack: string;
  kind: "text" | "display";
};

/** Text faces that ship with Windows, macOS or Office, each with sensible fallbacks. */
export const TEXT_FONTS: FontChoice[] = [
  { id: "book", name: "Book (Palatino)", probe: "Palatino Linotype", stack: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif', kind: "text" },
  { id: "garamond", name: "Garamond", probe: "Garamond", stack: 'Garamond, "EB Garamond", "Adobe Garamond Pro", "Palatino Linotype", serif', kind: "text" },
  { id: "georgia", name: "Georgia", probe: "Georgia", stack: "Georgia, serif", kind: "text" },
  { id: "baskerville", name: "Baskerville", probe: "Baskerville Old Face", stack: '"Baskerville Old Face", Baskerville, "Libre Baskerville", Georgia, serif', kind: "text" },
  { id: "cambria", name: "Cambria", probe: "Cambria", stack: "Cambria, Georgia, serif", kind: "text" },
  { id: "constantia", name: "Constantia", probe: "Constantia", stack: "Constantia, Georgia, serif", kind: "text" },
  { id: "sitka", name: "Sitka", probe: "Sitka Text", stack: '"Sitka Text", "Sitka Small", Georgia, serif', kind: "text" },
  { id: "charter", name: "Charter", probe: "Charter", stack: 'Charter, "Bitstream Charter", "Sitka Text", Georgia, serif', kind: "text" },
  { id: "times", name: "Times New Roman", probe: "Times New Roman", stack: '"Times New Roman", Times, serif', kind: "text" },
  { id: "sans", name: "Clean sans (Segoe UI)", probe: "Segoe UI", stack: '"Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, sans-serif', kind: "text" },
  { id: "humanist", name: "Gill Sans", probe: "Gill Sans MT", stack: '"Gill Sans MT", "Gill Sans", Calibri, sans-serif', kind: "text" },
  { id: "typewriter", name: "Typewriter", probe: "Courier New", stack: '"Courier Prime", "Courier New", Courier, monospace', kind: "text" },
];

/** Decorative faces that only make sense for a drop cap. */
export const DISPLAY_FONTS: FontChoice[] = [
  { id: "blackletter", name: "Blackletter", probe: "Old English Text MT", stack: '"Old English Text MT", "UnifrakturMaguntia", "Palatino Linotype", serif', kind: "display" },
  { id: "engraved", name: "Engraved capitals", probe: "Castellar", stack: 'Castellar, "Trajan Pro", "Palatino Linotype", serif', kind: "display" },
  { id: "classic", name: "Classic display", probe: "Algerian", stack: 'Algerian, "Copperplate Gothic Bold", Copperplate, serif', kind: "display" },
  { id: "script", name: "Script", probe: "Edwardian Script ITC", stack: '"Edwardian Script ITC", "Monotype Corsiva", "Brush Script MT", cursive', kind: "display" },
  { id: "poster", name: "Bold poster", probe: "Bodoni MT Black", stack: '"Bodoni MT Black", "Bodoni MT", Didot, serif', kind: "display" },
];

export type PageStyle = {
  font: string;
  /** Text size in pixels on screen. */
  size: number;
  /** Line height as a multiple of the size. */
  leading: number;
  width: "narrow" | "medium" | "wide";
  /** Book-style indents or web-style space between paragraphs. */
  paragraphs: "indent" | "spaced";
  /** Indent depth in em. */
  indent: number;
  /** Leave the first paragraph of a chapter or scene flush left, as books do. */
  flushOpening: boolean;
  align: "left" | "justify";
  hyphenate: boolean;
  dropCap: "off" | "drop" | "raised";
  dropLines: number;
  /** "body" (same face as the text) or a font id. */
  dropFont: string;
  dropColor: "ink" | "accent" | "custom";
  dropHex: string;
  dropBold: boolean;
  /** Space between the drop cap and the text beside it, in em of the body text. */
  dropGap: number;
  /** Give open letters (T, V, W, Y...) less space, since their shape already leaves some. */
  dropOptical: boolean;
  /** Small capitals for the rest of the opening line. */
  leadIn: boolean;
};

export const DEFAULT_PAGE: PageStyle = {
  font: "book",
  size: 18,
  leading: 1.62,
  width: "medium",
  paragraphs: "spaced",
  indent: 1.5,
  flushOpening: true,
  align: "left",
  hyphenate: false,
  dropCap: "off",
  dropLines: 3,
  dropFont: "body",
  dropColor: "ink",
  dropHex: "#8b2e2e",
  dropBold: false,
  dropGap: 0.4,
  dropOptical: true,
  leadIn: false,
};

/** Letters whose right side is open beside the text, so they need less space after them. */
export const OPEN_INITIALS = ["A", "F", "L", "P", "T", "V", "W", "Y", "7"];

/** How much of the gap an open letter keeps. */
export const OPEN_INITIAL_SHARE = 0.35;

/** The letter a drop cap would show for this text: its first letter or digit, upper-cased. */
export function initialOf(text: string): string {
  const match = /[\p{L}\p{N}]/u.exec(text);
  return match ? match[0].toUpperCase() : "";
}

export const PAGE_WIDTHS: Record<PageStyle["width"], string> = {
  narrow: "640px",
  medium: "780px",
  wide: "940px",
};

export function resolvePage(page: Partial<PageStyle> | undefined): PageStyle {
  const merged = { ...DEFAULT_PAGE, ...(page ?? {}) };
  return {
    ...merged,
    size: clamp(merged.size, 13, 28),
    leading: clamp(merged.leading, 1.2, 2.2),
    indent: clamp(merged.indent, 0.5, 4),
    dropLines: Math.round(clamp(merged.dropLines, 2, 5)),
    dropGap: clamp(merged.dropGap, 0, 1),
  };
}

export function fontById(id: string): FontChoice {
  return [...TEXT_FONTS, ...DISPLAY_FONTS].find((font) => font.id === id) ?? TEXT_FONTS[0];
}

/** CSS custom properties and data attributes that make the page look the way the style says. */
export function pageStyleVars(style: PageStyle): { vars: Record<string, string>; data: Record<string, string> } {
  const body = fontById(style.font).stack;
  const drop = style.dropFont === "body" ? body : fontById(style.dropFont).stack;
  const dropColor = style.dropColor === "accent" ? "var(--accent)" : style.dropColor === "custom" ? style.dropHex : "var(--ink)";
  return {
    vars: {
      "--page-font": body,
      "--page-size": `${style.size}px`,
      "--page-leading": String(style.leading),
      "--page-width": PAGE_WIDTHS[style.width],
      "--page-indent": `${style.indent}em`,
      "--page-align": style.align,
      "--page-hyphens": style.hyphenate || style.align === "justify" ? "auto" : "manual",
      "--drop-font": drop,
      "--drop-color": dropColor,
      "--drop-lines": String(style.dropLines),
      "--drop-weight": style.dropBold ? "700" : "400",
      "--drop-gap": `calc(var(--page-size, 18px) * ${style.dropGap})`,
    },
    data: {
      para: style.paragraphs,
      flushOpening: style.flushOpening ? "on" : "off",
      dropcap: style.dropCap,
      leadin: style.leadIn ? "on" : "off",
      dropOptical: style.dropOptical ? "on" : "off",
    },
  };
}

function clamp(value: number, min: number, max: number): number {
  const number = Number.isFinite(value) ? value : min;
  return Math.min(max, Math.max(min, number));
}

let probeCanvas: CanvasRenderingContext2D | null = null;
const installed = new Map<string, boolean>();

/** Whether a font family is installed, by comparing its rendered width with generic fallbacks. */
export function isFontInstalled(family: string): boolean {
  const known = installed.get(family);
  if (known !== undefined) return known;
  if (typeof document === "undefined") return true;
  probeCanvas ??= document.createElement("canvas").getContext("2d");
  if (!probeCanvas) return true;
  const sample = "mmmmmmmmmmlliWW@#&QqRr1234";
  let found = false;
  for (const fallback of ["monospace", "serif", "sans-serif"]) {
    probeCanvas.font = `72px ${fallback}`;
    const base = probeCanvas.measureText(sample).width;
    probeCanvas.font = `72px "${family}", ${fallback}`;
    if (probeCanvas.measureText(sample).width !== base) {
      found = true;
      break;
    }
  }
  installed.set(family, found);
  return found;
}
