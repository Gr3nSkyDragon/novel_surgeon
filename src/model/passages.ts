import { createId } from "./ids";
import { isCell, standsAlone, tableAt, parseProse, sameStyle, serializeProse, type Inline, type ProseBlock } from "./markdown";
import { parsePin } from "./scratch";
import type { Passage } from "./types";

/**
 * Passages cut out of a chapter and kept, to be put back exactly where they
 * came from. The place is held by a pin with no words in it, which moves with
 * the text around it as a note's pin does.
 */

/** A place in a chapter: which block, and how far into its plain text. */
export type Spot = { block: number; at: number };

type Words = Exclude<ProseBlock, { type: "scene" | "picture" }>;

const plain = (block: ProseBlock | undefined) => (!block || block.type === "scene" ? "" : block.inlines.map((inline) => inline.text).join(""));

export function sliceInlines(inlines: Inline[], from: number, to = Infinity): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const inline of inlines) {
    const text = inline.text.slice(Math.max(0, from - at), Math.max(0, to - at));
    if (text) out.push({ ...inline, text });
    at += inline.text.length;
  }
  return out;
}

/** Runs of the same style side by side become one, so the Markdown stays readable. */
export function joinInlines(...parts: Inline[][]): Inline[] {
  const out: Inline[] = [];
  for (const inline of parts.flat()) {
    const last = out[out.length - 1];
    if (last && sameStyle(last, inline)) last.text += inline.text;
    else if (inline.text) out.push({ ...inline });
  }
  return out;
}

const words = (block: Words, inlines: Inline[]): Words => ({ ...block, inlines });
const spaces = (text: string): [string, string] => [/^\s*/.exec(text)![0], /\S/.test(text) ? /\s*$/.exec(text)![0] : ""];
const trimmed = (inlines: Inline[]): Inline[] => {
  const [before, after] = spaces(inlines.map((inline) => inline.text).join(""));
  const length = inlines.reduce((sum, inline) => sum + inline.text.length, 0);
  return sliceInlines(inlines, before.length, length - after.length);
};

/** The first and last cells of the table a block is in. */
function tableRange(blocks: ProseBlock[], block: number): { from: number; to: number } | null {
  if (!isCell(blocks[block])) return null;
  let from = block;
  while (!tableAt(blocks, from)) from -= 1;
  return { from, to: tableAt(blocks, from)!.at(-1)!.at(-1)! };
}

/** Takes everything between two places out of a chapter. Null when there are no words there. */
export function cutPassage(prose: string, chapterId: string, title: string, from: Spot, to: Spot, now = Date.now()): { prose: string; passage: Passage } | null {
  const blocks = parseProse(prose);
  // A selection that only touches the edge of a paragraph leaves that paragraph alone.
  while (from.block < to.block && from.at >= Math.max(1, plain(blocks[from.block]).length)) from = { block: from.block + 1, at: 0 };
  while (to.block > from.block && to.at <= 0 && plain(blocks[to.block])) to = { block: to.block - 1, at: Infinity };
  // A table is cut whole. Inside one cell, only its words are.
  const within = from.block === to.block && isCell(blocks[from.block]);
  if (!within) {
    const [top, bottom] = [tableRange(blocks, from.block), tableRange(blocks, to.block)];
    if (top) from = { block: top.from, at: 0 };
    if (bottom) to = { block: bottom.to, at: Infinity };
  }
  const [first, last] = [blocks[from.block], blocks[to.block]];
  if (!first || !last || from.block > to.block) return null;
  const firstText = plain(first);
  const lastText = plain(last);
  let start = Math.max(0, Math.min(from.at, firstText.length));
  let end = Math.max(0, Math.min(to.at, lastText.length));
  // One of the two spaces around the words goes with them, so no gap is left behind.
  if (from.block === to.block && start > 0 && /\s/.test(firstText[start - 1]) && /\s/.test(lastText[end] ?? "")) end += 1;
  // Nor is a paragraph left starting or ending with one.
  if (start === 0) while (end < lastText.length && /\s/.test(lastText[end])) end += 1;
  if (end === lastText.length) while (start > 0 && /\s/.test(firstText[start - 1])) start -= 1;
  const open: [boolean, boolean] = [start > 0, end < lastText.length];
  const taken = blocks.slice(from.block, to.block + 1).map((block, index, all): ProseBlock => {
    if (standsAlone(block)) return block;
    const cut = sliceInlines(block.inlines, index === 0 ? start : 0, index === all.length - 1 ? end : Infinity);
    return within ? { type: "paragraph", inlines: cut } : words(block, cut);
  });
  const text = taken.map(plain);
  if (!text.some((part) => part.trim())) return null;
  const pad: [string, string] = [spaces(text[0])[0], spaces(text[text.length - 1])[1]];

  const head = standsAlone(first) ? [] : sliceInlines(first.inlines, 0, start);
  const tail = standsAlone(last) ? [] : sliceInlines(last.inlines, end);
  const headText = head.map((inline) => inline.text).join("");
  const tailText = tail.map((inline) => inline.text).join("");
  const joined = open[0] && open[1] && !/\s$/.test(headText) && !/^\s/.test(tailText) && from.block !== to.block;
  const middle: ProseBlock[] = within || open[0] || open[1] ? [words((open[0] ? first : last) as Words, joinInlines(head, joined ? [{ text: " " }] : [], tail))] : [];
  const left = [...blocks.slice(0, from.block), ...middle, ...blocks.slice(to.block + 1)];
  // The place it left: inside the paragraph, before the one that followed, or after the last.
  const after = !middle.length && from.block >= left.length && left.length > 0;
  const spot: Spot =
    !after ? { block: from.block, at: middle.length ? headText.length : 0 } : { block: Math.max(0, left.length - 1), at: plain(left[left.length - 1]).length };
  return {
    prose: serializeProse(left),
    passage: {
      id: createId("cut"),
      text: serializeProse(taken.map((block) => (standsAlone(block) ? block : words(block, trimmed(block.inlines)))).filter((block) => standsAlone(block) || isCell(block) || block.inlines.length)),
      pad,
      open,
      joined,
      ...(after ? { after } : {}),
      createdAt: now,
      from: title,
      pin: { chapterId, ...spot, length: 0, quote: "" },
    },
  };
}

/** The chapter with a passage back in its place, and where its first words now are. */
export function returnPassage(prose: string, passage: Passage): { prose: string; spot: Spot } {
  const blocks = parseProse(prose);
  const pieces = parseProse(passage.text);
  const block = Math.min(passage.pin.block, Math.max(0, blocks.length - 1));
  const here = blocks[block];
  const size = plain(here).length;
  const at = Math.min(passage.pin.at, size);
  const put = (index: number, remove: number, put: ProseBlock[]) => serializeProse([...blocks.slice(0, index), ...put, ...blocks.slice(index + remove)]);
  const table = tableRange(blocks, block);
  if (isCell(here) && !size && pieces.length === 1 && pieces[0].type === "paragraph") return { prose: put(block, 1, [words(here, pieces[0].inlines)]), spot: { block, at: 0 } };
  if (table && (pieces.length !== 1 || pieces[0].type !== "paragraph" || (!passage.open[0] && !passage.open[1]))) {
    // Whole paragraphs go beside the table, not through it.
    const index = !passage.after && block === table.from && !at ? table.from : table.to + 1;
    return { prose: put(index, 0, pieces), spot: { block: index, at: 0 } };
  }
  if (!here || standsAlone(here) || (!passage.open[0] && !passage.open[1])) {
    // Whole paragraphs never break into one: they go to whichever side of it is closer.
    const index = !here ? 0 : !passage.after && (size === 0 || at * 2 < size) ? block : block + 1;
    return { prose: put(index, 0, pieces), spot: { block: index, at: 0 } };
  }
  const head = sliceInlines(here.inlines, 0, at);
  let tail = sliceInlines(here.inlines, at);
  if (passage.joined && /^ /.test(tail[0]?.text ?? "")) tail = sliceInlines(tail, 1);
  const out: ProseBlock[] = pieces.map((piece) => (standsAlone(piece) ? piece : { ...piece, inlines: [...piece.inlines] }));
  const first = out[0];
  const last = out[out.length - 1];
  const firstBlock = block + (head.length && !(passage.open[0] && !standsAlone(first)) ? 1 : 0);
  let spotAt = 0;
  if (passage.open[1] && last && !standsAlone(last)) last.inlines = joinInlines(last.inlines, [{ text: passage.pad[1] }], tail);
  else if (tail.length) out.push(words(here, tail));
  if (passage.open[0] && first && !standsAlone(first)) {
    spotAt = plain({ ...here, inlines: head }).length + passage.pad[0].length;
    out[0] = words(here, joinInlines(head, [{ text: passage.pad[0] }], first.inlines));
  } else if (head.length) out.unshift(words(here, head));
  // The gap above a stanza stays when its first words come back.
  if ("stanza" in here && here.stanza && out[0].type === here.type) out[0] = { ...out[0], stanza: true } as ProseBlock;
  return { prose: put(block, 1, out), spot: { block: firstBlock, at: spotAt } };
}

/** The first words of a passage, for a list. */
export function passageTitle(passage: Passage, length = 60): string {
  const text = parseProse(passage.text).map(plain).join(" ").trim();
  return text.length > length ? `${text.slice(0, length).replace(/\s+\S*$/, "")}…` : text;
}

export function parsePassages(value: unknown): Passage[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: Partial<Passage> | null): Passage[] => {
    const pin = parsePin(item?.pin);
    if (!item || typeof item.id !== "string" || typeof item.text !== "string" || !pin) return [];
    const pad = (index: 0 | 1) => (typeof item.pad?.[index] === "string" && !item.pad[index].trim() ? item.pad[index] : "");
    return [
      {
        id: item.id,
        text: item.text,
        pad: [pad(0), pad(1)],
        open: [item.open?.[0] === true, item.open?.[1] === true],
        joined: item.joined === true,
        ...(item.after === true ? { after: true } : {}),
        createdAt: typeof item.createdAt === "number" ? item.createdAt : 0,
        from: typeof item.from === "string" ? item.from : "",
        pin,
      },
    ];
  });
}

