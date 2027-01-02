import { t } from "../i18n";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { FOUND_ART, artSample, type BoxArt } from "../model/boxArt";
import { boxName, type BoxDesign, type Side } from "../model/markdown";
import { boxAt, insertBox, messageSide, setBox, setSide, sideHome, verseSide } from "./box";
import { entryById } from "../model/bible";
import { statBox, statTracker } from "../model/statTracker";
import { useStudio } from "../state/studio";
import { loadCollection, ownBoxList, useOwnArt } from "../state/ownArt";
import { heldBox } from "../model/boxArt";
import { addDesign, changeDesign } from "../state/designer";
import { PlusIcon } from "./Icons";
import { useDismiss } from "./useDismiss";
import { pickFile } from "./pickFile";
import { inTable } from "./table";
import { TableMenu } from "./TableMenu";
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

/** What the words can be put in: a conversation, in one of the drawings, or a box of another kind. */
export function BoxMenu({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { name, side } = useEditorState({ editor, selector: ({ editor: page }) => ({ name: boxAt(page), side: messageSide(page) }) });
  // Without a drawing it has the plain border, as one of them has.
  const now = name?.startsWith("text") ? name.slice(5) || "framed" : null;
  useOwnArt();
  useEffect(() => void loadCollection(), []);
  const { project, notify, activeChapterId } = useStudio();
  const sheets = project ? statTracker(project).tracks.filter((track) => entryById(project, track.entryId)) : [];
  const mine = ownBoxList(project);
  // The app has none of these, but a book may carry some.
  const withAi = project?.own?.art ?? [];
  const chosen = mine.find((box) => box.id === now);
  const drawn = (id: string, label: string, face: CSSProperties) => (
    <button key={id} type="button" role="menuitemradio" aria-checked={now === id} aria-label={label} title={label} className={now === id ? "on" : ""} onClick={() => (now === id && onClose(), setBox(editor, now === id ? null : { type: "text", look: id }))}>
      <span className="box-art" aria-hidden="true" style={face} />
    </button>
  );
  const shape = (design: BoxArt) => drawn(design.id, design.label, { WebkitMaskImage: sampleOf(design) });
  const add = () => {
    onClose();
    pickFile("image/*,.svg", (file) => void addDesign(file, (id) => setBox(editor, { type: "text", look: id })).catch((reason) => notify(reason instanceof Error ? reason.message : t("“{name}” could not be added.", { name: file.name }))));
  };
  const item = (label: string, design: BoxDesign, on: boolean) => (
    <button key={label} type="button" role="menuitemradio" aria-checked={on} className={on ? "on" : ""} onClick={() => (onClose(), setBox(editor, on ? null : design))}>
      <span className={`box-sample ${boxName(design)}`} aria-hidden="true" />
      {label}
    </button>
  );
  return (
    <div ref={fit} className="popover-menu box-menu" role="menu" aria-label={t("Bubbles and boxes")} onMouseDown={stay}>
      {side && <Sides label={t("Side")} on={side} sides={[["left", t("Message")], ["right", t("Response")]]} onPick={(to) => setSide(editor, to)} />}
      <div className="box-arts" role="group" aria-label={t("Messages")}>
        {FOUND_ART.map(shape)}
      </div>
      <h4>{t("Your designs")}</h4>
      <div className="box-arts" role="group" aria-label={t("Your designs")}>
        {mine.map((box) => {
          const picture = `url("${heldBox(box.id)?.picture}")`;
          return drawn(box.id, box.name, box.tint ? { WebkitMaskImage: picture } : { background: `${picture} center / contain no-repeat` });
        })}
        <button type="button" className="add" role="menuitem" title={t("SVG, PNG, JPEG, WebP, or GIF")} onClick={add}>
          <PlusIcon />{" "}{t("Add")}
        </button>
      </div>
      {chosen && (
        <button type="button" role="menuitem" onClick={() => (onClose(), changeDesign(chosen))}>
          {t("Adjust “{name}”", { name: chosen.name })}
        </button>
      )}
      {withAi.length > 0 && (
        <>
          <h4>{t("Drawn with AI")}</h4>
          <div className="box-arts" role="group" aria-label={t("Drawn with AI")}>
            {withAi.map(shape)}
          </div>
        </>
      )}
      <hr />
      {sheets.length > 0 && (
        <>
          <h4>{t("Stats so far")}</h4>
          {sheets.map(({ entryId }) => (
            <button key={entryId} type="button" role="menuitem" title={t("Puts their stats, skills, and inventory in a system box")} onClick={() => (onClose(), insertBox(editor, statBox(project!, entryId, activeChapterId ?? "")))}>
              <span className="box-sample system" aria-hidden="true" />
              {entryById(project!, entryId)?.name.trim() || t("Unnamed")}
            </button>
          ))}
          <hr />
        </>
      )}
      {item(t("System box"), { type: "system" }, name === "system")}
      {item(t("Letter or note"), { type: "letter" }, name === "letter")}
    </div>
  );
}

/** Where a line of poetry is set, and the way back to prose. */
export function VerseMenu({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const side = useEditorState({ editor, selector: ({ editor: page }) => verseSide(page) });
  return (
    <div className="popover-menu box-menu" role="menu" aria-label={t("Poetry")} onMouseDown={stay}>
      <Sides label={t("Align")} on={side} sides={[["left", t("Left")], ["center", t("Center")], ["right", t("Right")]]} onPick={(to) => setSide(editor, to)} />
      <button type="button" role="menuitem" onClick={() => (onClose(), toggleVerse(editor))}>
        {t("Back to prose")}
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
      {inTable(editor) ? <TableMenu editor={editor} /> : sideHome(editor) === "verse" ? <VerseMenu editor={editor} onClose={onClose} /> : <BoxMenu editor={editor} onClose={onClose} />}
    </div>
  );
}

/** Puts the cursor where a box or a poem was right-clicked, unless that is in what is selected. False anywhere else. */
export function menuAt(editor: Editor, event: { target: EventTarget; clientX: number; clientY: number }): boolean {
  if (!(event.target as HTMLElement).closest(".writing-surface :is(.box, .verse, .table)")) return false;
  const pos = editor.view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
  const { from, to } = editor.state.selection;
  if (pos === undefined) return false;
  if (pos < from || pos > to) editor.commands.setTextSelection(pos);
  editor.view.focus();
  return inTable(editor) || !!sideHome(editor) || boxAt(editor) !== null;
}
