import { t } from "../i18n";
import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { currentAppearance, setAppearance, useAppearance, type FloatCard, type FloatSpot, type MinimalPart } from "../state/appearance";
import { GoalsBox } from "./GoalsDash";
import { GripIcon } from "./Icons";
import { SprintFloat } from "./Sprints";

const share = (value: number) => Math.min(1, Math.max(0, value));

/** Goals and sprints in minimal mode: cards that float over the page, each wherever the writer puts it. */
export function MinimalFloats({ keep }: { keep: MinimalPart[] }) {
  return (
    <div className="float-layer">
      {keep.includes("goals") && <Floating id="goals" label={t("Goals")}>{(grip) => <GoalsBox grip={grip} />}</Floating>}
      {keep.includes("sprints") && <Floating id="sprints" label={t("Sprints")}>{(grip) => <SprintFloat grip={grip} />}</Floating>}
    </div>
  );
}

function Floating({ id, label, children }: { id: FloatCard; label: string; children: (grip: ReactNode) => ReactNode }) {
  const spot = useAppearance().floats[id];
  const card = useRef<HTMLDivElement>(null);
  /** Where on the card it was picked up. */
  const held = useRef<{ x: number; y: number } | null>(null);
  const put = (next: FloatSpot) => setAppearance({ floats: { ...currentAppearance().floats, [id]: next } });
  const at = (left: number, top: number): FloatSpot => {
    const box = card.current!.getBoundingClientRect();
    const room = card.current!.parentElement!.getBoundingClientRect();
    return { x: share((left - room.left) / Math.max(1, room.width - box.width)), y: share((top - room.top) / Math.max(1, room.height - box.height)) };
  };
  const draw = ({ x, y }: FloatSpot) => Object.assign(card.current!.style, placed({ x, y }));
  const onMove = (event: PointerEvent) => held.current && draw(at(event.clientX - held.current.x, event.clientY - held.current.y));
  const onEnd = () => {
    if (!held.current) return;
    held.current = null;
    const box = card.current!.getBoundingClientRect();
    put(at(box.left, box.top));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key] ?? [0, 0];
    if (!x && !y) return;
    event.preventDefault();
    const box = card.current!.getBoundingClientRect();
    put(at(box.left + x * 20, box.top + y * 20));
  };
  return (
    <div ref={card} className="float-card" style={placed(spot)}>
      {children(
        <button
          type="button"
          className="dash-grip"
          aria-label={t("Move {label}. Drag, or use the arrow keys.", { label })}
          title={t("Drag to move")}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            const box = card.current!.getBoundingClientRect();
            held.current = { x: event.clientX - box.left, y: event.clientY - box.top };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={onMove}
          onPointerUp={onEnd}
          onPointerCancel={onEnd}
          onLostPointerCapture={onEnd}
          onKeyDown={onKeyDown}
        >
          <GripIcon size={14} />
        </button>,
      )}
    </div>
  );
}

const placed = ({ x, y }: FloatSpot) => ({ left: `${x * 100}%`, top: `${y * 100}%`, transform: `translate(${-x * 100}%, ${-y * 100}%)` });
