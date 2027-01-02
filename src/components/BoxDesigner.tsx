import { t } from "../i18n";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from "react";
import { heldCss, type HeldBox } from "../model/boxArt";
import { drawBox } from "../model/ownBoxes";
import type { OwnBox } from "../model/types";
import { closeDesigner, designer, type Draft } from "../state/designer";
import { forgetBox, keepBox } from "../state/ownArt";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { Slider, Toggle } from "./controls";

/** Fits a picture of the writer's own around their messages. */
export function BoxDesigner() {
  const draft = useSyncExternalStore(designer.subscribe, designer.get);
  return draft && <Designer key={draft.box.id} draft={draft} />;
}

const SIDES = [t("Top"), t("Right"), t("Bottom"), t("Left")] as const;
const PARTS = [
  { id: "cut", label: t("Stretch") },
  { id: "frame", label: t("Words") },
] as const;

function Designer({ draft }: { draft: Draft }) {
  const { changeProject, notify, project } = useStudio();
  const [box, setBox] = useState(draft.box);
  const [part, setPart] = useState<"cut" | "frame">("cut");
  const [shown, setShown] = useState<HeldBox | null>(null);
  const set = (change: Partial<OwnBox>) => setBox((now) => ({ ...now, ...change }));
  // Only these change the picture itself.
  const { tint } = box;
  useEffect(() => {
    let gone = false;
    void drawBox({ ...draft.box, tint }, draft.bytes).then((next) => gone || setShown(next));
    return () => void (gone = true);
  }, [draft, tint]);

  const save = async () => {
    const kept = { ...box, name: box.name.trim() || draft.box.name };
    await keepBox(kept, draft.bytes);
    if (project?.own?.boxes?.some(({ id }) => id === kept.id)) changeProject((now) => ({ ...now, own: { ...now.own, boxes: now.own?.boxes?.map((item) => (item.id === kept.id ? kept : item)) } }), { label: t("message design") });
    closeDesigner();
    draft.use?.(kept.id);
  };
  const remove = () => {
    void forgetBox(box.id);
    changeProject((now) => ({ ...now, own: { ...now.own, boxes: now.own?.boxes?.filter(({ id }) => id !== box.id) } }), { label: t("removing your design") });
    closeDesigner();
    notify(t("Removed “{name}”", { name: draft.box.name }), { action: { label: t("Undo"), run: () => void keepBox(draft.box, draft.bytes) } });
  };

  return (
    <Dialog title={draft.use ? t("Add a design") : t("Adjust design")} className="box-designer" onClose={closeDesigner}>
      <div className="designer-halves">
        <div>
          <div className="segmented" role="group" aria-label={t("What the lines set")}>
            {PARTS.map(({ id, label }) => (
              <button key={id} type="button" className={part === id ? "on" : ""} aria-pressed={part === id} onClick={() => setPart(id)}>
                {label}
              </button>
            ))}
          </div>
          {shown && <Lines box={box} part={part} shown={shown} onMove={(sides) => set({ [part]: sides })} />}
          <p className="muted small">{part === "cut" ? t("Only what is between the lines stretches.") : t("Words go between the lines.")}</p>
        </div>
        <div>
          <div className="design-preview">
            {shown && <style>{heldCss({ ...shown, box }, { line: ".design-preview p", page: "var(--paper)", edge: 0 })}</style>}
            <p className={`box box-text ${box.id}`}>
              <b className="sender">{t("Mara:")}</b>{" "}{t("The tide is coming in faster than you said it would, and the lamp is out.")}
            </p>
            <p className={`box box-text ${box.id}`}>{t("It’s cold.")}</p>
            <p className={`box box-text right ${box.id}`}>
              <b className="sender">{t("Jo:")}</b>{" "}{t("Right behind you.")}
            </p>
          </div>
          <Slider label={t("Size")} value={box.size} min={1} max={12} step={0.1} format={(value) => value.toFixed(1)} onChange={(size) => set({ size })} />
          <Toggle checked={box.tint} onChange={(next) => set({ tint: next })} label={t("Match the text color")} />
          <Toggle checked={box.flip} onChange={(flip) => set({ flip })} label={t("Flip for responses")} />
        </div>
      </div>
      <div className="row">
        <input type="text" aria-label={t("Name")} value={box.name} maxLength={60} onChange={(event) => set({ name: event.target.value })} />
        {!draft.use && (
          <button type="button" className="link-button danger-text" onClick={remove}>
            {t("Remove")}
          </button>
        )}
        <span className="spacer" />
        <button type="button" className="ghost" onClick={closeDesigner}>
          {t("Cancel")}
        </button>
        <button type="button" className="primary" onClick={() => void save()}>
          {draft.use ? t("Add") : t("Save")}
        </button>
      </div>
    </Dialog>
  );
}

/** The picture, with a line to drag in from each side. */
function Lines({ box, part, shown, onMove }: { box: OwnBox; part: "cut" | "frame"; shown: HeldBox; onMove: (sides: OwnBox["cut"]) => void }) {
  const area = useRef<HTMLDivElement>(null);
  const sides = box[part];
  const put = (side: number, dots: number) => {
    const most = (side % 2 ? box.w : box.h) - sides[(side + 2) % 4] - 1;
    onMove(sides.map((now, at) => (at === side ? Math.max(0, Math.min(most, Math.round(dots))) : now)) as OwnBox["cut"]);
  };
  const drag = (side: number) => (event: PointerEvent) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const { left, top, right, bottom, width, height } = area.current!.getBoundingClientRect();
    const gone = [event.clientY - top, right - event.clientX, bottom - event.clientY, event.clientX - left][side];
    put(side, side % 2 ? (gone / width) * box.w : (gone / height) * box.h);
  };
  const step = (side: number) => (event: KeyboardEvent) => {
    const way = { ArrowUp: side === 0 ? -1 : side === 2 ? 1 : 0, ArrowDown: side === 0 ? 1 : side === 2 ? -1 : 0, ArrowLeft: side === 3 ? -1 : side === 1 ? 1 : 0, ArrowRight: side === 3 ? 1 : side === 1 ? -1 : 0 }[event.key];
    if (!way) return;
    event.preventDefault();
    put(side, sides[side] + way * (event.shiftKey ? 10 : 1));
  };
  const place = (side: number) => `${(sides[side] / (side % 2 ? box.w : box.h)) * 100}%`;
  return (
    <div className="design-stage">
      <div ref={area} className={`design-lines ${part}`} style={{ aspectRatio: `${box.w} / ${box.h}`, maxWidth: `calc(15rem * ${box.w / box.h})` }}>
        <span className="design-picture" style={box.tint ? { background: "currentColor", WebkitMask: `url("${shown.picture}") center / 100% 100%` } : { background: `url("${shown.picture}") center / 100% 100%` }} />
        <span className="design-middle" style={{ inset: SIDES.map((_, side) => place(side)).join(" ") }} />
        {SIDES.map((name, side) => (
          <span
            key={name}
            className={`design-line ${side % 2 ? "upright" : "level"}`}
            role="slider"
            tabIndex={0}
            aria-label={name}
            aria-orientation={side % 2 ? "horizontal" : "vertical"}
            aria-valuemin={0}
            aria-valuemax={side % 2 ? box.w : box.h}
            aria-valuenow={sides[side]}
            style={{ [name.toLowerCase()]: place(side) }}
            onPointerDown={(event) => (event.preventDefault(), event.currentTarget.focus(), event.currentTarget.setPointerCapture(event.pointerId))}
            onPointerMove={drag(side)}
            onKeyDown={step(side)}
          />
        ))}
      </div>
    </div>
  );
}
