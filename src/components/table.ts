import { t } from "../i18n";
import { Extension, Node, type Editor } from "@tiptap/core";
import { Fragment, Slice, type Node as PmNode } from "@tiptap/pm/model";
import { Plugin, Selection, TextSelection, type Command, type EditorState } from "@tiptap/pm/state";
import { addColumnAfter, addRowAfter, deleteColumn, deleteRow, deleteTable, goToNextCell, isInTable, selectedRect, tableEditing, toggleHeader } from "@tiptap/pm/tables";
import { tableLines, type CellAlign } from "../model/markdown";

/**
 * Tables: rows of cells that each hold one paragraph, since that is all a
 * Markdown table can say. Tab goes from cell to cell and makes a new row after
 * the last; Enter goes down the column, and out of the table at its end.
 */
const SPANS = { colspan: { default: 1, parseHTML: () => 1, rendered: false }, rowspan: { default: 1, parseHTML: () => 1, rendered: false }, colwidth: { default: null, parseHTML: () => null, rendered: false } };
const align = {
  default: null as CellAlign | null,
  parseHTML: (element: HTMLElement): CellAlign | null => {
    const side = element.dataset.align ?? element.style.textAlign;
    return side === "center" || side === "right" ? side : null;
  },
  renderHTML: ({ align: side }: { align?: CellAlign | null }) => (side ? { "data-align": side } : {}),
};

const cellNode = (name: "tableCell" | "tableHeader", tag: "td" | "th") =>
  Node.create({
    name,
    content: "paragraph",
    isolating: true,
    addAttributes: () => ({ ...SPANS, align }),
    extendNodeSchema: (extension) => (extension.name === name ? { tableRole: tag === "td" ? "cell" : "header_cell" } : {}),
    parseHTML: () => [{ tag }],
    renderHTML: ({ HTMLAttributes }) => [tag, HTMLAttributes, 0],
  });

const tableRow = Node.create({
  name: "tableRow",
  content: "(tableCell | tableHeader)+",
  extendNodeSchema: (extension) => (extension.name === "tableRow" ? { tableRole: "row" } : {}),
  parseHTML: () => [{ tag: "tr" }],
  renderHTML: () => ["tr", 0],
});

/** Whether a paragraph is a cell's, which counts as one of the chapter's even when it is empty. */
export const inCell = (parent: PmNode | null): boolean => parent?.type.name === "tableCell" || parent?.type.name === "tableHeader";
/** A row of headings with nothing in any of them, which is not saved. */
export function unsavedRow(row: PmNode, parent: PmNode | null): boolean {
  if (row.type.name !== "tableRow" || parent?.firstChild !== row || !row.children.every((cell) => cell.type.name === "tableHeader")) return false;
  let written = false;
  row.descendants((node) => void (written ||= node.isInline && (!node.isText || !!node.text!.trim())));
  return !written;
}

const run = (editor: Editor, command: Command): boolean => command(editor.state, editor.view.dispatch, editor.view);

/** Whether the page shows the Markdown itself, where a table is lines with bars. */
const shown = (editor: Editor) => !editor.schema.nodes.table;

/** Down the column. At the bottom it goes on to the line under the table, made if there is none. */
function down(editor: Editor): boolean {
  const { state, view } = editor;
  if (!isInTable(state)) return false;
  const { map, table, tableStart, left, bottom } = selectedRect(state);
  const tr = state.tr;
  if (bottom < map.height) {
    const at = tableStart + map.map[bottom * map.width + left];
    view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(at + 1))).scrollIntoView());
    return true;
  }
  const after = tableStart - 1 + table.nodeSize;
  if (!tr.doc.resolve(after).nodeAfter?.isTextblock) tr.insert(after, state.schema.nodes.paragraph.create());
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView());
  return true;
}

function tab(editor: Editor, back: boolean): boolean {
  if (!isInTable(editor.state)) return false;
  if (run(editor, goToNextCell(back ? -1 : 1)) || back) return true;
  run(editor, addRowAfter);
  return run(editor, goToNextCell(1));
}

/** What is put into a cell, on one line: a cell holds a single paragraph. */
function oneLine(state: EditorState, slice: Slice): Slice | null {
  const lines: PmNode[] = [];
  let whole = false;
  slice.content.descendants((node) => {
    if (node.type.name === "table") whole = true;
    if (node.isTextblock) lines.push(node);
    return !node.isTextblock;
  });
  if (whole || lines.length < 2) return null;
  const space = state.schema.text(" ");
  return new Slice(lines.reduce((all, line, at) => (at ? all.addToEnd(space).append(line.content) : line.content), Fragment.empty), 0, 0);
}

export const table = Node.create({
  name: "table",
  group: "block",
  content: "tableRow+",
  isolating: true,
  // Ahead of the box's own Tab and the editor's Enter.
  priority: 210,
  extendNodeSchema: (extension) => (extension.name === "table" ? { tableRole: "table" } : {}),
  parseHTML: () => [{ tag: "table" }],
  renderHTML: () => ["div", { class: "table" }, ["table", ["tbody", 0]]],
  addExtensions: () => [tableRow, cellNode("tableCell", "td"), cellNode("tableHeader", "th")],
  addKeyboardShortcuts: () => ({
    Enter: ({ editor }) => down(editor),
    "Shift-Enter": ({ editor }) => isInTable(editor.state),
    Tab: ({ editor }) => tab(editor, false),
    "Shift-Tab": ({ editor }) => tab(editor, true),
    "Mod-l": ({ editor }) => isInTable(editor.state) && alignColumns(editor, null),
    "Mod-e": ({ editor }) => isInTable(editor.state) && alignColumns(editor, "center"),
    "Mod-r": ({ editor }) => isInTable(editor.state) && alignColumns(editor, "right"),
    // An empty table goes with one press.
    Backspace: ({ editor }) => {
      const { state } = editor;
      if (!isInTable(state) || !state.selection.empty || selectedRect(state).table.textContent) return false;
      return !state.selection.$from.parentOffset && run(editor, deleteTable);
    },
  }),
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        handlePaste: (view, _event, slice) => {
          const line = isInTable(view.state) ? oneLine(view.state, slice) : null;
          if (!line) return false;
          view.dispatch(view.state.tr.replaceSelection(line).scrollIntoView());
          return true;
        },
      },
    }),
    tableEditing(),
  ],
});

/** In Show Markdown, a new row goes right under the one before it. */
export const tableKeys = Extension.create({
  name: "tableKeys",
  priority: 200,
  addKeyboardShortcuts: () => ({
    Enter: ({ editor }) => {
      const { doc, selection } = editor.state;
      const { $from, empty } = selection;
      const here = tableLines(doc.children.map((node) => node.textContent))[$from.index(0)];
      if (!empty || !here?.cells.length || here.bare || $from.parentOffset < $from.parent.content.size) return false;
      if (here.start) return false;
      return editor.chain().splitBlock().insertContent(`| ${here.cells.map(() => "").join(" | ")} |`).setTextSelection(selection.from + 4).run();
    },
  }),
});

/** Whether the cursor is in a table, whose tools can then change it. */
export const inTable = (editor: Editor): boolean => !shown(editor) && isInTable(editor.state);

/** How the cursor's table is set: whether it has headings, and its column's side. */
export function tableLook(editor: Editor): { head: boolean; align: CellAlign | "left" } | null {
  if (!inTable(editor)) return null;
  const { table: here, map, left, top } = selectedRect(editor.state);
  return { head: here.firstChild!.firstChild!.type.name === "tableHeader", align: here.nodeAt(map.map[top * map.width + left])?.attrs.align ?? "left" };
}

const COLUMNS = 3;
const ROWS = 3;

export function insertTable(editor: Editor): boolean {
  const { state, view } = editor;
  if (shown(editor)) {
    const lines = [`| ${Array.from({ length: COLUMNS }, (_, at) => t("Column {at}", { at: at + 1 })).join(" | ")} |`, `| ${Array.from({ length: COLUMNS }, () => "---").join(" | ")} |`, `| ${Array.from({ length: COLUMNS }, () => "").join(" | ")} |`];
    const { paragraph } = state.schema.nodes;
    const at = state.selection.$from.after(1);
    const tr = state.tr.insert(at, lines.map((line) => paragraph.create(null, state.schema.text(line))));
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 3, at + 11)).scrollIntoView());
    view.focus();
    return true;
  }
  const { table: whole, tableRow: row, tableCell: cell, tableHeader: head } = state.schema.nodes;
  const made = whole.create(null, Array.from({ length: ROWS }, (_, at) => row.create(null, Array.from({ length: COLUMNS }, () => (at ? cell : head).createAndFill()!))));
  const { $from } = state.selection;
  // In a letter or a system box it stays in the box. Anywhere else it goes between paragraphs.
  const boxed = $from.depth > 1 && $from.node(1).type.name === "box" && $from.node(1).attrs.kind !== "text";
  const depth = $from.depth === 0 ? 0 : boxed ? 2 : 1;
  const line = depth ? $from.node(depth) : null;
  const empty = !!line?.isTextblock && !line.content.size;
  const from = depth ? (empty ? $from.before(depth) : $from.after(depth)) : $from.pos;
  const tr = state.tr.replaceWith(from, empty ? $from.after(depth) : from, made);
  // Something to write in after it.
  if (!boxed && from + made.nodeSize >= tr.doc.content.size) tr.insert(from + made.nodeSize, state.schema.nodes.paragraph.create());
  view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(from + 3))).scrollIntoView());
  view.focus();
  return true;
}

/** Every cell of the chosen columns, since Markdown gives a side to whole columns. */
export function alignColumns(editor: Editor, side: CellAlign | null): boolean {
  if (!inTable(editor)) return false;
  const { map, tableStart, left, right } = selectedRect(editor.state);
  const tr = editor.state.tr;
  for (let row = 0; row < map.height; row += 1) for (let column = left; column < right; column += 1) tr.setNodeAttribute(tableStart + map.map[row * map.width + column], "align", side);
  editor.view.dispatch(tr);
  return true;
}

/** A new row or column takes its look from the one it goes beside. */
function addColumn(editor: Editor): boolean {
  const { align: side } = tableLook(editor)!;
  run(editor, addColumnAfter);
  return side === "left" || (() => {
    const { map, tableStart, right } = selectedRect(editor.state);
    const tr = editor.state.tr;
    for (let row = 0; row < map.height; row += 1) tr.setNodeAttribute(tableStart + map.map[row * map.width + right], "align", side);
    editor.view.dispatch(tr);
    return true;
  })();
}

function addRow(editor: Editor): boolean {
  run(editor, addRowAfter);
  const { map, table: here, tableStart, top, bottom } = selectedRect(editor.state);
  const tr = editor.state.tr;
  for (let column = 0; column < map.width; column += 1) tr.setNodeAttribute(tableStart + map.map[bottom * map.width + column], "align", here.nodeAt(map.map[top * map.width + column])!.attrs.align);
  editor.view.dispatch(tr);
  return true;
}

export const TABLE_ACTS = {
  row: addRow,
  column: addColumn,
  head: (editor: Editor) => run(editor, toggleHeader("row")),
  dropRow: (editor: Editor) => run(editor, selectedRect(editor.state).map.height === 1 ? deleteTable : deleteRow),
  dropColumn: (editor: Editor) => run(editor, selectedRect(editor.state).map.width === 1 ? deleteTable : deleteColumn),
  drop: (editor: Editor) => run(editor, deleteTable),
} satisfies Record<string, (editor: Editor) => boolean>;

