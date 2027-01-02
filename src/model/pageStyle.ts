import { t } from "../i18n";
import heights from "./data/dropcap-heights.json";
import lineRoom from "./data/dropcap-lines.json";
import type { FaceStyle, OwnFace, OwnFont } from "./types";
import { DEFAULT_ORNAMENTS, SCENE_FONT, SCENE_FONT_RANGE, ornamentVars, type OrnamentStyle } from "./ornaments";

/**
 * How a book's pages look on the desk: typeface, spacing, paragraphs,
 * alignment, drop caps and ornaments. Saved with the book (inside project.theme.page).
 */

export type FontChoice = {
  id: string;
  name: string;
  /** The family checked to see whether it is installed. */
  probe: string;
  stack: string;
  kind: "text" | "display";
  /** The font file to carry inside exports: one bundled with Novel Surgeon (in public/fonts/dropcaps) or the writer's own. */
  file?: string;
  /** Where a font of the writer's own is loaded from. */
  url?: string;
  /** For bundled drop cap faces: the genre group it is listed under. */
  genre?: string;
  /** Capitals this face has no drawing for; they show in a plain serif instead. */
  missing?: string;
  /** For a text typeface that isn't the computer's own: its files, which exports carry. */
  faces?: FontFile[];
};

export type FontFile = { style: FaceStyle; url: string; varies?: boolean; sealed?: boolean };

/**
 * Browsers size a drop cap by the capital height its first font claims, and
 * some display fonts claim a fraction of the truth (Rye: a quarter), which made
 * their letters shoot far above the page. So every bundled face is listed after
 * this one, which holds nothing but a space: it supplies a capital height that
 * is known to be right, and the faces themselves are scaled to match it.
 */
const DROP_METRICS = "Novel Surgeon Drop Metrics";
const METRICS_FILE = "cinzel.ttf";
const METRICS_CAP = 0.7;

/** How far one letter may rise above, or stop short of, the font's usual capital before it is scaled on its own. */
const TALLEST = 1.08;
const SHORTEST = 0.94;

type Heights = Record<string, Record<string, number[]>>;
/** Measured letters by font: the bundled ones, and the writer's own once they are loaded. */
const HEIGHTS: Heights = { ...(heights as unknown as Heights) };
const LINE_ROOM: Record<string, number[]> = { ...(lineRoom as unknown as Record<string, number[]>) };

/**
 * The scale that makes a bundled font's capitals exactly as tall as the drop
 * cap should be, plus a scale of their own for letters with a tall flourish
 * (or short ones), from heights measured by scripts/measure_dropcap_fonts.py.
 */
export function dropScales(id: string): { all: number; letters: Record<string, number> } {
  const measured = HEIGHTS[id] ?? {};
  const tops = Object.entries(measured).filter(([letter]) => /[A-Z]/.test(letter)).map(([, [top]]) => top).sort((a, b) => a - b);
  if (tops.length === 0) return { all: 1, letters: {} };
  const usual = (tops[Math.floor((tops.length - 1) / 2)] + tops[Math.floor(tops.length / 2)]) / 2;
  const letters: Record<string, number> = {};
  for (const [letter, [top]] of Object.entries(measured)) {
    const fit = Math.min(TALLEST, Math.max(SHORTEST, top / usual));
    if (Math.abs(fit - top / usual) > 0.005) letters[letter] = (METRICS_CAP * fit) / top;
  }
  return { all: METRICS_CAP / usual, letters };
}

/** Where a drop cap font's file is served from. */
export function dropFontUrl(font: FontChoice): string {
  return font.url ?? `${import.meta.env?.BASE_URL ?? "/"}fonts/dropcaps/${font.file}`;
}

/** How tall a plain serif's capitals are, and the room its lines take, when the real font can't be measured. */
const SERIF = { cap: 0.68, ascent: 0.95, descent: 0.25 };

/**
 * What an e-book or Word file needs to set one drop cap itself, since neither
 * has the browser's initial-letter: the font size that makes this letter one
 * unit tall, where its lines sit around the baseline (in fractions of that
 * size), how far a swash reaches out to its left, and the font file to carry along, if the letter is in a bundled face.
 */
export function dropLetter(page: PageStyle, letter: string): { size: number; ascent: number; descent: number; hang: number; file?: string; font: FontChoice } {
  const font = fontById(page.dropFont === "body" ? page.font : page.dropFont);
  const measured = HEIGHTS[font.id]?.[letter];
  if (!font.file || !measured) return { size: 1 / SERIF.cap, ascent: SERIF.ascent, descent: SERIF.descent, hang: 0, font };
  const { all, letters } = dropScales(font.id);
  const [ascent, descent] = LINE_ROOM[font.id];
  return { size: (letters[letter] ?? all) / METRICS_CAP, ascent, descent, hang: measured[2] ?? 0, file: font.file, font };
}

/** The room left between a drop cap and the text beside it, in em of the body text. */
export function dropSpace(page: PageStyle, letter: string): number {
  return page.dropGap * (page.dropOptical && OPEN_INITIALS.includes(letter) ? OPEN_INITIAL_SHARE : 1);
}

/** The @font-face rules for the bundled faces. */
export function bundledFontCss(base = "/"): string {
  return [
    fontFace(DROP_METRICS, `${base}fonts/dropcaps/${METRICS_FILE}`, "unicode-range: U+20;"),
    fontFace(SCENE_FONT.family, `${base}fonts/symbols/${SCENE_FONT.file}`, `unicode-range: ${SCENE_FONT_RANGE};`),
    ...TEXT_FONTS.flatMap((font) => (font.faces ? textFaces(font, base) : [])),
    ...BUNDLED_FONTS.map((font) => scaledFaces(font, `${base}fonts/dropcaps/${font.file}`)),
  ].join("\n");
}

function fontFace(family: string, url: string, extra: string): string {
  return `@font-face { font-family: "${family}"; src: url("${url}") format("truetype"); font-display: swap; ${extra} }`;
}

function scaledFaces(font: FontChoice, url: string): string {
  const percent = (scale: number) => `size-adjust: ${Math.round(scale * 10000) / 100}%;`;
  const { all, letters } = dropScales(font.id);
  return [
    fontFace(font.probe, url, percent(all)),
    // Later rules win for the letters they cover.
    ...Object.entries(letters).map(([letter, scale]) => fontFace(font.probe, url, `${percent(scale)} unicode-range: U+${letter.charCodeAt(0).toString(16)};`)),
  ].join("\n");
}

const OWN_FONTS = new Map<string, FontChoice>();

/** Make drop caps of the writer's own available everywhere the bundled ones are, or (no address) take them away again. */
export function registerOwnFont(font: OwnFont, url: string | null): void {
  if (typeof document !== "undefined") document.querySelector(`style[data-own-font="${font.id}"]`)?.remove();
  if (!url) {
    OWN_FONTS.delete(font.id);
    return;
  }
  const family = `Novel Surgeon Own ${font.id}`;
  const choice: FontChoice = { id: font.id, name: font.name, probe: family, stack: `"${DROP_METRICS}", "${family}", serif`, kind: "display", file: font.file, url, missing: font.missing };
  const sides = Object.values(font.letters);
  HEIGHTS[font.id] = font.letters;
  LINE_ROOM[font.id] = [Math.max(0.8, ...sides.map(([top]) => top)), Math.max(0.2, ...sides.map(([, low]) => low))];
  OWN_FONTS.set(font.id, choice);
  if (typeof document === "undefined") return;
  const style = document.createElement("style");
  style.dataset.ownFont = font.id;
  style.textContent = scaledFaces(choice, url);
  document.head.appendChild(style);
}

export function ownFonts(): FontChoice[] {
  return [...OWN_FONTS.values()];
}

/** Each style of a text typeface, under one family name. */
function textFaces(font: FontChoice, base = ""): string[] {
  return (font.faces ?? []).map(({ style, url, varies }) => `@font-face { font-family: "${font.probe}"; src: url("${base}${url}"); font-weight: ${varies ? "100 900" : style.startsWith("bold") ? 700 : 400}; font-style: ${style.endsWith("italic") ? "italic" : "normal"}; font-display: swap; }`);
}

/** The writer's own text typefaces, by id: every style of one that has been added. */
const OWN_TEXT = new Map<string, { name: string; faces: Map<string, FontFile> }>();
/** Files with the same name make one typeface, whichever order they come in. */
export const textFontId = (name: string): string => `own-text-${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}`;
const STYLES: FaceStyle[] = ["regular", "italic", "bold", "bold-italic"];

/** Make one style of the writer's own typeface available, or (no address) take it away again. */
export function registerOwnFace(face: OwnFace, url: string | null): void {
  const id = textFontId(face.name);
  const family = OWN_TEXT.get(id) ?? { name: face.name, faces: new Map<string, FontFile>() };
  if (url) family.faces.set(face.id, { style: face.style, url, varies: face.varies, sealed: face.sealed });
  else family.faces.delete(face.id);
  if (family.faces.size) OWN_TEXT.set(id, family);
  else OWN_TEXT.delete(id);
  if (typeof document === "undefined") return;
  document.querySelector(`style[data-own-text="${id}"]`)?.remove();
  const font = ownText(id);
  if (!font) return;
  const style = document.createElement("style");
  style.dataset.ownText = id;
  style.textContent = textFaces(font).join("\n");
  document.head.appendChild(style);
}

function ownText(id: string): FontChoice | undefined {
  const family = OWN_TEXT.get(id);
  if (!family) return undefined;
  // Two files of one style would be the same letters twice: the last one added is used.
  const byStyle = new Map([...family.faces.values()].map((face) => [face.style, face]));
  const probe = `Novel Surgeon Text ${id}`;
  return { id, name: family.name, probe, stack: `"${probe}", Georgia, serif`, kind: "text", faces: STYLES.flatMap((style) => byStyle.get(style) ?? []) };
}

export const ownTextFonts = (): FontChoice[] => [...OWN_TEXT.keys()].flatMap((id) => ownText(id) ?? []);

/** A text typeface that comes with the app, in public/fonts/text. */
function textFont(id: string, name: string, styles = STYLES): FontChoice {
  // Not the plain name, which a drop cap of the same typeface has.
  const probe = `Novel Surgeon Text ${name}`;
  return { id, name, probe, stack: `"${probe}", Georgia, serif`, kind: "text", faces: styles.map((style) => ({ style, url: `fonts/text/${id}-${style}.ttf` })) };
}

/** Alphabets of ornamented initials, made into fonts by scripts/build_ornaments.py. Some have letters nobody has drawn. */
function initials(id: string, name: string, missing = ""): FontChoice {
  return { ...bundled(`initials-${id}`, name, "initials", "serif"), missing };
}

function bundled(id: string, name: string, genre: string, fallback: string): FontChoice {
  const family = `Novel Surgeon ${name}`;
  return { id, name, probe: family, stack: `"${DROP_METRICS}", "${family}", ${fallback}`, kind: "display", file: `${id}.ttf`, genre };
}

/**
 * Drop cap faces bundled with the app, grouped by genre. All are under the
 * SIL Open Font License or Apache 2.0 (licenses in public/fonts/dropcaps/licenses),
 * from Google's font repository; scripts/fetch_dropcap_fonts.sh fetches them.
 */
export const GENRE_FONTS: { id: string; label: string; fonts: FontChoice[] }[] = [
  {
    id: "fantasy",
    label: t("Fantasy"),
    fonts: [
      bundled("cinzel-decorative", "Cinzel Decorative", "fantasy", "serif"),
      bundled("uncial-antiqua", "Uncial Antiqua", "fantasy", "serif"),
      bundled("medievalsharp", "MedievalSharp", "fantasy", "serif"),
      bundled("almendra-display", "Almendra Display", "fantasy", "serif"),
      bundled("almendra", "Almendra", "fantasy", "serif"),
      bundled("macondo-swash-caps", "Macondo Swash Caps", "fantasy", "serif"),
      bundled("fondamento", "Fondamento", "fantasy", "serif"),
      bundled("kings", "Kings", "fantasy", "serif"),
    ],
  },
  {
    id: "gothic",
    label: t("Blackletter"),
    fonts: [
      bundled("unifraktur-maguntia", "UnifrakturMaguntia", "gothic", "serif"),
      bundled("unifraktur-cook", "UnifrakturCook", "gothic", "serif"),
      bundled("pirata-one", "Pirata One", "gothic", "serif"),
      bundled("grenze-gotisch", "Grenze Gotisch", "gothic", "serif"),
    ],
  },
  {
    id: "horror",
    label: t("Horror"),
    fonts: [
      bundled("creepster", "Creepster", "horror", "fantasy, serif"),
      bundled("nosifer", "Nosifer", "horror", "fantasy, serif"),
      bundled("butcherman", "Butcherman", "horror", "fantasy, serif"),
      bundled("eater", "Eater", "horror", "fantasy, serif"),
      bundled("jolly-lodger", "Jolly Lodger", "horror", "fantasy, serif"),
      bundled("griffy", "Griffy", "horror", "fantasy, serif"),
    ],
  },
  {
    id: "scifi",
    label: t("Science Fiction"),
    fonts: [
      bundled("orbitron", "Orbitron", "scifi", "sans-serif"),
      bundled("audiowide", "Audiowide", "scifi", "sans-serif"),
      bundled("michroma", "Michroma", "scifi", "sans-serif"),
      bundled("oxanium", "Oxanium", "scifi", "sans-serif"),
      bundled("zen-dots", "Zen Dots", "scifi", "sans-serif"),
    ],
  },
  {
    id: "romance",
    label: t("Romance"),
    fonts: [
      bundled("great-vibes", "Great Vibes", "romance", "cursive"),
      bundled("pinyon-script", "Pinyon Script", "romance", "cursive"),
      bundled("parisienne", "Parisienne", "romance", "cursive"),
      bundled("alex-brush", "Alex Brush", "romance", "cursive"),
      bundled("rouge-script", "Rouge Script", "romance", "cursive"),
    ],
  },
  {
    id: "mystery",
    label: t("Mystery & Thriller"),
    fonts: [
      bundled("special-elite", "Special Elite", "mystery", "serif"),
      bundled("poiret-one", "Poiret One", "mystery", "serif"),
      bundled("limelight", "Limelight", "mystery", "serif"),
      bundled("abril-fatface", "Abril Fatface", "mystery", "serif"),
      bundled("federo", "Federo", "mystery", "serif"),
      bundled("stardos-stencil", "Stardos Stencil", "mystery", "serif"),
    ],
  },
  {
    id: "historical",
    label: t("Historical"),
    fonts: [
      bundled("im-fell-english-sc", "IM Fell English", "historical", "serif"),
      bundled("im-fell-french-canon-sc", "IM Fell French Canon", "historical", "serif"),
      bundled("playfair-display-sc", "Playfair Display SC", "historical", "serif"),
      bundled("cinzel", "Cinzel", "historical", "serif"),
      bundled("sorts-mill-goudy", "Sorts Mill Goudy", "historical", "serif"),
      bundled("kauffer-hand-title", "Kauffer Hand", "historical", "serif"),
    ],
  },
  {
    id: "literary",
    label: t("Literary"),
    fonts: [
      bundled("bodoni-moda", "Bodoni Moda", "literary", "serif"),
      bundled("dm-serif-display", "DM Serif Display", "literary", "serif"),
      bundled("libre-caslon-display", "Libre Caslon Display", "literary", "serif"),
      bundled("gloock", "Gloock", "literary", "serif"),
      bundled("della-respira", "Della Respira", "literary", "serif"),
    ],
  },
  {
    id: "western",
    label: t("Western"),
    fonts: [
      bundled("rye", "Rye", "western", "serif"),
      bundled("smokum", "Smokum", "western", "serif"),
      bundled("ewert", "Ewert", "western", "serif"),
      bundled("sancreek", "Sancreek", "western", "serif"),
      bundled("holtwood-one-sc", "Holtwood One SC", "western", "serif"),
    ],
  },
  {
    id: "playful",
    label: t("Playful & Retro"),
    fonts: [
      bundled("henny-penny", "Henny Penny", "playful", "fantasy, serif"),
      bundled("mystery-quest", "Mystery Quest", "playful", "fantasy, serif"),
      bundled("fascinate", "Fascinate", "playful", "fantasy, serif"),
      bundled("monoton", "Monoton", "playful", "fantasy, serif"),
    ],
  },
  {
    id: "framed",
    label: t("Illustrated, Framed"),
    fonts: [
      initials("field", "Wildflowers"),
      initials("gothic", "Gothic"),
      initials("gothic-1880", "Gothic 1880"),
      initials("late-gothic", "Late Gothic", "ST"),
      initials("arabesque", "Arabesque"),
      initials("leaf", "Leaf"),
      initials("behrens-1908", "Behrens 1908"),
      initials("nouveau-initials", "Art Nouveau"),
      initials("fine-1532", "Oronce Fine 1532"),
      initials("versteegh", "Versteegh"),
    ],
  },
  {
    id: "flourished",
    label: t("Illustrated, Open"),
    fonts: [
      initials("illuminated-1490", "Illuminated 1490"),
      initials("english-15th", "English, 15th c."),
      initials("neogothic", "Neo-Gothic"),
      initials("walthari", "Walthari"),
      initials("sugar", "Gingerbread 1890"),
      initials("tuscan-1845", "Tuscan 1845"),
      initials("relief", "Relief"),
    ],
  },
];

export const BUNDLED_FONTS: FontChoice[] = GENRE_FONTS.flatMap((group) => group.fonts);

/** Alphabets that were too hard to read and are gone, and what a book that used one gets instead. */
const RETIRED_FONTS = new Map<string, string>([
  ...["arabesque-16th", "tendril-1900", "missale-1515", "schoeffer-1518", "renaissance-19th", "voskens-1654", "cross-stitch"].map((id): [string, string] => [`initials-${id}`, "initials-arabesque"]),
  ...["english-decorative", "andrade", "german-baroque", "baroque-1655", "baroque-1884", "renaissance-alphabet", "silhouette"].map((id): [string, string] => [`initials-${id}`, "initials-illuminated-1490"]),
]);

let fontsRegistered = false;

/**
 * Declare the bundled faces once. The browser only downloads one when
 * something on screen (or in print) actually uses it.
 */
export function registerBundledFonts(base = "/"): void {
  if (fontsRegistered || typeof document === "undefined") return;
  fontsRegistered = true;
  const style = document.createElement("style");
  style.dataset.novelSurgeonFonts = "";
  style.textContent = bundledFontCss(base);
  document.head.appendChild(style);
}

/** Text faces that come with the app, and ones that ship with Windows, macOS or Office, each with sensible fallbacks. */
export const TEXT_FONTS: FontChoice[] = [
  { id: "book", name: t("Book (Palatino)"), probe: "Palatino Linotype", stack: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif', kind: "text" },
  { id: "garamond", name: "Garamond", probe: "Garamond", stack: 'Garamond, "EB Garamond", "Adobe Garamond Pro", "Palatino Linotype", serif', kind: "text" },
  { id: "georgia", name: "Georgia", probe: "Georgia", stack: "Georgia, serif", kind: "text" },
  { id: "baskerville", name: "Baskerville", probe: "Baskerville Old Face", stack: '"Baskerville Old Face", Baskerville, "Libre Baskerville", Georgia, serif', kind: "text" },
  { id: "cambria", name: "Cambria", probe: "Cambria", stack: "Cambria, Georgia, serif", kind: "text" },
  { id: "constantia", name: "Constantia", probe: "Constantia", stack: "Constantia, Georgia, serif", kind: "text" },
  { id: "sitka", name: "Sitka", probe: "Sitka Text", stack: '"Sitka Text", "Sitka Small", Georgia, serif', kind: "text" },
  { id: "charter", name: "Charter", probe: "Charter", stack: 'Charter, "Bitstream Charter", "Sitka Text", Georgia, serif', kind: "text" },
  { id: "times", name: t("Times New Roman"), probe: "Times New Roman", stack: '"Times New Roman", Times, serif', kind: "text" },
  { id: "sans", name: t("Clean Sans (Segoe UI)"), probe: "Segoe UI", stack: '"Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, sans-serif', kind: "text" },
  { id: "humanist", name: t("Gill Sans"), probe: "Gill Sans MT", stack: '"Gill Sans MT", "Gill Sans", Calibri, sans-serif', kind: "text" },
  { id: "typewriter", name: "Typewriter", probe: "Courier New", stack: '"Courier Prime", "Courier New", Courier, monospace', kind: "text" },
  textFont("eb-garamond", "EB Garamond"),
  textFont("cormorant-garamond", "Cormorant Garamond"),
  textFont("crimson-pro", "Crimson Pro"),
  textFont("libre-baskerville", "Libre Baskerville"),
  textFont("libre-caslon-text", "Libre Caslon Text"),
  textFont("vollkorn", "Vollkorn"),
  textFont("alegreya", "Alegreya"),
  textFont("literata", "Literata"),
  textFont("im-fell-english", "IM Fell English", ["regular", "italic"]),
  // The drop cap of the same typeface has the plain id.
  textFont("sorts-mill-goudy-text", "Sorts Mill Goudy", ["regular", "italic"]),
];

/** Decorative faces that only make sense for a drop cap. */
export const DISPLAY_FONTS: FontChoice[] = [
  { id: "blackletter", name: "Blackletter", probe: "Old English Text MT", stack: '"Old English Text MT", "UnifrakturMaguntia", "Palatino Linotype", serif', kind: "display" },
  { id: "engraved", name: t("Engraved Capitals"), probe: "Castellar", stack: 'Castellar, "Trajan Pro", "Palatino Linotype", serif', kind: "display" },
  { id: "classic", name: t("Classic Display"), probe: "Algerian", stack: 'Algerian, "Copperplate Gothic Bold", Copperplate, serif', kind: "display" },
  { id: "script", name: "Script", probe: "Edwardian Script ITC", stack: '"Edwardian Script ITC", "Monotype Corsiva", "Brush Script MT", cursive', kind: "display" },
  { id: "poster", name: t("Bold Poster"), probe: "Bodoni MT Black", stack: '"Bodoni MT Black", "Bodoni MT", Didot, serif', kind: "display" },
];

export type PageStyle = {
  font: string;
  /** Text size in pixels on screen. */
  size: number;
  /** Line height as a multiple of the size. */
  leading: number;
  /** "print" is as wide as the paperback's text, so that words wrap on the screen where they will on paper. */
  width: "narrow" | "medium" | "wide" | "print";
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
} & OrnamentStyle;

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
  ...DEFAULT_ORNAMENTS,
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

export const PAGE_WIDTHS: Record<Exclude<PageStyle["width"], "print">, string> = {
  narrow: "640px",
  medium: "780px",
  wide: "940px",
};

export function resolvePage(page: Partial<PageStyle> | undefined): PageStyle {
  const merged = { ...DEFAULT_PAGE, ...(page ?? {}) };
  return {
    ...merged,
    dropFont: RETIRED_FONTS.get(merged.dropFont) ?? merged.dropFont,
    size: clamp(merged.size, 13, 28),
    leading: clamp(merged.leading, 1.2, 2.2),
    indent: clamp(merged.indent, 0.5, 4),
    dropLines: Math.round(clamp(merged.dropLines, 2, 5)),
    dropGap: clamp(merged.dropGap, 0, 1),
  };
}

export function fontById(id: string): FontChoice {
  return OWN_FONTS.get(id) ?? ownText(id) ?? [...TEXT_FONTS, ...DISPLAY_FONTS, ...BUNDLED_FONTS].find((font) => font.id === id) ?? TEXT_FONTS[0];
}

/** CSS custom properties and data attributes that make the page look the way the style says. */
/** `printed` is how wide the paperback's text is, in em of its body. */
export function pageStyleVars(style: PageStyle, printed = 36): { vars: Record<string, string>; data: Record<string, string> } {
  const body = fontById(style.font).stack;
  const drop = style.dropFont === "body" ? body : fontById(style.dropFont).stack;
  const ornaments = ornamentVars(style);
  const dropColor = style.dropColor === "accent" ? "var(--accent)" : style.dropColor === "custom" ? style.dropHex : "var(--ink)";
  return {
    vars: {
      "--page-font": body,
      "--page-size": `${style.size}px`,
      "--page-leading": String(style.leading),
      "--page-width": style.width === "print" ? `calc(${Math.round(printed * style.size)}px + 7.2rem)` : (PAGE_WIDTHS[style.width] ?? PAGE_WIDTHS.medium),
      "--page-indent": `${style.indent}em`,
      "--page-align": style.align === "left" ? "start" : style.align,
      "--page-hyphens": style.hyphenate || style.align === "justify" ? "auto" : "manual",
      "--drop-font": drop,
      "--drop-color": dropColor,
      "--drop-lines": String(style.dropLines),
      "--drop-weight": style.dropBold ? "700" : "400",
      "--drop-gap": `calc(var(--page-size, 18px) * ${style.dropGap})`,
      ...ornaments.vars,
    },
    data: {
      ...ornaments.data,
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
  if (family.startsWith("Novel Surgeon ")) return true;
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
