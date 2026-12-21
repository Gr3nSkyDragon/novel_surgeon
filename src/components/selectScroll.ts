import { useEffect } from "react";

/** How close to the top or bottom edge, in pixels, the pointer starts the scrolling. */
const ZONE = 60;
/** How far past that point, in pixels, the scrolling reaches full speed. */
const REACH = 220;
/** The fastest it scrolls while selecting, in pixels a second: about a few lines at a time, easy to follow. */
const FASTEST = 700;
/** The slowest, just inside the zone, so the page creeps rather than stalls. */
const SLOWEST = 40;
/** How far the pointer moves, with the button down, before it counts as selecting rather than clicking. */
const DRAG = 4;

/**
 * Scrolls the page at a steady, readable speed while the writer drags to
 * select text past its top or bottom. The browser's own scrolling for this
 * speeds up sharply with how far the pointer is past the edge, and on a long
 * manuscript it races ahead, drawing chapter after chapter as it goes, so the
 * writer cannot stop where they mean to. While a selection drag is on, this
 * holds the page where it was put and moves it itself, carrying the selection
 * to whatever is under the pointer. The mouse wheel still scrolls as usual.
 */
export function useSelectScroll(scroller: HTMLElement | null): void {
  useEffect(() => {
    if (!scroller) return;
    const page: HTMLElement = scroller;
    let down: { x: number; y: number } | null = null;
    let selecting = false;
    let pointer = { x: 0, y: 0 };
    /** Where the page is meant to be: any other scroll during a selection drag is the browser's, and is undone. */
    let held = 0;
    let wheelUntil = 0;
    let frame = 0;
    let last = 0;
    let carry = 0;

    const end = () => {
      down = null;
      selecting = false;
      cancelAnimationFrame(frame);
      frame = 0;
      carry = 0;
      document.removeEventListener("pointermove", onMove, true);
      document.removeEventListener("pointerup", end, true);
      document.removeEventListener("pointercancel", end, true);
      window.removeEventListener("blur", end);
    };

    /** Carry the selection's moving end to the text under the pointer, kept inside the page. */
    const follow = () => {
      const box = page.getBoundingClientRect();
      const x = Math.min(Math.max(pointer.x, box.left + 2), box.right - 2);
      const y = Math.min(Math.max(pointer.y, box.top + 2), box.bottom - 2);
      const selection = document.getSelection();
      if (!selection || selection.rangeCount === 0) return;
      const spot = caretAt(x, y);
      if (!spot || !page.contains(spot.node)) return;
      try {
        selection.extend(spot.node, spot.offset);
      } catch {
        // A spot the selection cannot reach (inside a control); leave it be.
      }
    };

    const tick = (now: number) => {
      const seconds = Math.min(0.05, (now - last) / 1000);
      last = now;
      const box = page.getBoundingClientRect();
      let depth = 0;
      if (pointer.y > box.bottom - ZONE) depth = pointer.y - (box.bottom - ZONE);
      else if (pointer.y < box.top + ZONE) depth = pointer.y - (box.top + ZONE);
      if (depth !== 0) {
        const share = Math.min(1, Math.abs(depth) / REACH);
        const speed = SLOWEST + (FASTEST - SLOWEST) * share * share;
        carry += Math.sign(depth) * speed * seconds;
        const step = Math.trunc(carry);
        carry -= step;
        if (step !== 0) {
          const most = page.scrollHeight - page.clientHeight;
          held = Math.min(Math.max(0, held + step), most);
          page.scrollTop = held;
          follow();
        }
      } else {
        carry = 0;
      }
      frame = requestAnimationFrame(tick);
    };

    function onMove(event: PointerEvent) {
      if (!down) return;
      if ((event.buttons & 1) === 0) return end();
      pointer = { x: event.clientX, y: event.clientY };
      if (!selecting && Math.hypot(event.clientX - down.x, event.clientY - down.y) > DRAG) {
        selecting = true;
        held = page.scrollTop;
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0 || event.pointerType === "touch") return;
      const target = event.target as HTMLElement | null;
      // Selecting text only: not dragging a scrollbar, a button, a field or an image.
      if (!target || target.closest("button, input, textarea, select, a, img, [draggable='true']")) return;
      if (event.offsetX > target.clientWidth && target === page) return;
      down = { x: event.clientX, y: event.clientY };
      pointer = { ...down };
      document.addEventListener("pointermove", onMove, true);
      document.addEventListener("pointerup", end, true);
      document.addEventListener("pointercancel", end, true);
      window.addEventListener("blur", end);
    };

    const onScroll = () => {
      if (!selecting) return;
      if (performance.now() < wheelUntil) held = page.scrollTop;
      else if (Math.abs(page.scrollTop - held) >= 1) page.scrollTop = held;
    };
    const onWheel = () => {
      wheelUntil = performance.now() + 250;
    };

    page.addEventListener("pointerdown", onDown);
    page.addEventListener("scroll", onScroll, { passive: true });
    page.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      end();
      page.removeEventListener("pointerdown", onDown);
      page.removeEventListener("scroll", onScroll);
      page.removeEventListener("wheel", onWheel);
    };
  }, [scroller]);
}

/** The text position under a point, in whichever way this browser offers. */
function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  if (doc.caretPositionFromPoint) {
    const spot = doc.caretPositionFromPoint(x, y);
    return spot ? { node: spot.offsetNode, offset: spot.offset } : null;
  }
  const range = document.caretRangeFromPoint?.(x, y);
  return range ? { node: range.startContainer, offset: range.startOffset } : null;
}
