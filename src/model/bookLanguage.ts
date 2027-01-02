import { t } from "../i18n";
import { setEbook } from "./ebook";
import type { BookPage } from "./frontPages";
import { parseProse, serializeProse, type ProseBlock } from "./markdown";
import type { Project } from "./types";

/**
 * The language a book is written in, and what follows from it: which way its
 * lines run, how its paragraphs are set, and its quotation marks. English
 * when nothing has been chosen, and then nothing here changes anything.
 */
export type QuoteStyle = "curly" | "single" | "low" | "low-polish" | "low-hungarian" | "guillemets" | "guillemets-spaced" | "guillemets-in" | "same" | "corner";
type Marks = { open: string; close: string };
/** The outer marks, then the ones inside them. */
const MARKS: Record<QuoteStyle, [Marks, Marks]> = {
  curly: [{ open: "“", close: "”" }, { open: "‘", close: "’" }],
  single: [{ open: "‘", close: "’" }, { open: "“", close: "”" }],
  low: [{ open: "„", close: "“" }, { open: "‚", close: "‘" }],
  "low-polish": [{ open: "„", close: "”" }, { open: "«", close: "»" }],
  "low-hungarian": [{ open: "„", close: "”" }, { open: "»", close: "«" }],
  guillemets: [{ open: "«", close: "»" }, { open: "“", close: "”" }],
  // The thin space that doesn't break, as French is set.
  "guillemets-spaced": [{ open: "«\u202f", close: "\u202f»" }, { open: "“", close: "”" }],
  "guillemets-in": [{ open: "»", close: "«" }, { open: "›", close: "‹" }],
  same: [{ open: "”", close: "”" }, { open: "’", close: "’" }],
  corner: [{ open: "「", close: "」" }, { open: "『", close: "』" }],
};
export const QUOTE_STYLES = Object.keys(MARKS) as QuoteStyle[];
export const quoteMarks = (style: QuoteStyle) => MARKS[style];
/** What a style looks like, for a list of them. */
export const quoteSample = (style: QuoteStyle): string => {
  const [outer, inner] = MARKS[style];
  return `${outer.open}A ${inner.open}B${inner.close}${outer.close}`;
};

const primary = (language: string) => language.toLowerCase().split("-")[0];
const USUAL: Record<string, QuoteStyle> = { de: "low", cs: "low", sk: "low", sl: "low", bg: "low", is: "low", lt: "low", et: "low", hr: "low-polish", pl: "low-polish", ro: "low-polish", hu: "low-hungarian", fr: "guillemets-spaced", es: "guillemets", it: "guillemets", pt: "guillemets", el: "guillemets", ru: "guillemets", uk: "guillemets", nb: "guillemets", no: "guillemets", ar: "guillemets", fa: "guillemets", da: "guillemets-in", sv: "same", fi: "same", ja: "corner" };
/** The marks books in this language usually have. */
export function usualQuotes(language: string): QuoteStyle {
  if (/^zh-(hant|tw|hk)/i.test(language)) return "corner";
  if (/^(pt-br|es-mx)$/i.test(language)) return "curly";
  return USUAL[primary(language)] ?? "curly";
}

export const bookLanguage = (project: Pick<Project, "ebook"> | null | undefined): string => project?.ebook?.language || "en";
export const bookQuotes = (project: Pick<Project, "quotes"> | null | undefined): QuoteStyle => project?.quotes ?? "curly";
export const parseQuotes = (value: unknown): QuoteStyle | undefined => (QUOTE_STYLES.includes(value as QuoteStyle) ? (value as QuoteStyle) : undefined);

/** Choosing a language brings its quotation marks with it. */
export function setBookLanguage(project: Project, language: string): Project {
  const { quotes: _old, ...rest } = setEbook(project, { language: language === "en" ? undefined : language });
  return language === "en" ? rest : { ...rest, quotes: usualQuotes(language) };
}

/* ---------- Direction and setting ---------- */

const RTL = new Set(["ar", "arc", "ckb", "dv", "fa", "he", "ps", "sd", "ug", "ur", "yi"]);
export const isRtl = (language: string) => RTL.has(primary(language));
export const isCjk = (language: string) => ["ja", "zh", "ko"].includes(primary(language));

/** Serif faces that have the language's characters, for when the book's own font has none. */
function cjkFonts(language: string): string {
  if (primary(language) === "ja") return t("\"Hiragino Mincho ProN\", \"Yu Mincho\", \"Noto Serif CJK JP\", \"Noto Serif JP\", \"MS Mincho\"");
  if (primary(language) === "ko") return t("\"AppleMyungjo\", \"Batang\", \"Noto Serif CJK KR\", \"Noto Serif KR\"");
  return /^zh-(hant|tw|hk)/i.test(language) ? t("\"Songti TC\", \"PMingLiU\", \"Noto Serif CJK TC\", \"Noto Serif TC\"") : t("\"Songti SC\", \"SimSun\", \"Noto Serif CJK SC\", \"Noto Serif SC\"");
}

/** What the language asks of the pages in `scope`, a CSS selector: their direction, and for Chinese, Japanese and Korean how lines break, paragraphs begin and words are stressed. */
export function languageCss(scope: string, language: string): string {
  if (isRtl(language)) return `${scope} { direction: rtl; }`;
  if (!isCjk(language)) return "";
  const korean = primary(language) === "ko";
  // Chinese sets its dots under the characters, Japanese beside them.
  const dots = primary(language) === "ja" ? "filled sesame" : "filled dot; -webkit-text-emphasis-position: under; text-emphasis-position: under right";
  return [
    `${scope} p { line-break: strict; word-break: ${korean ? "keep-all" : "normal"}; hyphens: none; }`,
    ...(korean ? [] : [`${scope} p { text-spacing-trim: normal; text-autospace: normal; }`]),
    // These scripts have no slanted letters. Stress is a dot by each character.
    ...(korean ? [] : [`${scope} :is(em, i) { font-style: normal; -webkit-text-emphasis: ${dots}; text-emphasis: ${dots.split(";")[0]}; }`]),
  ].join("\n");
}
/** A paragraph's first line starts this far in, where it starts in at all. Null where the book's own setting stands. */
export const languageIndent = (language: string): string | null => (isCjk(language) ? (primary(language) === "zh" ? "2em" : "1em") : null);
export const languageFonts = (stack: string, language: string): string => (isCjk(language) ? stack.replace(/,\s*(serif|sans-serif|monospace)\s*$/, `, ${cjkFonts(language)}, $1`) : stack);

const SIDE = { left: "right", right: "left" } as const;
const other = (side: string) => SIDE[side as keyof typeof SIDE];
/** A page's styles the other way round, for a book read from right to left. What a writer set left or right themselves stays there. */
export function mirrorCss(css: string): string {
  return css.replace(/([^{}]*)\{([^{}]*)/g, (whole, selector: string, body: string) => {
    // A message sent sits across from one received, so both change sides.
    if (/\.(?:left|right)\b/.test(selector) && !/box-text|blockquote\.text/.test(selector)) return whole;
    // Where a chapter's title stands is the writer's own choice of side.
    const chosen = /h1|subtitle/.test(selector);
    const mirrored = body
      .replace(/(^|[;\s])((?:margin|padding|border)-)(left|right)(-[a-z]+)?(\s*:)/g, (_, lead: string, name: string, side: string, rest = "", colon: string) => `${lead}${name}${other(side)}${rest}${colon}`)
      .replace(/(^|[;\s])(left|right)(\s*:)/g, (_, lead: string, side: string, colon: string) => `${lead}${other(side)}${colon}`)
      .replace(/((?:text-align|float)\s*:\s*)(left|right)\b/g, (all: string, name: string, side: string) => (chosen ? all : `${name}${other(side)}`))
      .replace(/((?:margin|padding)\s*:\s*)([^;]+)/g, (all: string, name: string, value: string) => {
        const sides = value.trim().match(/(?:[^\s(]|\((?:[^()]|\([^()]*\))*\))+/g) ?? [];
        return sides.length === 4 ? `${name}${sides[0]} ${sides[3]} ${sides[2]} ${sides[1]}` : all;
      });
    return `${selector}{${mirrored}`;
  });
}

/* ---------- Quotation marks ---------- */

const LETTER = /[\p{L}\p{N}]/u;
export const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3000-\u303f\uff00-\uffef]|[\ud840-\ud87f][\udc00-\udfff]/;
/** What an opening mark comes after. */
const BEFORE_OPEN = /[\s([{<‘“„‚«‹»›「『\u2013\u2014-]/;
const DOUBLE = /["“”„«»「」]/;
const SINGLE = /['‘’‚‹›『』]/;
const SPACE = /[ \u00a0\u202f\u2009]/;

/**
 * The same words with their quotation marks in another style, whatever style
 * they were typed in. Each string is a run of the paragraph. Apostrophes stay
 * apostrophes. `paragraph` is worked out as one, so a mark at the end of an
 * italic word knows what comes after it.
 */
export function restyleQuotes(runs: string[], style: QuoteStyle): string[] {
  const all = runs.join("");
  if (!DOUBLE.test(all) && !SINGLE.test(all)) return runs;
  const home = runs.flatMap((run, index) => Array.from({ length: run.length }, () => index));
  const out = runs.map(() => "");
  const open: { single: boolean; /** « and its kind, which only close each other. */ angled: boolean; level: number }[] = [];
  const gone = new Set<number>();
  const at = (index: number) => all[index] ?? "";
  for (let index = 0; index < all.length; index += 1) {
    const mark = at(index);
    const single = SINGLE.test(mark);
    if (!single && !DOUBLE.test(mark)) {
      if (!gone.has(index)) out[home[index]] += mark;
      continue;
    }
    const [before, after] = [at(index - 1), at(index + 1)];
    const inside = open.at(-1);
    const begins = !before || BEFORE_OPEN.test(before);
    if (single && /['’‘]/.test(mark) && !(mark === "‘" && begins)) {
      // Between letters, after one with nothing to close, or where something was left off: 'tis, the '90s.
      const closes = open.some((item) => item.single) && !LETTER.test(after);
      const starts = begins && LETTER.test(after) && (mark === "'" || style === "same") && all.slice(index + 1).search(/['’](?![\p{L}\p{N}])/u) >= 0 && !/^['’]?(?:tis|twas|em|til|cause|\d)/iu.test(all.slice(index + 1));
      if (!closes && !starts) {
        out[home[index]] += "’";
        continue;
      }
    }
    const angled = /[«»‹›]/.test(mark);
    let same = open.length - 1;
    while (same >= 0 && (open[same].single !== single || open[same].angled !== angled)) same -= 1;
    let opens: boolean;
    if (/[„‚「『]/.test(mark)) opens = true;
    else if (/[」』]/.test(mark)) opens = false;
    // These point either way, depending on the language, and may have a space inside.
    else if (angled) opens = same < 0;
    else if (/[“‘]/.test(mark)) opens = same < 0 || (begins && !!LETTER.test(after));
    else if (/[”’]/.test(mark)) opens = same < 0 && begins && !!after;
    else opens = same < 0 ? begins || CJK.test(before) || !LETTER.test(before) : begins && LETTER.test(after);
    let level: number;
    if (opens) {
      level = style === "single" || inside ? open.length % 2 : single ? 1 : 0;
      open.push({ single, angled, level });
      if (angled) for (let next = index + 1; SPACE.test(at(next)); next += 1) gone.add(next);
    } else {
      level = same >= 0 ? open[same].level : single ? 1 : 0;
      if (same >= 0) open.length = same;
      if (angled && SPACE.test(before)) {
        // The space inside the mark was already written out.
        let run = home[index];
        for (let back = index - 1; SPACE.test(at(back)); back -= 1) {
          if (gone.has(back)) continue;
          run = home[back];
          out[run] = out[run].slice(0, -1);
        }
      }
    }
    out[home[index]] += MARKS[style][level][opens ? "open" : "close"];
  }
  return out;
}

/** A chapter as it goes into an export, in the marks chosen for the book. Left as it was typed where none were. */
export function quoteBlocks<T extends ProseBlock>(blocks: T[], style: QuoteStyle | undefined): T[] {
  if (!style) return blocks;
  return blocks.map((block) => {
    if (!("inlines" in block)) return block;
    const words = restyleQuotes(block.inlines.map((inline) => inline.text), style);
    return { ...block, inlines: block.inlines.map((inline, index) => ({ ...inline, text: words[index], ...(inline.note && !inline.note.startsWith("![") ? { note: quoteText(inline.note, style) } : {}) })) };
  });
}
/** The same for a chapter's Markdown, and for the pages at the front and back. */
export const quoteProse = (markdown: string, style: QuoteStyle | undefined): string => (style ? serializeProse(quoteBlocks(parseProse(markdown), style)) : markdown);
export const quotePages = (pages: BookPage[], style: QuoteStyle | undefined): BookPage[] => (style ? pages.map((page) => ({ ...page, paragraphs: page.paragraphs.map((text) => quoteText(text, style)) })) : pages);
export const quoteText = (text: string, style: QuoteStyle | undefined): string => (style ? text.split("\n").map((line) => restyleQuotes([line], style)[0]).join("\n") : text);
