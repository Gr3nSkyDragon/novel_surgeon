import { writePicture } from "./pictures";
import { sameStyle, type Inline, type ProseBlock } from "./markdown";
import { PROSE, type Paper } from "./paper";
import type { Element } from "./screenplay";

/**
 * Two versions of a chapter, word by word. Paragraphs are lined up first, so
 * a rewritten one is compared with what it was, and one that is only here or
 * only there is shown whole.
 */
export type Piece = Inline & { op: "same" | "gone" | "new" };
export type CompareRow = { type: ProseBlock["type"]; op: "same" | "changed" | "gone" | "new"; pieces: Piece[]; /** A line of poetry with a gap above it. */ stanza?: true; /** What a screenplay's line is. */ line?: Element };
export type Comparison = { rows: CompareRow[]; added: number; removed: number };

/** Past this many word pairs a paragraph is shown replaced rather than searched word by word. */
const TOO_MANY = 4_000_000;
/** How much two paragraphs must share to be one paragraph rewritten. */
const ALIKE = 0.3;

type Op = "same" | "gone" | "new";

/** The fewest changes that turn one list into the other, as steps in order. */
export function diffList(before: string[], after: string[]): { op: Op; old: number; now: number }[] {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start += 1;
  let end = 0;
  while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end += 1;
  const rows = before.length - start - end;
  const columns = after.length - start - end;
  const steps: { op: Op; old: number; now: number }[] = [];
  for (let at = 0; at < start; at += 1) steps.push({ op: "same", old: at, now: at });
  let [row, column] = [0, 0];
  if (rows * columns <= TOO_MANY) {
    // longest[row][column]: the longest run of matches left from there on.
    const width = columns + 1;
    const longest = new Uint32Array((rows + 1) * width);
    for (let r = rows - 1; r >= 0; r -= 1) {
      for (let c = columns - 1; c >= 0; c -= 1) {
        longest[r * width + c] = before[start + r] === after[start + c] ? longest[(r + 1) * width + c + 1] + 1 : Math.max(longest[(r + 1) * width + c], longest[r * width + c + 1]);
      }
    }
    while (row < rows && column < columns) {
      if (before[start + row] === after[start + column]) steps.push({ op: "same", old: start + row++, now: start + column++ });
      else if (longest[(row + 1) * width + column] >= longest[row * width + column + 1]) steps.push({ op: "gone", old: start + row++, now: start + column });
      else steps.push({ op: "new", old: start + row, now: start + column++ });
    }
  }
  while (row < rows) steps.push({ op: "gone", old: start + row++, now: start + column });
  while (column < columns) steps.push({ op: "new", old: start + row, now: start + column++ });
  for (let at = 0; at < end; at += 1) steps.push({ op: "same", old: before.length - end + at, now: after.length - end + at });
  return steps;
}

/** What makes two words the same: how they are set, too. */
export const keyOf = (inline: Inline) => `${inline.bold ? "b" : ""}${inline.italic ? "i" : ""}${inline.underline ? "u" : ""}${inline.strike ? "s" : ""}\u0001${inline.text}${inline.note ?? ""}`;
const stanzaOf = (block: ProseBlock) => ("stanza" in block && block.stanza ? { stanza: true as const } : {});
const lookOf = (block: ProseBlock) => (block.type === "picture" ? writePicture(block) : (block.type === "cell" ? `${block.box ?? ""}${block.table ? "t" : ""}${block.row ? "r" : ""}${block.head ? "h" : ""}${block.align ?? ""}` : "") + ("look" in block && block.look ? ` ${block.look}` : "") + ("side" in block && block.side ? `@${block.side}` : ""));
const lineOf = (block: ProseBlock) => (block.type === "paragraph" ? block.line : undefined);
const inlinesOf = (block: ProseBlock): Inline[] => (block.type === "scene" ? [] : block.inlines);

/** A paragraph as words, spaces and marks, each with its bold and italics. */
export function wordsOf(block: ProseBlock): Inline[] {
  return inlinesOf(block).flatMap(({ text, ...style }) => (text.match(/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{N}\p{M}]+)*|\s+|[^\p{L}\p{N}\p{M}\s]/gu) ?? []).map((word) => ({ ...style, text: word })));
}

const isWord = (text: string) => /[\p{L}\p{N}]/u.test(text);

/** Neighbors with the same fate and style become one piece. */
function join(pieces: Piece[]): Piece[] {
  const joined: Piece[] = [];
  for (const piece of pieces) {
    const last = joined.at(-1);
    if (last && last.op === piece.op && sameStyle(last, piece)) last.text += piece.text;
    else joined.push({ ...piece });
  }
  return joined;
}

/** A space kept between two changed words only breaks the change up, so it goes with them: one phrase out, one phrase in. */
function smooth(pieces: Piece[]): Piece[] {
  const out: Piece[] = [];
  let gone: Piece[] = [];
  let fresh: Piece[] = [];
  const flush = () => {
    out.push(...gone, ...fresh);
    [gone, fresh] = [[], []];
  };
  pieces.forEach((piece, index) => {
    if (piece.op === "gone") gone.push(piece);
    else if (piece.op === "new") fresh.push(piece);
    else {
      const next = pieces[index + 1];
      const inside = gone.length > 0 && fresh.length > 0 && !piece.text.trim() && next && next.op !== "same";
      if (inside) {
        gone.push({ ...piece, op: "gone" });
        fresh.push({ ...piece, op: "new" });
      } else {
        flush();
        out.push(piece);
      }
    }
  });
  flush();
  return out;
}

function compareWords(before: ProseBlock, after: ProseBlock): Piece[] {
  const [old, now] = [wordsOf(before), wordsOf(after)];
  return smooth(diffList(old.map(keyOf), now.map(keyOf)).map(({ op, old: from, now: to }) => ({ ...(op === "gone" ? old[from] : now[to]), op })));
}

/** How alike two paragraphs are, from 0 to 1, by the words they share. */
function alike(left: Map<string, number>, right: Map<string, number>, total: number): number {
  let shared = 0;
  for (const [word, count] of left) shared += Math.min(count, right.get(word) ?? 0);
  return total ? (2 * shared) / total : 0;
}

/** Lines up a run of paragraphs that changed: pairs, in order, that are most alike, with the rest gone or new. */
function pairUp(before: ProseBlock[], after: ProseBlock[]): [ProseBlock | null, ProseBlock | null][] {
  const bag = (block: ProseBlock) => {
    const counts = new Map<string, number>();
    let size = 0;
    for (const { text } of wordsOf(block)) {
      if (!isWord(text)) continue;
      const word = text.toLowerCase();
      counts.set(word, (counts.get(word) ?? 0) + 1);
      size += 1;
    }
    return { counts, size, type: block.type, line: lineOf(block)?.type };
  };
  const [old, now] = [before.map(bag), after.map(bag)];
  const width = now.length + 1;
  const best = new Float64Array((old.length + 1) * width);
  const score = new Float64Array(old.length * now.length);
  for (let r = old.length - 1; r >= 0; r -= 1) {
    for (let c = now.length - 1; c >= 0; c -= 1) {
      const scenes = [old[r].type, now[c].type].some((type) => type === "scene" || type === "picture");
      const shared = scenes ? 0 : alike(old[r].counts, now[c].counts, old[r].size + now[c].size);
      // In a screenplay, a name and a line that says it are not one line rewritten.
      const like = old[r].line === now[c].line || shared > 0.9 ? shared : 0;
      score[r * now.length + c] = like >= ALIKE ? like : 0;
      best[r * width + c] = Math.max(best[(r + 1) * width + c], best[r * width + c + 1], like >= ALIKE ? like + best[(r + 1) * width + c + 1] : 0);
    }
  }
  const pairs: [ProseBlock | null, ProseBlock | null][] = [];
  let [r, c] = [0, 0];
  while (r < old.length && c < now.length) {
    const like = score[r * now.length + c];
    if (like > 0 && best[r * width + c] === like + best[(r + 1) * width + c + 1]) pairs.push([before[r++], after[c++]]);
    else if (best[(r + 1) * width + c] >= best[r * width + c + 1]) pairs.push([before[r++], null]);
    else pairs.push([null, after[c++]]);
  }
  while (r < old.length) pairs.push([before[r++], null]);
  while (c < now.length) pairs.push([null, after[c++]]);
  return pairs;
}

/** One paragraph of either version beside what it was, or is, in the other: null where it has none. */
export type LinedUp = { from: ProseBlock | null; to: ProseBlock | null; op: CompareRow["op"]; pieces: Piece[] };

/** Two versions paragraph by paragraph, each with its words compared. */
export function lineUp(old: ProseBlock[], now: ProseBlock[]): LinedUp[] {
  const print = (block: ProseBlock) => `${block.type}${lookOf(block)}${stanzaOf(block).stanza ? "+" : ""}${lineOf(block) ? JSON.stringify(lineOf(block)) : ""}\u0002${inlinesOf(block).map(keyOf).join("\u0003")}`;
  const rows: LinedUp[] = [];
  const whole = (block: ProseBlock, op: Op) => ({ op, pieces: inlinesOf(block).map((inline) => ({ ...inline, op })) });
  let [gone, fresh]: ProseBlock[][] = [[], []];
  const settle = () => {
    for (const [from, to] of pairUp(gone, fresh)) {
      if (from && to) rows.push({ from, to, op: "changed", pieces: join(compareWords(from, to)) });
      else rows.push({ from, to, ...(from ? whole(from, "gone") : whole(to!, "new")) });
    }
    [gone, fresh] = [[], []];
  };
  for (const step of diffList(old.map(print), now.map(print))) {
    if (step.op === "gone") gone.push(old[step.old]);
    else if (step.op === "new") fresh.push(now[step.now]);
    else {
      settle();
      rows.push({ from: old[step.old], to: now[step.now], ...whole(now[step.now], "same") });
    }
  }
  settle();
  return rows;
}

/**
 * The later version with some of its rows, by their place in the comparison,
 * put back to what the earlier one says: rewritten paragraphs as they were,
 * ones that went back in their place, and ones that came taken out.
 */
export function putBackRows(before: string, after: string, rows: Iterable<number>, { read, write }: Paper = PROSE): string {
  const chosen = new Set(rows);
  return write(lineUp(read(before), read(after)).flatMap(({ from, to }, index) => (chosen.has(index) ? from : to) ?? []));
}

/** The earlier version with some of the rows as the later one has them. */
export function takeRows(before: string, after: string, rows: Iterable<number>, { read, write }: Paper = PROSE): string {
  const chosen = new Set(rows);
  return write(lineUp(read(before), read(after)).flatMap(({ from, to }, index) => (chosen.has(index) ? to : from) ?? []));
}

export function compareProse(before: string, after: string, { read }: Paper = PROSE): Comparison {
  const rows = lineUp(read(before), read(after)).map(({ from, to, op, pieces }): CompareRow => ({ type: (to ?? from)!.type, ...stanzaOf((to ?? from)!), ...(lineOf((to ?? from)!) ? { line: lineOf((to ?? from)!)!.type } : {}), op, pieces }));
  const count = (op: Op) => rows.reduce((sum, row) => sum + row.pieces.reduce((words, piece) => words + (piece.op === op ? (piece.text.match(/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{N}\p{M}]+)*/gu)?.length ?? 0) : 0), 0), 0);
  return { rows, added: count("new"), removed: count("gone") };
}
