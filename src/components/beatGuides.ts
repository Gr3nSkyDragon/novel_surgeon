import { t } from "../i18n";
import { Extension, type Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { isSceneMarker } from "../model/markdown";
import type { Beat } from "../model/types";
import { isSource } from "./editorText";

/**
 * The outline's beats, shown in the chapter as guides (see model/beats).
 * Each beat is a scene: a shown beat whose scene has no words yet appears
 * there in faded italics. It is drawn over the page, never part of the text,
 * so it is not saved, counted, read aloud or exported. Typing in its place
 * writes the scene, and the beat then stops showing.
 */

type Guide = Pick<Beat, "id" | "text" | "show">;
type Scene = { from: number; written: boolean; emptyAt: number };

const guideKey = new PluginKey<Guide[]>("beatGuides");

export const beatGuides = Extension.create({
  name: "beatGuides",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: guideKey,
        state: {
          init: (): Guide[] => [],
          apply: (transaction, old) => (transaction.getMeta(guideKey) as Guide[] | undefined) ?? old,
        },
        props: {
          decorations: (state) => guideDecorations(state),
        },
      }),
    ];
  },
});

/** Tell a chapter's editor which beats it has. Changes nothing in the text or its undo history. */
export function setBeatGuides(editor: Editor, beats: Guide[]): void {
  if (editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta(guideKey, beats).setMeta("addToHistory", false).setMeta("preventUpdate", true));
}

function isBreak(node: PmNode, source: boolean): boolean {
  return node.type.name === "horizontalRule" || (source && node.type.name === "paragraph" && isSceneMarker(node.textContent));
}

/** The chapter's scenes as the page has them: where each starts, whether it has words, and its first empty line. */
function scenesOf(doc: PmNode): Scene[] {
  const source = isSource(doc.type.schema);
  const scenes: Scene[] = [{ from: 0, written: false, emptyAt: -1 }];
  doc.forEach((node, offset) => {
    if (isBreak(node, source)) {
      scenes.push({ from: offset + node.nodeSize, written: false, emptyAt: -1 });
      return;
    }
    const scene = scenes[scenes.length - 1];
    if (node.textContent.trim()) scene.written = true;
    else if (node.isTextblock && scene.emptyAt < 0) scene.emptyAt = offset;
  });
  return scenes;
}

function guideDecorations(state: EditorState): DecorationSet {
  const beats = guideKey.getState(state) ?? [];
  if (!beats.some((beat) => beat.show && beat.text.trim())) return DecorationSet.empty;
  const scenes = scenesOf(state.doc);
  const decorations: Decoration[] = [];
  const end = state.doc.content.size;
  beats.forEach((beat, index) => {
    const text = beat.text.trim();
    if (!beat.show || !text) return;
    const scene = scenes[index];
    if (scene?.written) return;
    if (scene && scene.emptyAt >= 0) {
      // An empty line waiting in the scene: the beat shows in it until the first word.
      const node = state.doc.nodeAt(scene.emptyAt)!;
      decorations.push(Decoration.node(scene.emptyAt, scene.emptyAt + node.nodeSize, { class: "beat-guide-empty", "data-beat": text }));
      return;
    }
    // A scene with no line yet (it starts with a scene break, or does not exist yet): a guide to click.
    const at = scene ? scene.from : end;
    decorations.push(
      Decoration.widget(at, (view) => guideElement(view, index, text, !scene), {
        side: 1 + index,
        key: `beat:${beat.id}:${scene ? "in" : "after"}:${text}`,
        ignoreSelection: true,
      }),
    );
  });
  return DecorationSet.create(state.doc, decorations);
}

function guideElement(view: EditorView, index: number, text: string, withBreak: boolean): HTMLElement {
  const box = document.createElement("div");
  box.className = "beat-guide";
  box.contentEditable = "false";
  box.title = t("Click to write this scene");
  if (withBreak) {
    const rule = document.createElement("div");
    rule.className = "beat-guide-break";
    rule.textContent = "* * *";
    box.append(rule);
  }
  const words = document.createElement("p");
  words.className = "beat-guide-text";
  words.textContent = text;
  box.append(words);
  box.addEventListener("mousedown", (event) => {
    event.preventDefault();
    writeScene(view, index);
  });
  return box;
}

/** Make room to write a beat's scene: scene breaks up to it and an empty line in it, with the cursor there. */
function writeScene(view: EditorView, index: number): void {
  const { state } = view;
  const { schema } = state;
  const source = isSource(schema);
  const scenes = scenesOf(state.doc);
  const line = () => schema.nodes.paragraph.create();
  const rule = () => (source ? schema.nodes.paragraph.create(null, schema.text("---")) : schema.nodes.horizontalRule.create());
  let tr = state.tr;
  let cursor: number;
  const scene = scenes[index];
  if (scene) {
    if (scene.emptyAt >= 0) cursor = scene.emptyAt + 1;
    else {
      tr = tr.insert(scene.from, line());
      cursor = scene.from + 1;
    }
  } else {
    const nodes = [];
    for (let missing = scenes.length; missing <= index; missing += 1) nodes.push(rule(), line());
    const end = state.doc.content.size;
    tr = tr.insert(end, nodes);
    cursor = tr.doc.content.size - 1;
  }
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, cursor)).scrollIntoView());
  view.focus();
}
