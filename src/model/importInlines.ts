import { NOTE_MARK, inlinesToMarkdown, isSceneMarker, noteSpan, sameStyle, serializeInlines, type Inline } from "./markdown";

/** What the importers share: styled words cleaned up, and Markdown as other apps write it. */

function push(out: Inline[], inline: Inline): void {
  const last = out[out.length - 1];
  if (!inline.text) return;
  if (last && sameStyle(last, inline)) last.text += inline.text;
  else out.push({ ...inline });
}

/** Runs that look the same joined, empty ones dropped, and spaces kept outside the marks, so no stray asterisks are left. */
export function tidyInlines(runs: Inline[]): Inline[] {
  const joined: Inline[] = [];
  for (const run of runs) push(joined, { ...run, text: run.text.replace(/\s+/g, " ") });
  const out: Inline[] = [];
  for (const run of joined) {
    if (run.note !== undefined || sameStyle(run, {})) {
      push(out, run);
      continue;
    }
    const [, lead, words, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(run.text)!;
    push(out, { text: lead });
    push(out, { ...run, text: words });
    push(out, { text: trail });
  }
  // Collapse the spaces where runs meet, and trim the line.
  const line: Inline[] = [];
  for (const inline of out) {
    const before = line[line.length - 1]?.text.endsWith(" ") ?? true;
    const text = before ? inline.text.replace(/^ +/, "") : inline.text;
    if (text) line.push({ ...inline, text: text.replace(/ {2,}/g, " ") });
  }
  const last = line[line.length - 1];
  if (last) {
    last.text = last.text.replace(/ +$/, "");
    if (!last.text) line.pop();
  }
  return line;
}

/** Where a file mentions a footnote, until the note itself has been read. Private characters, so nothing the writer typed is taken for one. */
export const noteRef = (label: string) => `\ue000${label}\ue001`;
export const NOTE_REF = /\ue000([^\ue001]*)\ue001/g;

/** A line that stands for a scene break in any of the ways people write one. */
export function isBreak(text: string): boolean {
  const trimmed = text.trim();
  return isSceneMarker(trimmed) || /^([-*_~#•])(\1{2,}|(\s+\1){2,})$/.test(trimmed) || /^[⁂❦❧]$/.test(trimmed);
}

/** Styled words as a paragraph of a chapter. One that only starts like a quotation or poetry is kept as typed. */
export function paragraphMarkdown(inlines: Inline[], lean = false): string {
  return (lean ? serializeInlines(inlines) : inlinesToMarkdown(inlines)).replace(/^(?:[>|]|<\s|:::)/, "\\$&");
}

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ensp: " ", emsp: " ", thinsp: " ", mdash: "—", ndash: "–", hellip: "…",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", bull: "•", middot: "·", copy: "©", trade: "™", reg: "®", deg: "°",
  times: "×", shy: "", eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", aacute: "á", acirc: "â", ccedil: "ç", ntilde: "ñ", ouml: "ö", uuml: "ü", auml: "ä", iacute: "í", oacute: "ó", uacute: "ú",
};

/** One pass, so "&amp;lt;" is the "&lt;" somebody typed. */
export function decodeEntities(value: string): string {
  return value.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]+));/gi, (whole, decimal, hex, name) => {
    if (name) return NAMED[name] ?? whole;
    const code = decimal ? Number(decimal) : Number.parseInt(hex, 16);
    if (code === 160) return " ";
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

const TAG = /^<(\/?)(a|abbr|b|big|br|center|cite|code|del|div|em|font|i|img|ins|kbd|mark|p|s|small|span|strike|strong|sub|sup|u)\b[^<>]*>/i;

type Token = { text: string; bold: number; italic: number; underline?: boolean; strike?: boolean; /** A run of asterisks or underscores that may still be a mark. */ mark?: string; open?: boolean; close?: boolean; note?: string };

/**
 * One paragraph of Markdown by the usual rules: underscores as well as
 * asterisks, links and code as their words, pictures left out, and a backslash
 * before any symbol. In a plain text file only the emphasis is read.
 */
export function readInlines(input: string, { plain = false, links = new Set<string>() }: { plain?: boolean; links?: Set<string> } = {}): Inline[] {
  const tokens: Token[] = [];
  let bold = 0;
  let italic = 0;
  let underline = 0;
  let strike = 0;
  /** An underline or a strikethrough the words are inside of. */
  const lines = () => ({ ...(underline ? { underline: true } : {}), ...(strike ? { strike: true } : {}) });
  const add = (text: string) => {
    const last = tokens[tokens.length - 1];
    if (last && !last.mark && last.note === undefined && last.bold === bold && last.italic === italic && !!last.underline === !!underline && !!last.strike === !!strike) last.text += text;
    else if (text) tokens.push({ text, bold, italic, ...lines() });
  };
  const inner = (text: string) => {
    for (const inline of readInlines(text, { links })) tokens.push({ text: inline.text, bold: bold + (inline.bold ? 1 : 0), italic: italic + (inline.italic ? 1 : 0), ...lines(), ...(inline.underline ? { underline: true } : {}), ...(inline.strike ? { strike: true } : {}) });
  };
  let at = 0;
  while (at < input.length) {
    const char = input[at];
    const rest = input.slice(at, at + 2000);
    if (char === "*" || char === "_") {
      const mark = /^(\*+|_+)/.exec(rest)![0];
      const before = input[at - 1] ?? " ";
      const after = input[at + mark.length] ?? " ";
      const word = /[\p{L}\p{N}]/u;
      let open = !/\s/.test(after);
      let close = !/\s/.test(before);
      // An underscore inside a word is only an underscore.
      if (char === "_") [open, close] = [open && !word.test(before), close && !word.test(after)];
      tokens.push({ text: mark, bold, italic, ...lines(), mark: char, open, close });
      at += mark.length;
      continue;
    }
    const noted = plain ? 0 : noteSpan(input, at);
    if (noted) {
      tokens.push({ text: NOTE_MARK, bold: 0, italic: 0, note: inlinesToMarkdown(tidyInlines(readInlines(input.slice(at + 2, noted - 1), { links }))) });
      at = noted;
      continue;
    }
    if (plain) {
      add(char);
      at += 1;
      continue;
    }
    let match: RegExpExecArray | null;
    if ((match = /^\\([!-/:-@[-`{-~])/.exec(rest))) add(match[1]);
    else if ((match = /^(`+)(?!`)([\s\S]*?[^`])\1(?!`)/.exec(rest))) add(match[2].replace(/^ (.*) $/, "$1"));
    else if ((match = /^!\[\[[^\]]*\]\]|^!\[[^\]]*\](?:\([^()]*(?:\([^()]*\)[^()]*)*\)|\[[^\]]*\])/.exec(rest))) add("");
    else if ((match = /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/.exec(rest))) add(match[2] ?? match[1]);
    else if ((match = /^\[\^([^\]\s]+)\]/.exec(rest))) add(noteRef(match[1]));
    else if ((match = /^\[((?:\\.|[^[\]\\]|\[[^\]]*\])*)\]\((?:[^()\s]|\([^()]*\))*(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/.exec(rest))) inner(match[1]);
    else if ((match = /^\[([^[\]]+)\](?:\[([^\]]*)\])?/.exec(rest)) && links.has((match[2] || match[1]).toLowerCase())) inner(match[1]);
    else if ((match = /^<((?:https?:\/\/|mailto:)[^<>\s]+|[^<>\s@]+@[^<>\s]+)>/.exec(rest))) add(match[1].replace(/^mailto:/, ""));
    else if ((match = TAG.exec(rest))) {
      const step = match[1] ? -1 : 1;
      if (/^(b|strong)$/i.test(match[2])) bold = Math.max(0, bold + step);
      if (/^(i|em|cite)$/i.test(match[2])) italic = Math.max(0, italic + step);
      if (/^(u|ins)$/i.test(match[2])) underline = Math.max(0, underline + step);
      if (/^(s|strike|del)$/i.test(match[2])) strike = Math.max(0, strike + step);
    } else if ((match = /^&(?:#\d+|#x[0-9a-f]+|[a-z]+);/i.exec(rest))) add(decodeEntities(match[0]));
    else if ((match = /^(~~|==)(?=\S)([\s\S]*?\S)\1/.exec(rest))) {
      if (match[1] === "~~") strike += 1;
      inner(match[2]);
      if (match[1] === "~~") strike -= 1;
    } else match = null;
    if (match) at += match[0].length;
    else {
      add(char);
      at += 1;
    }
  }
  pairMarks(tokens);
  const out: Inline[] = [];
  for (const { text, bold: strong, italic: soft, underline: under, strike: through, note } of tokens) push(out, note !== undefined ? { text, note } : { text, ...(strong > 0 ? { bold: true } : {}), ...(soft > 0 ? { italic: true } : {}), ...(under ? { underline: true } : {}), ...(through ? { strike: true } : {}) });
  return out;
}

/** Matches opening marks with closing ones. Whatever has no partner stays as typed. */
function pairMarks(tokens: Token[]): void {
  for (let end = 0; end < tokens.length; end += 1) {
    const closer = tokens[end];
    while (closer.close && closer.text) {
      let start = end - 1;
      const fits = (opener: Token) =>
        opener.mark === closer.mark && opener.open && opener.text && !((opener.close || closer.open) && (opener.text.length + closer.text.length) % 3 === 0 && (opener.text.length % 3 || closer.text.length % 3));
      while (start >= 0 && !fits(tokens[start])) start -= 1;
      if (start < 0) break;
      const size = tokens[start].text.length > 1 && closer.text.length > 1 ? 2 : 1;
      for (let at = start + 1; at < end; at += 1) {
        tokens[at][size === 2 ? "bold" : "italic"] += 1;
        // A mark left over between two that match has lost its chance.
        tokens[at].open = false;
      }
      tokens[start].text = tokens[start].text.slice(size);
      closer.text = closer.text.slice(size);
    }
  }
}
