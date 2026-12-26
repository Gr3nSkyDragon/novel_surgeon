import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

type Point = { x: number; y: number };
const WAIT = 260;

/** Lines a menu that folds out sideways up with its row, moved up or down where the window would cut it off. */
export function useFitBeside(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const menu = ref.current;
    const row = menu?.parentElement;
    if (!menu || !row) return;
    const fit = () => {
      const { top } = row.getBoundingClientRect();
      menu.style.maxHeight = `${window.innerHeight - 16}px`;
      menu.style.top = `${Math.max(8, Math.min(top, window.innerHeight - menu.offsetHeight - 8)) - top}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [ref]);
}

const side = (p: Point, a: Point, b: Point) => (p.x - b.x) * (a.y - b.y) - (a.x - b.x) * (p.y - b.y);
export function inTriangle(p: Point, a: Point, b: Point, c: Point): boolean {
  const [one, two, three] = [side(p, a, b), side(p, b, c), side(p, c, a)];
  return !((one < 0 || two < 0 || three < 0) && (one > 0 || two > 0 || three > 0));
}

/**
 * Menus that fold out of a menu, opened by pointing. On its way to an open one
 * the pointer may cross other rows: while it stays inside the triangle between
 * where it was and the near edge of the open menu, those rows wait.
 */
export function useSafeHover<T>(open: T | null, setOpen: (next: T | null) => void, menu: string, flyout: string) {
  const trail = useRef<Point[]>([]);
  const timer = useRef(0);
  const now = useRef(open);
  now.current = open;
  /** Over the menu itself, not past its edge on the way to the open one. */
  const inside = useRef(true);
  useEffect(() => {
    if (open === null) return;
    // The straight way there may lead outside the menu, so the whole window counts.
    const track = (event: MouseEvent) => {
      trail.current = [...trail.current, { x: event.clientX, y: event.clientY }].slice(-5);
      inside.current = event.target instanceof Element && !!event.target.closest(menu);
    };
    window.addEventListener("mousemove", track);
    return () => {
      window.removeEventListener("mousemove", track);
      window.clearTimeout(timer.current);
      trail.current = [];
    };
  }, [open, menu]);

  const aiming = () => {
    const box = document.querySelector(flyout)?.getBoundingClientRect();
    const [from, at] = [trail.current[0], trail.current.at(-1)];
    if (!box || !from || !at || (from.x === at.x && from.y === at.y)) return false;
    const edge = from.x > box.right ? box.right : box.left;
    return inTriangle(at, from, { x: edge, y: box.top - 12 }, { x: edge, y: box.bottom + 12 });
  };
  const settle = (next: T | null) => {
    window.clearTimeout(timer.current);
    if (next === now.current) return;
    if (now.current === null || !aiming()) return setOpen(next);
    const before = trail.current.at(-1);
    timer.current = window.setTimeout(() => {
      if (!inside.current) return;
      // Come to rest on another row: that row was meant.
      if (trail.current.at(-1) === before) trail.current = [];
      settle(next);
    }, WAIT);
  };
  /** The pointer is on a row: its own menu, or null for a row without one. */
  return settle;
}
