import { Extension } from "@tiptap/core";
import type { Editor } from "@tiptap/react";
import type { Node as PmNode, Slice } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { Plugin, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { lastChar, nextParagraph, nextSentence, nextWord, paragraphEnd, paragraphStart, previousParagraph, previousSentence, previousWord, rest, wordEnd } from "../model/vim";
import { currentAppearance } from "../state/appearance";
import { setVimMode, vimMode } from "../state/vim";

/**
 * Vim keys on the writing page: Esc to move around, i to write. The part of
 * Vim that helps with prose, not all of it: moving, selecting, and deleting,
 * changing, and copying by word, sentence, or paragraph.
 */
export type VimHost = {
  openFind: () => void;
  findAgain: (direction: 1 | -1) => void;
  /** The next or last chapter. */
  chapter: (direction: 1 | -1) => void;
  undo: () => void;
  redo: () => void;
};

/** The keys typed so far of a command that takes more than one, such as 3dw. */
let typed = { count: "", operator: "", operatorCount: "", prefix: "" };
/** Where a selection began. */
let anchor = 0;
/** The column j and k keep to, across shorter lines. */
let column: number | null = null;
/** What y, d, c, and x last took, for p. Whole paragraphs go in as paragraphs. */
let taken: { slice: Slice; whole: boolean } | null = null;

const clear = () => {
  typed = { count: "", operator: "", operatorCount: "", prefix: "" };
};

/** The chapter as plain text, and where each letter is in the document. */
function flatten(doc: PmNode): { text: string; at: number[] } {
  let text = "";
  const at: number[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const words = node.textBetween(0, node.content.size, undefined, "\ufffc");
    for (let index = 0; index <= words.length; index += 1) at.push(pos + 1 + index);
    text += `${words}\n`;
    return false;
  });
  return { text, at };
}

const redraw = (view: EditorView) => view.dispatch(view.state.tr.setMeta("addToHistory", false));

/** Shows the cursor as a block on its letter while moving, and keeps stray text out. */
export const vimCursor = Extension.create({
  name: "vimCursor",
  priority: 2000,
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        attributes: (): Record<string, string> => (currentAppearance().vimKeys && vimMode() !== "writing" ? { "data-vim": "moving" } : {}),
        decorations({ doc, selection }) {
          if (!currentAppearance().vimKeys || vimMode() === "writing") return null;
          const { head, $head } = selection;
          if (!$head.parent.isTextblock) return null;
          if ($head.parentOffset < $head.parent.content.size) return DecorationSet.create(doc, [Decoration.inline(head, head + 1, { class: "vim-cursor" })]);
          return DecorationSet.create(doc, [
            Decoration.widget(head, () => Object.assign(document.createElement("span"), { className: "vim-cursor vim-cursor-end" }), { side: 1, key: "vim-cursor" }),
          ]);
        },
        handleTextInput: () => currentAppearance().vimKeys && vimMode() !== "writing",
        handleDOMEvents: {
          mousedown: () => {
            if (vimMode() === "selecting") setVimMode("moving");
            clear();
            column = null;
            return false;
          },
        },
      },
    }),
  ],
});

/** The key as typed; on a keyboard without Latin letters, the one in its place. */
function letterOf(event: KeyboardEvent): string {
  if (event.key.length !== 1 || /[\x20-\x7e]/.test(event.key)) return event.key;
  const letter = /^Key([A-Z])$/.exec(event.code)?.[1];
  return letter ? (event.shiftKey ? letter : letter.toLowerCase()) : event.key;
}

/** Moves the browser's own cursor by drawn lines, which only it knows, and reads back where it went. */
function byLine(view: EditorView, direction: "forward" | "backward", unit: "line" | "lineboundary", times = 1): number {
  const drawn = view.dom.ownerDocument.getSelection();
  if (!drawn?.focusNode) return view.state.selection.head;
  let reached = view.state.selection.head;
  for (let step = 0; step < times; step += 1) {
    drawn.modify("extend", direction, unit);
    // Past the chapter's last line, or its first: stay on the one before.
    if (!drawn.focusNode || !view.dom.contains(drawn.focusNode)) break;
    reached = view.posAtDOM(drawn.focusNode, drawn.focusOffset);
  }
  return reached;
}

/** True when the key was one of Vim's, and nothing else should happen. */
export function vimKey(editor: Editor, event: KeyboardEvent, host: VimHost): boolean {
  if (!currentAppearance().vimKeys || event.isComposing || event.altKey || ["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(event.key)) return false;
  const { view } = editor;
  const mode = vimMode();
  const control = event.ctrlKey || event.metaKey;
  const escape = event.key === "Escape" || (event.ctrlKey && event.key === "[");
  const { text, at } = flatten(view.state.doc);
  if (!at.length) return false;
  /** A place in the document as a place in the text, and back. */
  const indexOf = (pos: number) => {
    const found = at.findIndex((place) => place >= pos);
    return found < 0 ? at.length - 1 : found;
  };
  const posOf = (index: number) => at[Math.max(0, Math.min(index, at.length - 1))];
  const select = (from: number, to: number) => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)).scrollIntoView());

  if (escape) {
    // In minimal mode, Esc leaves it only once there is nothing here for it to end.
    if (document.querySelector(".app.minimal") && (mode !== "moving" || Object.values(typed).some(Boolean))) event.stopPropagation();
    const here = indexOf(view.state.selection.head);
    setVimMode("moving");
    clear();
    column = null;
    // Vim steps back onto the letter just typed.
    const to = posOf(mode === "writing" ? rest(text, Math.max(paragraphStart(text, here), here - 1)) : rest(text, here));
    select(to, to);
    redraw(view);
    return true;
  }
  if (mode === "writing") return false;

  const key = letterOf(event);
  if (control && !["d", "u", "r"].includes(key)) return false;
  if (control && event.shiftKey) return false;
  const arrows: Record<string, string> = { ArrowLeft: "h", ArrowRight: "l", ArrowUp: "k", ArrowDown: "j", Backspace: "h", Enter: "j", Delete: "x" };
  const command = control ? `^${key}` : (!event.shiftKey && arrows[key]) || key;
  // Home, Page Down, Tab, and the like do what they always do.
  if (command.length > 1 && !control) return false;

  const { selection, doc } = view.state;
  const head = indexOf(selection.head);
  const selecting = mode === "selecting";

  const write = (pos?: number) => {
    setVimMode("writing");
    clear();
    if (pos !== undefined) select(pos, pos);
    redraw(view);
  };
  const settle = () => {
    // After something was taken out: rest the cursor on a letter.
    const now = flatten(view.state.doc);
    const found = now.at.findIndex((place) => place >= view.state.selection.head);
    const to = now.at[rest(now.text, found < 0 ? now.at.length - 1 : found)];
    if (to !== undefined) select(to, to);
  };
  const go = (index: number) => {
    if (selecting) {
      const to = posOf(rest(text, index));
      // The letter it began on stays part of the selection, whichever way it goes.
      select(to < anchor ? Math.min(anchor + 1, posOf(paragraphEnd(text, indexOf(anchor)))) : anchor, to);
    } else {
      const to = posOf(rest(text, index));
      select(to, to);
    }
  };
  const copy = (words: string) => void navigator.clipboard?.writeText(words).catch(() => {});
  /** Take out, copy, or change what lies between two places. */
  const take = (operator: string, from: number, to: number) => {
    if (from < to) {
      taken = { slice: doc.slice(from, to), whole: false };
      if (operator === "y" || selecting) copy(doc.textBetween(from, to, "\n\n", "\n"));
    }
    if (selecting) setVimMode("moving");
    if (operator === "y") select(from, from);
    else {
      if (from < to) view.dispatch(closeHistory(view.state.tr).delete(from, to).scrollIntoView());
      if (operator === "c") return write();
      settle();
    }
    redraw(view);
  };
  /** dd, yy, and cc: whole paragraphs, scene breaks between them included. */
  const takeParagraphs = (operator: string, times: number) => {
    const { $head } = view.state.selection;
    const depth = $head.depth;
    if (depth < 1) return;
    const parent = $head.node(depth - 1);
    const first = $head.index(depth - 1);
    const last = Math.min(parent.childCount, first + times);
    const from = $head.before(depth);
    let to = from;
    for (let index = first; index < last; index += 1) to += parent.child(index).nodeSize;
    taken = { slice: doc.slice(from, to), whole: true };
    copy(doc.textBetween(from, to, "\n\n", "\n"));
    if (operator === "y") return;
    const { schema } = view.state;
    const tr = closeHistory(view.state.tr);
    if (operator === "c" || (first === 0 && last === parent.childCount && depth === 1)) tr.replaceWith(from, to, schema.nodes.paragraph.create()).setSelection(TextSelection.create(tr.doc, from + 1));
    else if (first === 0 && last === parent.childCount) tr.delete($head.before(depth - 1), $head.after(depth - 1));
    else tr.delete(from, to);
    view.dispatch(tr.scrollIntoView());
    if (operator === "c") write();
    else settle();
  };
  const keepColumn = column;
  column = null;

  if (typed.prefix === "r") {
    clear();
    if (key.length === 1 && text[head] !== "\n" && head < text.length) {
      view.dispatch(closeHistory(view.state.tr).insertText(key, posOf(head), posOf(head) + 1));
      select(posOf(head), posOf(head));
    }
    return true;
  }
  if (!control && (/^[1-9]$/.test(command) || (command === "0" && typed.count))) {
    typed.count = (typed.count + command).slice(0, 3);
    return true;
  }
  const counted = typed.count !== "" || typed.operatorCount !== "";
  const times = Math.min(999, Number(typed.count || 1) * Number(typed.operatorCount || 1));
  const repeat = (move: (text: string, at: number) => number) => {
    let to = head;
    for (let step = 0; step < times; step += 1) to = move(text, to);
    return to;
  };

  if (!typed.prefix && (command === "g" || command === "[" || command === "]")) {
    typed.prefix = command;
    return true;
  }
  const full = typed.prefix + command;
  const { operator } = typed;

  // Up and down go by the lines on the screen, as the arrow keys do.
  if (["j", "k", "^d", "^u"].includes(full)) {
    clear();
    if (operator) return true;
    const place = view.coordsAtPos(selection.head);
    const left = keepColumn ?? place.left;
    const half = (view.dom.closest(".page-scroll")?.clientHeight ?? 600) / 2;
    const lines = control ? Math.max(1, Math.round(half / Math.max(16, (place.bottom - place.top) * 1.4))) : times;
    const landed = indexOf(byLine(view, full === "j" || full === "^d" ? "forward" : "backward", "line", lines));
    go(landed);
    // Now that it is on the screen, find the letter under the column it set out from.
    const row = view.coordsAtPos(posOf(landed));
    const under = view.posAtCoords({ left, top: (row.top + row.bottom) / 2 });
    if (under) {
      const there = view.coordsAtPos(under.pos);
      if (Math.abs(there.top - row.top) < 4) go(indexOf(under.pos));
    }
    column = left;
    return true;
  }

  /** Where each movement goes, and whether an operator takes the letter it lands on. */
  let to: number | null = null;
  let inclusive = false;
  switch (full) {
    case "h":
      to = Math.max(paragraphStart(text, head), head - times);
      break;
    case "l":
    case " ":
      to = Math.min(paragraphEnd(text, head), head + times);
      break;
    case "w":
      if (operator === "c" && !/\s/.test(text[head] ?? " ")) {
        // cw changes the word and leaves the space after it.
        to = head;
        for (let step = 0; step < times; step += 1) to = step === 0 && nextWord(text, head) === head + 1 ? head : wordEnd(text, step === 0 ? Math.max(head - 1, 0) : to);
        if (to < head) to = head;
        inclusive = true;
      } else to = repeat(nextWord);
      // The last word of a paragraph doesn't take the next paragraph with it.
      if (operator && times === 1 && !inclusive) to = Math.min(to, Math.max(head, paragraphEnd(text, head)));
      break;
    case "b":
      to = repeat(previousWord);
      break;
    case "e":
      to = repeat(wordEnd);
      inclusive = true;
      break;
    case "0":
    case "^":
      to = operator ? paragraphStart(text, head) : indexOf(byLine(view, "backward", "lineboundary"));
      break;
    case "$": {
      const end = operator ? paragraphEnd(text, head) : indexOf(byLine(view, "forward", "lineboundary"));
      to = operator || end === head ? end : end - 1;
      break;
    }
    case "(":
      to = repeat(previousSentence);
      break;
    case ")":
      to = repeat(nextSentence);
      inclusive = to === lastChar(text);
      break;
    case "{":
      to = repeat(previousParagraph);
      break;
    case "}":
      to = repeat(nextParagraph);
      inclusive = to === lastChar(text);
      break;
    case "gg":
      to = 0;
      break;
    case "G":
      to = lastChar(text);
      inclusive = true;
      break;
  }
  if (to !== null) {
    clear();
    if (operator) {
      // Up to the start of a later paragraph means through the end of the one before it, or the whole of those in between.
      if (to > head && !inclusive && text[to - 1] === "\n") {
        const $to = doc.resolve(posOf(to));
        const { $head } = selection;
        if (full !== "w" && operator !== "c" && head === paragraphStart(text, head) && $to.depth === $head.depth && $to.before() > $head.before() && $to.node($to.depth - 1) === $head.node($head.depth - 1)) {
          takeParagraphs(operator, $to.index($to.depth - 1) - $head.index($head.depth - 1));
          return true;
        }
        to = Math.max(head, to - 1);
      }
      const [from, end] = to < head ? [to, head] : [head, inclusive ? Math.min(to + 1, paragraphEnd(text, to)) : to];
      take(operator, posOf(from), posOf(end));
    } else go(to);
    return true;
  }

  if (operator) {
    clear();
    if (full === operator) takeParagraphs(operator, times);
    return true;
  }

  // Words chosen with v, or with the mouse, or by a search.
  const chosen = selecting ? [indexOf(anchor), head].sort((a, b) => a - b) : null;
  const range = chosen ? [posOf(chosen[0]), posOf(Math.min(chosen[1] + 1, paragraphEnd(text, chosen[1])))] : selection.empty ? null : [selection.from, selection.to];
  clear();
  switch (full) {
    case "d":
    case "c":
    case "y":
      if (range) take(full, range[0], range[1]);
      else typed = { count: "", operator: full, operatorCount: counted ? String(times) : "", prefix: "" };
      return true;
    case "x":
      if (range) take("d", range[0], range[1]);
      else take("d", posOf(head), posOf(Math.min(paragraphEnd(text, head), head + times)));
      return true;
    case "D":
      take("d", posOf(head), posOf(paragraphEnd(text, head)));
      return true;
    case "C":
      take("c", posOf(head), posOf(paragraphEnd(text, head)));
      return true;
    case "r":
      typed.prefix = "r";
      return true;
    case "p":
    case "P": {
      if (!taken) return true;
      const tr = closeHistory(view.state.tr);
      const { $head } = selection;
      if (taken.whole) {
        const spot = full === "p" ? $head.after($head.depth) : $head.before($head.depth);
        for (let step = 0; step < times; step += 1) tr.insert(spot, taken.slice.content);
        tr.setSelection(TextSelection.near(tr.doc.resolve(spot + 1)));
      } else {
        const spot = full === "p" && $head.parentOffset < $head.parent.content.size ? selection.head + 1 : selection.head;
        for (let step = 0; step < times; step += 1) tr.replace(spot, spot, taken.slice);
        tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(spot, tr.mapping.map(spot) - 1)), -1));
      }
      if (selecting) setVimMode("moving");
      view.dispatch(tr.scrollIntoView());
      if (!taken.whole) settle();
      return true;
    }
    case "v":
      if (selecting) {
        setVimMode("moving");
        select(posOf(head), posOf(head));
      } else {
        setVimMode("selecting");
        anchor = posOf(head);
        select(anchor, anchor);
      }
      redraw(view);
      return true;
    case "i":
      write(posOf(head));
      return true;
    case "a":
      write(posOf(Math.min(paragraphEnd(text, head), head + 1)));
      return true;
    case "I":
      write(posOf(paragraphStart(text, head)));
      return true;
    case "A":
      write(posOf(paragraphEnd(text, head)));
      return true;
    case "o":
    case "O": {
      const { schema } = view.state;
      const tr = closeHistory(view.state.tr);
      const { $head } = selection;
      const spot = full === "o" ? $head.after($head.depth) : $head.before($head.depth);
      view.dispatch(tr.insert(spot, schema.nodes.paragraph.create()).setSelection(TextSelection.create(tr.doc, spot + 1)).scrollIntoView());
      write();
      return true;
    }
    case "u":
    case "^r":
      if (full === "u") host.undo();
      else host.redo();
      // Undo brings back what was selected at the time, which the next d would take.
      if (!editor.isDestroyed) {
        if (selecting) setVimMode("moving");
        const { from } = view.state.selection;
        select(from, from);
        settle();
      }
      return true;
    case "/":
      host.openFind();
      return true;
    case "n":
      host.findAgain(1);
      return true;
    case "N":
      host.findAgain(-1);
      return true;
    case "[[":
      host.chapter(-1);
      return true;
    case "]]":
      host.chapter(1);
      return true;
  }
  // Any other letter does nothing, so none slips into the page by accident.
  return true;
}
