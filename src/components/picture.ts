import { t } from "../i18n";
import { closeHistory, undo } from "@tiptap/pm/history";
import { Node, type Editor, type NodeViewRendererProps } from "@tiptap/core";
import { Fragment, Slice, type DOMOutputSpec, type Node as PmNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView, type NodeView } from "@tiptap/pm/view";
import { NOTE_MARK } from "../model/markdown";
import { isPlace, pictureClass, pictureWidth, writePicture, type Picture } from "../model/pictures";
import { keepPicture, onPictureUrls, pictureUrl } from "../state/pictureUrls";

/** A picture being dragged, and the chapter it is leaving. */
let dragged: { view: EditorView; node: PmNode; pos: number } | null = null;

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
  apart: element.dataset.apart === "true" || null,
  scenes: element.dataset.scenes === "true" || null,
});

/** What a picture is, on a line of its own or inside a paragraph. */
const either = {
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes: () => ({ src: { default: "" }, alt: { default: null }, place: { default: "right" }, width: { default: 40 }, ratio: { default: 1.5 }, own: { default: null }, apart: { default: null }, scenes: { default: null } }),
};
const parsed = (tag: string) => () => [{ tag: `${tag}[data-src]`, getAttrs: (element: HTMLElement) => attributes(element) }];
const rendered = (tag: string) => ({ node }: { node: PmNode }): DOMOutputSpec => {
    const { src, alt, place, width, ratio, own, apart, scenes } = node.attrs;
    return [tag, { class: pictureClass({ place, apart }), "data-src": src, "data-alt": alt ?? "", "data-place": place, "data-width": width, "data-ratio": ratio, "data-own": own ? "true" : "", "data-apart": apart ? "true" : "", "data-scenes": scenes ? "true" : "" }];
};

/** A picture on the page. Words go around it, it is dragged to where it belongs, and its corner sizes it. */
const drawnAs = (tag: string) => ({ node: first, view, getPos }: Pick<NodeViewRendererProps, "node" | "view" | "getPos">): NodeView => {
      let node = first;
      const dom = document.createElement(tag);
      const image = document.createElement("img");
      const gone = document.createElement("span");
      const grip = document.createElement("span");
      gone.className = "picture-gone";
      grip.className = "picture-grip";
      dom.contentEditable = "false";
      image.draggable = false;
      const draw = () => {
        const { src, alt, place, width, ratio, apart } = node.attrs as Picture;
        const url = pictureUrl(src);
        dom.className = `${pictureClass({ place, apart })}${dom.classList.contains("ProseMirror-selectednode") ? " ProseMirror-selectednode" : ""}`;
        dom.style.width = `${width}%`;
        image.style.aspectRatio = gone.style.aspectRatio = String(ratio);
        image.alt = alt ?? "";
        gone.textContent = alt || t("Picture");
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

/** One inside a paragraph, whose words go on around it from the line it stands on. It takes up one place in the text, as a footnote does. */
export const inset = Node.create({
  name: "inset",
  group: "inline",
  inline: true,
  ...either,
  parseHTML: parsed("span"),
  renderHTML: rendered("span"),
  addNodeView: () => drawnAs("span"),
  extendNodeSchema: (extension) => (extension.name === "inset" ? { leafText: () => NOTE_MARK } : {}),
});

const isPicture = (node: PmNode | null | undefined): node is PmNode => node?.type.name === "picture" || node?.type.name === "inset";

type Landing = { /** A place in a paragraph, or between two blocks. */ pos: number; inset: boolean };

/** Where a picture let go of here goes: at the start of the line under the pointer, or above a paragraph when that is its first line. */
function landingAt(view: EditorView, x: number, y: number): Landing | null {
  const over = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>(".picture");
  const beside = over?.getBoundingClientRect();
  // On top of a picture, the words meant are the ones next to it.
  const at = view.posAtCoords({ left: !beside ? x : over!.matches(".right") ? beside.left - 20 : beside.right + 20, top: y })?.pos;
  if (at === undefined) return null;
  const { doc } = view.state;
  const $at = doc.resolve(at);
  if (!$at.depth) return { pos: at, inset: false };
  if ($at.depth > 1 || !$at.parent.isTextblock || !view.state.schema.nodes.inset) return { pos: $at.before(1), inset: false };
  const [start, end] = [$at.start(), $at.end()];
  let pos = at;
  while (pos > start && view.coordsAtPos(pos - 1, 1).bottom > y) pos -= 1;
  if (!doc.textBetween(start, pos, "", "").trim()) return { pos: $at.before(1), inset: false };
  return pos >= end ? { pos: $at.after(1), inset: false } : { pos, inset: true };
}

/** The side a dragged picture was let go on. */
function sideAt(view: EditorView, x: number, { width, place }: Picture): Picture["place"] {
  const page = view.dom.getBoundingClientRect();
  const across = (page.width * width) / 100;
  const free = page.width - across;
  if (free < 40) return place;
  const share = (x - across / 2 - page.left) / free;
  return share < 1 / 3 ? "left" : share > 2 / 3 ? "right" : "center";
}

const pictureNode = (view: EditorView, attrs: PmNode["attrs"], inside: boolean) => view.state.schema.nodes[inside ? "inset" : "picture"].create(attrs);

/** The plugin that lets pictures be dragged, dropped and pasted. */
export const picture = Node.create({
  name: "picture",
  group: "block",
  ...either,
  parseHTML: parsed("figure"),
  renderHTML: rendered("figure"),
  addNodeView: () => drawnAs("figure"),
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
        // The scene breaks that a picture lets stand next to it.
        decorations: ({ doc }) => {
          const beside: Decoration[] = [];
          let open = false;
          doc.descendants((node, pos) => {
            if (isPicture(node)) open = !!node.attrs.scenes;
            if (open && node.type.name === "horizontalRule") beside.push(Decoration.node(pos, pos + node.nodeSize, { class: "beside" }));
          });
          return beside.length ? DecorationSet.create(doc, beside) : DecorationSet.empty;
        },
        handleDOMEvents: {
          dragstart: (view, event) => {
            const figure = (event.target as HTMLElement).closest?.<HTMLElement>(".picture");
            dragged = null;
            if (!figure) return false;
            view.state.doc.descendants((node, pos) => {
              if (isPicture(node) && view.nodeDOM(pos) === figure) dragged = { view, node, pos };
              return !dragged;
            });
            if (!dragged) return false;
            const { node } = dragged as { node: PmNode };
            // Held by its top edge, so it goes to the line the pointer is on.
            event.dataTransfer?.setDragImage(figure, figure.offsetWidth / 2, 6);
            // The line that shows where it will go can stand inside a paragraph.
            setTimeout(() => {
              if (view.dragging) view.dragging = { ...view.dragging, slice: new Slice(Fragment.from(pictureNode(view, node.attrs, true)), 0, 0) };
            });
            return false;
          },
          dragend: () => {
            dragged = null;
            return false;
          },
        },
        handleDrop: (view, event) => {
          const files = filesIn(event.dataTransfer);
          const held = dragged;
          dragged = null;
          if (!files.length && !held) return false;
          const landing = landingAt(view, event.clientX, event.clientY);
          if (!landing) return false;
          event.preventDefault();
          if (files.length) {
            void addPictures(view, files, landing);
            return true;
          }
          const { node, pos: old, view: home } = held!;
          const attrs = { ...node.attrs, place: sideAt(view, event.clientX, node.attrs as Picture) };
          const before = view.state.doc;
          const tr = closeHistory(view.state.tr);
          let { pos } = landing;
          if (home === view && landing.inset === node.isInline && (pos === old || pos === old + node.nodeSize)) tr.setNodeMarkup((pos = old), undefined, attrs);
          else {
            tr.insert(pos, pictureNode(view, attrs, landing.inset));
            if (home === view) {
              const gone = tr.mapping.map(old);
              tr.delete(gone, gone + node.nodeSize);
              if (gone < pos) pos -= node.nodeSize;
            }
          }
          view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
          view.focus();
          // From another chapter: it has to leave that one too.
          if (home !== view && home.state.doc.nodeAt(old)?.eq(node)) {
            home.dispatch(closeHistory(home.state.tr).delete(old, old + node.nodeSize));
            moved = { to: view, from: home, before, after: home.state.doc };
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
  if (!isPicture(node)) return;
  const tr = view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...change });
  view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
}

/** Keeps the files with the book and puts them in the chapter: where they were dropped, or above the paragraph the cursor is in, so that its words go around them. How many couldn't be read. */
export async function addPictures(view: EditorView, files: File[], landing?: Landing): Promise<number> {
  let failed = 0;
  let placeAt = landing?.pos ?? view.state.selection.from;
  for (const file of files) {
    const kept = await keepPicture(file).catch(() => null);
    if (!kept || view.isDestroyed) {
      failed += 1;
      continue;
    }
    const { state } = view;
    const $at = state.doc.resolve(Math.min(placeAt, state.doc.content.size));
    const inside = !!landing?.inset && $at.parent.isTextblock;
    const pos = inside || !$at.depth ? $at.pos : $at.before(1);
    const made: Picture = { ...kept, place: "right", width: 40 };
    const { picture: type, paragraph } = state.schema.nodes;
    const node = type ? pictureNode(view, made, inside) : paragraph.create(null, state.schema.text(writePicture(made)));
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
  return selection instanceof NodeSelection && isPicture(selection.node) ? { pos: selection.from, node: selection.node } : null;
}
