import { blockTexts } from "../model/notePins";

/**
 * Cuts a chapter into lines to read aloud: usually a sentence each. The voice
 * stumbles over very short bits and rushes very long ones, so short sentences
 * are read together with the next and long ones are split where a reader would
 * take a breath.
 */
export type Line = {
  /** The paragraph (as pins count them), or -1 for the chapter's title. */
  block: number;
  at: number;
  length: number;
  text: string;
  /** Silence after it, in seconds. */
  pause: number;
};

export const PAUSE = { breath: 0.12, sentence: 0.3, paragraph: 0.6, scene: 1.5, title: 1.1, chapter: 2.2 };
const SHORT = 45;
const LONG = 300;

export function chapterLines(title: string, prose: string): Line[] {
  const lines: Line[] = [];
  const name = spokenTitle(title);
  if (name) lines.push({ block: -1, at: 0, length: title.length, text: name, pause: PAUSE.title });
  blockTexts(prose).forEach((text, block) => {
    const last = lines.at(-1);
    // A scene break: a longer silence.
    if (!text.trim()) {
      if (last && last.block >= 0) last.pause = PAUSE.scene;
      return;
    }
    const spans = spansOf(text);
    spans.forEach(([from, to], index) => {
      const said = text.slice(from, to);
      // Nothing to say in "***" or a lone dash.
      if (!/[\p{L}\p{N}]/u.test(said)) return;
      const ended = /[.!?…]["'”’)]*$/.test(said);
      lines.push({ block, at: from, length: to - from, text: said, pause: index === spans.length - 1 ? PAUSE.paragraph : ended ? PAUSE.sentence : PAUSE.breath });
    });
  });
  const last = lines.at(-1);
  if (last) last.pause = PAUSE.chapter;
  return lines;
}

/** "3" is read as "Chapter 3"; a title always ends like a sentence, so the voice settles. */
function spokenTitle(title: string): string {
  const name = title.trim();
  if (!/[\p{L}\p{N}]/u.test(name)) return "";
  const full = /^\d+$|^[IVXLC]+$/.test(name) ? `Chapter ${name}` : name.replace(/^((?:chapter|part|book|act)\s+[\w-]+)\s*[:.–—-]\s*/i, "$1. ");
  return /[.!?…]$/.test(full) ? full : `${full}.`;
}

/** Where each line starts and ends in a paragraph. */
export function spansOf(text: string): [number, number][] {
  const spans: [number, number][] = [];
  let start = 0;
  const cut = (end: number) => {
    const from = start + (/^\s*/.exec(text.slice(start, end))?.[0].length ?? 0);
    const to = start + text.slice(start, end).trimEnd().length;
    if (to > from) {
      const before = spans.at(-1);
      // Two short sentences are read in one go.
      if (before && (to - from < SHORT || before[1] - before[0] < SHORT) && to - before[0] <= LONG) before[1] = to;
      else spans.push([from, to]);
    }
    start = end;
  };
  for (const match of text.matchAll(/[.!?…]+["'”’)\]]*\s+(?=["'“‘(\[]*[\p{Lu}\p{N}])/gu)) {
    const before = text.slice(start, match.index + 1);
    // "Mr. Ashgrove", "J. Moore": not the end of a sentence.
    if (/(?:\b(?:Mr|Mrs|Ms|Dr|St|Prof|Capt|Lt|Sgt|Col|Gen|Rev|No|vs)|\b\p{Lu})\.$/u.test(before) && match[0].startsWith(". ")) continue;
    cut(match.index + match[0].length);
  }
  cut(text.length);
  return spans.flatMap(([from, to]) => breaths(text, from, to));
}

/** Split a long sentence near its middle, at the strongest pause there is. */
function breaths(text: string, from: number, to: number): [number, number][] {
  if (to - from <= LONG) return [[from, to]];
  const part = text.slice(from, to);
  let best = -1;
  let score = Infinity;
  for (const match of part.matchAll(/([.!?…;:]["'”’)]*\s+|[—–]+\s*|,["'”’]?\s+|\s+(?=(?:and|but|or|so|while|when|because|which|that|then)\s)|\s+)/g)) {
    const end = match.index + match[0].length;
    const strength = /^[.!?…;:]/.test(match[0]) ? 0 : /^[—–]/.test(match[0]) ? 0.05 : match[0].startsWith(",") ? 0.12 : /^\s+(?:and|but|or|so|while|when|because|which|that|then)\s/.test(part.slice(match.index)) ? 0.3 : 0.6;
    const off = Math.abs(end / part.length - 0.5) + strength;
    if (end > 20 && part.length - end > 20 && off < score) [best, score] = [end, off];
  }
  if (best < 0) return [[from, to]];
  const left = from + part.slice(0, best).trimEnd().length;
  return [...breaths(text, from, left), ...breaths(text, from + best, to)];
}
