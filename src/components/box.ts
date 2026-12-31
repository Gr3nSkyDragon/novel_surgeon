import { Node, type Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { senderLength, sidesOf } from "../model/book";
import { boxName, fencedLines, isBox, isLook, type BoxDesign, type BoxLook, type BoxType } from "../model/markdown";

/**
 * Text messages, a letter or note, and a game's system box: paragraphs in a
 * frame. Enter on an empty line leaves it, as it leaves a quotation.
 */
export const box = Node.create({
  name: "box",
  group: "block",
  content: "paragraph+",
  defining: true,
  addAttributes: () => ({
    kind: {
      default: "letter",
      parseHTML: (element: HTMLElement) => [...element.classList].map((name) => name.replace("box-", "")).find(isBox) ?? "letter",
      renderHTML: ({ kind, look }: { kind?: string; look?: string }) => ({ class: `box-${kind}${look ? ` ${look}` : ""}` }),
    },
    look: { default: null, parseHTML: (element: HTMLElement) => [...element.classList].find(isLook) ?? null, renderHTML: () => ({}) },
  }),
  parseHTML: () => [{ tag: "div.box" }],
  renderHTML: ({ HTMLAttributes }) => ["div", { class: `box ${HTMLAttributes.class}` }, 0],
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        // Whose message it is, from the names the writer typed.
        decorations: ({ doc }) => {
          const marks: Decoration[] = [];
          doc.forEach((node, at) => {
            if (node.type.name !== "box" || node.attrs.kind !== "text") return;
            const texts: string[] = [];
            node.forEach((line) => texts.push(line.textContent));
            const sides = sidesOf(texts);
            node.forEach((line, inside, index) => {
              const from = at + 1 + inside;
              if (sides[index]) marks.push(Decoration.node(from, from + line.nodeSize, { class: "right" }));
              const name = senderLength(texts[index]);
              if (name) marks.push(Decoration.inline(from + 1, from + 1 + name, { class: "sender" }));
            });
          });
          return marks.length ? DecorationSet.create(doc, marks) : DecorationSet.empty;
        },
      },
    }),
  ],
});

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
    else tr.replaceWith(at, at + node.nodeSize, node.content);
    if (!attrs) tr.setSelection(TextSelection.create(tr.doc, $from.pos - 1, Math.min($to.pos, at + node.nodeSize - 2) - 1));
    view.dispatch(tr.scrollIntoView());
  } else editor.commands.wrapIn("box", attrs!);
  view.focus();
}
