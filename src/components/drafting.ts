import { Extension } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { suggestNames } from "../model/nameSuggest";
import { sentenceAt } from "../model/sentences";
import { currentAppearance } from "../state/appearance";

/* ---------- Focus: all but what is being written is dimmed ---------- */

function focusOf(state: EditorState): DecorationSet | null {
  const { focusOn } = currentAppearance();
  if (focusOn === "off") return null;
  const { doc, selection } = state;
  const { from, to } = selection;
  const marks: Decoration[] = [];
  doc.forEach((node, start) => {
    if (start + node.nodeSize <= from || start >= to + (selection.empty ? 1 : 0)) return;
    marks.push(Decoration.node(start, start + node.nodeSize, { class: "in-focus" }));
    if (focusOn !== "sentence") return;
    doc.nodesBetween(start, start + node.nodeSize, (block, pos) => {
      if (!block.isTextblock) return true;
      const inside = pos + 1;
      const text = block.textBetween(0, block.content.size, "\n", "\uFFFC");
      const near = (at: number) => Math.max(0, Math.min(at - inside, text.length));
      // A quotation of several paragraphs dims those the cursor isn't in.
      const here = to >= inside && from <= inside + text.length;
      const first = here ? sentenceAt(text, near(from)) : { from: text.length, to: text.length };
      const last = here && !selection.empty ? sentenceAt(text, near(to)) : first;
      if (first.from > 0) marks.push(Decoration.inline(inside, inside + first.from, { class: "out-focus" }));
      if (last.to < text.length) marks.push(Decoration.inline(inside + last.to, inside + text.length, { class: "out-focus" }));
      return false;
    });
  });
  return DecorationSet.create(doc, marks);
}

export const focusDimming = Extension.create({
  name: "focusDimming",
  addProseMirrorPlugins: () => [new Plugin({ props: { decorations: focusOf } })],
});

/* ---------- Names from the Story Bible, offered as they are typed ---------- */

export type NameMenu = { from: number; to: number; options: string[]; index: number; /** The arrow keys have been used, so Enter means this one. */ chosen: boolean };

const menuKey = new PluginKey<NameMenu | null>("nameMenu");
let names: string[] = [];
/** A letter is being put in right now, by the writer's own hand. */
let typing = false;
/** The last ones taken, latest first: in a scene the same few come up again and again. */
let recent: string[] = [];
export const lendNames = (next: string[]): void => void (names = next);

export const nameMenuOf = (state: EditorState): NameMenu | null => menuKey.getState(state) ?? null;
const setMenu = (view: EditorView, menu: NameMenu | null) => view.dispatch(view.state.tr.setMeta(menuKey, { menu }).setMeta("addToHistory", false));
export const closeNameMenu = (view: EditorView): void => void (nameMenuOf(view.state) && setMenu(view, null));

export const nameSuggestions = Extension.create({
  name: "nameSuggestions",
  addProseMirrorPlugins: () => [
    new Plugin<NameMenu | null>({
      key: menuKey,
      state: {
        init: () => null,
        apply(tr, menu, _old, state) {
          const set = tr.getMeta(menuKey) as { menu: NameMenu | null } | undefined;
          if (set) return set.menu;
          if (!tr.docChanged) return tr.selectionSet ? null : menu;
          // Only for letters just typed: never for a paste, an undo, or a chapter being loaded.
          if (!currentAppearance().suggestNames || !names.length || !typing) return null;
          const { $from, empty } = state.selection;
          if (!empty || !$from.parent.isTextblock) return null;
          const text = $from.parent.textBetween(0, $from.parentOffset, "\n", "\uFFFC");
          // In the middle of a word nothing is being begun.
          if (/^[\p{L}\p{N}]/u.test($from.parent.textBetween($from.parentOffset, $from.parent.content.size, "\n", "\uFFFC"))) return null;
          const found = suggestNames(names, text, recent);
          return found && { from: $from.pos - found.typed, to: $from.pos, options: found.options, index: 0, chosen: false };
        },
      },
      props: {
        // Only noted: smart punctuation and the typing rules still get their turn.
        handleTextInput: () => {
          typing = true;
          queueMicrotask(() => (typing = false));
          return false;
        },
        handleDOMEvents: {
          blur: (view) => {
            closeNameMenu(view);
            return false;
          },
        },
      },
    }),
  ],
});

export function takeName(view: EditorView, name: string): void {
  const menu = nameMenuOf(view.state);
  if (!menu) return;
  recent = [name, ...recent.filter((other) => other !== name)].slice(0, 20);
  const text = currentAppearance().smartPunctuation ? name.replace(/'/g, "’") : name;
  view.dispatch(view.state.tr.insertText(text, menu.from, menu.to).setMeta(menuKey, { menu: null }).scrollIntoView());
}

/** The keys of an open menu. They come before all others the page has. */
export function nameMenuKey(view: EditorView, event: KeyboardEvent): boolean {
  const menu = nameMenuOf(view.state);
  if (!menu || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.key === "Escape") {
    closeNameMenu(view);
    // With Vim keys, Escape has its own work to do as well.
    return !currentAppearance().vimKeys;
  }
  if (event.shiftKey) return false;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    const { length } = menu.options;
    const index = (menu.index + (event.key === "ArrowDown" ? 1 : length - 1)) % length;
    setMenu(view, { ...menu, index, chosen: true });
  } else if (event.key === "Tab" || (event.key === "Enter" && menu.chosen)) takeName(view, menu.options[menu.index]);
  else return false;
  event.preventDefault();
  return true;
}
