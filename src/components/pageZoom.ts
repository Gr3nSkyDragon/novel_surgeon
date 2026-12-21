import { useEffect, useSyncExternalStore } from "react";
import { PAGE_ZOOMS, currentAppearance, setAppearance, useAppearance } from "../state/appearance";

/**
 * Zooming the writing page in and out. Minimal mode keeps its own zoom, so a
 * page made large for a full screen goes back to its usual size afterward.
 */

/** The writing page, when it is on screen: the scratchpad's page is left alone. */
function writingPage(): HTMLElement | null {
  return document.querySelector<HTMLElement>(".page-scroll:has(> .paper:not(.scratchpad-page))");
}

export function usePageZoom(): number {
  const appearance = useAppearance();
  return appearance.minimal ? appearance.minimalZoom : appearance.pageZoom;
}

/**
 * One step larger (1), smaller (-1), or back to the usual size (0). Returns
 * false when the writing page isn't showing, so the key can do its usual job.
 */
export function zoomPage(step: 1 | -1 | 0): boolean {
  const scroller = writingPage();
  if (!scroller) return false;
  const now = currentAppearance();
  const key = now.minimal ? "minimalZoom" : "pageZoom";
  const from = now[key];
  const to = step === 0 ? 1 : nextZoom(from, step);
  flashZoom();
  if (to === from) return true;
  // The words in the middle of the screen stay where they are while everything grows around them.
  const anchor = anchorIn(scroller);
  setAppearance({ [key]: to });
  if (anchor) scroller.scrollTop += anchor.element.getBoundingClientRect().top - anchor.top;
  return true;
}

function nextZoom(from: number, step: 1 | -1): number {
  if (step > 0) return PAGE_ZOOMS.find((zoom) => zoom > from + 0.001) ?? PAGE_ZOOMS[PAGE_ZOOMS.length - 1];
  return [...PAGE_ZOOMS].reverse().find((zoom) => zoom < from - 0.001) ?? PAGE_ZOOMS[0];
}

/** The paragraph a third of the way down the page, or the line being written on if it is in view. */
function anchorIn(scroller: HTMLElement): { element: Element; top: number } | null {
  const frame = scroller.getBoundingClientRect();
  const selection = document.getSelection();
  const caret = selection?.focusNode && scroller.contains(selection.focusNode) ? selection.focusNode : null;
  const caretBlock = caret ? (caret instanceof Element ? caret : caret.parentElement)?.closest("p, h1, h2, h3, h4, li, blockquote, hr") : null;
  if (caretBlock) {
    const top = caretBlock.getBoundingClientRect().top;
    if (top >= frame.top && top <= frame.bottom) return { element: caretBlock, top };
  }
  const hit = document.elementFromPoint(frame.left + frame.width / 2, frame.top + frame.height / 3);
  const element = hit && scroller.contains(hit) ? hit.closest("p, h1, h2, h3, h4, li, blockquote, hr, .chapter-head, .chapter-block") : null;
  return element ? { element, top: element.getBoundingClientRect().top } : null;
}

/* The zoom shows itself for a moment after each change. */
let shownUntil = 0;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

function flashZoom(): void {
  shownUntil = Date.now() + 1600;
  clearTimeout(timer);
  timer = setTimeout(() => {
    shownUntil = 0;
    for (const listener of listeners) listener();
  }, 1600);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useZoomFlash(): boolean {
  return useSyncExternalStore(subscribe, () => shownUntil > 0);
}

/** Ctrl and the mouse wheel (or a touchpad pinch) over the writing page. */
export function useWheelZoom(): void {
  useEffect(() => {
    let gathered = 0;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey || !(event.target instanceof Node)) return;
      const scroller = writingPage();
      if (!scroller?.contains(event.target)) return;
      event.preventDefault();
      // A wheel click is about 100; a pinch sends many small steps.
      gathered += event.deltaMode === 0 ? event.deltaY : event.deltaY * 40;
      if (Math.abs(gathered) < 60) return;
      zoomPage(gathered < 0 ? 1 : -1);
      gathered = 0;
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, []);
}
