import { escapeHtml } from "./markdown";
import { artMarks, type Art, type OrnamentStyle } from "./ornaments";

/**
 * A chapter's title set on top of its headpiece, for finished books. Word and
 * e-readers can't blur what is behind a line of text or clear a space in it, so
 * for them that is drawn into the picture, at the size the title will be.
 */

/** A chapter title's size and the space from line to line, in em of the text (16 points beside 11). */
export const HEADING_SIZE = 16 / 11;
export const HEADING_LINE = 20 / 11;
/** Clear space around the words, and between them and the ends of the headpiece. */
const PAD = 0.7;
const INSET = 0.6;
/** Narrow headpieces still leave the title at least this much room. */
export const HEADING_ROOM = 14;
/** How wide a page's text is, in em of the body text, when the reader's page isn't known (an e-reader's). */
export const TEXT_COLUMN = 30;
/** How far the art is blurred, and how much of it shows through. */
const BLUR = 0.45;
export const BLUR_SHOWS = 0.4;

type Measure = (text: string) => number;

/** The width of some text in a chapter title, in em of the body text. */
function measureIn(font: string): Measure {
  const context = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  // Without a browser, as in tests, an ordinary serif's average.
  if (!context) return (text) => text.length * 0.52 * HEADING_SIZE;
  context.font = `700 100px ${font}`;
  return (text) => (context.measureText(text).width / 100) * HEADING_SIZE;
}

export function wrapTitle(title: string, room: number, measure: Measure): string[] {
  const lines: string[] = [];
  for (const word of title.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && measure(`${last} ${word}`) <= room) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** The headpiece made ready for a title: the picture, the title's lines, and the room they take in em. */
export type TitledArt = { art: Art; lines: string[]; width: number; height: number; inset: number };

/**
 * @param words Draw the title into the picture too, for readers that can't put text on top of one.
 * @param column How wide the page's text is, in em: a title stays on one line unless it is wider than that, however narrow the art.
 */
export function titledArt(head: Art, title: string, style: OrnamentStyle, font: string, ink: string, words: boolean, column = TEXT_COLUMN): TitledArt {
  const measure = measureIn(font);
  const tall = (head.em * head.h) / head.w;
  const lines = wrapTitle(title, Math.max(column, head.em) - 2 * (INSET + PAD), measure);
  const across = Math.max(0, ...lines.map(measure)) + 2 * PAD;
  const down = lines.length * HEADING_LINE + PAD;
  const width = Math.max(head.em, HEADING_ROOM, across + 2 * INSET);
  const height = Math.max(tall, down);

  const at = (value: number) => Math.round(value * 1000) / 10;
  const left = style.headAlign === "left" ? INSET : style.headAlign === "right" ? width - INSET - across : (width - across) / 2;
  const top = (height - down) / 2;
  const box = `<rect x="${at(left)}" y="${at(top)}" width="${at(across)}" height="${at(down)}" rx="${at(0.35)}"`;
  const marks = `<g transform="translate(${at((width - head.em) / 2)} ${at((height - tall) / 2)}) scale(${(head.em * 100) / head.w})">${artMarks(head)}</g>`;
  let svg = marks;
  if (style.headBack !== "none") {
    // Cleared rather than painted white, so it suits a reader's dark or sepia page too.
    svg = `<defs><mask id="clear"><rect width="100%" height="100%" fill="#fff"/>${box} fill="#000"/></mask></defs><g mask="url(#clear)">${marks}</g>`;
    if (style.headBack === "blur") {
      svg += `<defs><clipPath id="box">${box}/></clipPath><filter id="blur"><feGaussianBlur stdDeviation="${at(BLUR)}"/></filter></defs><g clip-path="url(#box)" opacity="${BLUR_SHOWS}"><g filter="url(#blur)">${marks}</g></g>`;
    }
  }
  if (words) {
    const x = style.headAlign === "left" ? left + PAD : style.headAlign === "right" ? left + across - PAD : width / 2;
    const anchor = style.headAlign === "left" ? "start" : style.headAlign === "right" ? "end" : "middle";
    const text = (paint: string) =>
      lines
        .map((line, index) => {
          const y = top + PAD / 2 + (index + 0.5) * HEADING_LINE + 0.34 * HEADING_SIZE;
          return `<text x="${at(x)}" y="${at(y)}" text-anchor="${anchor}" font-family="${escapeHtml(font)}" font-size="${at(HEADING_SIZE)}" font-weight="600" ${paint}>${escapeHtml(line)}</text>`;
        })
        .join("");
    // A white edge to the letters, beneath the art: unseen on a light page, and what makes them readable on a dark one.
    svg = text(`fill="#fff" stroke="#fff" stroke-width="${at(0.3)}" stroke-linejoin="round"`) + svg + text(`fill="${ink}"`);
  }
  return { art: { use: "head", w: at(width), h: at(height), path: "", color: head.color, em: width, marks: svg }, lines, width, height, inset: INSET + PAD };
}

/**
 * How wide the box for a title on its headpiece is, in em of the body text: as
 * wide as the art (or the least room a title gets), wider when the title needs
 * it to stay on one line, and never wider than the page's text.
 */
export function titleRoom(head: Art, title: string, font: string, column: number): number {
  const needed = measureIn(font)(title.trim()) + 2 * (INSET + PAD);
  return Math.min(column, Math.max(head.em, HEADING_ROOM, needed));
}

/** The headpiece out of focus, to show through behind a title. */
export function blurredArt(head: Art): Art {
  const blur = (BLUR * head.w) / head.em;
  return { ...head, marks: `<defs><filter id="blur"><feGaussianBlur stdDeviation="${Math.round(blur * 10) / 10}"/></filter></defs><g filter="url(#blur)" opacity="${BLUR_SHOWS}">${artMarks(head)}</g>` };
}
