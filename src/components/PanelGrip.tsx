import { t } from "../i18n";
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { currentAppearance, setAppearance, useAppearance } from "../state/appearance";

const LIMITS = { notes: [300, 900], beside: [0.15, 0.85] } as const;
const USUAL = { notes: 340, beside: 0.5 } as const;
const clamp = (kind: keyof typeof LIMITS, value: number) => Math.min(LIMITS[kind][1], Math.max(LIMITS[kind][0], value));
const width = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().width ?? 0;

/** The edge between the page and what is beside it. Drag it, or use the arrow keys; a double-click makes it even again. */
export function PanelGrip({ kind }: { kind: "notes" | "beside" }) {
  const { notesWidth, besideShare, besideSwapped } = useAppearance();
  const moving = useRef<number | null>(null);
  // The panel is at the end of the line, so on the left in a language read from right to left.
  const swapped = (kind === "beside" && besideSwapped) !== (document.documentElement.dir === "rtl");
  const keep = (value: number) => setAppearance(kind === "notes" ? { notesWidth: Math.round(value) } : { besideShare: Math.round(value * 1000) / 1000 });
  /** What the panel would be with its edge at `x`. */
  const sizeAt = (x: number) => {
    const taken = swapped ? x : window.innerWidth - x;
    if (kind === "notes") return clamp(kind, Math.min(taken, window.innerWidth - width(".app > .sidebar") - 320));
    const loose = width(".reference-pane > .sidebar");
    const room = window.innerWidth - width(".app > .sidebar") - loose;
    const least = Math.min(0.5, 300 / room);
    return clamp(kind, Math.min(1 - least, Math.max(least, (taken - loose) / room)));
  };
  const onMove = (event: PointerEvent) => {
    if (moving.current === null) return;
    moving.current = sizeAt(event.clientX);
    // Shown at once; kept when it is let go.
    document.documentElement.style.setProperty(kind === "notes" ? "--notes-px" : "--beside-share", kind === "notes" ? `${moving.current}px` : String(moving.current));
  };
  const onEnd = () => {
    if (moving.current !== null) keep(moving.current);
    moving.current = null;
    document.body.classList.remove("resizing");
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const toward = event.key === "ArrowLeft" ? 1 : event.key === "ArrowRight" ? -1 : 0;
    if (!toward) return;
    event.preventDefault();
    const step = (kind === "notes" ? 20 : 0.02) * toward * (swapped ? -1 : 1);
    const now = currentAppearance();
    keep(clamp(kind, (kind === "notes" ? now.notesWidth : now.besideShare) + step));
  };
  const value = kind === "notes" ? notesWidth : Math.round(besideShare * 100);
  const [low, high] = LIMITS[kind];
  return (
    <div
      className="panel-grip"
      role="separator"
      aria-orientation="vertical"
      aria-label={kind === "notes" ? t("Notes width") : t("Side-by-side width")}
      aria-valuenow={value}
      aria-valuemin={kind === "notes" ? low : low * 100}
      aria-valuemax={kind === "notes" ? high : high * 100}
      tabIndex={0}
      title={t("Drag to resize, or double-click to reset")}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        moving.current = kind === "notes" ? notesWidth : besideShare;
        document.body.classList.add("resizing");
      }}
      onPointerMove={onMove}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
      onLostPointerCapture={onEnd}
      onDoubleClick={() => keep(USUAL[kind])}
      onKeyDown={onKeyDown}
    />
  );
}
