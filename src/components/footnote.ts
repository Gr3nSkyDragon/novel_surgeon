import { Node } from "@tiptap/core";
import { NOTE_MARK } from "../model/markdown";

/** A footnote where it stands in a paragraph: one place in the text, whose words are kept on it. Its number is drawn by the page's style. */
export const footnote = Node.create({
  name: "footnote",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({ text: { default: "", parseHTML: (element: HTMLElement) => element.dataset.note ?? "", renderHTML: ({ text }: { text?: string }) => ({ "data-note": text ?? "" }) } }),
  parseHTML: () => [{ tag: "sup.fn" }],
  // The mark is on the page as well as in the plain text, so places counted in either agree.
  renderHTML: ({ HTMLAttributes }) => ["sup", { ...HTMLAttributes, class: "fn" }, NOTE_MARK],
  extendNodeSchema: (extension) => (extension.name === "footnote" ? { leafText: () => NOTE_MARK } : {}),
});
