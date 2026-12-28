import { diffList, keyOf, lineUp, wordsOf, type LinedUp } from "./compare";
import { serializeProse, type Inline, type ProseBlock } from "./markdown";

/**
 * Two people's changes to the same words, put together. Both started from
 * `base`; what only one of them changed is taken as they have it, and where
 * both changed the same words, `mine` stays and `theirs` is handed back to be
 * asked about.
 */
export type Clash = { /** Where it is in the merged text. For a paragraph that is gone, the one it stood before. */ block: number; base: ProseBlock | null; mine: ProseBlock | null; theirs: ProseBlock | null };
export type Merged = { blocks: ProseBlock[]; clashes: Clash[]; /** Where each of their paragraphs went: its place in the merged text, or the place it would be. */ theirsAt: number[] };

const print = (block: ProseBlock) => serializeProse([block]);

/** A version set against the base: what each of its paragraphs became, and what was added before each. */
function changesFrom(base: ProseBlock[], version: ProseBlock[]) {
  const kept: { row: LinedUp; at: number }[] = [];
  const added: { block: ProseBlock; at: number }[][] = Array.from({ length: base.length + 1 }, () => []);
  let at = 0;
  for (const row of lineUp(base, version)) {
    if (row.from) kept.push({ row, at });
    else added[kept.length].push({ block: row.to!, at });
    if (row.to) at += 1;
  }
  return { kept, added };
}

export function mergeProse(base: ProseBlock[], mine: ProseBlock[], theirs: ProseBlock[]): Merged {
  const [ours, other] = [changesFrom(base, mine), changesFrom(base, theirs)];
  const blocks: ProseBlock[] = [];
  const clashes: Clash[] = [];
  const theirsAt: number[] = theirs.map(() => 0);
  for (let index = 0; index <= base.length; index += 1) {
    const here = ours.added[index].map(({ block }) => block);
    const start = blocks.length;
    blocks.push(...here);
    for (const { block, at } of other.added[index]) {
      const same = here.findIndex((item) => print(item) === print(block));
      theirsAt[at] = same >= 0 ? start + same : blocks.length;
      if (same < 0) blocks.push(block);
    }
    if (index === base.length) break;
    const [our, their] = [ours.kept[index].row, other.kept[index].row];
    if (their.to) theirsAt[other.kept[index].at] = blocks.length;
    const both = our.op !== "same" && their.op !== "same" && !(our.to && their.to ? print(our.to) === print(their.to) : our.to === their.to);
    if (!both) {
      const left = their.op === "same" ? our.to : their.to;
      if (left) blocks.push(left);
      continue;
    }
    const words = our.to && their.to ? mergeWords(base[index], our.to, their.to) : null;
    if (words) blocks.push(words);
    else {
      clashes.push({ block: blocks.length, base: base[index], mine: our.to, theirs: their.to });
      if (our.to) blocks.push(our.to);
    }
  }
  const last = Math.max(0, blocks.length - 1);
  return { blocks, clashes: clashes.map((clash) => ({ ...clash, block: Math.min(clash.block, last) })), theirsAt: theirsAt.map((at) => Math.min(at, last)) };
}

type Hunk = { from: number; to: number; put: Inline[] };

/** The stretches of the base's words that a version replaced. */
function hunks(base: Inline[], version: Inline[]): Hunk[] {
  const list: Hunk[] = [];
  let open: Hunk | null = null;
  for (const { op, old, now } of diffList(base.map(keyOf), version.map(keyOf))) {
    if (op === "same") {
      open = null;
      continue;
    }
    if (!open) list.push((open = { from: old, to: old, put: [] }));
    if (op === "gone") open.to = old + 1;
    else open.put.push(version[now]);
  }
  return list;
}

/** Both sets of changes to one paragraph, or null where they get in each other's way. */
function mergeWords(base: ProseBlock, mine: ProseBlock, theirs: ProseBlock): ProseBlock | null {
  if (base.type === "scene" || mine.type === "scene" || theirs.type === "scene") return null;
  const words = wordsOf(base);
  const [ours, others] = [hunks(words, wordsOf(mine)), hunks(words, wordsOf(theirs))];
  const alike = (a: Hunk, b: Hunk) => a.from === b.from && a.to === b.to && a.put.map(keyOf).join("\u0003") === b.put.map(keyOf).join("\u0003");
  const extra = others.filter((hunk) => !ours.some((own) => alike(own, hunk)));
  // Changes that only touch would run together, so they count as the same place.
  if (extra.some((hunk) => ours.some((own) => hunk.from <= own.to && own.from <= hunk.to))) return null;
  const out: Inline[] = [];
  let at = 0;
  for (const hunk of [...ours, ...extra].sort((a, b) => a.from - b.from)) {
    out.push(...words.slice(at, hunk.from), ...hunk.put);
    at = hunk.to;
  }
  out.push(...words.slice(at));
  return { ...mine, inlines: joined(out) };
}

export function joined(inlines: Inline[]): Inline[] {
  const out: Inline[] = [];
  for (const inline of inlines) {
    const last = out.at(-1);
    if (last && last.note === undefined && inline.note === undefined && !!last.bold === !!inline.bold && !!last.italic === !!inline.italic) last.text += inline.text;
    else out.push({ ...inline });
  }
  return out;
}
