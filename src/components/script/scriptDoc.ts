import { Fragment, Schema, type Node } from "@tiptap/pm/model";
import { EditorState, Plugin, TextSelection, type Transaction } from "@tiptap/pm/state";
import { closeHistory, history } from "@tiptap/pm/history";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { continued, runsOf, sceneMove, textOfRuns, type Element, type Run, type ScriptLine } from "../../model/screenplay";
import { layOut, type ScriptLayout } from "../../model/scriptPages";

/** The script while it is open: a document whose every paragraph is one line of the script. */
export const scriptSchema = new Schema({
  nodes: {
    doc: { content: "line+" },
    line: {
      content: "inline*",
      attrs: { type: { default: "action" }, note: { default: "" }, center: { default: false } },
      parseDOM: [{ tag: "p[data-line]", getAttrs: (element) => ({ type: element.getAttribute("data-line"), note: element.getAttribute("data-note") ?? "", center: element.hasAttribute("data-center") }) }],
      toDOM: ({ attrs }) => ["p", { "data-line": attrs.type, class: `line line-${attrs.type}`, ...(attrs.note ? { "data-note": attrs.note } : {}), ...(attrs.center ? { "data-center": "" } : {}) }, 0],
    },
    text: { group: "inline" },
    hard_break: { group: "inline", inline: true, selectable: false, parseDOM: [{ tag: "br" }], toDOM: () => ["br"] },
  },
  marks: {
    bold: { parseDOM: [{ tag: "strong" }, { tag: "b" }], toDOM: () => ["strong", 0] },
    italic: { parseDOM: [{ tag: "em" }, { tag: "i" }], toDOM: () => ["em", 0] },
    underline: { parseDOM: [{ tag: "u" }], toDOM: () => ["u", 0] },
  },
});

export function lineNode({ type, text, note, center }: ScriptLine): Node {
  const inline = runsOf(text).flatMap((run) => {
    const marks = (["bold", "italic", "underline"] as const).filter((name) => run[name]).map((name) => scriptSchema.marks[name].create());
    return run.text.split("\n").flatMap((part, index) => [...(index ? [scriptSchema.nodes.hard_break.create()] : []), ...(part ? [scriptSchema.text(part, marks)] : [])]);
  });
  return scriptSchema.nodes.line.create({ type, note: note ?? "", center: !!center }, inline);
}

/** Lines are kept with the paragraphs they came from, so typing in one costs nothing for the rest. */
const known = new WeakMap<Node, ScriptLine>();

export function nodeLine(node: Node): ScriptLine {
  const found = known.get(node);
  if (found) return found;
  const runs: Run[] = [];
  node.forEach((child) => {
    const has = (name: string) => child.marks.some((mark) => mark.type.name === name);
    runs.push({ text: child.isText ? child.text! : "\n", ...(has("bold") ? { bold: true } : {}), ...(has("italic") ? { italic: true } : {}), ...(has("underline") ? { underline: true } : {}) });
  });
  const { type, note, center } = node.attrs as { type: Element; note: string; center: boolean };
  const line: ScriptLine = { type, text: textOfRuns(runs), ...(type === "scene" && note ? { note } : {}), ...(type === "action" && center ? { center } : {}) };
  known.set(node, line);
  return line;
}

const docs = new WeakMap<Node, ScriptLine[]>();
export function linesOf(doc: Node): ScriptLine[] {
  let lines = docs.get(doc);
  if (!lines) {
    lines = [];
    doc.forEach((node) => void lines!.push(nodeLine(node)));
    docs.set(doc, lines);
  }
  return lines;
}

const layouts = new WeakMap<Node, ScriptLayout>();
export function layoutOf(doc: Node): ScriptLayout {
  let layout = layouts.get(doc);
  if (!layout) {
    layout = layOut(linesOf(doc));
    layouts.set(doc, layout);
  }
  return layout;
}

/** Where a line begins in the document. */
export function posOf(doc: Node, index: number): number {
  let pos = 0;
  for (let at = 0; at < index && at < doc.childCount; at += 1) pos += doc.child(at).nodeSize;
  return pos;
}

/** The foot of one sheet and the head of the next. */
function gap(page: number, spare: number, speaker: string | undefined, inside: boolean): HTMLElement {
  const box = document.createElement(inside ? "span" : "div");
  box.className = inside ? "page-gap inside" : "page-gap";
  box.contentEditable = "false";
  box.style.setProperty("--spare", String(spare));
  const add = (className: string, text: string) => {
    const part = document.createElement("span");
    part.className = className;
    part.textContent = text;
    box.append(part);
  };
  add("gap-foot", speaker ? "(MORE)" : "");
  add("gap-space", "");
  add("gap-head", `${page}.`);
  if (speaker) add("gap-name", `${speaker} (CONT'D)`);
  return box;
}

function decorate(state: EditorState): DecorationSet {
  const { doc, selection } = state;
  const lines = linesOf(doc);
  const layout = layoutOf(doc);
  const contd = continued(lines);
  const starts = new Map<number, typeof layout.starts>();
  for (const start of layout.starts) starts.set(start.line, [...(starts.get(start.line) ?? []), start]);
  const found: Decoration[] = [];
  doc.forEach((node, pos, index) => {
    const inside = pos + 1;
    if (contd.has(index)) found.push(Decoration.widget(pos + node.nodeSize - 1, () => {
      const mark = document.createElement("span");
      mark.className = "contd";
      mark.textContent = " (CONT'D)";
      return mark;
    }, { side: 1, key: "contd" }));
    if (!node.content.size) found.push(Decoration.node(pos, pos + node.nodeSize, { class: selection.empty && selection.from === inside ? "empty here" : "empty" }));
    for (const { page, at, spare, speaker } of starts.get(index) ?? []) {
      const key = `gap-${page}-${spare}-${speaker ?? ""}-${at > 0}`;
      if (at === 0) {
        found.push(Decoration.widget(pos, () => gap(page, spare, speaker, false), { side: -1, key, ignoreSelection: true }));
        found.push(Decoration.node(pos, pos + node.nodeSize, { class: "page-top" }));
      } else {
        // The layout counts a parenthetical's bracket, which isn't in the text here.
        const offset = Math.min(node.content.size, node.attrs.type === "parenthetical" ? at - 1 : at);
        found.push(Decoration.widget(inside + offset, () => gap(page, spare, speaker, true), { side: -1, key, ignoreSelection: true }));
      }
    }
  });
  return DecorationSet.create(doc, found);
}

export function openScript(lines: ScriptLine[]): EditorState {
  return EditorState.create({
    doc: scriptSchema.nodes.doc.create(null, lines.length ? lines.map(lineNode) : [lineNode({ type: "scene", text: "" })]),
    plugins: [history({ newGroupDelay: 700 }), new Plugin({ props: { decorations: decorate } })],
  });
}

export const setType = (state: EditorState, type: Element): Transaction => {
  const tr = state.tr;
  const { from, to } = state.selection;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === "line") tr.setNodeMarkup(pos, undefined, { ...node.attrs, type, center: false });
    return false;
  });
  return tr;
};

/** Adds a line after the one the cursor is in, and goes to it. */
export function addAfter(state: EditorState, line: ScriptLine, tr = state.tr): Transaction {
  const after = tr.selection.$from.after(1);
  tr.insert(after, lineNode(line));
  return tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView();
}

export function moveSceneTr(state: EditorState, from: number, before: number): Transaction | null {
  const { doc } = state;
  const move = sceneMove(linesOf(doc), from, before);
  if (!move) return null;
  const [start, end, target] = [posOf(doc, move.from), posOf(doc, move.to), posOf(doc, move.insert)];
  const slice = doc.slice(start, end).content;
  const tr = closeHistory(state.tr);
  if (target > start) tr.insert(target, slice).delete(start, end);
  else tr.delete(start, end).insert(target, slice);
  return tr;
}

export function removeLinesTr(state: EditorState, from: number, to: number): Transaction {
  const { doc } = state;
  const tr = closeHistory(state.tr);
  if (to - from >= doc.childCount) return tr.replaceWith(0, doc.content.size, lineNode({ type: "scene", text: "" }));
  return tr.delete(posOf(doc, from), posOf(doc, to));
}

export const linesFragment = (lines: ScriptLine[]) => Fragment.from(lines.map(lineNode));
