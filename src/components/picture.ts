import { closeHistory, undo } from "@tiptap/pm/history";
import { Node, type Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin } from "@tiptap/pm/state";
import { dropPoint } from "@tiptap/pm/transform";
import type { EditorView } from "@tiptap/pm/view";
import { isPlace, pictureWidth, writePicture, type Picture } from "../model/pictures";
import { keepPicture, onPictureUrls, pictureUrl } from "../state/pictureUrls";

/** A picture being dragged, and the chapter it is leaving. */
let dragged: { view: EditorView; node: PmNode } | null = null;

/** The last picture moved between chapters, so that undoing it in one undoes it in both. */
let moved: { to: EditorView; from: EditorView; before: PmNode; after: PmNode } | null = null;

const filesIn = (data: DataTransfer | null) => [...(data?.files ?? [])].filter((file) => file.type.startsWith("image/"));

const attributes = (element: HTMLElement) => ({
  src: element.dataset.src ?? "",
  alt: element.dataset.alt || null,
  place: isPlace(element.dataset.place) ? element.dataset.place : "center",
  width: pictureWidth(Number(element.dataset.width)),
  ratio: Number(element.dataset.ratio) || 1.5,
  own: element.dataset.own === "true" || null,
});

/** A picture on the page. Words go around it, it is dragged to where it belongs, and its corner sizes it. */
export const picture = Node.create({
  name: "picture",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes: () => ({ src: { default: "" }, alt: { default: null }, place: { default: "right" }, width: { default: 40 }, ratio: { default: 1.5 }, own: { default: null } }),
  parseHTML: () => [{ tag: "figure[data-src]", getAttrs: (element) => attributes(element as HTMLElement) }],
  renderHTML: ({ node }) => {
    const { src, alt, place, width, ratio, own } = node.attrs;
    return ["figure", { class: `picture ${place}`, "data-src": src, "data-alt": alt ?? "", "data-place": place, "data-width": width, "data-ratio": ratio, "data-own": own ? "true" : "" }];
  },
  addNodeView() {
    return ({ node: first, view, getPos }) => {
      let node = first;
      const dom = document.createElement("figure");
      const image = document.createElement("img");
      const gone = document.createElement("span");
      const grip = document.createElement("span");
      gone.className = "picture-gone";
      grip.className = "picture-grip";
      dom.contentEditable = "false";
      image.draggable = false;
      const draw = () => {
        const { src, alt, place, width, ratio } = node.attrs as Picture;
        const url = pictureUrl(src);
        dom.className = `picture ${place}${dom.classList.contains("ProseMirror-selectednode") ? " ProseMirror-selectednode" : ""}`;
        dom.style.width = `${width}%`;
        image.style.aspectRatio = gone.style.aspectRatio = String(ratio);
        image.alt = alt ?? "";
        gone.textContent = alt || "Picture";
        if (url && image.getAttribute("src") !== url) image.src = url;
        dom.replaceChildren(url ? image : gone, grip);
      };
      grip.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const from = event.clientX;
        const { place, width } = node.attrs as Picture;
        const page = dom.parentElement!.getBoundingClientRect().width;
        // The corner is on the inner side, and a centered picture grows both ways.
        const way = place === "right" ? -1 : place === "center" ? 2 : 1;
        let next = width;
        grip.setPointerCapture(event.pointerId);
        const move = (now: PointerEvent) => {
          next = pictureWidth(width + ((now.clientX - from) * way * 100) / page);
          dom.style.width = `${next}%`;
        };
        const done = () => {
          grip.removeEventListener("pointermove", move);
          grip.removeEventListener("lostpointercapture", done);
          const pos = getPos();
          if (pos !== undefined && next !== width) setPicture(view, pos, { width: next });
        };
        grip.addEventListener("pointermove", move);
        grip.addEventListener("lostpointercapture", done);
      });
      draw();
      const stop = onPictureUrls(draw);
      return {
        dom,
        update: (next) => {
          if (next.type !== node.type) return false;
          node = next;
          draw();
          return true;
        },
        selectNode: () => dom.classList.add("ProseMirror-selectednode"),
        deselectNode: () => dom.classList.remove("ProseMirror-selectednode"),
        stopEvent: (event) => event.target === grip,
        ignoreMutation: () => true,
        destroy: stop,
      };
    };
  },
  addProseMirrorPlugins: () => [
    new Plugin({
      appendTransaction: (transactions, _old, state) => {
        const last = moved;
        if (last && transactions.some((tr) => tr.getMeta("history$")) && last.to.state.schema === state.schema && last.before.eq(state.doc)) {
          moved = null;
          queueMicrotask(() => {
            if (!last.from.isDestroyed && last.from.state.doc.eq(last.after)) undo(last.from.state, last.from.dispatch);
          });
        }
        return null;
      },
      props: {
        handleDOMEvents: {
          dragstart: (view, event) => {
            const figure = (event.target as HTMLElement).closest?.("figure.picture");
            const pos = figure ? view.posAtDOM(figure, 0) : -1;
            const node = pos < 0 ? null : [pos, pos - 1].map((at) => (at < 0 ? null : view.state.doc.nodeAt(at))).find((item) => item?.type.name === "picture");
            dragged = node ? { view, node } : null;
            return false;
          },
          dragend: () => {
            dragged = null;
            return false;
          },
        },
        handleDrop: (view, event, slice, within) => {
          const files = filesIn(event.dataTransfer);
          const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
          if (files.length && at !== undefined) {
            event.preventDefault();
            void addPictures(view, files, at);
            return true;
          }
          const from = dragged;
          dragged = null;
          if (!from || within || from.view === view || at === undefined) return false;
          // From another chapter: it has to leave that one too.
          event.preventDefault();
          const pos = dropPoint(view.state.doc, at, slice) ?? view.state.doc.content.size;
          const before = view.state.doc;
          const tr = closeHistory(view.state.tr).insert(pos, view.state.schema.nodeFromJSON(from.node.toJSON()));
          view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
          view.focus();
          let old = -1;
          from.view.state.doc.forEach((node, offset) => {
            if (node === from.node) old = offset;
          });
          if (old >= 0) {
            from.view.dispatch(closeHistory(from.view.state.tr).delete(old, old + from.node.nodeSize));
            moved = { to: view, from: from.view, before, after: from.view.state.doc };
          }
          return true;
        },
        handlePaste: (view, event) => {
          const files = filesIn(event.clipboardData);
          // Words copied from a word processor can bring a picture of themselves.
          if (!files.length || event.clipboardData?.getData("text/plain")) return false;
          void addPictures(view, files);
          return true;
        },
      },
    }),
  ],
});

/** Changes a picture and leaves it selected. */
export function setPicture(view: EditorView, pos: number, change: { [key in keyof Picture]?: Picture[key] | null }): void {
  const node = view.state.doc.nodeAt(pos);
  if (node?.type.name !== "picture") return;
  const tr = view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...change });
  view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
}

/** Keeps the files with the book and puts them in the chapter, above the paragraph at `at` so that its words go around them. How many couldn't be read. */
export async function addPictures(view: EditorView, files: File[], at = view.state.selection.from): Promise<number> {
  let failed = 0;
  let placeAt = at;
  for (const file of files) {
    const kept = await keepPicture(file).catch(() => null);
    if (!kept || view.isDestroyed) {
      failed += 1;
      continue;
    }
    const { state } = view;
    const $at = state.doc.resolve(Math.min(placeAt, state.doc.content.size));
    const pos = $at.depth ? $at.before(1) : $at.pos;
    const made: Picture = { ...kept, place: "right", width: 40 };
    const { picture: type, paragraph } = state.schema.nodes;
    const node = type ? type.create(made) : paragraph.create(null, state.schema.text(writePicture(made)));
    const tr = state.tr.insert(pos, node);
    view.dispatch((type ? tr.setSelection(NodeSelection.create(tr.doc, pos)) : tr).scrollIntoView());
    placeAt = pos + node.nodeSize;
  }
  view.focus();
  return failed;
}

/** The picture that is selected, and where it is. */
export function pictureAt(editor: Editor): { pos: number; node: PmNode } | null {
  const { selection } = editor.state;
  return selection instanceof NodeSelection && selection.node.type.name === "picture" ? { pos: selection.from, node: selection.node } : null;
}
