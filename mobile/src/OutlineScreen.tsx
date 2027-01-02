import { t } from "../../src/i18n";
import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Sheet } from "./App";
import { Icon } from "./Icon";
import { addPoint, choices, numbering, pasteLines, pendingAt, placePoints, pressBackspace, pressEnter, pressTo, removeBranch, reorder, shift, speakInto, type Pending, type Point, type Step } from "./model/outline";
import { pointsOf } from "../../src/scribe/points";
import { templatePoints } from "./model/pages";
import { useSettings } from "./settings";
import type { Doc, OutlineDoc } from "./store";
import { beatCount, structuresByGroup } from "../../src/model/structures";
import { typedAround, withLive } from "../../src/dictation/liveText";
import { usePartial } from "./voice/dictation";
import type { Voice } from "./VoiceBar";

export function OutlineScreen({ doc, change, voice }: { doc: OutlineDoc; change: (doc: Doc, key?: string) => void; voice: Voice }) {
  const { points } = doc;
  const [active, setActive] = useState<string | null>(null);
  const [templates, setTemplates] = useState(false);
  const pending = useRef<Pending | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const field = (id: string) => list.current?.querySelector<HTMLTextAreaElement>(`[data-id="${id}"]`);

  const focus = (id: string, caret?: number) => {
    const box = field(id);
    box?.focus({ preventScroll: true });
    if (box && caret !== undefined) box.setSelectionRange(caret, caret);
    box?.closest("li")?.scrollIntoView({ block: "nearest" });
  };
  useLayoutEffect(() => {
    // A blank outline opens ready to write.
    if (points.length === 1 && !points[0].text) focus(points[0].id);
  }, []);

  /** Shows the change at once and keeps the keyboard up by moving the cursor in the same moment. */
  const take = (step: Step | null, key = "") => {
    if (!step) return;
    pending.current = step.pending;
    flushSync(() => {
      change({ ...doc, points: step.points }, key);
      setActive(step.focus);
    });
    focus(step.focus, step.caret);
  };
  useLayoutEffect(() => {
    voice.current = {
      hear: (text) => {
        const at = points.find((point) => point.id === active) ?? points.at(-1)!;
        const step = speakInto(points, at.id, text, pending.current);
        // Keep the keyboard as it was: up if they were typing, away if not.
        if (list.current?.contains(document.activeElement)) return take(step);
        pending.current = step.pending;
        change({ ...doc, points: step.points });
        setActive(step.focus);
        requestAnimationFrame(() => field(step.focus)?.closest("li")?.scrollIntoView({ block: "nearest" }));
      },
      points: (text) => {
        const step = placePoints(points, active, pointsOf(text));
        pending.current = null;
        change({ ...doc, points: step.points });
        setActive(step.focus);
        requestAnimationFrame(() => field(step.focus)?.closest("li")?.scrollIntoView({ block: "nearest" }));
      },
    };
  });
  const edit = (next: Point[], id: string) => {
    const caret = field(id)?.selectionStart;
    flushSync(() => change({ ...doc, points: next }));
    focus(id, caret);
  };

  // Phone keyboards don't reliably say which key was pressed, so Enter is
  // recognized by the line break it leaves in the text.
  const write = (id: string, box: HTMLTextAreaElement) => {
    const { value, selectionStart: caret } = box;
    const breaks = value.split("\n").length - 1;
    if (breaks === 1 && value[caret - 1] === "\n") take(pressEnter(points, id, value.slice(0, caret - 1), value.slice(caret), pending.current), "enter");
    else if (breaks > 0) take(pasteLines(points, id, value));
    else {
      pending.current = null;
      change({ ...doc, points: points.map((point) => (point.id === id ? { ...point, text: value } : point)) }, `text:${id}`);
    }
  };

  const partial = usePartial();
  const speaking = points.find((point) => point.id === active) ?? points.at(-1)!;
  const marks = numbering(points);
  return (
    <>
      <main className="outline">
        <ol ref={list}>
          {points.map((point) => (
            <li key={point.id} style={{ "--depth": point.depth } as React.CSSProperties} className={`${point.depth === 0 ? "top" : ""} ${point.id === active ? "active" : ""}`}>
              <div className="point">
                <span className="mark" aria-hidden="true">
                  {marks.get(point.id)!.mark}.
                </span>
                <Field
                  point={point}
                  live={point === speaking ? partial : ""}
                  label={t("Point {path}", { path: marks.get(point.id)!.path })}
                  placeholder={points.length === 1 ? t("Your first point") : ""}
                  onFocus={() => setActive(point.id)}
                  onWrite={(box) => write(point.id, box)}
                  onType={(text) => change({ ...doc, points: points.map((item) => (item === point ? { ...item, text } : item)) }, `text:${point.id}`)}
                  onBackspace={() => {
                    const step = pressBackspace(points, point.id, pending.current);
                    take(step, "enter");
                    return step !== null;
                  }}
                />
              </div>
              {point.note && <p className="synopsis">{point.note}</p>}
              {point.id === active && (
                <Tools
                  points={points}
                  point={point}
                  pending={pending.current}
                  onAdd={() => take(addPoint(points, point.id))}
                  onPlace={(presses) => {
                    const now = pendingAt(points, point.id, pending.current);
                    const base = now ? { points, pending: now } : pressEnter(points, point.id, point.text, "", null);
                    if (base.pending) take(pressTo(base.points, base.pending, presses));
                  }}
                  onIndent={(by) => ((pending.current = null), edit(shift(points, point.id, by), point.id))}
                  onMove={(by) => ((pending.current = null), edit(reorder(points, point.id, by), point.id))}
                  onRemove={() => {
                    const at = points.findIndex((item) => item.id === point.id);
                    const next = removeBranch(points, point.id);
                    const near = next[Math.max(0, Math.min(at - 1, next.length - 1))];
                    take({ points: next, focus: near.id, caret: near.text.length, pending: null });
                  }}
                />
              )}
            </li>
          ))}
        </ol>
        {points.every((point) => !point.text.trim()) && (
          <button type="button" className="template" onClick={() => setTemplates(true)}>
            {t("Start from a Template")}
          </button>
        )}
      </main>
      {templates && (
        <Sheet title={t("Outline Templates")} onClose={() => setTemplates(false)}>
          <p className="hint">{t("Each beat becomes a chapter.")}</p>
          {structuresByGroup.map(({ group, structures }) => (
            <section key={group}>
              <h3>{t(group)}</h3>
              <ul className="pages">
                {structures.map((structure) => (
                  <li key={structure.id}>
                    <button
                      type="button"
                      onClick={() => {
                        pending.current = null;
                        setActive(null);
                        setTemplates(false);
                        change({ ...doc, points: templatePoints(structure) });
                      }}
                    >
                      {structure.name}
                      <small>
                        {[`${beatCount(structure)} beats`, structure.by].filter(Boolean).join(" · ")}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </Sheet>
      )}
    </>
  );
}

function Field({ point, live, label, placeholder, onFocus, onWrite, onType, onBackspace }: { point: Point; /** Words being said into it right now. */ live: string; onType: (text: string) => void; label: string; placeholder: string; onFocus: () => void; onWrite: (box: HTMLTextAreaElement) => void; onBackspace: () => boolean }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const shown = live ? withLive(point.text, live) : null;
  const value = shown?.value ?? point.text;
  useLayoutEffect(() => {
    const field = box.current!;
    field.style.height = "0";
    field.style.height = `${field.scrollHeight}px`;
  }, [value, point.depth]);
  return (
    <textarea
      ref={box}
      id={point.id}
      data-id={point.id}
      rows={1}
      aria-label={label}
      placeholder={placeholder}
      autoCapitalize="sentences"
      enterKeyHint="enter"
      value={value}
      onFocus={onFocus}
      onChange={(event) => {
        if (!shown) return onWrite(event.target);
        const text = typedAround(shown, event.target.value)?.text;
        if (text !== undefined && !text.includes("\n")) onType(text);
      }}
      onKeyDown={(event) => {
        const { selectionStart, selectionEnd } = event.currentTarget;
        if (event.key === "Backspace" && !event.nativeEvent.isComposing && selectionStart === 0 && selectionEnd === 0 && onBackspace()) event.preventDefault();
      }}
    />
  );
}

type ToolProps = {
  points: Point[];
  point: Point;
  pending: Pending | null;
  onAdd: () => void;
  onPlace: (presses: number) => void;
  onIndent: (by: 1 | -1) => void;
  onMove: (by: 1 | -1) => void;
  onRemove: () => void;
};

/** Under the point being written, blank or not: a new one, and ways to move this one. */
function Tools({ points, point, pending, onAdd, onPlace, onIndent, onMove, onRemove }: ToolProps) {
  const { addRow } = useSettings();
  const current = pendingAt(points, point.id, pending);
  const places = addRow ? choices(points, point.id, pending) : [];
  // Pressing a tool must not take the cursor away, or the keyboard closes.
  const hold = (event: React.PointerEvent | React.MouseEvent) => event.preventDefault();
  return (
    <div className="tools" onPointerDown={hold} onMouseDown={hold}>
      {places.length > 0 && (
        <div className="levels" role="group" aria-label={current ? t("Move This New Point To") : t("Add a Point At")}>
          <span>{current ? t("Move To") : t("Add")}</span>
          {places.map(({ presses, path }) => (
            <button key={presses} type="button" aria-pressed={current ? depthMatches(current, presses, places, point, points) : undefined} onClick={() => onPlace(presses)}>
              {path}
            </button>
          ))}
        </div>
      )}
      <div className="moves" role="group" aria-label={t("This Point")}>
        <button type="button" className="icon" aria-label={t("Add a Point")} onClick={onAdd}><Icon name="plus" /></button>
        <button type="button" className="icon" aria-label={t("Move Out a Level")} disabled={shift(points, point.id, -1) === points} onClick={() => onIndent(-1)}><Icon name="out" /></button>
        <button type="button" className="icon" aria-label={t("Move In a Level")} disabled={shift(points, point.id, 1) === points} onClick={() => onIndent(1)}><Icon name="in" /></button>
        <button type="button" className="icon" aria-label={t("Move Up")} disabled={reorder(points, point.id, -1) === points} onClick={() => onMove(-1)}><Icon name="up" /></button>
        <button type="button" className="icon" aria-label={t("Move Down")} disabled={reorder(points, point.id, 1) === points} onClick={() => onMove(1)}><Icon name="down" /></button>
        <button type="button" className="icon" aria-label={t("Delete This Point and Its Sub-Points")} onClick={onRemove}><Icon name="trash" /></button>
      </div>
    </div>
  );
}

/** Extra presses at the top all mean the same place. */
function depthMatches(current: Pending, presses: number, places: { presses: number }[], point: Point, points: Point[]): boolean {
  if (current.presses === presses) return true;
  const most = Math.max(...places.map((place) => place.presses));
  const origin = points.find((item) => item.id === current.originId)!;
  if (origin.depth === 0) return current.presses > 2 && presses === 1;
  return point.depth === 0 && current.presses > most && presses === most;
}
