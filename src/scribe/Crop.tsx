import { t } from "../i18n";
import { useCallback, useRef } from "react";
import { sound, type Corners, type Spot } from "./shape";

const CORNERS = [t("Top Left"), t("Top Right"), t("Bottom Right"), t("Bottom Left")];
const STEPS: Record<string, Spot> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

/** A photo with a corner to drag to each corner of the page. */
export function Crop({ photo, corners, still, onMove }: { photo: HTMLCanvasElement; corners: Corners; still: boolean; onMove: (corners: Corners) => void }) {
  const frame = useRef<HTMLDivElement>(null);
  const { width, height } = photo;
  const show = useCallback((canvas: HTMLCanvasElement | null) => {
    if (canvas) canvas.getContext("2d")!.drawImage(photo, 0, 0, canvas.width, canvas.height);
  }, [photo]);
  const move = (index: number, { x, y }: Spot) => {
    const next = corners.map((corner, at) => (at === index ? { x: Math.min(Math.max(x, 0), width), y: Math.min(Math.max(y, 0), height) } : corner)) as Corners;
    if (sound(next)) onMove(next);
  };
  const shrink = Math.min(1, 1200 / Math.max(width, height));
  return (
    <div className="crop" style={{ "--shape": width / height } as React.CSSProperties}>
      <div ref={frame} className="photo">
        <canvas key={`${width} ${height}`} ref={show} width={Math.round(width * shrink)} height={Math.round(height * shrink)} />
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={`M0 0H${width}V${height}H0zM${corners.map(({ x, y }) => `${x} ${y}`).join("L")}z`} />
          <polygon points={corners.map(({ x, y }) => `${x},${y}`).join(" ")} />
        </svg>
        {!still && corners.map((corner, index) => (
          <button
            key={CORNERS[index]}
            type="button"
            aria-label={t("{x} corner", { x: CORNERS[index] })}
            style={{ left: `${(corner.x / width) * 100}%`, top: `${(corner.y / height) * 100}%` }}
            onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
            onPointerMove={(event) => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const box = frame.current!.getBoundingClientRect();
              move(index, { x: ((event.clientX - box.left) / box.width) * width, y: ((event.clientY - box.top) / box.height) * height });
            }}
            onKeyDown={(event) => {
              const by = STEPS[event.key];
              if (!by) return;
              event.preventDefault();
              move(index, { x: corner.x + (by.x * width) / 100, y: corner.y + (by.y * height) / 100 });
            }}
          />
        ))}
      </div>
    </div>
  );
}
