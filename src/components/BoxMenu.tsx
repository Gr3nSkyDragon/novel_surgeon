import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { FOUND_ART, artSample, type BoxArt } from "../model/boxArt";
import { TEXT_STYLES, boxName, isArt, readLook, writeLook, type BoxDesign, type Side, type TextLook } from "../model/markdown";
import { boxAt, messageSide, setBox, setSide, sideHome, verseSide } from "./box";
import { useStudio } from "../state/studio";
import { useMessageDesigns } from "../state/messageDesigns";
import { loadCollection, ownBoxList, useOwnArt } from "../state/ownArt";
import { heldBox } from "../model/boxArt";
import { addDesign, changeDesign } from "../state/designer";
import { PlusIcon } from "./Icons";
import { useDismiss } from "./useDismiss";
import { pickFile } from "./pickFile";
import { toggleVerse } from "./verse";

const samples = new Map<BoxArt, string>();
const sampleOf = (design: BoxArt) => samples.get(design) ?? samples.set(design, artSample(design)).get(design)!;

/** A button here must not take the cursor off the page. */
const stay = (event: { preventDefault: () => void }) => event.preventDefault();

function Sides({ label, on, sides, onPick }: { label: string; on: string | null; sides: [Side, string][]; onPick: (side: Side) => void }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {sides.map(([side, name]) => (
        <button key={side} type="button" className={on === side ? "on" : ""} aria-pressed={on === side} onClick={() => onPick(side)}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** Under the toolbar, a menu ends where the window does. */
const fit = (menu: HTMLDivElement | null) => {
  if (menu && !menu.closest(".page-menu")) menu.style.maxHeight = `${Math.max(220, window.innerHeight - menu.getBoundingClientRect().top - 8)}px`;
};

/** What the words can be put in: a conversation, drawn in one of several ways, or a box of another kind. */
export function BoxMenu({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { name, side } = useEditorState({ editor, selector: ({ editor: page }) => ({ name: boxAt(page), side: messageSide(page) }) });
  /** Chosen before there is a conversation to change. */
  const [next, setNext] = useState<{ round?: boolean; tail?: boolean }>({});
  const now = name?.startsWith("text") ? readLook(name.slice(5)) : null;
  const art = !!now && isArt(now.style);
  const shape = (!art && now) || { round: next.round ?? true, tail: next.tail ?? true };
  const change = (part: Partial<TextLook>) => (now && !art ? setBox(editor, { type: "text", look: writeLook({ ...now, ...part }) }) : setNext({ ...next, ...part }));
  useOwnArt();
  useEffect(() => void loadCollection(), []);
  const { project, notify } = useStudio();
  const mine = ownBoxList(project);
  const downloaded = useMessageDesigns();
  // Those the book uses are offered in it, whether or not the rest are here.
  const withAi = [...downloaded, ...(project?.own?.art ?? []).filter(({ id }) => !downloaded.some((design) => design.id === id))];
  const chosen = mine.find((box) => box.id === now?.style);
  const drawn = (id: string, label: string, face: CSSProperties) => (
    <button key={id} type="button" role="menuitemradio" aria-checked={now?.style === id} aria-label={label} title={label} className={now?.style === id ? "on" : ""} onClick={() => (now?.style === id && onClose(), setBox(editor, now?.style === id ? null : { type: "text", look: id }))}>
      <span className="box-art" aria-hidden="true" style={face} />
    </button>
  );
  const add = () => {
    onClose();
    pickFile("image/*,.svg", (file) => void addDesign(file, (id) => setBox(editor, { type: "text", look: id })).catch((reason) => notify(reason instanceof Error ? reason.message : `“${file.name}” could not be added.`)));
  };
  const item = (label: string, design: BoxDesign, on: boolean) => (
    <button key={label} type="button" role="menuitemradio" aria-checked={on} className={on ? "on" : ""} onClick={() => (on || design.type !== "text" ? onClose() : undefined, setBox(editor, on ? null : design))}>
      <span className={`box-sample ${boxName(design)}`} aria-hidden="true" />
      {label}
    </button>
  );
  return (
    <div ref={fit} className="popover-menu box-menu" role="menu" aria-label="Bubbles and boxes" onMouseDown={stay}>
      {side && <Sides label="Side" on={side} sides={[["left", "Message"], ["right", "Response"]]} onPick={(to) => setSide(editor, to)} />}
      {TEXT_STYLES.map(({ id, label, round }) => {
        const look = writeLook(now?.style === id ? now : { style: id, round: next.round ?? round, tail: next.tail ?? true });
        return item(label, { type: "text", look }, now?.style === id);
      })}
      {!art && (
        <>
          <label>
            <input type="checkbox" checked={shape.round} onChange={(event) => change({ round: event.target.checked })} />
            Rounded corners
          </label>
          <label>
            <input type="checkbox" checked={shape.tail} onChange={(event) => change({ tail: event.target.checked })} />
            {now?.style === "caret" ? "Carets" : "Tails"}
          </label>
        </>
      )}
      <hr />
      <h4>Your designs</h4>
      <div className="box-arts" role="group" aria-label="Your designs">
        {mine.map((box) => {
          const picture = `url("${heldBox(box.id)?.picture}")`;
          return drawn(box.id, box.name, box.tint ? { WebkitMaskImage: picture } : { background: `${picture} center / contain no-repeat` });
        })}
        <button type="button" className="add" role="menuitem" title="SVG, PNG, JPEG, WebP, or GIF" onClick={add}>
          <PlusIcon /> Add
        </button>
      </div>
      {chosen && (
        <button type="button" role="menuitem" onClick={() => (onClose(), changeDesign(chosen))}>
          Adjust “{chosen.name}”
        </button>
      )}
      {([["Made by people", FOUND_ART], ["Drawn with AI", withAi]] as const).map(([title, designs]) => designs.length > 0 && (
        <Fragment key={title}>
          <hr />
          <h4>{title}</h4>
          <div className="box-arts" role="group" aria-label={title}>
            {designs.map((design) => drawn(design.id, design.label, { WebkitMaskImage: sampleOf(design) }))}
          </div>
        </Fragment>
      ))}
      <hr />
      {item("System box", { type: "system" }, name === "system")}
      {item("Letter or note", { type: "letter" }, name === "letter")}
      {item("Letter with a border", { type: "letter", look: "bordered" }, name === "letter bordered")}
    </div>
  );
}

/** Where a line of poetry is set, and the way back to prose. */
export function VerseMenu({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const side = useEditorState({ editor, selector: ({ editor: page }) => verseSide(page) });
  return (
    <div className="popover-menu box-menu" role="menu" aria-label="Poetry" onMouseDown={stay}>
      <Sides label="Align" on={side} sides={[["left", "Left"], ["center", "Center"], ["right", "Right"]]} onPick={(to) => setSide(editor, to)} />
      <button type="button" role="menuitem" onClick={() => (onClose(), toggleVerse(editor))}>
        Back to prose
      </button>
    </div>
  );
}

/** The menu for a box or a poem, where it was right-clicked. */
export function PageMenu({ editor, at, onClose }: { editor: Editor; at: { x: number; y: number }; onClose: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: at.x, top: at.y });
  useDismiss(true, onClose, wrap);
  useLayoutEffect(() => {
    const size = wrap.current!.firstElementChild!.getBoundingClientRect();
    setPlace({ left: Math.max(8, Math.min(at.x, window.innerWidth - size.width - 8)), top: Math.max(8, Math.min(at.y, window.innerHeight - size.height - 8)) });
  }, [at]);
  return (
    <div ref={wrap} className="page-menu" style={place}>
      {sideHome(editor) === "verse" ? <VerseMenu editor={editor} onClose={onClose} /> : <BoxMenu editor={editor} onClose={onClose} />}
    </div>
  );
}

/** Puts the cursor where a box or a poem was right-clicked, unless that is in what is selected. False anywhere else. */
export function menuAt(editor: Editor, event: { target: EventTarget; clientX: number; clientY: number }): boolean {
  if (!(event.target as HTMLElement).closest(".writing-surface :is(.box, .verse)")) return false;
  const pos = editor.view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
  const { from, to } = editor.state.selection;
  if (pos === undefined) return false;
  if (pos < from || pos > to) editor.commands.setTextSelection(pos);
  editor.view.focus();
  return !!sideHome(editor) || boxAt(editor) !== null;
}
