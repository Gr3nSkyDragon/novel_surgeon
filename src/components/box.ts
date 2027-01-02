import { t } from "../i18n";
import { Node, type Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { senderLength, sidesOf } from "../model/book";
import { artOf } from "../model/boxArt";
import { boxName, fencedLines, proseToDoc, isBox, type BoxDesign, type BoxLook, type BoxType } from "../model/markdown";

/** The sides of a conversation's lines, by what the writer chose and by the names they typed. */
function sidesIn(node: PmNode): boolean[] {
  const texts: string[] = [];
  const chosen: (string | null)[] = [];
  node.forEach((line) => (texts.push(line.textContent), chosen.push(line.attrs.side)));
  return sidesOf(texts, chosen);
}

/** Beside each message: a press puts it on the other side, and so does dragging it there. */
function grip(right: boolean) {
  return (view: EditorView, getPos: () => number | undefined) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "message-grip";
    button.contentEditable = "false";
    button.tabIndex = -1;
    button.title = t("Drag or click to switch sides (Tab)");
    button.setAttribute("aria-label", t("Switch Sides"));
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const line = button.parentElement;
      if (!line) return;
      const from = event.clientX;
      let gone = 0;
      // An animation, since the editor would undo a style put on its own paragraph.
      let shift: Animation | null = null;
      button.setPointerCapture(event.pointerId);
      const move = (now: PointerEvent) => {
        // It only goes the way it can.
        gone = right ? Math.min(0, now.clientX - from) : Math.max(0, now.clientX - from);
        shift?.cancel();
        shift = line.animate([{ translate: `${gone}px 0` }, { translate: `${gone}px 0` }], { duration: 1, fill: "forwards" });
      };
      const done = () => {
        button.removeEventListener("pointermove", move);
        button.removeEventListener("pointerup", up);
        button.removeEventListener("lostpointercapture", done);
        shift?.cancel();
      };
      const up = () => {
        const pos = getPos();
        const far = Math.abs(gone);
        done();
        // A drag that came back is a change of mind.
        if (pos !== undefined && (far < 4 || far > 30)) placeLines(view, pos, pos, right ? "left" : "right");
      };
      button.addEventListener("pointermove", move);
      button.addEventListener("pointerup", up);
      button.addEventListener("lostpointercapture", done);
    });
    return button;
  };
}

/** On a message with no name yet, in a design with a plate for one: a press puts a name there to type over. */
function plate(view: EditorView, getPos: () => number | undefined): HTMLElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = t("sender unnamed");
  button.contentEditable = "false";
  button.tabIndex = -1;
  button.textContent = t("Name");
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => {
    const pos = getPos();
    if (pos === undefined) return;
    // A name that was taken out can leave its colon behind.
    const colon = /^\s*:/.test(view.state.doc.resolve(pos).parent.textContent);
    const tr = view.state.tr.insertText(colon ? "Name" : "Name: ", pos);
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, pos, pos + 4)));
    view.focus();
  });
  return button;
}

/** From a name on its plate to the words of the message. */
function leaveName(editor: Editor): boolean {
  const { $from, $to } = editor.state.selection;
  if (sideHome(editor) !== "text" || !$from.sameParent($to) || !artOf($from.node(1).attrs.look ?? "")?.tag) return false;
  const text = $from.parent.textContent;
  if (!senderLength(text) || $to.parentOffset > text.indexOf(":")) return false;
  return editor.commands.setTextSelection($from.start() + senderLength(text));
}

/** Puts the lines between two places on a side. */
function placeLines(view: EditorView, from: number, to: number, side: string | null): void {
  const { tr, doc } = view.state;
  doc.nodesBetween(from, to, (node, pos) => {
    if (node.isTextblock) tr.setNodeAttribute(pos, "side", side);
    return !node.isTextblock;
  });
  view.dispatch(tr);
}

/**
 * Text messages, a letter or note, and a game's system box: paragraphs in a
 * frame. Enter on an empty line leaves it, as it leaves a quotation.
 */
export const box = Node.create({
  name: "box",
  group: "block",
  content: "(paragraph | table)+",
  defining: true,
  // Ahead of the editor's own Tab and Enter.
  priority: 200,
  addAttributes: () => ({
    kind: {
      default: "letter",
      parseHTML: (element: HTMLElement) => [...element.classList].map((name) => name.replace("box-", "")).find(isBox) ?? "letter",
      renderHTML: ({ kind, look }: { kind?: string; look?: string }) => ({ class: `box-${kind}${look ? ` ${look}` : ""}` }),
    },
    look: { default: null, parseHTML: (element: HTMLElement) => element.dataset.look || null, renderHTML: ({ look }: { look?: string }) => (look ? { "data-look": look } : {}) },
  }),
  // Which side a message is on, or a line of poetry. A new line decides for itself.
  addGlobalAttributes: () => [
    { types: ["paragraph"], attributes: { side: { default: null, keepOnSplit: false, parseHTML: (element: HTMLElement) => (/^(left|center|right)$/.test(element.dataset.side ?? "") ? element.dataset.side : null), renderHTML: ({ side }: { side?: string }) => (side ? { "data-side": side } : {}) } } },
  ],
  parseHTML: () => [{ tag: "div.box" }],
  renderHTML: ({ HTMLAttributes }) => ["div", { ...HTMLAttributes, class: `box ${HTMLAttributes.class}` }, 0],
  addKeyboardShortcuts: () => ({
    Enter: ({ editor }) => leaveName(editor),
    Tab: ({ editor }) => {
      if (leaveName(editor)) return true;
      if (messageSide(editor) === null) return false;
      setSide(editor, messageSide(editor) === "right" ? "left" : "right");
      return true;
    },
    "Mod-l": ({ editor }) => setSide(editor, "left"),
    "Mod-e": ({ editor }) => setSide(editor, "center"),
    "Mod-r": ({ editor }) => setSide(editor, "right"),
  }),
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        decorations: ({ doc }) => {
          const marks: Decoration[] = [];
          doc.forEach((node, at) => {
            if (node.type.name !== "box" || node.attrs.kind !== "text") return;
            const sides = sidesIn(node);
            const plated = !!artOf(node.attrs.look ?? "")?.tag;
            node.forEach((line, inside, index) => {
              const from = at + 1 + inside;
              if (sides[index]) marks.push(Decoration.node(from, from + line.nodeSize, { class: "right" }));
              const name = senderLength(line.textContent);
              if (name) marks.push(Decoration.inline(from + 1, from + 1 + name, { class: "sender" }));
              else if (plated) marks.push(Decoration.widget(from + 1, plate, { side: -1, ignoreSelection: true, stopEvent: () => true, key: "plate" }));
              // An empty line would show the cursor on the button.
              if (line.content.size) marks.push(Decoration.widget(from + line.nodeSize - 1, grip(sides[index]), { side: 1, ignoreSelection: true, stopEvent: () => true, key: `grip-${sides[index]}` }));
            });
          });
          return marks.length ? DecorationSet.create(doc, marks) : DecorationSet.empty;
        },
        // `> ` starts a message and `< ` a response.
        handleTextInput: (view, from, to, text) => {
          const { $from } = view.state.selection;
          const typed = text === " " ? $from.parent.textBetween(0, $from.parentOffset) : "";
          if (from !== to || (typed !== ">" && typed !== "<") || $from.depth !== 2 || $from.node(1).attrs.kind !== "text") return false;
          view.dispatch(view.state.tr.delete(from - 1, from).setNodeAttribute($from.before(2), "side", typed === ">" ? "left" : "right"));
          return true;
        },
      },
    }),
  ],
});

/** What the cursor's lines can be moved about in. */
export function sideHome(editor: Editor): "verse" | "text" | null {
  const { $from } = editor.state.selection;
  const top = $from.depth === 2 ? $from.node(1) : null;
  return top?.type.name === "verse" ? "verse" : top?.type.name === "box" && top.attrs.kind === "text" ? "text" : null;
}

/** The side of the message the cursor is in. Null outside a conversation. */
export function messageSide(editor: Editor): "left" | "right" | null {
  const { $from } = editor.state.selection;
  return sideHome(editor) === "text" ? (sidesIn($from.node(1))[$from.index(1)] ? "right" : "left") : null;
}

/** Where the cursor's line of poetry is set. */
export const verseSide = (editor: Editor): string | null => (sideHome(editor) === "verse" ? (editor.state.selection.$from.parent.attrs.side ?? "left") : null);

/** Ctrl+L, Ctrl+E and Ctrl+R. False where lines have no sides. */
export function setSide(editor: Editor, side: "left" | "center" | "right"): boolean {
  const home = sideHome(editor);
  if (!home) return false;
  if (home === "text" && side === "center") return true;
  const { from, to } = editor.state.selection;
  placeLines(editor.view, from, to, home === "verse" && side === "left" ? null : side);
  return true;
}
/** Whether the page shows the Markdown itself, where a box is the lines around it. */
const shown = (editor: Editor) => !editor.schema.nodes.box;

/** The box in Show Markdown that a paragraph is in: its first and last lines, and what it is. */
function fenceAt(doc: PmNode, index: number): ({ from: number; to: number } & BoxDesign) | null {
  const lines = fencedLines(doc.children.map((node) => node.textContent));
  const here = lines[index];
  if (!here) return null;
  let from = index;
  while (from > 0 && !(lines[from]?.edge && /:::\s*\w/.test(doc.child(from).textContent))) from -= 1;
  let to = Math.max(index, from + 1);
  while (to < doc.childCount - 1 && !lines[to]?.edge) to += 1;
  return { from, to, type: here.type, look: here.look };
}

/** What the cursor is in, if it is in a box. */
export function boxAt(editor: Editor): string | null {
  const { doc, selection } = editor.state;
  if (shown(editor)) {
    const fence = fenceAt(doc, selection.$from.index(0));
    return fence && boxName(fence);
  }
  const top = selection.$from.depth ? selection.$from.node(1) : null;
  return top?.type.name === "box" ? boxName({ type: top.attrs.kind as BoxType, look: (top.attrs.look as BoxLook | null) ?? undefined }) : null;
}

/** Puts the chosen paragraphs in a box, makes their box another kind, or takes it away. */
/** Puts a box that is already written after the line the cursor is on, or after the box it is in. */
export function insertBox(editor: Editor, markdown: string): void {
  const { state, view } = editor;
  const { $from } = state.selection;
  const { schema } = state;
  const source = shown(editor);
  const fence = source ? fenceAt(state.doc, $from.index(0)) : null;
  const line = state.doc.child($from.index(0));
  const empty = !fence && line.isTextblock && !line.content.size;
  const index = fence ? fence.to : $from.index(0);
  const start = state.doc.children.slice(0, index).reduce((sum, node) => sum + node.nodeSize, 0);
  const end = start + state.doc.child(index).nodeSize;
  const made = source ? markdown.split(/\n+/).map((text) => schema.nodes.paragraph.create(null, schema.text(text))) : proseToDoc(markdown).content.map((node) => schema.nodeFromJSON(node));
  const tr = state.tr.replaceWith(empty ? start : end, end, made);
  const after = (empty ? start : end) + made.reduce((sum, node) => sum + node.nodeSize, 0);
  // Something to write in after it.
  if (after >= tr.doc.content.size) tr.insert(after, schema.nodes.paragraph.create());
  view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(after + 1))).scrollIntoView());
  view.focus();
}

export function setBox(editor: Editor, design: BoxDesign | null): void {
  const attrs = design && { kind: design.type, look: design.look ?? null };
  const { state, view } = editor;
  const { $from, $to } = state.selection;
  if (shown(editor)) {
    const { paragraph } = state.schema.nodes;
    const at = (index: number) => state.doc.children.slice(0, index).reduce((sum, node) => sum + node.nodeSize, 0);
    const line = (text: string) => paragraph.create(null, state.schema.text(text));
    const fence = fenceAt(state.doc, $from.index(0));
    const tr = state.tr;
    if (!fence) tr.insert(at($to.index(0) + 1), line(":::")).insert(at($from.index(0)), line(`:::${boxName(design!)}`));
    else if (design) tr.replaceWith(at(fence.from), at(fence.from + 1), line(`:::${boxName(design)}`));
    else tr.delete(at(fence.to), at(fence.to + 1)).delete(at(fence.from), at(fence.from + 1));
    view.dispatch(tr.scrollIntoView());
  } else if (boxAt(editor)) {
    const at = $from.before(1);
    const node = $from.node(1);
    const tr = state.tr;
    if (attrs) tr.setNodeMarkup(at, undefined, attrs);
    // Only a conversation has sides.
    if (attrs?.kind !== "text") node.forEach((line, inside) => line.attrs.side && tr.setNodeAttribute(at + 1 + inside, "side", null));
    if (!attrs) tr.replaceWith(at, at + node.nodeSize, tr.doc.nodeAt(at)!.content);
    if (!attrs) tr.setSelection(TextSelection.create(tr.doc, $from.pos - 1, Math.min($to.pos, at + node.nodeSize - 2) - 1));
    view.dispatch(tr.scrollIntoView());
  } else editor.commands.wrapIn("box", attrs!);
  view.focus();
}
