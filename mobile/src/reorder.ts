import { useEffect, useRef, useState } from "react";

type Row = { id: string; element: HTMLElement; top: number; height: number };
type Drag = { id: string; pointer: number; startY: number; y: number; rows: Row[]; scroller: HTMLElement; scrolled: number; above: string | null; frame: number };

/** Pixels from the top or bottom of the list where dragging starts to scroll it. */
const EDGE = 70;

/** Dragging the items of a list up and down by a handle. Items are the list's children with `data-item`. */
export function useReorder(ids: string[], onMove: (id: string, above: string | null) => void) {
  const list = useRef<HTMLUListElement>(null);
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  const paint = (now: Drag) => {
    const mine = now.rows.find((row) => row.id === now.id)!;
    const by = now.y - now.startY + now.scroller.scrollTop - now.scrolled;
    const top = mine.top + by;
    const others = now.rows.filter((row) => row !== mine);
    // It takes a neighbor's place once it covers half of it.
    const next = others.find((row) => (row.top > mine.top ? top + mine.height < row.top + row.height / 2 : top < row.top + row.height / 2));
    now.above = next?.id ?? null;
    const place = next ? others.indexOf(next) : others.length;
    const from = now.rows.indexOf(mine);
    const room = mine.height + 12;
    mine.element.style.transform = `translateY(${by}px)`;
    others.forEach((row, at) => (row.element.style.transform = at >= place && at < from ? `translateY(${room}px)` : at < place && at >= from ? `translateY(${-room}px)` : ""));
  };

  const tick = () => {
    const now = drag.current;
    if (!now) return;
    const edge = now.scroller.getBoundingClientRect();
    const speed = now.y < edge.top + EDGE ? now.y - edge.top - EDGE : now.y > edge.bottom - EDGE ? now.y - edge.bottom + EDGE : 0;
    if (speed) {
      now.scroller.scrollTop += Math.max(-EDGE, Math.min(EDGE, speed)) / 6;
      paint(now);
    }
    now.frame = requestAnimationFrame(tick);
  };

  const stop = (keep: boolean) => {
    const now = drag.current;
    if (!now) return;
    drag.current = null;
    cancelAnimationFrame(now.frame);
    now.rows.forEach((row) => (row.element.style.transform = ""));
    setDragging(null);
    const after = now.rows[now.rows.findIndex((row) => row.id === now.id) + 1]?.id ?? null;
    if (keep && now.above !== after) onMove(now.id, now.above);
  };
  // A note that comes or goes meanwhile moves the others out from under it.
  const order = ids.join();
  const cancel = useRef(stop);
  cancel.current = stop;
  useEffect(() => () => cancel.current(false), [order]);

  const handle = (id: string) => ({
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0 || drag.current || !list.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      const scroller = list.current.closest("main")!;
      const rows = [...list.current.querySelectorAll<HTMLElement>("[data-item]")].map((element) => ({ id: element.dataset.item!, element, top: element.offsetTop, height: element.offsetHeight }));
      const now: Drag = { id, pointer: event.pointerId, startY: event.clientY, y: event.clientY, rows, scroller, scrolled: scroller.scrollTop, above: null, frame: 0 };
      drag.current = now;
      paint(now);
      now.frame = requestAnimationFrame(tick);
      setDragging(id);
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (drag.current?.pointer !== event.pointerId) return;
      drag.current.y = event.clientY;
      paint(drag.current);
    },
    onPointerUp: () => stop(true),
    onPointerCancel: () => stop(false),
    onKeyDown: (event: React.KeyboardEvent) => {
      const at = ids.indexOf(id);
      if (event.key === "ArrowUp" && at > 0) onMove(id, ids[at - 1]);
      else if (event.key === "ArrowDown" && at < ids.length - 1) onMove(id, ids[at + 2] ?? null);
      else return;
      event.preventDefault();
    },
  });
  return { list, dragging, handle };
}
