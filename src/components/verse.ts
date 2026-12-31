import { Extension, Node, type Editor } from "@tiptap/core";
import { Fragment, type Mark, type Node as PmNode } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";

/**
 * Poetry: a stanza is one block, and each of its lines a paragraph. Lines start
 * out italic, with real italics the writer can take off. Enter makes a line,
 * Enter on an empty line a new stanza, and once more goes back to prose.
 */
type Line = { node: PmNode; verse: boolean; /** The first line of its stanza. */ start: boolean };

/** Which lines of the page the selection touches, counted through the whole chapter. */
function selectedLines(state: EditorState): { first: number; last: number; at: number } {
  let count = 0;
  let first = -1;
  let last = -1;
  state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (pos + node.nodeSize > state.selection.from && pos < state.selection.to + 1) {
      if (first < 0) first = count;
      last = count;
    }
    count += 1;
    return false;
  });
  return { first, last, at: state.selection.$from.parentOffset };
}

/** Puts the cursor in a line, counted the same way. */
function goTo(tr: Transaction, line: number, at: number): Transaction {
  let count = 0;
  tr.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    if (count === line) tr.setSelection(TextSelection.create(tr.doc, pos + 1 + Math.min(at, node.content.size)));
    count += 1;
    return false;
  });
  return tr;
}

/** What is typed next. On its own, since the editor adding its last empty paragraph would forget it. */
function style({ view }: Editor, marks: readonly Mark[] | null): void {
  view.dispatch(view.state.tr.setStoredMarks(marks));
}

function restyle(node: PmNode, italic: Mark, on: boolean): PmNode {
  const parts: PmNode[] = [];
  let all = true;
  node.forEach((part) => (all &&= !part.isText || !part.text!.trim() || !!italic.type.isInSet(part.marks)));
  // Prose has no sides.
  if (!on && node.attrs.side) node = node.type.create({ ...node.attrs, side: null }, node.content, node.marks);
  if (!on && !all) return node;
  node.forEach((part) => parts.push(part.mark(on ? italic.addToSet(part.marks) : italic.removeFromSet(part.marks))));
  return node.copy(Fragment.from(parts));
}

/** Turns the selected lines into poetry, or back into prose. */
function setVerse(editor: Editor, on: boolean): boolean {
  const { state, view } = editor;
  const { verse, paragraph } = state.schema.nodes;
  const italic = state.schema.marks.italic.create();
  const { first, last, at } = selectedLines(state);
  const [from, to] = [state.selection.$from.index(0), state.selection.$to.index(0)];
  let count = 0;
  const lines: (Line | PmNode)[] = [];
  state.doc.forEach((node, _offset, index) => {
    const inside = index >= from && index <= to;
    if (node.type === verse || node.type === paragraph) {
      const own = node.type === verse ? node.content.content : [node];
      own.forEach((line, position) => {
        const chosen = count >= first && count <= last;
        const was = node.type === verse;
        if (inside) {
          lines.push({
            node: chosen && was !== on ? restyle(line, italic, on) : line,
            verse: chosen ? on : was,
            start: chosen && !was ? count === first : position === 0,
          });
        }
        count += 1;
      });
      return;
    }
    node.descendants((child) => {
      if (child.isTextblock) count += 1;
      return !child.isTextblock;
    });
    if (inside) lines.push(node);
  });
  const out: PmNode[] = [];
  let stanza: PmNode[] = [];
  const close = () => {
    if (stanza.length) out.push(verse.create(null, stanza));
    stanza = [];
  };
  for (const line of lines) {
    if (!("verse" in line)) {
      close();
      out.push(line);
      continue;
    }
    if (!line.verse || line.start) close();
    if (line.verse) stanza.push(line.node);
    else out.push(line.node);
  }
  close();
  const start = state.selection.$from.before(1);
  const end = state.selection.$to.after(1);
  const tr = goTo(state.tr.replaceWith(start, end, out), first, at);
  const empty = !tr.selection.$from.parent.content.size;
  view.dispatch(tr.scrollIntoView());
  style(editor, on && empty ? [italic] : null);
  return true;
}

const inStanza = (state: EditorState) => {
  const { $from } = state.selection;
  return $from.depth === 2 && $from.node(1).type.name === "verse";
};

/** Whether the page shows the Markdown itself, where poetry is lines that start with a bar. */
const shown = (editor: Editor) => !editor.schema.nodes.verse;

function toggleBars(editor: Editor): boolean {
  const { state, view } = editor;
  const spots: { pos: number; bar: number }[] = [];
  state.doc.nodesBetween(state.selection.from, state.selection.to, (node, pos) => {
    if (node.isTextblock) spots.push({ pos: pos + 1, bar: /^\|\s?/.exec(node.textContent)?.[0].length ?? 0 });
  });
  const off = spots.every((spot) => spot.bar);
  const tr = state.tr;
  for (const { pos, bar } of spots.reverse()) {
    if (off) tr.delete(pos, pos + bar);
    else if (!bar) tr.insertText("| ", pos);
  }
  view.dispatch(tr);
  view.focus();
  return true;
}

export function toggleVerse(editor: Editor): boolean {
  if (shown(editor)) return toggleBars(editor);
  const { $from, $to } = editor.state.selection;
  // A quotation stays a quotation.
  if ([$from, $to].some((end) => end.depth === 0 || end.node(1).type.name === "blockquote")) return false;
  let prose = false;
  editor.state.doc.nodesBetween($from.pos, $to.pos, (node) => {
    if (node.type.name === "verse") return false;
    if (node.isTextblock) prose = true;
    return true;
  });
  setVerse(editor, prose);
  editor.view.focus();
  return true;
}

/** Ctrl+Shift+Enter: a line of poetry below, from the words after the cursor if there are any. */
function startVerse(editor: Editor): boolean {
  const { selection } = editor.state;
  if (shown(editor)) return editor.chain().splitBlock().insertContent("| ").run();
  if (!selection.empty) return toggleVerse(editor);
  if (inStanza(editor.state)) return nextLine(editor);
  if (selection.$from.depth !== 1) return true;
  if (selection.$from.parentOffset > 0) {
    editor.commands.splitBlock({ keepMarks: false });
    const { $from } = editor.state.selection;
    const gap = /^\s*/.exec($from.parent.textContent)![0].length;
    if (gap) editor.view.dispatch(editor.state.tr.delete($from.pos, $from.pos + gap));
  }
  return setVerse(editor, true);
}

/** Enter on an empty line of poetry. False leaves any other line to split as usual. */
function newLine(editor: Editor): boolean {
  const { state, view } = editor;
  if (!inStanza(state) || !state.selection.empty) return false;
  const { $from } = state.selection;
  if ($from.parent.textContent.trim()) return false;
  const stanza = $from.node(1);
  const at = $from.index(1);
  if (at === 0) return setVerse(editor, false);
  const lines = stanza.content.content;
  const from = $from.before(1);
  const above = stanza.type.create(null, lines.slice(0, at));
  const tr = state.tr.replaceWith(from, $from.after(1), [above, stanza.type.create(null, lines.slice(at))]);
  tr.setSelection(TextSelection.create(tr.doc, from + above.nodeSize + 2));
  view.dispatch(tr.scrollIntoView());
  style(editor, state.storedMarks ?? [state.schema.marks.italic.create()]);
  return true;
}

/** Backspace at the start of a stanza joins it to the one above, or makes the line prose again. */
function backOut(editor: Editor): boolean {
  const { state, view } = editor;
  const { $from, empty } = state.selection;
  if (!inStanza(state) || !empty || $from.parentOffset > 0 || $from.index(1) > 0) return false;
  const start = $from.before(1);
  if (state.doc.resolve(start).nodeBefore?.type.name !== "verse") return setVerse(editor, false);
  view.dispatch(state.tr.join(start).scrollIntoView());
  style(editor, state.storedMarks);
  return true;
}

/** How far Tab sets a line of poetry in, in spaces. */
const STEP = 4;

/** Tab sets the chosen lines of a poem in, and Shift+Tab lets them out again. */
function setIn(editor: Editor, way: 1 | -1): boolean {
  const { state, view } = editor;
  if (shown(editor) ? !/^\s*\|/.test(state.selection.$from.parent.textContent) : !inStanza(state)) return false;
  const tr = state.tr;
  const spots: { pos: number; spaces: number }[] = [];
  state.doc.nodesBetween(state.selection.from, state.selection.to, (node, pos) => {
    if (!node.isTextblock) return true;
    // In Show Markdown the words start after the bar.
    const lead = shown(editor) ? /^\s*\|(?:[>^](?=\s))?\s?/.exec(node.textContent)?.[0].length : 0;
    if (lead !== undefined) spots.push({ pos: pos + 1 + lead, spaces: /^[ \u00a0]*/.exec(node.textContent.slice(lead))![0].length });
    return false;
  });
  for (const { pos, spaces } of spots.reverse()) {
    if (way > 0) tr.insert(pos, state.schema.text(" ".repeat(STEP)));
    else if (spaces) tr.delete(pos, pos + Math.min(STEP, spaces));
  }
  if (tr.docChanged) view.dispatch(tr.setStoredMarks(state.storedMarks ?? (state.selection.empty ? state.selection.$from.marks() : null)).scrollIntoView());
  return true;
}

/** The next line of a poem, on the same side as the one before. */
function nextLine(editor: Editor): boolean {
  if (!inStanza(editor.state)) return false;
  const { side } = editor.state.selection.$from.parent.attrs;
  if (newLine(editor)) return true;
  if (!editor.commands.splitBlock()) return false;
  const { state, view } = editor;
  if (side) view.dispatch(state.tr.setNodeAttribute(state.selection.$from.before(), "side", side).setStoredMarks(state.storedMarks));
  return true;
}

const tabs = { Tab: ({ editor }: { editor: Editor }) => setIn(editor, 1), "Shift-Tab": ({ editor }: { editor: Editor }) => setIn(editor, -1) };
const starts = { "Mod-Shift-Enter": ({ editor }: { editor: Editor }) => startVerse(editor) };

export const verse = Node.create({
  name: "verse",
  group: "block",
  content: "paragraph+",
  defining: true,
  // Ahead of the editor's own Enter and Backspace.
  priority: 200,
  parseHTML: () => [{ tag: "div.verse" }],
  renderHTML: () => ["div", { class: "verse start end" }, 0],
  addKeyboardShortcuts: () => ({
    ...starts,
    ...tabs,
    Enter: ({ editor }) => nextLine(editor),
    "Shift-Enter": ({ editor }) => nextLine(editor),
    Backspace: ({ editor }) => backOut(editor),
  }),
});

/** The same keys for Show Markdown. */
export const verseKeys = Extension.create({ name: "verseKeys", priority: 200, addKeyboardShortcuts: () => ({ ...starts, ...tabs }) });
