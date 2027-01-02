import { t } from "../../i18n";
import { closeHistory, redo, redoDepth, undo, undoDepth } from "@tiptap/pm/history";
import { keymap } from "@tiptap/pm/keymap";
import { baseKeymap, chainCommands, toggleMark } from "@tiptap/pm/commands";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { Slice } from "@tiptap/pm/model";
import { AFTER, ELEMENTS, ENTER_EMPTY, SCENE_START, TAB_AFTER, TAB_EMPTY, buildFountain, headingParts, knownWords, parseFountain, recentSpeakers, scenesOf, suggestions, type Element, type ScriptLine } from "../../model/screenplay";
import { addAfter, drawOver, lineNode, linesFragment, linesOf, loadLinesTr, moveSceneTr, openScript, overOf, posOf, removeLinesTr, savedPlaces, scriptSchema, setType } from "./scriptDoc";

import type { ShownMark } from "../revisionMarks";

export type SuggestMenu = { options: string[]; index: number; /** The arrow keys have been used, so Enter means this one. */ chosen: boolean; left: number; top: number };

/**
 * One open script. It outlives the page it is typed on, so the cards in the
 * outline change the same document and Ctrl+Z takes back either.
 */
export class ScriptSession {
  state: EditorState;
  menu: SuggestMenu | null = null;
  private view: EditorView | null = null;
  private listeners = new Set<() => void>();
  private version = 0;
  /** The document whose words are saved. */
  private kept;
  private timer = 0;
  private closed = false;

  constructor(private text: string, private save: (text: string) => void) {
    this.state = openScript(parseFountain(text).lines);
    this.kept = this.state.doc;
  }

  /** Opened again, as React does with everything while the app is being worked on. */
  open() {
    this.closed = false;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  snapshot = () => this.version;
  private tell() {
    this.version += 1;
    for (const listener of [...this.listeners]) listener();
  }

  /** Puts what was typed in the script's file. */
  flush = () => {
    window.clearTimeout(this.timer);
    if (this.kept === this.state.doc) return;
    this.kept = this.state.doc;
    this.text = buildFountain(this.lines).trim();
    this.save(this.text);
  };

  /** The script was changed from outside the page: a snapshot restored, a change put back, or one of those undone. */
  load = (text: string) => {
    if (text === this.text) return;
    const tr = loadLinesTr(this.state, parseFountain(text).lines);
    if (tr) this.dispatch(tr);
    window.clearTimeout(this.timer);
    this.text = text;
    this.kept = this.state.doc;
  };

  get lines(): ScriptLine[] {
    return linesOf(this.state.doc);
  }
  get element(): Element {
    return this.state.selection.$from.node(1)?.attrs.type ?? "action";
  }
  /** The line the cursor is in. */
  get at(): number {
    return this.state.selection.$from.index(0);
  }
  get canUndo() {
    return undoDepth(this.state) > 0;
  }
  get canRedo() {
    return redoDepth(this.state) > 0;
  }

  /** Closed for good: an Undo still on the screen has nothing left to change. */
  close() {
    this.flush();
    this.closed = true;
  }

  dispatch = (tr: Transaction) => {
    if (this.closed) return;
    this.state = this.state.apply(tr);
    this.view?.updateState(this.state);
    if (tr.docChanged) {
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(this.flush, 500);
    }
    if (tr.docChanged || tr.selectionSet) this.suggest(tr.docChanged && tr.getMeta("addToHistory") !== false && !tr.getMeta("history$"));
    this.tell();
  };

  mount(place: HTMLElement): () => void {
    const view = new EditorView({ mount: place }, {
      state: this.state,
      dispatchTransaction: this.dispatch,
      attributes: { role: "textbox", "aria-multiline": "true", "aria-label": t("Script"), spellcheck: "true" },
      plugins: [keymap(this.keys()), keymap(baseKeymap)],
      handleTextInput: (_view, _from, _to, text) => this.typed(text),
      handlePaste: (_view, event) => this.paste(event),
      clipboardTextSerializer: (slice) => {
        const lines: ScriptLine[] = [];
        slice.content.forEach((node) => void (node.type.name === "line" && lines.push(...linesOf(scriptSchema.nodes.doc.create(null, node)))));
        return lines.length > 1 ? buildFountain(lines, { forOthers: true }).trimEnd() : slice.content.textBetween(0, slice.content.size, "\n", "\n");
      },
      handleDOMEvents: {
        blur: () => {
          if (this.menu) {
            this.menu = null;
            this.tell();
          }
          return false;
        },
      },
      handleScrollToSelection: () => {
        this.reveal();
        return true;
      },
    });
    this.view = view;
    return () => {
      this.menu = null;
      this.view = null;
      view.destroy();
    };
  }

  focus() {
    this.view?.focus();
  }

  /** Keeps the cursor clear of the edges of the window, past the gaps between pages. */
  private reveal() {
    const view = this.view;
    const scroller = view?.dom.closest(".script-scroll");
    if (!view || !scroller) return;
    const { top, bottom } = view.coordsAtPos(this.state.selection.head);
    const box = scroller.getBoundingClientRect();
    if (top < box.top + 80) scroller.scrollTop -= box.top + 120 - top;
    else if (bottom > box.bottom - 90) scroller.scrollTop += bottom - box.bottom + 140;
  }

  /** Colors what the revision passes changed. */
  showMarks(marks: ShownMark[], current: string | null) {
    const { marks: before, current: at } = overOf(this.state);
    if (marks === before && current === at) return;
    this.dispatch(drawOver(this.state, { marks, current }));
    const mark = marks.find((item) => item.id === current);
    if (mark && current !== at) this.bringUp(savedPlaces(this.state.doc)[mark.block] ?? this.state.doc.childCount - 1, mark.at);
  }

  /** Lights the words being read aloud, and keeps up with them unless the writer has scrolled away. */
  showReading(reading: { line: number; from: number; to: number } | null, follow = false) {
    const before = overOf(this.state).reading;
    if (!reading && !before) return;
    const near = follow || !before || this.inView(savedPlaces(this.state.doc)[before.line]);
    this.dispatch(drawOver(this.state, { reading }));
    const line = reading && savedPlaces(this.state.doc)[reading.line];
    if (typeof line === "number" && near && (follow || !this.inView(line, 60))) this.bringUp(line, reading!.from);
  }

  /** Where the cursor is, counted as the saved script counts its lines. */
  savedSpot(): { block: number; at: number } {
    const { at } = this;
    const saved = savedPlaces(this.state.doc);
    const block = saved.findIndex((line) => line >= at);
    return { block: block < 0 ? saved.length : block, at: saved[block] === at ? this.state.selection.$from.parentOffset : 0 };
  }
  /** Puts the cursor on some words, given as the saved script counts them. */
  select(block: number, at: number, length: number) {
    const line = savedPlaces(this.state.doc)[block];
    if (line === undefined) return;
    const start = posOf(this.state.doc, line) + 1;
    this.dispatch(this.state.tr.setSelection(TextSelection.create(this.state.doc, start + at, start + at + length)));
    this.bringUp(line, at);
    this.view?.focus();
  }

  private inView(line: number | undefined, margin = 0): boolean {
    const box = this.view?.dom.closest(".script-scroll")?.getBoundingClientRect();
    if (!box || line === undefined || line >= this.state.doc.childCount) return true;
    const { top, bottom } = this.view!.coordsAtPos(posOf(this.state.doc, line) + 1);
    return bottom > box.top + margin && top < box.bottom - margin * 2;
  }
  private bringUp(line: number, at = 0) {
    const scroller = this.view?.dom.closest(".script-scroll");
    if (!scroller) return;
    const box = scroller.getBoundingClientRect();
    const size = this.state.doc.child(line).content.size;
    scroller.scrollTop += this.view!.coordsAtPos(posOf(this.state.doc, line) + 1 + Math.min(at, size)).top - box.top - box.height * 0.3;
  }

  goTo(line: number) {
    const pos = posOf(this.state.doc, line);
    const node = this.state.doc.child(Math.min(line, this.state.doc.childCount - 1));
    this.dispatch(this.state.tr.setSelection(TextSelection.create(this.state.doc, pos + 1 + node.content.size)));
    const view = this.view;
    const scroller = view?.dom.closest(".script-scroll");
    if (view && scroller) scroller.scrollTop += view.coordsAtPos(pos + 1).top - scroller.getBoundingClientRect().top - 90;
    view?.focus();
  }

  setElement(type: Element) {
    this.dispatch(setType(this.state, type));
    this.focus();
  }
  undo = () => undo(this.state, this.dispatch);
  redo = () => redo(this.state, this.dispatch);

  moveScene(from: number, before: number): boolean {
    const tr = moveSceneTr(this.state, from, before);
    if (tr) this.dispatch(tr);
    return !!tr;
  }
  removeScene(index: number) {
    const scene = scenesOf(this.lines)[index];
    if (scene) this.dispatch(removeLinesTr(this.state, scene.at, scene.end));
  }
  addScene() {
    const { doc } = this.state;
    const blank = doc.childCount === 1 && !doc.firstChild!.content.size;
    const tr = closeHistory(this.state.tr);
    const added = linesFragment([{ type: "scene", text: t("INT. NEW SCENE - DAY") }]);
    this.dispatch(blank ? tr.replaceWith(0, doc.content.size, added) : tr.insert(doc.content.size, added));
  }
  setNote(index: number, note: string) {
    const scene = scenesOf(this.lines)[index];
    if (!scene || scene.note === note) return;
    this.dispatch(closeHistory(this.state.tr).setNodeAttribute(posOf(this.state.doc, scene.at), "note", note));
  }
  setHeading(index: number, heading: string) {
    const scene = scenesOf(this.lines)[index];
    if (!scene || !heading.trim() || scene.heading === heading.trim().toUpperCase()) return;
    const pos = posOf(this.state.doc, scene.at);
    const node = this.state.doc.child(scene.at);
    this.dispatch(closeHistory(this.state.tr).replaceWith(pos + 1, pos + 1 + node.content.size, scriptSchema.text(heading.trim().toUpperCase())));
  }

  /* ---------- Finishing what is typed ---------- */

  private suggest(changed: boolean) {
    const { selection } = this.state;
    const { $from } = selection;
    this.menu = null;
    const view = this.view;
    const node = $from.node(1);
    if (!view || !selection.empty || !node || $from.parentOffset !== node.content.size) return;
    // Going back to a finished line shouldn't offer to change it.
    if (!changed && node.content.size) return;
    const lines = this.lines;
    const at = $from.index(0);
    const options = suggestions(node.attrs.type, node.textContent, knownWords(lines, at), recentSpeakers(lines, at));
    if (!options.length) return;
    const start = view.coordsAtPos($from.start());
    const { bottom } = view.coordsAtPos($from.pos);
    this.menu = { options, index: 0, chosen: false, left: start.left, top: bottom + 4 };
  }

  pick(option: string) {
    const { $from } = this.state.selection;
    this.dispatch(this.state.tr.insertText(option, $from.start(), $from.end()));
    this.focus();
  }

  private step(by: number): boolean {
    if (!this.menu) return false;
    const { options, index, chosen } = this.menu;
    this.menu = { ...this.menu, chosen: true, index: !chosen && by > 0 ? 0 : (index + by + options.length) % options.length };
    this.tell();
    return true;
  }

  /* ---------- Keys ---------- */

  private typed(text: string): boolean {
    const { selection } = this.state;
    const { $from } = selection;
    const node = $from.node(1);
    if (!selection.empty || !node || $from.parentOffset !== node.content.size) return false;
    const type = node.attrs.type as Element;
    const whole = node.textContent + text;
    if (type === "action" && /[. ]$/.test(text) && SCENE_START.test(whole) && /^\S+$/.test(whole.trim()) && !/^est/i.test(whole)) {
      this.dispatch(setType(this.state, "scene").insertText(text));
      return true;
    }
    if (text === "(" && type === "dialogue" && !node.content.size) {
      this.dispatch(setType(this.state, "parenthetical"));
      return true;
    }
    // The page draws the brackets, so typing the last one means it is finished.
    if (text === ")" && type === "parenthetical" && !node.textContent.includes("(")) {
      this.next("dialogue");
      return true;
    }
    return false;
  }

  /** On to the next line: the one that is there and waiting, or a new one. */
  private next(type: Element) {
    this.dispatch(addAfter(this.state, { type, text: "" }));
  }

  private enter = (): boolean => {
    if (this.menu?.chosen) {
      this.pick(this.menu.options[this.menu.index]);
      return true;
    }
    const { selection } = this.state;
    const { $from } = selection;
    const node = $from.node(1);
    const type = node.attrs.type as Element;
    if (!node.content.size) {
      const other = ENTER_EMPTY[type];
      if (other) this.dispatch(setType(this.state, other));
      else this.next(AFTER[type]);
      return true;
    }
    if (selection.empty && $from.parentOffset === 0) {
      this.dispatch(this.state.tr.insert($from.before(1), lineNode({ type: type === "scene" ? "action" : type, text: "" })).scrollIntoView());
      return true;
    }
    const tr = this.state.tr;
    if (!selection.empty) tr.deleteSelection();
    const { $from: at } = tr.selection;
    if (at.parentOffset < at.parent.content.size) {
      tr.split(at.pos, 1, [{ type: scriptSchema.nodes.line, attrs: { type: AFTER[type] } }]);
      this.dispatch(tr.scrollIntoView());
      return true;
    }
    // "CUT TO:" typed as action is a transition, and a new scene follows.
    if (type === "action" && /^[^a-z]+(?:\bTO:|^FADE OUT\.|^FADE TO BLACK\.)$/.test(node.textContent)) {
      tr.setNodeMarkup(at.before(1), undefined, { ...node.attrs, type: "transition" });
      this.dispatch(addAfter(this.state, { type: "scene", text: "" }, tr));
      return true;
    }
    this.dispatch(addAfter(this.state, { type: AFTER[type], text: "" }, tr));
    return true;
  };

  private tab = (): boolean => {
    const { selection } = this.state;
    const { $from } = selection;
    const node = $from.node(1);
    const type = node.attrs.type as Element;
    // An empty name line offers everyone at once; Tab there moves on instead, unless one was picked out.
    if (this.menu && (node.content.size || this.menu.chosen)) this.pick(this.menu.options[this.menu.index]);
    else if (!node.content.size) this.dispatch(setType(this.state, TAB_EMPTY[type]));
    else if (selection.empty && $from.parentOffset === node.content.size) {
      const { inside, place, time } = headingParts(node.textContent);
      if (type === "scene" && inside && place && !time) this.dispatch(this.state.tr.insertText(`${node.textContent.trimEnd().replace(/\s*[-–—]$/, "")} - `, $from.start(), $from.end()));
      else this.next(TAB_AFTER[type]);
    }
    return true;
  };

  private back = (): boolean => {
    const at = ELEMENTS.findIndex(({ id }) => id === this.element);
    this.dispatch(setType(this.state, ELEMENTS[(at + ELEMENTS.length - 1) % ELEMENTS.length].id));
    return true;
  };

  private lineBreak = (): boolean => {
    if (this.element !== "action" && this.element !== "dialogue") return this.enter();
    this.dispatch(this.state.tr.replaceSelectionWith(scriptSchema.nodes.hard_break.create()).scrollIntoView());
    return true;
  };

  private keys() {
    const { bold, italic, underline } = scriptSchema.marks;
    return {
      Enter: this.enter,
      "Shift-Enter": this.lineBreak,
      Tab: this.tab,
      "Shift-Tab": this.back,
      ArrowDown: () => this.step(1),
      ArrowUp: () => this.step(-1),
      Escape: () => {
        if (!this.menu) return false;
        this.menu = null;
        this.tell();
        return true;
      },
      "Mod-b": toggleMark(bold),
      "Mod-i": toggleMark(italic),
      "Mod-u": toggleMark(underline),
      "Mod-z": chainCommands(undo, () => true),
      "Mod-y": chainCommands(redo, () => true),
      "Mod-Shift-z": chainCommands(redo, () => true),
    };
  }

  private paste(event: ClipboardEvent): boolean {
    const data = event.clipboardData;
    // Copied from a script here: the lines come with what they are.
    if (!data || data.getData("text/html").includes("data-line=")) return false;
    const text = data.getData("text/plain").replace(/\r\n?/g, "\n");
    if (!text) return true;
    const { $from } = this.state.selection;
    if (!text.trim().includes("\n") && ($from.node(1).content.size || !SCENE_START.test(text.trim()))) {
      this.dispatch(this.state.tr.insertText(text.trim() ? text.replace(/\n/g, "") : text).scrollIntoView());
      return true;
    }
    const { lines } = parseFountain(text);
    if (!lines.length) return true;
    const tr = closeHistory(this.state.tr);
    if (!$from.node(1).content.size && this.state.selection.empty) {
      const at = $from.before(1);
      const content = linesFragment(lines);
      tr.replaceWith(at, $from.after(1), content).setSelection(TextSelection.create(tr.doc, at + content.size - 1));
    } else tr.replaceSelection(new Slice(linesFragment(lines), 0, 0));
    this.dispatch(tr.scrollIntoView());
    return true;
  }
}
