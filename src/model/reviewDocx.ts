import { t } from "../i18n";
import { readPicture, writePicture } from "./pictures";
import { chapterMark, senderOf } from "./book";
import { isBreak } from "./importInlines";
import { boxOfWord, inlinesText, isCell, type Cell, inlinesToMarkdown, NOTE_MARK, parseProse, serializeProse, type Inline, type ProseBlock } from "./markdown";
import { joined, mergeProse } from "./mergeText";
import { sliceInlines } from "./passages";
import { REVIEW_SNAPSHOT } from "../storage/snapshots";
import { manuscriptOrder } from "./project";
import { setActive, startPass, touch } from "./revisions";
import { addScratchNote } from "./scratch";
import type { NotePin, Project } from "./types";
import { kidOf, kidsOf, parseXml, textOf, type XmlNode } from "./xml";

/**
 * What a beta reader or an editor did to a Word copy of the book, brought back.
 * Tracked changes are read as two texts, the one they were sent and the one
 * they made of it, and merged into the chapters as they are now, so that work
 * done while the copy was out is kept. Comments become notes pinned to the
 * words they are about.
 */

type Run = Inline & { op: "same" | "ins" | "del" };
export type ReviewComment = { author: string; text: string; /** Paragraph of the reviewer's text, where in it, and the words there. */ block: number; at: number; quote: string };
/** One chapter of a reviewed file: what was sent, and what it says now. */
export type ReviewPart = { title: string; /** What the reviewer would call it, when they changed it. */ retitled?: string; mark?: string; before: ProseBlock[]; after: ProseBlock[]; comments: ReviewComment[]; tracked: number };
export type Review = { authors: string[]; parts: ReviewPart[] };

const on = (node: XmlNode | undefined) => !!node && !/^(?:0|false|none|off)$/.test(node.at["w:val"] ?? "");

export async function readReview(data: ArrayBuffer): Promise<Review> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(data).catch(() => null);
  const read = async (name: string) => {
    const text = await zip?.file(name)?.async("string");
    return text ? parseXml(text) : undefined;
  };
  const document = await read("word/document.xml");
  const body = kidOf(document, "w:body");
  if (!body) throw new Error(t("That is not a Word document (.docx)."));
  const [comments, notes, styles] = await Promise.all([read("word/comments.xml"), read("word/footnotes.xml"), read("word/styles.xml")]);
  return reviewOf(body, comments, notes, styles);
}

function reviewOf(body: XmlNode, commentsXml?: XmlNode, notesXml?: XmlNode, stylesXml?: XmlNode): Review {
  const said = new Map(kidsOf(commentsXml, "w:comment").map((node) => [node.at["w:id"], { author: (node.at["w:author"] ?? "").trim(), text: kidsOf(node, "w:p").map((line) => textOf(line).trim()).filter(Boolean).join("\n") }]));
  const footnotes = new Map(kidsOf(notesXml, "w:footnote").map((node) => [node.at["w:id"], inlinesToMarkdown(trimmed(joined(deep(node, "w:r").map(runOf).filter((run) => run.text))))]));
  const styleNames = new Map(kidsOf(stylesXml, "w:style").map((node) => [node.at["w:styleId"], (kidOf(node, "w:name")?.at["w:val"] ?? "").toLowerCase()]));
  const authors = new Set<string>();
  const parts: ReviewPart[] = [];
  let part: ReviewPart = { title: "", before: [], after: [], comments: [], tracked: 0 };
  const begin = (next: ReviewPart) => {
    if (part.title || part.before.length || part.after.length) parts.push(part);
    part = next;
  };
  /** Comments whose words are still being read, by id: where they began. */
  const open = new Map<string, { block: number; at: number; quote: string }>();
  const placed = new Set<string>();
  /** The paragraphs being put together: one a tracked change split is one in what was sent, and one it joined is one now. */
  let [was, now]: Run[][] = [[], []];
  /** The cell of a table that is being read. Its paragraphs are one here, and it is a block even when it is empty. */
  let cell: (Omit<Cell, "inlines"> & { last: XmlNode | undefined; row: true | undefined }) | null = null;

  const paragraph = (runs: Run[], style: string): ProseBlock | null => {
    const inlines = trimmed(joined(runs.map(({ op: _, ...run }) => run)));
    const text = inlinesText(inlines);
    if (cell) {
      const { last: _, row, ...flags } = cell;
      const plain = flags.head ? inlines.map(({ bold: _bold, ...inline }) => inline) : inlines;
      return { ...flags, ...(row ? { row } : {}), inlines: plain };
    }
    if (!text.replaceAll(NOTE_MARK, "").trim() && !inlines.some((inline) => inline.note)) return null;
    if (isBreak(text.trim())) return { type: "scene" };
    if (/^(?:intense )?quote$/.test(style)) {
      const slanted = inlines.every((inline) => inline.italic || !inline.text.trim());
      return { type: "quote", inlines: slanted ? inlines.map(({ italic: _, ...inline }) => inline) : inlines };
    }
    if (/^poetry/.test(style)) return { type: "verse", inlines, ...(/stanza/.test(style) ? { stanza: true as const } : {}) };
    const design = boxOfWord(style);
    if (design) {
      const { type, look, side } = design;
      // The export starts a system dialogue's lines with their caret.
      const caret = look === "caret" ? /^[<>]\s/.exec(inlinesText(inlines))?.[0].length : 0;
      return { type, inlines: unnamed(type, caret ? trimmed(sliceInlines(inlines, caret)) : inlines), ...(look ? { look } : {}), ...(side ? { side } : {}), ...(style.endsWith(" start") ? { stanza: true as const } : {}) };
    }
    return { type: "paragraph", inlines };
  };

  const readParagraph = (node: XmlNode) => {
    const look = kidOf(node, "w:pPr");
    const style = styleNames.get(kidOf(look, "w:pStyle")?.at["w:val"] ?? "") ?? "";
    // A chapter's subtitle and epigraph are kept apart from its prose.
    if (/^(?:chapter subtitle|epigraph(?: source)?)$/.test(style)) return;
    const mark = kidOf(look, "w:rPr");
    const runs: Run[] = [];
    const heading = !cell && /^(?:heading 1|title)$/.test(style);
    if (cell) {
      const align = kidOf(look, "w:jc")?.at["w:val"];
      const box = boxOfWord(style)?.type;
      if (align === "center" || align === "right" || align === "end") cell.align = align === "center" ? "center" : "right";
      if (box && box !== "text") cell.box = box;
    }
    let anchor: string | undefined;
    // Comments on a chapter's title belong to its first words.
    const spot = () => (heading ? { block: 0, at: 0 } : { block: part.after.length, at: inlinesText([...now, ...runs.filter((run) => run.op !== "del")]).length });
    const waiting: string[] = [];
    const walk = (kids: XmlNode["kids"], op: Run["op"]) => {
      for (const kid of kids) {
        if (typeof kid === "string") continue;
        const { name, at } = kid;
        if (name === "w:r") {
          const run = runOf(kid);
          if (run.text) {
            runs.push({ ...run, op });
            if (op !== "del") for (const comment of open.values()) comment.quote += run.text;
          }
          for (const note of insetsIn(kid)) runs.push({ text: NOTE_MARK, note, op });
          for (const ref of kidsOf(kid, "w:footnoteReference")) runs.push({ text: NOTE_MARK, note: footnotes.get(ref.at["w:id"]) ?? "", op });
          for (const ref of kidsOf(kid, "w:commentReference")) if (!open.has(ref.at["w:id"]) && !placed.has(ref.at["w:id"])) waiting.push(ref.at["w:id"]);
        } else if (name === "w:ins" || name === "w:moveTo") {
          if (at["w:author"]) authors.add(at["w:author"].trim());
          part.tracked += 1;
          walk(kid.kids, op === "del" ? "del" : "ins");
        } else if (name === "w:del" || name === "w:moveFrom") {
          if (at["w:author"]) authors.add(at["w:author"].trim());
          part.tracked += 1;
          walk(kid.kids, "del");
        } else if (name === "w:commentRangeStart") {
          waiting.push(at["w:id"]);
          // Where its words begin is known once the title or paragraph it is in is.
          open.set(at["w:id"], { ...spot(), quote: "" });
        } else if (name === "w:commentRangeEnd") {
          // Kept open until the paragraph is read, for the chapter it is in.
          const found = open.get(at["w:id"]);
          if (found) {
            open.delete(at["w:id"]);
            ended.set(at["w:id"], found);
          }
        } else if (name === "w:bookmarkStart" && /^ch_/.test(at["w:name"] ?? "")) anchor = at["w:name"];
        else if (name !== "w:pPr") walk(kid.kids, op);
      }
    };
    const ended = new Map<string, { block: number; at: number; quote: string }>();
    walk(node.kids, "same");
    const settle = (id: string, where: { block: number; at: number; quote: string }) => {
      const comment = said.get(id);
      if (!comment?.text || placed.has(id)) return;
      placed.add(id);
      if (comment.author) authors.add(comment.author);
      part.comments.push({ ...comment, ...where });
    };
    const text = (of: Run[]) => inlinesText(of).replace(/\s+/g, " ").replaceAll(NOTE_MARK, "").trim();
    if (heading && text(runs)) {
      const [old, fresh] = [text(runs.filter((run) => run.op !== "ins")), text(runs.filter((run) => run.op !== "del"))];
      begin({ title: old || fresh, ...(old && fresh && old !== fresh ? { retitled: fresh } : {}), ...(anchor ? { mark: anchor } : {}), before: [], after: [], comments: [], tracked: 0 });
      for (const [id, where] of ended) settle(id, { ...where, quote: "" });
      for (const id of waiting) if (!open.has(id)) settle(id, { block: 0, at: 0, quote: "" });
      return;
    }
    const here = part.after.length;
    was.push(...runs.filter((run) => run.op !== "ins"));
    now.push(...runs.filter((run) => run.op !== "del"));
    for (const [id, where] of ended) settle(id, where);
    for (const id of waiting) if (!open.has(id)) settle(id, { block: here, at: 0, quote: "" });
    if (cell && cell.last !== node) {
      for (const runsSoFar of [was, now]) if (runsSoFar.length) runsSoFar.push({ text: " ", op: "same" });
      return;
    }
    if (cell || !kidOf(mark, "w:ins")) {
      const block = paragraph(was, style);
      if (block) part.before.push(block);
      was = [];
    }
    if (cell || !kidOf(mark, "w:del")) {
      const block = paragraph(now, style);
      if (block) part.after.push(block);
      now = [];
    }
  };
  const readTable = (node: XmlNode) => {
    kidsOf(node, "w:tr").forEach((line, at) => {
      const props = kidOf(line, "w:trPr");
      const [came, went] = [kidOf(props, "w:ins"), kidOf(props, "w:del")];
      const [before, after] = [part.before.length, part.after.length];
      kidsOf(line, "w:tc").forEach((box, index) => {
        cell = { type: "cell", ...(at || index ? {} : { table: true }), row: index ? undefined : true, ...(!at && kidOf(props, "w:tblHeader") ? { head: true } : {}), last: kidsOf(box, "w:p").at(-1) };
        for (const line of kidsOf(box, "w:p")) readParagraph(line);
        cell = null;
      });
      // A whole row that came or went.
      if (came) part.before.length = before;
      if (went) part.after.length = after;
    });
  };
  const each = (node: XmlNode) => {
    for (const kid of node.kids) {
      if (typeof kid === "string") continue;
      if (kid.name === "w:p") readParagraph(kid);
      else if (kid.name === "w:tbl") readTable(kid);
      else if (kid.name !== "w:sectPr") each(kid);
    }
  };
  each(body);
  begin({ title: "", before: [], after: [], comments: [], tracked: 0 });
  return { authors: [...authors].filter(Boolean), parts };
}

/** The export sets a sender's name in bold. */
function unnamed(type: string, inlines: Inline[]): Inline[] {
  const [name, ...rest] = inlines;
  return type === "text" && name?.bold && /:\s*$/.test(name.text) && senderOf(name.text) ? joined([{ ...name, bold: undefined }, ...rest]) : inlines;
}

/** A picture inside a paragraph, which the export names by its Markdown. */
const insetsIn = (node: XmlNode): string[] => deep(node, "wp:docPr").flatMap(({ at }) => (at.name?.startsWith("![") && readPicture(at.name) ? [at.name] : []));

function runOf(node: XmlNode): Inline {
  const look = kidOf(node, "w:rPr");
  const text = node.kids.map((kid) => (typeof kid === "string" ? "" : kid.name === "w:t" || kid.name === "w:delText" ? textOf(kid) : kid.name === "w:tab" || kid.name === "w:br" ? " " : kid.name === "w:noBreakHyphen" ? "-" : "")).join("");
  return { text, ...(on(kidOf(look, "w:b")) ? { bold: true } : {}), ...(on(kidOf(look, "w:i")) ? { italic: true } : {}), ...(on(kidOf(look, "w:u")) && kidOf(look, "w:u")!.at["w:val"] !== "none" ? { underline: true } : {}), ...(on(kidOf(look, "w:strike")) ? { strike: true } : {}) };
}

function deep(node: XmlNode, name: string): XmlNode[] {
  return node.kids.flatMap((kid) => (typeof kid === "string" ? [] : kid.name === name ? [kid] : deep(kid, name)));
}

function trimmed(inlines: Inline[]): Inline[] {
  const list = inlines.map((inline) => ({ ...inline }));
  while (list.length && !list[0].text.trim() && list[0].note === undefined) list.shift();
  while (list.length && !list.at(-1)!.text.trim() && list.at(-1)!.note === undefined) list.pop();
  if (list.length && list[0].note === undefined) list[0].text = list[0].text.trimStart();
  if (list.length && list.at(-1)!.note === undefined) list.at(-1)!.text = list.at(-1)!.text.trimEnd();
  return list;
}

/* ---------- Finding whose words they are ---------- */

const plainOf = (block: ProseBlock) => (block.type === "picture" ? writePicture(block) : block.type === "scene" ? "\u0001" : inlinesText(block.inlines).replaceAll(NOTE_MARK, "").replace(/\s+/g, " ").trim());
const tidy = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The chapter each part of the file is: by the mark it was sent with, then its title, then the words in it. */
export function matchParts(project: Project, texts: Record<string, string>, parts: ReviewPart[]): (string | null)[] {
  const order = manuscriptOrder(project);
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, tidy(chapter.title)]));
  const found: (string | null)[] = parts.map(() => null);
  const taken = new Set<string>();
  const take = (index: number, id: string | undefined) => {
    if (!id || found[index] || taken.has(id)) return;
    found[index] = id;
    taken.add(id);
  };
  parts.forEach((part, index) => part.mark && take(index, order.find((id) => chapterMark(id) === part.mark)));
  parts.forEach((part, index) => !found[index] && part.title && take(index, order.find((id) => !taken.has(id) && titles.get(id) === tidy(part.title))));
  const lines = new Map(order.map((id) => [id, new Set(parseProse(texts[id] ?? "").map(plainOf).filter((line) => line.length > 20))]));
  parts.forEach((part, index) => {
    if (found[index]) return;
    const own = part.before.map(plainOf).filter((line) => line.length > 20);
    const best = order.filter((id) => !taken.has(id)).map((id) => ({ id, same: own.filter((line) => lines.get(id)!.has(line)).length })).sort((a, b) => b.same - a.same)[0];
    if (best && best.same > 0) take(index, best.id);
  });
  return found;
}

/** Which of a chapter's snapshots its copy was made from: the one that says what the file did before it was changed, or the one sent for review that is nearest to that. */
export function sentVersion(part: ReviewPart, snapshots: { name: string; prose: string }[]): string | undefined {
  const own = part.before.map(plainOf);
  const seen = new Set(own);
  const scored = snapshots.map((snapshot) => {
    const lines = parseProse(snapshot.prose).map(plainOf);
    return { ...snapshot, exact: lines.join("\n") === own.join("\n"), same: lines.filter((line) => seen.has(line)).length };
  });
  return (scored.find((item) => item.exact) ?? scored.filter((item) => item.name === REVIEW_SNAPSHOT && item.same > 0).sort((a, b) => b.same - a.same)[0])?.prose;
}

/* ---------- Bringing it in ---------- */

export type ReviewResult = {
  /** Only the chapters whose words change. */
  texts: Record<string, string>;
  notes: { text: string; pin: NotePin }[];
  /** Suggestions that met the writer's own changes, and are among the notes. */
  clashes: number;
  comments: number;
  /** Parts of the file that are no chapter of this book. */
  lost: string[];
};

/** What a review would do to the book. `sent` is what each chapter said when its copy was made, where that is known. */
export function applyReview(project: Project, texts: Record<string, string>, review: Review, sent: Record<string, string> = {}): ReviewResult {
  const result: ReviewResult = { texts: {}, notes: [], clashes: 0, comments: 0, lost: [] };
  const homes = matchParts(project, texts, review.parts);
  review.parts.forEach((part, index) => {
    const chapterId = homes[index];
    if (!chapterId) {
      // The title page of a file, or words before its first chapter, is no loss.
      if (part.title && (part.tracked || part.comments.length)) result.lost.push(part.title);
      return;
    }
    const mine = parseProse(texts[chapterId] ?? "");
    // What Word keeps differently from here, such as a poem's gaps, isn't a change: words that are the same stay as they were sent.
    const known = sent[chapterId] === undefined ? undefined : parseProse(sent[chapterId]);
    const base = known ?? part.before;
    const theirs = known ? withPictures(known, asSent(known, part.after)) : part.after;
    const merged = mergeProse(base, mine, theirs);
    const text = serializeProse(merged.blocks);
    if (text !== serializeProse(mine)) result.texts[chapterId] = text;
    const pinned = (block: number, at: number, quote: string): NotePin => ({ chapterId, block, at, length: quote.length, quote: quote.slice(0, 120) });
    const words = (block: number) => {
      const here = merged.blocks[block];
      return here && here.type !== "scene" ? inlinesText(here.inlines) : "";
    };
    const who = (author: string) => (author ? `${author}: ` : "");
    const by = review.authors.length === 1 ? review.authors[0] : "";
    if (part.retitled) result.notes.push({ text: t("{who}Suggested title: {retitled}", { who: who(by), retitled: part.retitled }), pin: pinned(0, 0, "") });
    for (const comment of part.comments) {
      const block = merged.theirsAt[Math.min(comment.block, merged.theirsAt.length - 1)] ?? 0;
      const line = words(block);
      const quote = comment.quote.split("\n")[0].trim();
      const at = nearest(line, quote, comment.at);
      result.comments += 1;
      result.notes.push({ text: `${who(comment.author)}${comment.text}`, pin: at < 0 ? pinned(block, Math.min(comment.at, line.length), "") : pinned(block, at, line.slice(at, at + quote.length)) });
    }
    for (const clash of merged.clashes) {
      result.clashes += 1;
      const suggestion = clash.theirs && clash.theirs.type !== "scene" ? t("Suggested: {replaceAll}", { replaceAll: inlinesText(clash.theirs.inlines).replaceAll(NOTE_MARK, "") }) : t("Suggested cutting: {x}", { x: clash.base ? plainOf(clash.base) : "" });
      result.notes.push({ text: `${who(by)}${suggestion}`, pin: pinned(clash.block, 0, words(clash.block)) });
    }
  });
  return result;
}

/** The nearest place in a line that has these words, or as many of them as still stand there. */
function nearest(line: string, quote: string, at: number): number {
  if (!quote) return -1;
  for (const part of [quote, quote.slice(0, 40)]) {
    let best = -1;
    for (let found = line.indexOf(part); found >= 0; found = line.indexOf(part, found + 1)) if (best < 0 || Math.abs(found - at) < Math.abs(best - at)) best = found;
    if (best >= 0) return best;
  }
  return -1;
}

/** The reviewer's paragraphs, with every one whose words are as they were sent put back exactly as it was sent, footnotes too. */
function asSent(sent: ProseBlock[], after: ProseBlock[]): ProseBlock[] {
  const waiting = new Map<string, ProseBlock[]>();
  for (const block of sent) waiting.set(plainOf(block), [...(waiting.get(plainOf(block)) ?? []), block]);
  const notes = sent.flatMap((block) => (block.type === "scene" ? [] : block.inlines.flatMap((inline) => inline.note ?? [])));
  const bare = (note: string) => note.replace(/\s+/g, " ").trim();
  return after.map((block) => {
    const same = waiting.get(plainOf(block))?.shift();
    // A cell's place in its table is the reviewer's.
    if (same) return isCell(block) && isCell(same) ? { ...block, inlines: same.inlines } : same;
    if (block.type === "scene") return block;
    return { ...block, inlines: block.inlines.map((inline) => (inline.note === undefined ? inline : { ...inline, note: notes.find((note) => bare(note) === bare(inline.note!)) ?? inline.note })) };
  });
}

/** Pictures aren't read back from Word, so each stays after the paragraph it was sent under. */
function withPictures(sent: ProseBlock[], after: ProseBlock[]): ProseBlock[] {
  const out = [...after];
  sent.forEach((block, index) => {
    if (block.type !== "picture") return;
    let above = index - 1;
    while (above >= 0 && !out.includes(sent[above])) above -= 1;
    // Paragraphs between it and the one that was found are there too, in other words.
    out.splice(above < 0 ? Math.min(index, out.length) : Math.min(out.indexOf(sent[above]) + index - above, out.length), 0, block);
  });
  return out;
}

/** Puts a review in the book: its changes as a revision pass of their own, to keep or put back, and its comments as notes. */
export function withReview(project: Project, before: Record<string, string>, after: Record<string, string>, { notes }: Pick<ReviewResult, "notes">, name: string): Project {
  let next = project;
  if (Object.keys(after).length) {
    next = startPass(next, name);
    next = setActive(touch(next, before, after), false);
  }
  for (const { text, pin } of [...notes].reverse()) next = addScratchNote(next, text, { pin, color: "#4a8cc7" }).project;
  return next;
}
