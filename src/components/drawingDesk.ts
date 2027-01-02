import { t } from "../i18n";
import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";
import { createId } from "../model/ids";
import { addMap, updateMap, type WorldMap } from "../model/maps";
import { useStudio } from "../state/studio";

/** What the map maker and the chart maker share: undoing, keeping, and looking closer. */
const AUTOSAVE_MS = 1500;

export function useHistory<T extends object>(first: T) {
  const [drawing, setDrawing] = useState(first);
  const now = useRef(drawing);
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const lastEdit = useRef("");
  const show = (next: T) => {
    now.current = next;
    setDrawing(next);
  };
  /** Edits with the same key, one after the other, are undone together. */
  const edit = (change: Partial<T>, key = "") => {
    if (!key || key !== lastEdit.current) past.current = [...past.current, now.current].slice(-200);
    lastEdit.current = key;
    future.current = [];
    show({ ...now.current, ...change });
  };
  const settle = () => void (lastEdit.current = "");
  const step = (from: typeof past, to: typeof past): boolean => {
    const next = from.current.pop();
    if (!next) return false;
    to.current.push(now.current);
    settle();
    show(next);
    return true;
  };
  return { drawing, now, edit, settle, undo: () => step(past, future), redo: () => step(future, past), canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}

/** Saves what is being drawn as it changes, and its picture at the end. A new one joins the book with its first stroke. */
export function useKeeping<T extends { w: number; h: number }>({ mapId, first, drawing, now, changed, blocked, picture, kept: part, label, onClose }: { mapId: string | null; first: T; drawing: T; now: MutableRefObject<T>; changed: boolean; blocked: boolean; picture: (drawing: T) => Promise<Uint8Array>; kept: (drawing: T) => Partial<WorldMap>; label: string; onClose: (mapId: string | null) => void }) {
  const studio = useStudio();
  const [closing, setClosing] = useState(false);
  const session = useRef(`drawing:${createId("draw")}`);
  const id = useRef(mapId);
  const kept = useRef(first);
  const keeping = useRef<Promise<void>>(Promise.resolve());
  const actions = useRef(studio);
  actions.current = studio;
  const keep = (finish: boolean): Promise<void> => {
    keeping.current = keeping.current
      .catch(() => undefined)
      .then(async () => {
        const next = now.current;
        if (next === kept.current && !finish) return;
        if (next === first && !changed) return;
        const options = { label, coalesce: session.current, together: true };
        if (id.current && !finish) actions.current.changeProject((draft) => updateMap(draft, id.current!, { ...part(next), behind: true }), options);
        else {
          const image = await actions.current.storeImage(await picture(next), "image/jpeg");
          if (!image) throw new Error(t("no book"));
          const made = { image, w: next.w, h: next.h, ...part(next) };
          actions.current.changeProject((draft) => {
            if (id.current) return updateMap(draft, id.current, { ...made, behind: undefined });
            const added = addMap(draft, { ...made, name: "" });
            id.current = added.id;
            return added.project;
          }, options);
        }
        kept.current = next;
      });
    return keeping.current;
  };
  const keepNow = useRef(keep);
  keepNow.current = keep;
  useEffect(() => {
    if (drawing === kept.current || blocked) return;
    const timer = setTimeout(() => void keepNow.current(false).catch(() => undefined), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [drawing, blocked]);
  useEffect(() => {
    const leave = () => document.visibilityState === "hidden" && id.current && void keepNow.current(false).catch(() => undefined);
    document.addEventListener("visibilitychange", leave, true);
    return () => document.removeEventListener("visibilitychange", leave, true);
  }, []);
  const done = async () => {
    if (closing) return;
    if (blocked) return onClose(id.current);
    setClosing(true);
    try {
      await keep(true);
      onClose(id.current);
    } catch {
      setClosing(false);
      studio.notify(t("Couldn’t save the picture. Try again."));
    }
  };
  return { closing, done };
}

export function useZoom(stage: RefObject<HTMLElement | null>, canvas: RefObject<HTMLElement | null>, { w, h }: { w: number; h: number }) {
  const [zoom, setZoom] = useState(1);
  const [room, setRoom] = useState({ w: 800, h: 600 });
  useEffect(() => {
    const on = stage.current!;
    const look = new ResizeObserver(() => setRoom({ w: on.offsetWidth, h: on.offsetHeight }));
    look.observe(on);
    return () => look.disconnect();
  }, []);
  const fit = Math.min((room.w - 48) / w, (room.h - 48) / h);
  const scale = Math.max(0.05, fit * zoom);
  /** The place on the sheet that should stay under the pointer. */
  const anchor = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const zoomTo = (next: number, at?: { clientX: number; clientY: number }) => {
    const on = stage.current!;
    const view = on.getBoundingClientRect();
    const [px, py] = at ? [at.clientX - view.left, at.clientY - view.top] : [view.width / 2, view.height / 2];
    const to = Math.min(8, Math.max(1, next));
    if (to === zoom) return;
    const sheet = canvas.current!.getBoundingClientRect();
    const from = anchor.current ?? { x: (px + view.left - sheet.left) / sheet.width, y: (py + view.top - sheet.top) / sheet.height };
    anchor.current = { ...from, px: px + view.left, py: py + view.top };
    setZoom(to);
  };
  useLayoutEffect(() => {
    const at = anchor.current;
    anchor.current = null;
    if (!at) return;
    const sheet = canvas.current!.getBoundingClientRect();
    stage.current!.scrollBy(sheet.left + at.x * sheet.width - at.px, sheet.top + at.y * sheet.height - at.py);
  }, [zoom]);
  const wheel = useRef((_: WheelEvent) => {});
  wheel.current = (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    zoomTo(zoom * Math.exp(-event.deltaY / 400), event);
  };
  useEffect(() => {
    const on = stage.current!;
    const turn = (event: WheelEvent) => wheel.current(event);
    on.addEventListener("wheel", turn, { passive: false });
    return () => on.removeEventListener("wheel", turn);
  }, []);
  return { zoom, setZoom, zoomTo, scale };
}

/** Gives the desk the keyboard while it is open, and gives it back after. */
export function useDeskKeys(box: RefObject<HTMLElement | null>, keys: RefObject<(event: KeyboardEvent) => void>) {
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    const on = (event: KeyboardEvent) => keys.current(event);
    document.addEventListener("keydown", on);
    return () => {
      document.removeEventListener("keydown", on);
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
}
