import { useEffect, type RefObject } from "react";

/** How close to an edge, in pixels, the pointer starts the scrolling. */
const ZONE = 90;
/** The fastest it scrolls, in pixels a second, with the pointer at or past the edge. */
const FASTEST = 1400;
/** With no word from the drag for this long, the pointer has left the window. */
const QUIET = 250;

/**
 * Scrolls a list while something is dragged near its top or bottom (or, with
 * axis "x", its left or right side), faster
 * the closer the pointer is to the edge. Browsers barely do this on their own
 * for drag and drop, and the mouse wheel does nothing in the middle of a drag
 * on Windows, so a long move would otherwise take many short drags.
 *
 * `topCover` is an element pinned over the top of the list, such as a sticky
 * toolbar: the top edge is taken to be its bottom.
 */
export function useDragScroll(
  scroller: RefObject<HTMLElement | null>,
  active: boolean,
  { topCover, axis = "y" }: { topCover?: RefObject<HTMLElement | null>; axis?: "x" | "y" } = {},
): void {
  useEffect(() => {
    if (!active) return;
    let pointer: number | null = null;
    let heard = 0;
    let frame = 0;
    let last = performance.now();
    /** Fractions of a pixel, kept until they add up: some browsers round each change of scrollTop. */
    let carry = 0;

    const onDragOver = (event: DragEvent) => {
      pointer = axis === "x" ? event.clientX : event.clientY;
      heard = performance.now();
    };

    const step = (now: number) => {
      const element = scroller.current;
      const seconds = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (element && pointer !== null && now - heard < QUIET) {
        const box = element.getBoundingClientRect();
        const top = axis === "x" ? box.left : Math.max(box.top, topCover?.current?.getBoundingClientRect().bottom ?? box.top);
        const bottom = axis === "x" ? box.right : box.bottom;
        // Never more than a third of the list, so a short window still has a middle where nothing moves.
        const zone = Math.min(ZONE, (bottom - top) / 3);
        const depth = pointer < top + zone ? -(top + zone - pointer) / zone : pointer > bottom - zone ? (pointer - (bottom - zone)) / zone : 0;
        if (depth !== 0) {
          // Gentle at the start of the zone, quick at the edge.
          const pace = Math.sign(depth) * Math.min(1, Math.abs(depth)) ** 2 * FASTEST;
          carry += pace * seconds;
          const whole = Math.trunc(carry);
          if (whole !== 0) {
            if (axis === "x") element.scrollLeft += whole;
            else element.scrollTop += whole;
            carry -= whole;
          }
        } else {
          carry = 0;
        }
      }
      frame = requestAnimationFrame(step);
    };

    document.addEventListener("dragover", onDragOver, true);
    frame = requestAnimationFrame(step);
    return () => {
      document.removeEventListener("dragover", onDragOver, true);
      cancelAnimationFrame(frame);
    };
  }, [scroller, active, topCover, axis]);
}
