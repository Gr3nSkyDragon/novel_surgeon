import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";

const PACE = 170;
/** The most room, in pixels, that opens for something tall, such as an act with all its chapters. */
const TALLEST = 260;

type Box = { width: number; height: number; margin: string };
type Dragged<Spot> = { id: string; home: Spot; spot: Spot; box: Box };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Dragging in a list, a grid, or several of them: what is dragged leaves its
 * place, and the rest slides aside to open a gap where it would land. A spot
 * counts places without the dragged thing itself.
 *
 * Everything that has to slide carries `data-slide`, inside `scope`.
 */
export function useDragSlide<Spot>(scope: RefObject<HTMLElement | null>, onLand: (id: string, spot: Spot, home: Spot) => void) {
  const [drag, setDrag] = useState<Dragged<Spot> | null>(null);
  const live = useRef<Dragged<Spot> | null>(null);
  const before = useRef<Map<Element, DOMRect> | null>(null);
  const settled = useRef(0);
  const running = useRef<Animation[]>([]);

  const sliding = () => [...(scope.current?.querySelectorAll("[data-slide]") ?? [])];
  const show = (next: Dragged<Spot> | null) => {
    before.current = new Map(sliding().map((element) => [element, element.getBoundingClientRect()]));
    live.current = next;
    flushSync(() => setDrag(next));
  };

  // Each thing starts from where it was and slides to where it now is.
  useLayoutEffect(() => {
    const from = before.current;
    if (!from) return;
    before.current = null;
    running.current.forEach((animation) => animation.cancel());
    running.current = [];
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const moved = new Map<Element, [number, number]>();
    for (const element of sliding()) {
      const old = from.get(element);
      const now = element.getBoundingClientRect();
      const by: [number, number] = old?.height && now.height ? [old.left - now.left, old.top - now.top] : [0, 0];
      moved.set(element, by);
      // What it sits in may slide too, and carries it along.
      const [x, y] = moved.get(element.parentElement?.closest("[data-slide]") ?? element.ownerDocument.body) ?? [0, 0];
      const [dx, dy] = old?.height ? [by[0] - x, by[1] - y] : [0, 0];
      if (Math.abs(dx) + Math.abs(dy) < 1) continue;
      running.current.push(element.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: PACE, easing: "ease-out" }));
    }
    if (running.current.length) settled.current = performance.now() + PACE;
  });
  useEffect(() => () => running.current.forEach((animation) => animation.cancel()), []);

  const start = (event: DragEvent<HTMLElement>, id: string, home: Spot, { element = event.currentTarget, image = element }: { element?: HTMLElement; image?: HTMLElement } = {}) => {
    // Selected words dragged out of a text box are not the card they are on.
    if (event.target instanceof Text || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    event.dataTransfer.effectAllowed = "move";
    const at = image.getBoundingClientRect();
    event.dataTransfer.setDragImage(image, event.clientX - at.left, event.clientY - at.top);
    const next = { id, home, spot: home, box: { width: element.offsetWidth, height: Math.min(TALLEST, element.offsetHeight), margin: getComputedStyle(element).margin } };
    live.current = next;
    // Hiding it at once would leave the browser nothing to drag.
    setTimeout(() => live.current === next && show(next));
  };
  const over = (event: DragEvent, spot: Spot) => {
    const now = live.current;
    if (!now) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    // Until things settle, what is under the pointer is only passing by.
    if (drag && performance.now() >= settled.current && !same(now.spot, spot)) show({ ...now, spot });
  };
  const cancel = () => {
    if (live.current) show(null);
  };
  const area = {
    "data-sliding": drag ? "" : undefined,
    onDragOver: (event: DragEvent) => live.current && over(event, live.current.spot),
    onDragLeave: (event: DragEvent) => {
      const now = live.current;
      if (now && !same(now.spot, now.home) && !event.currentTarget.contains(event.relatedTarget as Node | null)) show({ ...now, spot: now.home });
    },
    onDrop: (event: DragEvent) => {
      const now = live.current;
      if (!now) return;
      event.preventDefault();
      event.stopPropagation();
      live.current = null;
      setDrag(null);
      if (!same(now.spot, now.home)) onLand(now.id, now.spot, now.home);
    },
  };

  /** Draws a list, with the gap at `at` if the dragged thing would land in it. */
  const fill = <T,>(items: T[], idOf: (item: T) => string, at: number | null | undefined, draw: (item: T, index: number) => ReactNode, Tag: "div" | "li" = "div"): ReactNode => {
    if (!drag || at == null) return items.map(draw);
    // A new gap for each place, so that nothing else has to move in the page.
    const gap = <Tag key={`gap ${at}`} className="drag-gap" aria-hidden="true" style={drag.box} />;
    const drawn: ReactNode[] = [];
    let count = 0;
    items.forEach((item, index) => {
      if (idOf(item) !== drag.id && count++ === at) drawn.push(gap);
      drawn.push(draw(item, index));
    });
    if (count <= at) drawn.push(gap);
    return drawn;
  };

  return { drag, start, over, cancel, area, fill, /** The class that takes the dragged thing out of its place. */ away: (id: string) => (drag?.id === id ? " drag-away" : "") };
}

/**
 * The place under the pointer among the things in a container that match: one
 * above another ("down"), side by side ("across"), or in rows ("grid").
 */
export function placeAt(container: Element, match: string, { clientX: x, clientY: y }: { clientX: number; clientY: number }, flow: "down" | "across" | "grid" = "down"): number {
  const boxes = [...container.querySelectorAll(match)].map((element) => element.getBoundingClientRect()).filter((box) => box.height > 0);
  const at = boxes.findIndex((box) => {
    const left = x < box.left + box.width / 2;
    if (flow === "across") return left;
    return flow === "down" ? y < box.top + box.height / 2 : y < box.top || (y <= box.bottom && left);
  });
  return at < 0 ? boxes.length : at;
}

/** A place counted without the dragged thing, as "insert before" in the list that still has it. */
export const insertBefore = (place: number, from: number): number => (from >= 0 && place >= from ? place + 1 : place);
