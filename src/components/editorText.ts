import { Extension, InputRule, PasteRule, nodeInputRule, wrappingInputRule, type Editor, type Range } from "@tiptap/core";
import { Fragment, Slice, type Node as PmNode, type Schema } from "@tiptap/pm/model";
import { Plugin, TextSelection, type EditorState } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { NOTE_MARK, docToProse, docToSource, fencedLines, isSceneMarker, plainCell, plainText, tableLines, proseToDoc, readSource, sourceToDoc, type EditorDoc } from "../model/markdown";
import type { Spot } from "../model/passages";
import { smarten, typedPunctuation } from "../model/punctuation";
import { currentAppearance } from "../state/appearance";
import { inCell, unsavedRow } from "./table";

/** Between a chapter's Markdown and the page it is written on, in both of the editor's modes. */

/** With Show Markdown on, the page has no bold or italics of its own: what is typed is the Markdown. */
export function isSource(schema: Schema): boolean {
  return !schema.marks.bold;
}

export function editorProse(editor: Editor): string {
  const doc = editor.getJSON() as EditorDoc;
  return isSource(editor.schema) ? docToSource(doc) : docToProse(doc);
}

/** The page with its scene breaks and styles read, whichever mode it is in. */
export function editorDoc(editor: Editor): EditorDoc {
  const doc = editor.getJSON() as EditorDoc;
  return isSource(editor.schema) ? readSource(doc) : doc;
}

export function docFor(source: boolean, prose: string): EditorDoc {
  return source ? sourceToDoc(prose) : proseToDoc(prose);
}

export type DocBlock = { node: PmNode; pos: number; /** In Show Markdown, the part of a line that is one cell of a table. */ cell?: { from: number; to: number } };

/** The editor's blocks as they are saved and counted: empty paragraphs are left out, and each paragraph of a quote is its own. */
export function docBlocks(doc: PmNode): DocBlock[] {
  const blocks: DocBlock[] = [];
  const source = isSource(doc.type.schema);
  const edges = new Set<PmNode>();
  const rows = new Map<PmNode, { from: number; to: number }[]>();
  if (source) {
    const texts = doc.children.map((node) => node.textContent);
    const fenced = fencedLines(texts);
    fenced.forEach((line, index) => line?.edge && edges.add(doc.child(index)));
    tableLines(texts, fenced).forEach((row, index) => row && rows.set(doc.child(index), row.bare ? [] : row.cells));
  }
  doc.descendants((node, pos, parent) => {
    const cells = rows.get(node);
    if (cells) blocks.push(...cells.map((cell) => ({ node, pos, cell })));
    if (cells) return false;
    if (unsavedRow(node, parent)) return false;
    if (inCell(parent)) {
      blocks.push({ node, pos });
      return false;
    }
    // The gap between two stanzas, and the lines around a box.
    if (source && (node.textContent.trim() === "|" || edges.has(node))) return false;
    if (node.type.name === "horizontalRule" || node.type.name === "picture" || (node.isTextblock && node.textContent.trim())) blocks.push({ node, pos });
    return !node.isTextblock;
  });
  return blocks;
}

export type BlockText = { text: string; start: number; posAt: (offset: number) => number };

/** The plain text of one block, with a way back from text offsets to document positions. */
export function blockText(doc: PmNode, index: number, blocks = docBlocks(doc)): BlockText | null {
  const block = blocks[index];
  if (!block) return null;
  const { node, pos: start } = block;
  const pieces: { from: number; text: string }[] = [];
  node.descendants((child, pos) => {
    if (child.isText && child.text) pieces.push({ from: start + 1 + pos, text: child.text });
    else if (child.type.name === "footnote" || child.type.name === "inset") pieces.push({ from: start + 1 + pos, text: NOTE_MARK });
    else if (child.type.name === "hardBreak") pieces.push({ from: start + 1 + pos, text: "\n" });
  });
  const all = pieces.map((piece) => piece.text).join("");
  const cell = block.cell;
  const text = cell ? all.slice(cell.from, cell.to) : all;
  const posAt = (offset: number) => {
    let cursor = 0;
    for (const piece of pieces) {
      if (offset <= cursor + piece.text.length) return piece.from + (offset - cursor);
      cursor += piece.text.length;
    }
    const last = pieces[pieces.length - 1];
    return last ? last.from + last.text.length : start + 1;
  };
  if (!isSource(doc.type.schema)) return { text, start, posAt };
  const plain = cell ? plainCell(text) : plainText(text);
  return { text: plain.text, start: start + (cell?.from ?? 0), posAt: (offset) => posAt((cell?.from ?? 0) + plain.sourceAt(offset)) };
}

/** How far into a block's plain text a document position is. */
export function offsetIn(block: BlockText, pos: number): number {
  let at = 0;
  while (at < block.text.length && block.posAt(at + 1) <= pos) at += 1;
  return at;
}

/** The selected words as places in the chapter, or null when none are selected. */
export function selectedSpots(doc: PmNode, from: number, to: number): [Spot, Spot] | null {
  if (from >= to) return null;
  const blocks = docBlocks(doc);
  const ends = blocks.map(({ node, pos }) => pos + node.nodeSize);
  const first = ends.findIndex((end) => end > from);
  let last = blocks.length - 1;
  while (last >= 0 && blocks[last].pos >= to) last -= 1;
  if (first < 0 || last < first) return null;
  const at = (index: number, pos: number) => offsetIn(blockText(doc, index, blocks)!, pos);
  return [
    { block: first, at: blocks[first].pos >= from ? 0 : at(first, from) },
    { block: last, at: ends[last] <= to ? Infinity : at(last, to) },
  ];
}

/** Puts words changed elsewhere on the page, touching only what differs, so the cursor and the rest stay put. */
export function showProse(editor: Editor, prose: string): void {
  if (editorProse(editor) === prose) return;
  const { state, schema, view } = editor;
  const next = schema.nodeFromJSON(docFor(isSource(schema), prose));
  const from = state.doc.content.findDiffStart(next.content);
  const end = state.doc.content.findDiffEnd(next.content);
  if (from === null || !end) return;
  const overlap = Math.max(0, from - Math.min(end.a, end.b));
  let change = state.tr;
  try {
    change.replace(from, end.a + overlap, next.slice(from, end.b + overlap));
  } catch {
    change = state.tr;
  }
  if (!change.doc.eq(next)) change = state.tr.replaceWith(0, state.doc.content.size, next.content);
  view.dispatch(change.setMeta("addToHistory", false).setMeta("preventUpdate", true));
}

/** Where typewriter scrolling keeps the line being written, as a share of the page's height. */
export const TYPEWRITER_AT = 0.45;

export function centerCaret(view: EditorView, at = TYPEWRITER_AT): void {
  const scroller = view.dom.closest(".page-scroll");
  if (!scroller) return;
  const page = scroller.getBoundingClientRect();
  const { top } = view.coordsAtPos(view.state.selection.head);
  scroller.scrollTop += top - (page.top + page.height * at);
}

/** Voice typing and touch keyboards put in whole phrases at once. The input rule below sees only the end of one, so this goes first. */
const wholePhrases = Extension.create({
  name: "smartPhrases",
  priority: 1000,
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        handleTextInput: (view, from, to, text) => {
          if (text.length < 2 || !currentAppearance().smartPunctuation) return false;
          const at = view.state.doc.resolve(from);
          const put = smarten(text, at.parent.textBetween(0, at.parentOffset, "", " "));
          if (put === text) return false;
          view.dispatch(view.state.tr.insertText(put, from, to).scrollIntoView());
          return true;
        },
      },
    }),
  ],
});

/** Curly quotes, dashes and ellipses as they are typed. Backspace right after puts the plain ones back. */
export const smartPunctuation = Extension.create({
  name: "smartPunctuation",
  addInputRules() {
    return [
      new InputRule({
        find: (text) => {
          const change = currentAppearance().smartPunctuation ? typedPunctuation(text) : null;
          return change && { index: text.length - change.take, text: text.slice(-change.take), data: { put: change.put } };
        },
        handler: ({ state, range, match }) => {
          state.tr.insertText(match.data?.put as string, range.from, range.to);
        },
      }),
    ];
  },
  addExtensions: () => [wholePhrases],
});

/** What marks around words turn into. The marks hug the words, so 5 * 3, f*** and snake_case are left alone. */
const MARKS: { mark: string; styles: string[] }[] = [
  { mark: "***", styles: ["bold", "italic"] },
  { mark: "**", styles: ["bold"] },
  { mark: "*", styles: ["italic"] },
  { mark: "__", styles: ["bold"] },
  { mark: "_", styles: ["italic"] },
  { mark: "~~", styles: ["strike"] },
];

function marksPattern(mark: string, typed: boolean): RegExp {
  const sign = mark[0] === "*" ? "\\*" : mark[0];
  const signs = sign.repeat(mark.length);
  return new RegExp(`(?<=^|[^\\p{L}\\p{N}${sign}\\\\])${signs}(?![\\s${sign}])([^${sign}]*[^\\s${sign}])${signs}${typed ? "$" : `(?![\\p{L}\\p{N}${sign}])`}`, typed ? "u" : "gu");
}

/** Takes the marks away from around the words and styles them. */
function styleWords(state: EditorState, range: Range, match: string, mark: string, styles: string[]): void {
  const { tr, schema } = state;
  // The last character typed may not be on the page yet.
  const to = range.from + match.length - mark.length;
  if (range.to > to) tr.delete(to, range.to);
  tr.delete(range.from, range.from + mark.length);
  for (const style of styles) tr.addMark(range.from, to - mark.length, schema.marks[style].create());
  // What comes next is plain again. After all the styles, since adding one forgets this.
  for (const style of styles) tr.removeStoredMark(schema.marks[style]);
}

const formatting = () => currentAppearance().markdownMode;

/**
 * Markdown as it is typed or pasted, for writers who want it: turned off,
 * every symbol stays as typed. It stands in for the editor's own rules, which
 * cannot be switched while a chapter is open. Backspace right after one puts
 * the symbols back.
 */
export const typedMarkdown = Extension.create({
  name: "typedMarkdown",
  addInputRules() {
    const { nodes } = this.editor.schema;
    const rules = [
      ...MARKS.map(
        ({ mark, styles }) =>
          new InputRule({
            find: marksPattern(mark, true),
            handler: ({ state, range, match }) => styleWords(state, range, match[0], mark, styles),
          }),
      ),
      nodeInputRule({ find: /^(?:---|\u2014-|___\s|\*\*\*\s)$/, type: nodes.horizontalRule }),
      wrappingInputRule({ find: /^\s*>\s$/, type: nodes.blockquote }),
      wrappingInputRule({ find: /^:::(?:text|letter|system)\s$/i, type: nodes.box, getAttributes: (match) => ({ kind: match[0].slice(3).trim().toLowerCase() }) }),
    ];
    return rules.map(
      ({ find, handler }) =>
        new InputRule({
          find: (text) => {
            const match = formatting() ? (find as RegExp).exec(text) : null;
            return match && { index: match.index, text: match[0] };
          },
          handler,
        }),
    );
  },
  addPasteRules() {
    return MARKS.map(
      ({ mark, styles }) =>
        new PasteRule({
          find: (text) =>
            formatting() ? [...text.matchAll(marksPattern(mark, false))].map((match) => ({ index: match.index, text: match[0] })) : null,
          handler: ({ state, range, match }) => styleWords(state, range, match[0], mark, styles),
        }),
    );
  },
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        // Pasted lines that are a scene break or a quote in Markdown.
        transformPasted: (slice) => {
          if (!formatting()) return slice;
          const blocks: PmNode[] = [];
          const changed: boolean[] = [];
          slice.content.forEach((node) => {
            const text = node.type.name === "paragraph" ? node.textContent : "";
            const { horizontalRule, blockquote } = node.type.schema.nodes;
            const quoted = /^\s*>\s+(?=\S)/.exec(text);
            changed.push(isSceneMarker(text) || !!quoted);
            if (isSceneMarker(text)) blocks.push(horizontalRule.create());
            else if (quoted) blocks.push(blockquote.create(null, node.cut(quoted[0].length)));
            else blocks.push(node);
          });
          if (!changed.includes(true)) return slice;
          return new Slice(Fragment.from(blocks), changed[0] ? 0 : slice.openStart, changed[changed.length - 1] ? 0 : slice.openEnd);
        },
      },
    }),
  ],
});

/** Enter after a line of just ***, # or the like makes it a scene break. */
export function enterSceneBreak(editor: Editor): boolean {
  const { state, view } = editor;
  const { $from, empty } = state.selection;
  if (!formatting() || !empty || $from.depth !== 1 || $from.parentOffset !== $from.parent.content.size || !isSceneMarker($from.parent.textContent)) return false;
  const { horizontalRule, paragraph } = state.schema.nodes;
  const at = $from.before(1);
  const tr = state.tr.replaceWith(at, $from.after(1), [horizontalRule.create(), paragraph.create()]);
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 2)).scrollIntoView());
  return true;
}

/** Wraps the selected words in asterisks, or takes them off again. */
export function toggleAsterisks(editor: Editor, mark: "*" | "**"): boolean {
  const { state, view } = editor;
  const { doc, selection } = state;
  const spans: { from: number; to: number }[] = [];
  doc.nodesBetween(selection.from, selection.to, (node, pos) => {
    if (!node.isTextblock) return true;
    const from = Math.max(selection.from, pos + 1);
    const to = Math.min(selection.to, pos + 1 + node.content.size);
    const text = doc.textBetween(from, to, "", " ");
    // Marks go right against the words, or they would not be read as marks.
    if (text.trim()) spans.push({ from: from + /^\s*/.exec(text)![0].length, to: to - /\s*$/.exec(text)![0].length });
    return false;
  });
  const tr = state.tr;
  if (spans.length === 0) {
    tr.insertText(mark + mark, selection.from);
    tr.setSelection(TextSelection.create(tr.doc, selection.from + mark.length));
    view.dispatch(tr);
    return true;
  }
  const stars = (from: number, step: 1 | -1) => {
    let count = 0;
    while (count < 3) {
      const at = step === 1 ? from + count : from - count - 1;
      if (at < 1 || at + 1 > doc.content.size || doc.textBetween(at, at + 1) !== "*") break;
      count += 1;
    }
    return count;
  };
  // One asterisk is italic, two bold, three both.
  const has = (count: number) => (mark === "*" ? count === 1 || count === 3 : count >= 2);
  const marked = spans.map(({ from, to }) => {
    if (has(stars(from, -1)) && has(stars(to, 1))) return { from, to };
    if (has(stars(from, 1)) && has(stars(to, -1)) && to - from > mark.length * 2) return { from: from + mark.length, to: to - mark.length };
    return null;
  });
  const remove = marked.every(Boolean);
  for (let index = spans.length - 1; index >= 0; index -= 1) {
    const inner = marked[index];
    if (remove) tr.delete(inner!.to, inner!.to + mark.length).delete(inner!.from - mark.length, inner!.from);
    else if (!inner) tr.insertText(mark, spans[index].to).insertText(mark, spans[index].from);
  }
  view.dispatch(tr);
  return true;
}

/** Wraps the selected words in a pair of marks that goes around whole stretches, or takes it off again. */
export function toggleMarks(editor: Editor, open: string, close: string): boolean {
  const { state, view } = editor;
  const { doc, selection } = state;
  const tr = state.tr;
  const spans: { from: number; to: number }[] = [];
  doc.nodesBetween(selection.from, selection.to, (node, pos) => {
    if (!node.isTextblock) return true;
    const from = Math.max(selection.from, pos + 1);
    const to = Math.min(selection.to, pos + 1 + node.content.size);
    const text = doc.textBetween(from, to, "", " ");
    if (text.trim()) spans.push({ from: from + /^\s*/.exec(text)![0].length, to: to - /\s*$/.exec(text)![0].length });
    return false;
  });
  if (!spans.length) {
    tr.insertText(open + close, selection.from);
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, selection.from + open.length)));
    return true;
  }
  const text = (from: number, to: number) => (from < 1 || to > doc.content.size ? "" : doc.textBetween(from, to, "\n", " "));
  const marked = spans.map(({ from, to }) => {
    if (text(from - open.length, from) === open && text(to, to + close.length) === close) return { from, to };
    if (to - from > open.length + close.length && text(from, from + open.length) === open && text(to - close.length, to) === close) return { from: from + open.length, to: to - close.length };
    return null;
  });
  const remove = marked.every(Boolean);
  for (let index = spans.length - 1; index >= 0; index -= 1) {
    const inner = marked[index];
    if (remove) tr.delete(inner!.to, inner!.to + close.length).delete(inner!.from - open.length, inner!.from);
    else if (!inner) tr.insertText(close, spans[index].to).insertText(open, spans[index].from);
  }
  view.dispatch(tr);
  return true;
}

export const markdownKeys = Extension.create({
  name: "markdownKeys",
  addKeyboardShortcuts() {
    return {
      "Mod-b": () => toggleAsterisks(this.editor, "**"),
      "Mod-i": () => toggleAsterisks(this.editor, "*"),
      "Mod-u": () => toggleMarks(this.editor, "<u>", "</u>"),
      "Mod-Shift-s": () => toggleMarks(this.editor, "~~", "~~"),
    };
  },
});

export function insertSceneBreak(editor: Editor): void {
  if (!isSource(editor.schema)) {
    editor.chain().focus().setHorizontalRule().run();
    return;
  }
  editor.chain().focus().insertContent([{ type: "paragraph", content: [{ type: "text", text: "---" }] }, { type: "paragraph" }]).run();
}
