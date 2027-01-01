import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { entriesOf } from "../model/bible";
import { movePiece, pieceAt, Push } from "../model/mapCoast";
import { anyTear, blankDrawing, distanceTo, drawOrder, FILLS, hasWater, INKS, type Fill, type Layer, layerOf, LAYERS, MAP_FONTS, mendedBy, MOST_RIPS, ownStampsOn, painted, PAPERS, reshaped, rubOn, SHAPES, SHEET, shifted, thin, TORN, type Edge, type LineKind, type MapDrawing, type MapItem, type MapStamp, type Rub, type Stroke } from "../model/mapDrawing";
import { isLaidOver, isWet, STAMP_GROUPS, STAMP_KINDS, stampIds, stampOf } from "../model/mapStamps";
import { addMap, maps, updateMap } from "../model/maps";
import { createId } from "../model/ids";
import { coastOf, drawnMap, familyOf, loadMapFont, lookOf, MapPainter, onStamp, prepare, trace, wordsSize } from "../state/mapPainter";
import { addOwnStamps, forgetStamps, loadOwnStamps, ownStamp, ownStampList, useOwnStamps } from "../state/ownStamps";
import { useStudio } from "../state/studio";
import { fitted } from "./Portrait";
import { Choice, Slider, Toggle } from "./controls";
import { CoastIcon, DropIcon, EraserIcon, EyeIcon, EyeOffIcon, ImageIcon, LayersIcon, FitIcon, LettersIcon, MountainIcon, MoveIcon, PlusIcon, RedoIcon, RiverIcon, SheetIcon, ShuffleIcon, TrashIcon, UndoIcon } from "./Icons";

const TOOLS = [
  ["sheet", "Sheet", SheetIcon],
  ["land", "Land", CoastIcon],
  ["color", "Color", DropIcon],
  ["stamps", "Stamps", MountainIcon],
  ["lines", "Lines", RiverIcon],
  ["words", "Words", LettersIcon],
  ["move", "Move", MoveIcon],
  ["erase", "Erase", EraserIcon],
  ["layers", "Layers", LayersIcon],
] as const;
type Tool = (typeof TOOLS)[number][0];
type Point = { x: number; y: number };

/** How fine the map is drawn while it is being worked on. */
const PREVIEW = 1800 / SHEET;
const AUTOSAVE_MS = 1500;
const percent = (value: number) => `${Math.round(value * 100)}%`;
const degrees = (value: number) => `${Math.round(value)}°`;
/** What the eraser works on, and what it does there. "whole" takes things away altogether. */
const RUBBING = [
  ["items", "Stamps"],
  ["coast", "Coast"],
  ["land", "Land"],
  ["water", "Water"],
] as const;
const RUBS = [
  ["erase", "Erase"],
  ["smudge", "Smudge"],
  ["blur", "Blur"],
  ["whole", "Whole"],
] as const;
type RubTool = (typeof RUBS)[number][0];
const COASTING = [
  ["land", "Land"],
  ["water", "Water"],
  ["push", "Push coast"],
] as const;
const LINE_WIDTHS: Record<LineKind, number> = { river: 9, road: 4, trail: 5, border: 4 };

function sizeOf(item: MapItem): { w: number; h: number } | null {
  if (item.kind === "words") return wordsSize(item);
  if (item.kind === "line") return null;
  const look = lookOf(item.stamp);
  return look && { w: look.w * item.size, h: look.h * item.size };
}

/** Whether a point is on an item, or within `near` of it. */
function touches(item: MapItem, { x, y }: Point, near: number): boolean {
  if (item.kind === "line") return distanceTo(item.at, x, y) <= item.wide / 2 + near;
  const size = sizeOf(item);
  if (!size) return false;
  const turn = (-(item.turn ?? 0) * Math.PI) / 180;
  const [dx, dy] = [x - item.x, y - item.y];
  const [ax, ay] = [dx * Math.cos(turn) - dy * Math.sin(turn), dx * Math.sin(turn) + dy * Math.cos(turn)];
  if (Math.abs(ax) > size.w / 2 + near || Math.abs(ay) > size.h / 2 + near) return false;
  return item.kind !== "stamp" || onStamp(item, (ax / item.size) * (item.flip ? -1 : 1), ay / item.size);
}

/** The topmost thing under a point. */
function itemAt({ items: all, layers }: MapDrawing, point: Point, near: number): number {
  const items = all.filter((item) => !layers?.[layerOf(item)]?.hidden);
  const top = drawOrder(items, (stamp) => stamp.y + (sizeOf(stamp)?.h ?? 0) / 2, isLaidOver).reverse().find((item) => touches(item, point, near));
  return top ? all.indexOf(top) : -1;
}

/** Draws a map, or goes on with one. `mapId` is null for a new one, which joins the book with its first stroke. */
export function MapMaker({ mapId, onClose }: { mapId: string | null; onClose: (mapId: string | null) => void }) {
  const studio = useStudio();
  const own = useOwnStamps();
  const project = studio.project!;
  const [first] = useState(() => (mapId && maps(project).find((map) => map.id === mapId)?.drawing) || blankDrawing());
  const [drawing, setDrawing] = useState(first);
  const now = useRef(drawing);
  const past = useRef<MapDrawing[]>([]);
  const future = useRef<MapDrawing[]>([]);
  const lastEdit = useRef("");
  const [tool, setTool] = useState<Tool>(mapId ? "move" : "land");
  const [picked, pickItem] = useState(-1);
  /** A point on the land or water that was picked, which finds it again after it has changed. */
  const [landAt, setLandAt] = useState<Point | null>(null);
  const setPicked = (index: number) => {
    pickItem(index);
    setLandAt(null);
  };
  const [zoom, setZoom] = useState(1);
  const [broken, setBroken] = useState(false);
  const [closing, setClosing] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [coasting, setCoasting] = useState<(typeof COASTING)[number][0]>("land");
  const [shape, setShape] = useState<"brush" | "outline">("brush");
  const [filled, setFilled] = useState<"in" | "out">("in");
  const [brush, setBrush] = useState(260);
  const [stamping, setStamping] = useState(lastStamps);
  const { ids: chosen, spread } = stamping.by[stamping.kind] ?? firstStamps(stamping.kind);
  const stampSize = stamping.size;
  useEffect(() => localStorage.setItem(STAMPS_KEY, JSON.stringify(stamping)), [stamping]);
  const [lineKind, setLineKind] = useState<LineKind>("river");
  const [lineWide, setLineWide] = useState(LINE_WIDTHS.river);
  const [rubbing, setRubbing] = useState<(typeof RUBBING)[number][0]>("items");
  const [rubAs, setRub] = useState<RubTool>("erase");
  const rub = rubbing === "coast" && rubAs === "whole" ? "erase" : rubAs;
  /** The brush lays down water, or else land. */
  const filling = tool === "land" ? coasting !== "push" : tool === "erase" && (rubbing === "land" || rubbing === "water");
  const water = tool === "erase" ? rubbing === "land" : coasting === "water";
  const [rubWide, setRubWide] = useState(90);
  const [rubMuch, setRubMuch] = useState({ erase: 1, smudge: 0.7, blur: 0.5 });
  const [font, setFont] = useState<string>(MAP_FONTS[0][0]);
  const [wordSize, setWordSize] = useState(80);

  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<SVGPathElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const painter = useMemo(() => new MapPainter(PREVIEW), []);

  useEffect(() => void loadOwnStamps().then(() => setLoaded(true)), []);
  const missing = useMemo(() => (loaded ? ownStampsOn(drawing).filter((id) => !ownStamp(id)) : []), [drawing, own, loaded]);

  /* ---------- Changing the drawing ---------- */

  const show = (next: MapDrawing) => {
    now.current = next;
    setDrawing(next);
  };
  /** Edits with the same key, one after the other, are undone together. */
  const edit = (change: Partial<MapDrawing>, key = "") => {
    if (!key || key !== lastEdit.current) past.current = [...past.current, now.current].slice(-200);
    lastEdit.current = key;
    future.current = [];
    show({ ...now.current, ...change });
  };
  const step = (from: typeof past, to: typeof past) => {
    const next = from.current.pop();
    if (!next) return;
    to.current.push(now.current);
    lastEdit.current = "";
    setPicked(-1);
    show(next);
  };
  /** What is added shows, even if its layer was hidden. */
  const showing = (layer: Layer): Partial<MapDrawing> => {
    const { layers } = now.current;
    return layers?.[layer]?.hidden ? { layers: { ...layers, [layer]: { much: layers[layer]!.much } } } : {};
  };
  const undo = () => step(past, future);
  const redo = () => step(future, past);
  const item = drawing.items[picked] as MapItem | undefined;
  const editItem = (change: Partial<MapItem>, key = "") => edit({ items: now.current.items.map((one, index) => (index === picked ? ({ ...one, ...change } as MapItem) : one)) }, key && `${key}:${picked}`);
  const coast = useMemo(() => (landAt ? coastOf(drawing) : []), [drawing, landAt]);
  const piece = useMemo(() => landAt && pieceAt(coast, landAt.x, landAt.y), [coast, landAt]);
  const carry = (rings: Stroke[], from: Stroke[] | null, dx: number, dy: number, key = "") => {
    edit(movePiece(now.current, rings, from, dx, dy), key);
    if (from) setLandAt((at) => at && { x: at.x + dx, y: at.y + dy });
  };
  const removePiece = () => {
    edit({ strokes: coast.filter((ring) => !piece!.includes(ring)) });
    setLandAt(null);
  };
  const removeItem = () => {
    edit({ items: now.current.items.filter((_, index) => index !== picked) });
    setPicked(-1);
  };

  /* ---------- Keeping it ---------- */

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
        if (next === first && past.current.length === 0) return;
        const options = { label: "drawing on a map", coalesce: session.current, together: true };
        if (id.current && !finish) actions.current.changeProject((draft) => updateMap(draft, id.current!, { drawing: next, behind: true }), options);
        else {
          const image = await actions.current.storeImage(await drawnMap(next), "image/jpeg");
          if (!image) throw new Error("no book");
          const made = { image, w: next.w, h: next.h, drawing: next };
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
    if (drawing === kept.current || missing.length) return;
    const timer = setTimeout(() => void keepNow.current(false).catch(() => undefined), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [drawing, missing]);
  useEffect(() => {
    const leave = () => document.visibilityState === "hidden" && id.current && void keepNow.current(false).catch(() => undefined);
    document.addEventListener("visibilitychange", leave, true);
    return () => document.removeEventListener("visibilitychange", leave, true);
  }, []);
  const done = async () => {
    if (closing) return;
    // Without all its stamps here, the picture it has is better than one that could be made.
    if (missing.length) return onClose(id.current);
    setClosing(true);
    try {
      await keep(true);
      onClose(id.current);
    } catch {
      setClosing(false);
      studio.notify("Couldn’t save the map’s picture. Try again.");
    }
  };

  /* ---------- Showing it ---------- */

  useEffect(() => {
    if (!loaded) return;
    let old = false;
    let frame = 0;
    prepare(drawing).then(
      () => {
        if (old) return;
        frame = requestAnimationFrame(() => {
          if (canvas.current) painter.paint(canvas.current, drawing);
          setBroken(false);
        });
      },
      () => !old && setBroken(true),
    );
    return () => {
      old = true;
      cancelAnimationFrame(frame);
    };
  }, [drawing, painter, own, loaded]);

  const [room, setRoom] = useState({ w: 800, h: 600 });
  useEffect(() => {
    const on = stage.current!;
    const look = new ResizeObserver(() => setRoom({ w: on.offsetWidth, h: on.offsetHeight }));
    look.observe(on);
    return () => look.disconnect();
  }, []);
  const fit = Math.min((room.w - 48) / drawing.w, (room.h - 48) / drawing.h);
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

  /* ---------- Keys ---------- */

  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (event) => {
    // The book behind this has keys of its own.
    event.stopPropagation();
    const target = event.target as HTMLElement;
    const typing = target.matches("input:not([type=range]), select, textarea");
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (key === "escape") {
      event.preventDefault();
      if (typing) target.blur();
      else if (picked >= 0 || landAt) setPicked(-1);
      else void done();
    } else if (typing) return;
    else if (mod && (key === "y" || (key === "z" && event.shiftKey))) (event.preventDefault(), redo());
    else if (mod && key === "z") (event.preventDefault(), undo());
    else if (mod && ["=", "+", "-", "0"].includes(key)) (event.preventDefault(), zoomTo(key === "0" ? 1 : key === "-" ? zoom / 1.25 : zoom * 1.25));
    else if ((item || piece) && (key === "delete" || key === "backspace")) (event.preventDefault(), item ? removeItem() : removePiece());
    else if ((item || piece) && key.startsWith("arrow") && !target.matches("input")) {
      event.preventDefault();
      const by = event.shiftKey ? 40 : 6;
      const [dx, dy] = [key === "arrowleft" ? -by : key === "arrowright" ? by : 0, key === "arrowup" ? -by : key === "arrowdown" ? by : 0];
      if (item) editItem(shifted(item, dx, dy), "nudge");
      else carry(coast, piece, dx, dy, "nudge land");
    }
  };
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

  /* ---------- The pointer ---------- */

  const spot = (event: { clientX: number; clientY: number }): Point => {
    const sheet = canvas.current!.getBoundingClientRect();
    return { x: ((event.clientX - sheet.left) / sheet.width) * drawing.w, y: ((event.clientY - sheet.top) / sheet.height) * drawing.h };
  };
  const showRings = (rings: Stroke[]) => {
    live.current?.setAttribute("d", rings.map(({ at }) => `M${at.join(" ")}Z`).join(""));
    live.current?.setAttribute("stroke-width", String(2.5 / scale));
  };
  const gesture = useRef<{ move: (point: Point, event: PointerEvent) => void; end?: () => void } | null>(null);
  const showLive = (at: number[], wide: number) => {
    const path = at.reduce((text, value, index) => text + (index === 0 ? "M" : index % 2 ? " " : " L") + Math.round(value), "");
    live.current?.setAttribute("d", at.length === 2 ? `${path} l 0.1 0` : path);
    live.current?.setAttribute("stroke-width", String(wide));
  };
  const freehand = (from: Point, wide: number, finish: (at: number[]) => void) => {
    const at = [from.x, from.y];
    showLive(at, wide);
    return {
      move: ({ x, y }: Point) => {
        if (Math.hypot(x - at[at.length - 2], y - at[at.length - 1]) < 4) return;
        at.push(x, y);
        showLive(at, wide);
      },
      end: () => {
        live.current?.setAttribute("d", "");
        finish(at);
      },
    };
  };
  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (gesture.current || !loaded || missing.length) return;
    const point = spot(event);
    const near = 6 / scale;
    // The keys go to what is on the map, unless this asks for words.
    box.current?.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.button === 1) {
      event.preventDefault();
      gesture.current = { move: (_, { movementX, movementY }) => stage.current!.scrollBy(-movementX, -movementY) };
      return;
    }
    if (event.button !== 0) return;
    lastEdit.current = "";
    if (tool === "layers") {
      const from = now.current.reference;
      if (!from || from.hidden) return;
      gesture.current = { move: ({ x, y }) => edit({ reference: { ...from, x: Math.round(from.x + x - point.x), y: Math.round(from.y + y - point.y) } }, `reference:${event.timeStamp}`) };
    } else if (tool === "land" && coasting === "push") {
      const before = coastOf(now.current);
      const pushing = new Push(before);
      const way = [point.x, point.y];
      gesture.current = {
        move: ({ x, y }) => {
          pushing.move(way[way.length - 2], way[way.length - 1], x, y, brush);
          way.push(x, y);
          showRings(pushing.rings);
        },
        end: () => {
          live.current?.setAttribute("d", "");
          const { rings } = pushing;
          if (rings.some((ring, index) => ring !== before[index])) edit({ strokes: rings, ...mendedBy(now.current, { wide: brush, at: thin(way, brush / 16) }), ...showing("land") });
        },
      };
    } else if (tool === "land" && shape === "outline") {
      gesture.current = freehand(point, 4 / scale, (at) => {
        // A click isn't an outline.
        if (at.length < 8) return;
        edit({ ...painted(now.current, { ...(water ? { water: true as const } : {}), wide: 4, at: thin(at, 8), shape: filled }), ...showing("land") });
      });
    } else if (filling) {
      // There is nothing to rub out of an empty sheet.
      if (tool === "erase" && !now.current.strokes.length) return;
      const wide = tool === "erase" ? rubWide : brush;
      gesture.current = freehand(point, wide, (at) => {
        const stroke: Stroke = { ...(water ? { water: true as const } : {}), wide, at: thin(at, Math.max(5, wide / 16)) };
        edit({ ...painted(now.current, stroke), ...showing("land") });
      });
    } else if (tool === "lines") {
      gesture.current = freehand(point, lineWide, (at) => at.length > 4 && edit({ items: [...now.current.items, { kind: "line", line: lineKind, wide: lineWide, at: thin(at, 12) }], ...showing("lines") }));
    } else if (tool === "stamps") {
      setPicked(-1);
      if (!chosen.length) return;
      const put: MapStamp[] = [];
      const place = (x: number, y: number) => {
        const stamp = chosen[Math.floor(Math.random() * chosen.length)];
        const look = lookOf(stamp);
        if (!look) return;
        const size = stampSize * (chosen.length > 1 ? 0.88 + Math.random() * 0.24 : 1);
        if (put.some((other) => ((other.x - x) / (look.w * stampSize * 0.72)) ** 2 + ((other.y - y) / (look.h * stampSize * 0.6)) ** 2 < 1)) return;
        const added: MapStamp = { kind: "stamp", stamp, x: Math.round(x), y: Math.round(y), size: Math.round(size * 100) / 100 };
        put.push(added);
        edit({ items: [...now.current.items, added], ...showing("stamps") }, `stamp:${event.timeStamp}`);
      };
      place(point.x, point.y);
      let last = point;
      gesture.current = {
        move: (to) => {
          const far = Math.hypot(to.x - last.x, to.y - last.y);
          // A hand that shakes a little while clicking isn't scattering.
          if (far < 14) return;
          const tries = Math.min(40, 1 + Math.round((spread * far) / 2500));
          for (let i = 0; i < tries; i += 1) {
            const [along, angle, out] = [Math.random(), Math.random() * 2 * Math.PI, Math.sqrt(Math.random()) * (spread / 2)];
            place(last.x + (to.x - last.x) * along + Math.cos(angle) * out, last.y + (to.y - last.y) * along + Math.sin(angle) * out);
          }
          last = to;
        },
        // One put down by itself can be turned and sized where it is.
        end: () => put.length === 1 && setPicked(now.current.items.length - 1),
      };
    } else if (tool === "erase" && rubbing === "coast") {
      const before = now.current.coastRubs ?? [];
      const at = [Math.round(point.x), Math.round(point.y)];
      const work = () => now.current.strokes.length > 0 && edit({ coastRubs: [...before, { how: rub as Rub["how"], much: rubMuch[rub as Rub["how"]], wide: rubWide, at: [...at] }] }, `rub:${event.timeStamp}`);
      if (rub !== "smudge") work();
      gesture.current = {
        move: ({ x, y }) => {
          if (Math.hypot(x - at[at.length - 2], y - at[at.length - 1]) < Math.max(4, rubWide / 12)) return;
          at.push(Math.round(x), Math.round(y));
          work();
        },
      };
    } else if (tool === "erase" && rub !== "whole") {
      const before = now.current.items;
      const sizes = new Map(before.flatMap((one) => (one.kind === "stamp" ? [[one, lookOf(one.stamp)] as const] : [])));
      const at = [point.x, point.y];
      const pass: Rub = { how: rub, much: rubMuch[rub], wide: rubWide, at };
      const work = () => {
        let hit = false;
        const items = before.map((one) => {
          const size = one.kind === "stamp" && sizes.get(one);
          const on = size && rubOn(one as MapStamp, size, pass);
          if (!on) return one;
          hit = true;
          return { ...one, rubs: [...((one as MapStamp).rubs ?? []), on] } as MapItem;
        });
        if (hit) edit({ items }, `rub:${event.timeStamp}`);
      };
      if (rub !== "smudge") work();
      gesture.current = {
        move: ({ x, y }) => {
          if (Math.hypot(x - at[at.length - 2], y - at[at.length - 1]) < Math.max(3, rubWide / 20)) return;
          at.push(x, y);
          work();
        },
      };
    } else if (tool === "erase") {
      const take = (at: Point) => {
        const index = itemAt(now.current, at, near);
        if (index >= 0) edit({ items: now.current.items.filter((_, one) => one !== index) }, `erase:${event.timeStamp}`);
      };
      take(point);
      gesture.current = { move: take };
    } else if (tool === "move" || tool === "words") {
      const index = itemAt(now.current, point, near);
      if (tool === "words" && now.current.items[index]?.kind !== "words") {
        if (picked >= 0) return setPicked(-1);
        edit({ items: [...now.current.items, { kind: "words", text: "New place", x: Math.round(point.x), y: Math.round(point.y), size: wordSize, font }], ...showing("words") });
        setPicked(now.current.items.length - 1);
        return;
      }
      setPicked(index);
      if (index < 0) {
        if (!now.current.strokes.length || now.current.layers?.land?.hidden) return;
        const rings = coastOf(now.current);
        const from = pieceAt(rings, point.x, point.y);
        if (from) setLandAt(point);
        let to = point;
        gesture.current = {
          move: (at) => {
            if (to === point && Math.hypot(at.x - point.x, at.y - point.y) < near) return;
            if (to === point) showRings(from ?? rings);
            to = at;
            live.current?.setAttribute("transform", `translate(${to.x - point.x} ${to.y - point.y})`);
          },
          end: () => {
            live.current?.setAttribute("d", "");
            live.current?.removeAttribute("transform");
            if (to !== point) carry(rings, from, to.x - point.x, to.y - point.y);
          },
        };
        return;
      }
      const from = now.current.items[index];
      let started = false;
      gesture.current = {
        move: ({ x, y }) => {
          if (!started && Math.hypot(x - point.x, y - point.y) < near) return;
          started = true;
          const next = shifted(from, x - point.x, y - point.y);
          edit({ items: now.current.items.map((one, at) => (at === index ? ({ ...one, ...next } as MapItem) : one)) }, `move:${event.timeStamp}`);
        },
      };
    }
  };
  const release = () => {
    gesture.current?.end?.();
    gesture.current = null;
    lastEdit.current = "";
  };
  /** What the handles are on: the thing that was picked, or the picture to draw over. */
  const reference = drawing.reference;
  const referring = tool === "layers" && !!reference && !reference.hidden;
  const held = referring ? reference : item && item.kind !== "line" ? item : null;
  const editHeld = (change: { size?: number; turn?: number }, key: string) => {
    if (!referring) return editItem("size" in change ? { size: sized(item!, change.size!) } : change, key);
    edit({ reference: { ...now.current.reference!, ...change, ...("size" in change ? { size: Math.min(20, Math.max(0.05, change.size!)) } : {}) } }, key);
  };
  const resize = (event: PointerEvent<SVGCircleElement>) => {
    if (!held) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const from = spot(event);
    const start = Math.max(1, Math.hypot(from.x - held.x, from.y - held.y));
    gesture.current = { move: ({ x, y }) => editHeld({ size: (held.size * Math.hypot(x - held.x, y - held.y)) / start }, `size:${event.timeStamp}`) };
  };
  const rotate = (event: PointerEvent<SVGCircleElement>) => {
    if (!held) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      move: ({ x, y }, { shiftKey }) => {
        const angle = (Math.atan2(x - held.x, held.y - y) * 180) / Math.PI;
        // Settles upright when it is nearly so. Shift turns it in even steps.
        const turn = shiftKey ? Math.round(angle / 15) * 15 : Math.abs(angle) < 3 ? 0 : Math.round(angle);
        editHeld({ turn: turn || undefined }, `turn:${event.timeStamp}`);
      },
    };
  };
  const track = (event: PointerEvent) => {
    const point = spot(event);
    ring.current?.setAttribute("cx", String(point.x));
    ring.current?.setAttribute("cy", String(point.y));
    gesture.current?.move(point, event);
  };
  const ringWide = tool === "land" ? (coasting !== "push" && shape === "outline" ? 0 : brush) : tool === "stamps" && spread ? spread : tool === "erase" && (rub !== "whole" || rubbing !== "items") ? rubWide : 0;
  const outline = referring ? { w: reference.w * reference.size, h: reference.h * reference.size } : item && sizeOf(item);
  const under = reference && !reference.hidden ? studio.assetUrls[reference.image] : undefined;

  return createPortal(
    <div ref={box} className="map-maker" role="dialog" aria-modal="true" aria-label="Map maker" tabIndex={-1}>
      <div className="mm-top">
        <button type="button" className="icon-button" aria-label="Undo" title="Undo" disabled={!past.current.length} onClick={undo}>
          <UndoIcon />
        </button>
        <button type="button" className="icon-button" aria-label="Redo" title="Redo" disabled={!future.current.length} onClick={redo}>
          <RedoIcon />
        </button>
        <span className="spacer" />
        <button type="button" className="ghost icon-button" aria-label="Zoom out" title="Zoom out" disabled={zoom <= 1} onClick={() => zoomTo(zoom / 1.25)}>
          −
        </button>
        <span className="mm-zoom">{percent(zoom)}</span>
        <button type="button" className="ghost icon-button" aria-label="Zoom in" title="Zoom in" disabled={zoom >= 8} onClick={() => zoomTo(zoom * 1.25)}>
          <PlusIcon size={15} />
        </button>
        <button type="button" className="icon-button" aria-label="Show the whole map" title="Show the whole map" onClick={() => setZoom(1)}>
          <FitIcon size={16} />
        </button>
        <button type="button" className="primary" disabled={closing} onClick={() => void done()}>
          {closing ? "Saving…" : "Done"}
        </button>
      </div>
      <div className="mm-tools" role="radiogroup" aria-label="Tools">
        {TOOLS.map(([name, label, Icon]) => (
          <button key={name} type="button" role="radio" aria-checked={tool === name} className={tool === name ? "on" : ""} onClick={() => (setTool(name), setPicked(-1))}>
            <Icon size={20} />
            {label}
          </button>
        ))}
      </div>
      <div className="mm-panel">
        {missing.length > 0 ? (
          <Missing count={missing.length} onDrop={() => edit({ items: drawing.items.filter((one) => one.kind !== "stamp" || !missing.includes(one.stamp)) })} />
        ) : tool === "sheet" ? (
          <SheetPanel drawing={drawing} edit={edit} />
        ) : tool === "land" ? (
          <>
            <Modes label="Draw" value={coasting} options={COASTING} off={drawing.strokes.length ? [] : ["push"]} onChange={setCoasting} />
            {coasting !== "push" && <Choice label="With" value={shape} options={[["brush", "Brush"], ["outline", "Outline"]]} onChange={setShape} />}
            {coasting !== "push" && shape === "outline" ? <Choice label="Fill" value={filled} options={[["in", "Inside"], ["out", "Outside"]]} onChange={setFilled} /> : <Slider label="Size" value={brush} min={20} max={700} step={10} format={String} onChange={setBrush} />}
          </>
        ) : tool === "color" ? (
          <ColorPanel drawing={drawing} edit={edit} />
        ) : tool === "stamps" ? (
          <StampPanel stamping={stamping} onChange={setStamping} loaded={loaded} />
        ) : tool === "lines" ? (
          <>
            <label className="bible-field">
              <span>Kind</span>
              <select
                value={lineKind}
                onChange={(event) => {
                  const kind = event.target.value as LineKind;
                  setLineKind(kind);
                  setLineWide(LINE_WIDTHS[kind]);
                }}
              >
                <option value="river">River</option>
                <option value="road">Road</option>
                <option value="trail">Trail</option>
                <option value="border">Border</option>
              </select>
            </label>
            <Slider label="Width" value={lineWide} min={2} max={40} step={1} format={String} onChange={setLineWide} />
            {lineKind === "river" && <p className="muted small">Start at the source.</p>}
          </>
        ) : tool === "erase" ? (
          <>
            <Modes label="Erase" value={rubbing} options={RUBBING} off={drawing.strokes.length ? [] : ["coast", "land", "water"]} onChange={setRubbing} />
            {!filling && <Modes label="How" value={rub} options={rubbing === "coast" ? RUBS.slice(0, 3) : RUBS} onChange={setRub} />}
            {(filling || rub !== "whole") && <Slider label="Size" value={rubWide} min={10} max={700} step={10} format={String} onChange={setRubWide} />}
            {!filling && rub !== "whole" && <Slider label="Strength" value={rubMuch[rub]} min={0.05} max={1} step={0.05} format={percent} onChange={(value) => setRubMuch({ ...rubMuch, [rub]: value })} />}
            {rubbing === "coast" && drawing.coastRubs && (
              <button type="button" className="ghost small" onClick={() => edit({ coastRubs: undefined })}>
                <UndoIcon size={14} /> Restore coast
              </button>
            )}
          </>
        ) : tool === "layers" ? (
          <LayersPanel drawing={drawing} edit={edit} />
        ) : item ? (
          <ItemPanel
            key={picked}
            item={item}
            watered={!!drawing.waterFill}
            places={entriesOf(project, "place").map((entry) => entry.name.trim()).filter(Boolean)}
            fresh={tool === "words"}
            edit={(change, key) => {
              editItem(change, key);
              if ("font" in change && change.font) setFont(change.font);
              if (item.kind === "words" && "size" in change && change.size) setWordSize(change.size);
            }}
            onRemove={removeItem}
          />
        ) : piece ? (
          <button type="button" className="ghost small" onClick={removePiece}>
            <TrashIcon size={14} /> Remove {piece[0].water ? "water" : "land"}
          </button>
        ) : (
          <p className="muted small">{tool === "words" ? "Click the map to add words." : "Drag anything to move it."}</p>
        )}
        {broken && <p className="danger-text small">Some of the map couldn’t be loaded.</p>}
      </div>
      <div ref={stage} className="mm-stage">
        <div
          className={`mm-sheet ${tool}`}
          style={{ width: drawing.w * scale, height: drawing.h * scale }}
          onMouseDown={(event) => event.preventDefault()}
          onPointerDown={press}
          onPointerMove={track}
          onPointerUp={release}
          onPointerCancel={release}
        >
          {under && (
            <img
              className="mm-under"
              src={under}
              alt=""
              draggable={false}
              style={{ width: reference!.w * reference!.size * scale, height: reference!.h * reference!.size * scale, left: reference!.x * scale, top: reference!.y * scale, opacity: reference!.much, transform: `translate(-50%, -50%) rotate(${reference!.turn ?? 0}deg)` }}
            />
          )}
          <canvas ref={canvas} aria-label="The map" role="img" style={under ? { opacity: reference!.map } : undefined} />
          <svg viewBox={`0 0 ${drawing.w} ${drawing.h}`} aria-hidden="true">
            <path ref={live} className={tool === "move" || (tool === "land" && (coasting === "push" || shape === "outline")) ? "live coast" : filling ? (water ? "live water" : "live land") : "live"} />
            {ringWide > 0 && <circle ref={ring} className="ring" r={ringWide / 2} cx={-9999} cy={-9999} />}
            {piece && <path className="picked piece" d={piece.map(({ at }) => `M${at.join(" ")}Z`).join("")} />}
            {item?.kind === "line" && <path className="picked-line" d={linePath(item.at)} />}
            {held && outline && (
              <g transform={`translate(${held.x} ${held.y}) rotate(${held.turn ?? 0})`}>
                <rect className="picked" x={-outline.w / 2} y={-outline.h / 2} width={outline.w} height={outline.h} />
                <line className="picked-line" y1={-outline.h / 2} y2={-outline.h / 2 - 24 / scale} />
                <circle className="grip turn" cy={-outline.h / 2 - 24 / scale} r={7 / scale} onPointerDown={rotate} />
                <circle className="grip" cx={outline.w / 2} cy={outline.h / 2} r={7 / scale} onPointerDown={resize} />
              </g>
            )}
          </svg>
        </div>
      </div>
    </div>,
    document.body,
  );
}

const sized = (item: MapItem, size: number) => (item.kind === "words" ? Math.round(Math.min(400, Math.max(20, size))) : Math.round(Math.min(5, Math.max(0.2, size)) * 100) / 100);
function linePath(at: number[]): string {
  let path = "";
  const say = (name: string) => (...values: number[]) => void (path += `${name}${values.map(Math.round).join(" ")}`);
  trace({ moveTo: say("M"), lineTo: say("L"), quadraticCurveTo: say("Q") } as unknown as Path2D, at);
  return path;
}

/** Every kind of lettering, each written in itself. */
function Lettering({ value, onChange }: { value: string; onChange: (font: string) => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    for (const [id] of MAP_FONTS) void loadMapFont(id).catch(() => undefined);
    const on = list.current?.querySelector<HTMLElement>(".on");
    if (on) list.current!.scrollTop = on.offsetTop - list.current!.offsetTop - 40;
  }, []);
  return (
    <div ref={list} className="mm-fonts" role="radiogroup" aria-label="Lettering">
      {MAP_FONTS.map(([id, name]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} aria-label={name} className={value === id ? "on" : ""} style={{ fontFamily: `"${familyOf(id)}", Georgia, serif` }} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** A row of things to do, one at a time, as wide as the panel. */
function Modes<T extends string>({ label, value, options, off = [], onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; off?: T[]; onChange: (value: T) => void }) {
  return (
    <div className="segmented mm-modes" role="radiogroup" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? "on" : ""} disabled={off.includes(id)} title={id === "whole" ? "Takes whole stamps, lines, and words" : undefined} onClick={() => onChange(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

function ColorPanel({ drawing, edit }: { drawing: MapDrawing; edit: (change: Partial<MapDrawing>, key?: string) => void }) {
  return (
    <>
      <div className="setting-line">
        <span className="setting-label">Ink</span>
        <div className="mm-inks" role="radiogroup" aria-label="Ink">
          {INKS.map(([color, name]) => (
            <button key={color} type="button" role="radio" aria-checked={drawing.ink === color} aria-label={name} title={name} className={drawing.ink === color ? "on" : ""} style={{ background: color }} onClick={() => edit({ ink: color })} />
          ))}
        </div>
      </div>
      <FillPicker label="Land" from={FILLS.land} fill={drawing.landFill} onChange={(landFill, key) => edit({ landFill }, key)} />
      <FillPicker label="Water" from={FILLS.water} fill={drawing.waterFill} onChange={(waterFill, key) => edit({ waterFill }, key)} />
      <Toggle checked={drawing.sea === "lines"} onChange={(on) => edit({ sea: on ? "lines" : "plain" })} label="Sea lines" />
    </>
  );
}

function FillPicker({ label, from, fill, onChange }: { label: string; from: readonly (readonly [string, string])[]; fill: Fill | undefined; onChange: (fill: Fill | undefined, key?: string) => void }) {
  const own = fill && !from.some(([color]) => color === fill.color);
  const much = fill?.much ?? 1;
  return (
    <>
      <div className="setting-line">
        <span className="setting-label">{label}</span>
        <div className="mm-inks" role="radiogroup" aria-label={label}>
          <button type="button" role="radio" aria-checked={!fill} aria-label="None" title="None" className={fill ? "none" : "none on"} onClick={() => onChange(undefined)} />
          {from.map(([color, name]) => (
            <button key={color} type="button" role="radio" aria-checked={fill?.color === color} aria-label={name} title={name} className={fill?.color === color ? "on" : ""} style={{ background: color }} onClick={() => onChange({ color, much })} />
          ))}
          <input type="color" aria-label={`${label}: your own`} title="Your own" className={own ? "on" : ""} value={fill?.color ?? from[0][0]} onChange={(event) => onChange({ color: event.target.value, much }, label)} />
        </div>
      </div>
      {fill && <Slider label="Strength" value={fill.much} min={0.1} max={1} step={0.05} format={percent} onChange={(value) => onChange({ ...fill, much: value }, `${label} strength`)} />}
    </>
  );
}

function LayersPanel({ drawing, edit }: { drawing: MapDrawing; edit: (change: Partial<MapDrawing>, key?: string) => void }) {
  const studio = useStudio();
  const input = useRef<HTMLInputElement>(null);
  const { reference, layers } = drawing;
  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { bytes, mime } = await fitted(file, 2400);
      const bitmap = await createImageBitmap(new Blob([bytes.slice()], { type: mime }));
      const fit = Math.min(drawing.w / bitmap.width, drawing.h / bitmap.height);
      const [w, h] = [Math.round(bitmap.width * fit), Math.round(bitmap.height * fit)];
      bitmap.close();
      const image = await studio.storeImage(bytes, mime);
      if (image) edit({ reference: { image, x: drawing.w / 2, y: drawing.h / 2, w, h, size: 1, much: 1, map: reference?.map ?? 0.5 } });
    } catch {
      studio.notify("Couldn’t read that picture. Try another.");
    }
  };
  const change = (next: Partial<NonNullable<typeof reference>>, key?: string) => edit({ reference: { ...reference!, ...next } }, key);
  return (
    <>
      {LAYERS.map(([id, name]) => {
        const { much = 1, hidden } = layers?.[id] ?? {};
        const set = (look: { much: number; hidden?: true }, key?: string) => edit({ layers: { ...layers, [id]: look } }, key);
        return (
          <div key={id} className="mm-layer">
            <Eye name={name} hidden={hidden} onClick={() => set(hidden ? { much } : { much, hidden: true })} />
            <Slider label={name} value={much} min={0.05} max={1} step={0.05} format={percent} onChange={(value) => set({ much: value, ...(hidden ? { hidden } : {}) }, `layer:${id}`)} />
          </div>
        );
      })}
      <div className="mm-reference">
        {reference ? (
          <>
            <div className="mm-layer">
              <Eye name="Reference" hidden={reference.hidden} onClick={() => change({ hidden: reference.hidden ? undefined : true })} />
              <Slider label="Reference" value={reference.much} min={0} max={1} step={0.05} format={percent} onChange={(much) => change({ much }, "reference much")} />
            </div>
            {!reference.hidden && <Slider label="Map" value={reference.map} min={0} max={1} step={0.05} format={percent} onChange={(map) => change({ map }, "reference map")} />}
            <div className="mm-two">
              <button type="button" className="ghost small" onClick={() => input.current?.click()}>
                <ImageIcon size={14} /> Replace
              </button>
              <button type="button" className="ghost small" onClick={() => edit({ reference: undefined })}>
                <TrashIcon size={14} /> Remove
              </button>
            </div>
          </>
        ) : (
          <button type="button" title="Shows only while you draw" onClick={() => input.current?.click()}>
            <ImageIcon size={16} /> Trace a picture
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            void pick(file);
          }}
        />
      </div>
    </>
  );
}

function Eye({ name, hidden, onClick }: { name: string; hidden?: boolean; onClick: () => void }) {
  const label = `${hidden ? "Show" : "Hide"} ${name.toLowerCase()}`;
  return (
    <button type="button" className="ghost icon-button" aria-label={label} title={label} onClick={onClick}>
      {hidden ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
    </button>
  );
}

function SheetPanel({ drawing, edit }: { drawing: MapDrawing; edit: (change: Partial<MapDrawing>, key?: string) => void }) {
  const { paper } = drawing;
  const change = (next: Partial<MapDrawing["paper"]>, key?: string) => edit({ paper: { ...paper, ...next } }, key);
  const shape = SHAPES.find(([, , w, h]) => w === drawing.w && h === drawing.h)?.[0] ?? "";
  return (
    <>
      <div className="mm-papers" role="radiogroup" aria-label="Paper">
        {PAPERS.map(([id, name]) => (
          <button key={id} type="button" role="radio" aria-checked={paper.sheet === id} className={paper.sheet === id ? "on" : ""} onClick={() => change({ sheet: id })}>
            <img src={`/maps/paper/${id}-small.webp`} alt="" />
            {name}
          </button>
        ))}
      </div>
      <Choice<string> label="Shape" value={shape} options={SHAPES.map(([id, name]) => [id, name])} onChange={(id) => {
        const [, , w, h] = SHAPES.find(([one]) => one === id)!;
        edit(reshaped(drawing, w, h));
      }} />
      <div className="mm-with">
        <Choice<Edge> label="Edges" value={paper.edge} options={[["straight", "Clean"], ["torn", "Torn"], ["burnt", "Burnt"]]} onChange={(edge) => change({ edge })} />
        {/* A sheet that came torn has only the one outline. */}
        {paper.edge !== "straight" && !TORN[paper.sheet] && <Again label="New tear" onClick={() => change({ tear: anyTear() })} />}
      </div>
      <div className="mm-with">
        <Slider label="Rips" value={paper.rips} min={0} max={MOST_RIPS} step={1} format={String} onChange={(rips) => change({ rips }, "rips")} />
        <Again label="Random rips" onClick={() => change({ rips: paper.rips || 5, ripped: anyTear() })} />
      </div>
      <Slider label="Lightness" value={paper.tone} min={-1} max={1} step={0.05} format={(value) => `${value > 0 ? "+" : ""}${Math.round(value * 100)}`} onChange={(tone) => change({ tone }, "tone")} />
      <Slider label="Stains" value={paper.stains} min={0} max={1} step={0.05} format={percent} onChange={(value) => change({ stains: value }, "stains")} />
      <Slider label="Folds" value={paper.folds} min={0} max={3} step={1} format={String} onChange={(value) => change({ folds: value }, "folds")} />
      {paper.folds > 0 && <Slider label="Depth" value={paper.crease} min={0.05} max={1} step={0.05} format={percent} onChange={(crease) => change({ crease }, "crease")} />}
    </>
  );
}

function Again({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="ghost icon-button" aria-label={label} title={label} onClick={onClick}>
      <ShuffleIcon size={15} />
    </button>
  );
}

const OWN = "own:";
const ONE_AT_A_TIME = new Set(["towns", "marks", "ships", "sea", "beasts", "heraldry", "frames"]);

/** The kind of stamp in use, and what was last chosen of each kind. */
type Stamping = { kind: string; size: number; by: Record<string, { ids: string[]; spread: number }> };
const STAMPS_KEY = "novel-surgeon.mapStamps";
/** A forest is scattered; one town at a time is put down. */
const firstStamps = (kind: string) => {
  const own = kind.startsWith(OWN);
  const ids = own ? ownStampList().filter((stamp) => stamp.group === kind.slice(OWN.length)).map(({ id }) => id) : stampIds(STAMP_GROUPS.find((group) => group.kind === kind) ?? STAMP_GROUPS[0]);
  return { ids: own || ONE_AT_A_TIME.has(kind) ? ids.slice(0, 1) : ids, spread: kind === "trees" || kind === "forests" ? 300 : 0 };
};
function lastStamps(): Stamping {
  const first: Stamping = { kind: STAMP_KINDS[0][0], size: 1, by: {} };
  try {
    const { kind, size, by } = JSON.parse(localStorage.getItem(STAMPS_KEY) ?? "") as Stamping;
    if (!kind.startsWith(OWN) && !STAMP_KINDS.some(([id]) => id === kind)) return first;
    const known = Object.entries(by).map(([one, { ids, spread }]) => [one, { ids: ids.filter((id) => one.startsWith(OWN) || stampOf(id)), spread: Number(spread) || 0 }] as const);
    return { kind, size: Number(size) || 1, by: Object.fromEntries(known.filter(([, { ids }]) => ids.length)) };
  } catch {
    return first;
  }
}

function StampPanel({ stamping, onChange, loaded }: { stamping: Stamping; onChange: (next: Stamping) => void; loaded: boolean }) {
  const own = useOwnStamps();
  const ownGroups = [...new Set(own.map((stamp) => stamp.group))];
  const { kind, size } = stamping;
  const now = stamping.by[kind] ?? firstStamps(kind);
  const chosen = now.ids;
  const [removing, setRemoving] = useState(false);
  const ownGroup = kind.startsWith(OWN) ? kind.slice(OWN.length) : null;
  const groups = ownGroup !== null ? [{ id: kind, name: ownGroup, ids: own.filter((stamp) => stamp.group === ownGroup).map(({ id }) => id) }] : STAMP_GROUPS.filter((group) => group.kind === kind).map((group) => ({ id: group.id, name: group.name, ids: stampIds(group) }));
  const choose = (next: string) => {
    onChange({ ...stamping, kind: next });
    setRemoving(false);
  };
  const set = (change: Partial<typeof now>) => onChange({ ...stamping, by: { ...stamping.by, [kind]: { ...now, ...change } } });
  const onChoose = (ids: string[]) => set({ ids });
  // A pack that was removed can't be gone back to.
  const gone = loaded && ownGroup !== null && !ownGroups.includes(ownGroup);
  useEffect(() => void (gone && choose(STAMP_KINDS[0][0])), [gone]);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = list.current?.querySelector<HTMLElement>(".mm-grid .on");
    if (on) list.current!.scrollTop = on.offsetTop - list.current!.offsetTop - 60;
  }, [kind]);
  return (
    <>
      <select aria-label="Kind of stamp" value={kind} onChange={(event) => choose(event.target.value)}>
        {STAMP_KINDS.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
        {ownGroups.length > 0 && (
          <optgroup label="Your stamps">
            {ownGroups.map((name) => (
              <option key={name} value={OWN + name}>
                {name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <Slider label="Size" value={size} min={0.3} max={3} step={0.05} format={percent} onChange={(next) => onChange({ ...stamping, size: next })} />
      <Slider label="Scatter" value={now.spread} min={0} max={700} step={20} format={String} onChange={(spread) => set({ spread })} />
      <div ref={list} className="mm-stamps">
        {groups.map((group) => {
          const all = group.ids.length > 1 && group.ids.length === chosen.length && group.ids.every((id) => chosen.includes(id));
          return (
            <section key={group.id} aria-label={group.name}>
              <div className="mm-group">
                <button type="button" className={all ? "on" : ""} aria-pressed={all} title="Use a mix of these" onClick={() => onChoose(group.ids)}>
                  {group.name}
                </button>
                {ownGroup !== null && (
                  <button
                    type="button"
                    className={removing ? "danger-text small" : "icon-button"}
                    aria-label="Remove these stamps"
                    onBlur={() => setRemoving(false)}
                    onClick={() => {
                      if (!removing) return setRemoving(true);
                      void forgetStamps(ownGroup);
                    }}
                  >
                    {removing ? "Remove?" : <TrashIcon size={14} />}
                  </button>
                )}
              </div>
              <div className="mm-grid">
                {group.ids.map((id, index) => {
                  const on = chosen.includes(id);
                  return (
                    <button key={id} type="button" className={on ? "on" : ""} aria-pressed={on} aria-label={`${group.name} ${index + 1}`} onClick={() => onChoose([id])}>
                      <img src={lookOf(id)?.url} alt="" loading="lazy" draggable={false} />
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      <AddStamps />
    </>
  );
}

function AddStamps() {
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async (input: HTMLInputElement) => {
    const list = [...(input.files ?? [])];
    input.value = "";
    if (!list.length) return;
    setBusy(true);
    setSaid("Adding…");
    setSaid(await addOwnStamps(list, (share) => setSaid(`Adding… ${percent(share)}`)).catch((error: Error) => error.message));
    setBusy(false);
  };
  return (
    <div className="mm-add">
      <div className="row">
        <button type="button" className="small" disabled={busy} title="PNG pictures, or a zip of them" onClick={() => files.current?.click()}>
          <PlusIcon size={13} /> Add stamps
        </button>
        <button type="button" className="ghost small" disabled={busy} onClick={() => folder.current?.click()}>
          Add folder
        </button>
      </div>
      <input ref={files} type="file" hidden multiple accept="image/*,.zip,.abr,.brushset" onChange={(event) => void add(event.currentTarget)} />
      <input ref={(input) => (input?.setAttribute("webkitdirectory", ""), void (folder.current = input))} type="file" hidden multiple onChange={(event) => void add(event.currentTarget)} />
      {said && (
        <p className="muted small" role="status">
          {said}
        </p>
      )}
    </div>
  );
}

function Missing({ count, onDrop }: { count: number; onDrop: () => void }) {
  return (
    <>
      <p>
        {count} {count === 1 ? "stamp isn’t" : "stamps aren’t"} on this computer. Add {count === 1 ? "its" : "their"} pack to keep drawing.
      </p>
      <AddStamps />
      <button type="button" className="ghost small" onClick={onDrop}>
        Draw without {count === 1 ? "it" : "them"}
      </button>
    </>
  );
}

function ItemPanel({ item, watered, places, fresh, edit, onRemove }: { item: MapItem; watered: boolean; places: string[]; fresh: boolean; edit: (change: Partial<MapItem> & { font?: string }, key?: string) => void; onRemove: () => void }) {
  const turn = item.kind !== "line" && <Slider label="Turn" value={item.turn ?? 0} min={-180} max={180} step={1} format={degrees} onChange={(value) => edit({ turn: value || undefined }, "turn")} />;
  const controls: ReactNode =
    item.kind === "words" ? (
      <>
        <input
          aria-label="Words"
          value={item.text}
          maxLength={200}
          list="mm-places"
          autoFocus={fresh}
          onFocus={(event) => event.target.value === "New place" && event.target.select()}
          onChange={(event) => edit({ text: event.target.value }, "text")}
        />
        <datalist id="mm-places">
          {places.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <Lettering value={item.font} onChange={(font) => edit({ font })} />
        <Slider label="Size" value={item.size} min={20} max={400} step={2} format={String} onChange={(size) => edit({ size }, "size")} />
        <Slider label="Arch" value={item.bend ?? 0} min={-180} max={180} step={2} format={degrees} onChange={(value) => edit({ bend: value || undefined }, "bend")} />
        {turn}
      </>
    ) : item.kind === "stamp" ? (
      <>
        <Slider label="Size" value={item.size} min={0.2} max={5} step={0.05} format={percent} onChange={(size) => edit({ size }, "size")} />
        {turn}
        {watered && lookOf(item.stamp)?.wet && <Toggle checked={hasWater(item, isWet(item.stamp))} onChange={(wet) => edit({ wet })} label="Water color" />}
        <button type="button" className="ghost small" onClick={() => edit({ flip: item.flip ? undefined : true })}>
          Flip
        </button>
        {item.rubs && (
          <button type="button" className="ghost small" onClick={() => edit({ rubs: undefined })}>
            <UndoIcon size={14} /> Restore
          </button>
        )}
      </>
    ) : (
      <Slider label="Width" value={item.wide} min={2} max={40} step={1} format={String} onChange={(wide) => edit({ wide }, "wide")} />
    );
  return (
    <>
      {controls}
      <button type="button" className="ghost small" onClick={onRemove}>
        <TrashIcon size={14} /> Remove
      </button>
    </>
  );
}
