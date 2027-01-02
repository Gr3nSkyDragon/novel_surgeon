import { t } from "../i18n";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { entriesOf } from "../model/bible";
import { blankChart, colored, CHART_FONTS, CHART_KINDS, CHART_LAYERS, CONSTELLATIONS, constellation, carried, DECORATION_LOOKS, DEEP_LOOKS, FIGURE_SIZE, figureOf, FIGURES, flatness, GLOWS, isPainted, isPlanet, joined, LIGHT_INKS, newSphere, orbitThrough, PLANET_LOOKS, reshapedChart, satellites, settled, SKIES, spots, spun, STAR_LOOKS, SUN_LOOKS, TINTS, titled, titleOf, underSky, usualSize, withKnown, without, type Belt, type Chart, type ChartKind, type ChartWords, type Dash, type Figure, type Known, type Side, type Sphere, type Spot, type Title, type Trail } from "../model/charts";
import { createId } from "../model/ids";
import { anyTear, distanceTo, INKS, SHAPES, SHEET, shiftedLine, thin } from "../model/mapDrawing";
import { maps } from "../model/maps";
import { ChartPainter, drawnChart, drawSphere, figureUrl, lookUrl, nameOf, PAPER, prepareChart, prepareLook, titleWords } from "../state/chartPainter";
import { wordsSize } from "../state/mapPainter";
import { useStudio } from "../state/studio";
import { Choice, Slider, Toggle } from "./controls";
import { useDeskKeys, useHistory, useKeeping, useZoom } from "./drawingDesk";
import { BeltIcon, EraserIcon, EyeIcon, EyeOffIcon, FigureIcon, FitIcon, JoinIcon, LayersIcon, LettersIcon, LibraryIcon, MoonIcon, MoveIcon, PlanetIcon, PlusIcon, RedoIcon, SearchIcon, StarIcon, TrashIcon, UndoIcon } from "./Icons";
import { Again, Lettering, Modes, PaperPanel } from "./MapMaker";

const TOOLS = [
  ["sky", t("Sky"), MoonIcon],
  ["stars", t("Stars"), StarIcon],
  ["planets", t("Planets"), PlanetIcon],
  ["belts", t("Belts"), BeltIcon],
  ["lines", t("Lines"), JoinIcon],
  ["library", t("Library"), LibraryIcon],
  ["figures", t("Figures"), FigureIcon],
  ["words", t("Words"), LettersIcon],
  ["move", t("Move"), MoveIcon],
  ["erase", t("Erase"), EraserIcon],
  ["layers", t("Layers"), LayersIcon],
] as const;
type Tool = (typeof TOOLS)[number][0];
/** Belts go around a sun, and the real constellations have no place in a solar system. */
const toolsFor = (kind: ChartKind) => TOOLS.filter(([tool]) => tool !== (kind === "solar" ? "library" : "belts"));

const PREVIEW = 1800 / SHEET;
const percent = (value: number) => `${Math.round(value * 100)}%`;
const degrees = (value: number) => `${Math.round(value)}°`;
const DASHES: [Dash, string][] = [["solid", t("Solid")], ["dashed", t("Dashed")], ["dotted", t("Dotted")]];
const SIDES: [Side, string][] = [["below", t("Below")], ["above", t("Above")], ["left", t("Left")], ["right", t("Right")]];
const between = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

/* ---------- What is under the pointer ---------- */

type Thing =
  | { what: "sphere"; it: Sphere }
  | { what: "figure"; it: Figure }
  | { what: "words"; it: ChartWords }
  | { what: "title"; it: Title }
  | { what: "trail"; it: Trail }
  | { what: "belt"; it: Belt }
  | { what: "link"; it: { id: string; a: string; b: string } };

function thingBy(chart: Chart, id: string | null): Thing | null {
  const look = <W extends Thing["what"], T extends { id: string }>(what: W, list: T[]) => {
    const it = list.find((one) => one.id === id);
    return it ? ({ what, it } as unknown as Thing) : null;
  };
  if (!id) return null;
  return look("sphere", chart.spheres) ?? look("figure", chart.figures) ?? look("words", chart.words) ?? look("title", chart.titles) ?? look("trail", chart.trails) ?? look("belt", chart.belts) ?? look("link", chart.links);
}

/** A point, seen by something that is turned. */
function within({ x, y }: Spot, at: Spot, w: number, h: number, turn = 0, near = 0): [number, number] | null {
  const by = (-turn * Math.PI) / 180;
  const [dx, dy] = [x - at.x, y - at.y];
  const [ax, ay] = [dx * Math.cos(by) - dy * Math.sin(by), dx * Math.sin(by) + dy * Math.cos(by)];
  return Math.abs(ax) <= w / 2 + near && Math.abs(ay) <= h / 2 + near ? [ax, ay] : null;
}

/** The topmost thing under a point. */
function thingAt(chart: Chart, point: Spot, near: number): string | null {
  const where = spots(chart);
  const shown = (layer: (typeof CHART_LAYERS)[number][0]) => !chart.hidden?.includes(layer);
  if (shown("names")) {
    for (const one of [...chart.words].reverse()) {
      const { w, h } = wordsSize(one);
      if (within(point, one, w, h, one.turn, near)) return one.id;
    }
    for (const title of chart.titles) {
      const said = titleWords(chart, title, where);
      const { w, h } = wordsSize(said);
      if (within(point, said, w, h, 0, near)) return title.id;
    }
  }
  if (shown("spheres")) {
    for (const one of [...chart.spheres].reverse()) {
      const at = where.get(one.id)!;
      if (Math.hypot(point.x - at.x, point.y - at.y) <= one.size / 2 + near) return one.id;
    }
    if (shown("names")) {
      for (const one of chart.spheres) {
        if (!one.name) continue;
        const said = nameOf(chart, one, where.get(one.id)!);
        const { w, h } = wordsSize(said);
        if (within(point, said, w, h)) return one.id;
      }
    }
  }
  if (shown("lines")) {
    const trail = [...chart.trails].reverse().find(({ at, wide }) => distanceTo(at, point.x, point.y) <= wide / 2 + near);
    if (trail) return trail.id;
    const link = chart.links.find(({ a, b }) => {
      const [from, to] = [where.get(a)!, where.get(b)!];
      return distanceTo([from.x, from.y, to.x, to.y], point.x, point.y) <= chart.join.wide / 2 + near;
    });
    if (link) return link.id;
    const belt = chart.belts.find(({ round, far, wide }) => Math.abs(orbitThrough(where.get(round)!, point, flatness(chart)).far - far) <= wide / 2 + near);
    if (belt) return belt.id;
  }
  if (shown("figures")) {
    for (const one of [...chart.figures].reverse()) {
      const { w, h } = figureOf(one.art)!;
      if (within(point, one, w * one.size * 0.9, h * one.size * 0.9, one.turn)) return one.id;
    }
  }
  return null;
}

/* ---------- The chart maker ---------- */

/** Draws a chart of the sky, or goes on with one. `chartId` is null for a new one. */
export function ChartMaker({ chartId, kind: wanted, onClose }: { chartId: string | null; kind: ChartKind; onClose: (chartId: string | null) => void }) {
  const studio = useStudio();
  const project = studio.project!;
  const [first] = useState(() => (chartId && maps(project).find((map) => map.id === chartId)?.chart) || blankChart(wanted));
  const { drawing: chart, now, edit, undo: back, redo: forth, canUndo, canRedo, settle } = useHistory(first);
  const { kind } = chart;
  const [tool, setTool] = useState<Tool>(chartId ? "move" : kind === "stars" ? "stars" : "planets");
  const [picked, setPicked] = useState<string | null>(null);
  /** Moving a star takes its whole constellation along. */
  const [whole, setWhole] = useState(false);
  const [broken, setBroken] = useState(false);

  const [star, setStar] = useState<Stamping>({ look: kind === "stars" ? "eight" : "dot", size: 1, spread: 400 });
  const [planet, setPlanet] = useState<Stamping>({ look: "bands", size: 1, spread: 0 });
  const [around, setAround] = useState<string>("");
  const [belt, setBelt] = useState<Pick<Belt, "wide" | "how">>({ wide: 90, how: "rocks" });
  const [lining, setLining] = useState<"join" | "hand">("join");
  /** The star that the next one is joined to. */
  const [from, setFrom] = useState<string | null>(null);
  const [known, setKnown] = useState<Known>(CONSTELLATIONS.find(({ id }) => id === "uma")!);
  const [knownSize, setKnownSize] = useState(900);
  const [knownAs, setKnownAs] = useState<"star" | "planet">(kind === "systems" ? "planet" : "star");
  const [named, setNamed] = useState(true);
  const [figure, setFigure] = useState(FIGURES[0].id);
  const [figured, setFigured] = useState({ much: 0.5, painted: false });
  const [wordSize, setWordSize] = useState(80);
  const [font, setFont] = useState(first.font);

  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef<SVGPathElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const painter = useMemo(() => new ChartPainter(PREVIEW), []);

  const undo = () => back() && (setPicked(null), setFrom(null));
  const redo = () => forth() && (setPicked(null), setFrom(null));
  const thing = useMemo(() => thingBy(chart, picked), [chart, picked]);
  const where = useMemo(() => spots(chart), [chart]);
  const center = chart.spheres.find((one) => one.id === around) ?? chart.spheres.find((one) => !one.round);
  const linked = thing?.what === "sphere" && !thing.it.round ? constellation(chart, thing.it.id) : [];
  const together = whole && linked.length > 1;
  const swapOne = <K extends "spheres" | "figures" | "words" | "titles" | "trails" | "belts">(list: K, id: string, change: object, key = "") => edit({ [list]: now.current[list].map((one) => (one.id === id ? { ...one, ...change } : one)) } as Partial<Chart>, key && `${key}:${id}`);
  const change = (next: object, key?: string) => {
    if (!thing || thing.what === "link") return;
    const list = { sphere: "spheres", figure: "figures", words: "words", title: "titles", trail: "trails", belt: "belts" } as const;
    swapOne(list[thing.what], thing.it.id, next, key);
  };
  const taken = (id: string): Partial<Chart> => {
    const c = now.current;
    const one = thingBy(c, id);
    if (!one) return {};
    if (one.what === "sphere") return without(c, [id]);
    const rest = <T extends { id: string }>(list: T[]) => list.filter((item) => item.id !== id);
    return one.what === "figure" ? { figures: rest(c.figures) } : one.what === "words" ? { words: rest(c.words) } : one.what === "title" ? { titles: rest(c.titles) } : one.what === "trail" ? { trails: rest(c.trails) } : one.what === "belt" ? { belts: rest(c.belts) } : { links: rest(c.links) };
  };
  const remove = () => {
    if (!picked) return;
    edit(together ? without(now.current, linked) : taken(picked));
    setPicked(null);
  };
  /** What is added shows, even if its layer was hidden. */
  const showing = (layer: (typeof CHART_LAYERS)[number][0]): Partial<Chart> => (now.current.hidden?.includes(layer) ? { hidden: now.current.hidden.filter((one) => one !== layer) } : {});

  const { closing, done } = useKeeping({ mapId: chartId, first, drawing: chart, now, changed: canUndo, blocked: false, picture: drawnChart, kept: (next) => ({ chart: next }), label: t("drawing a chart"), onClose });

  useEffect(() => {
    let old = false;
    let frame = 0;
    const paint = () => {
      if (!old) frame = requestAnimationFrame(() => canvas.current && painter.paint(canvas.current, chart));
    };
    prepareChart(chart).then(() => (setBroken(false), paint()), () => old || (setBroken(true), paint()));
    return () => {
      old = true;
      cancelAnimationFrame(frame);
    };
  }, [chart, painter]);

  const { zoom, setZoom, zoomTo, scale } = useZoom(stage, canvas, chart);

  /* ---------- Moving things ---------- */

  const shiftedBy = (before: Chart, id: string, dx: number, dy: number, all: boolean): Partial<Chart> => {
    const one = thingBy(before, id);
    if (!one) return {};
    const put = <T extends { id: string }>(list: T[], make: (item: T) => T) => list.map((item) => (item.id === id ? make(item) : item));
    const moved = <T extends Spot>(item: T): T => ({ ...item, x: Math.round(item.x + dx), y: Math.round(item.y + dy) });
    if (one.what === "sphere") {
      const { round } = one.it;
      if (!round) return carried(before, all ? constellation(before, id) : [id], dx, dy);
      const places = spots(before);
      const at = places.get(id)!;
      return { spheres: put(before.spheres, (item) => ({ ...item, round: { ...round, ...orbitThrough(places.get(round.id)!, { x: at.x + dx, y: at.y + dy }, flatness(before)) } })) };
    }
    if (one.what === "figure") return { figures: put(before.figures, moved) };
    if (one.what === "words") return { words: put(before.words, moved) };
    if (one.what === "title") return { titles: put(before.titles, (item) => ({ ...item, dx: Math.round(item.dx + dx), dy: Math.round(item.dy + dy) })) };
    if (one.what === "trail") return { trails: put(before.trails, (item) => ({ ...item, at: shiftedLine(item.at, dx, dy) })) };
    return {};
  };

  /* ---------- Keys ---------- */

  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (event) => {
    event.stopPropagation();
    const target = event.target as HTMLElement;
    const typing = target.matches("input:not([type=range]), select, textarea");
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (key === "escape") {
      event.preventDefault();
      if (typing) target.blur();
      else if (from) setFrom(null);
      else if (picked) setPicked(null);
      else void done();
    } else if (typing) return;
    else if (mod && (key === "y" || (key === "z" && event.shiftKey))) (event.preventDefault(), redo());
    else if (mod && key === "z") (event.preventDefault(), undo());
    else if (mod && ["=", "+", "-", "0"].includes(key)) (event.preventDefault(), zoomTo(key === "0" ? 1 : key === "-" ? zoom / 1.25 : zoom * 1.25));
    else if (picked && (key === "delete" || key === "backspace")) (event.preventDefault(), remove());
    else if (picked && key.startsWith("arrow") && !target.matches("input")) {
      event.preventDefault();
      const by = event.shiftKey ? 40 : 6;
      const [dx, dy] = [key === "arrowleft" ? -by : key === "arrowright" ? by : 0, key === "arrowup" ? -by : key === "arrowdown" ? by : 0];
      edit(shiftedBy(now.current, picked, dx, dy, together), `nudge:${picked}`);
    }
  };
  useDeskKeys(box, keys);

  /* ---------- The pointer ---------- */

  const spot = (event: { clientX: number; clientY: number }): Spot => {
    const sheet = canvas.current!.getBoundingClientRect();
    return { x: ((event.clientX - sheet.left) / sheet.width) * chart.w, y: ((event.clientY - sheet.top) / sheet.height) * chart.h };
  };
  const gesture = useRef<{ move: (point: Spot, event: PointerEvent) => void; end?: () => void } | null>(null);
  const showLive = (at: number[], wide: number) => {
    live.current?.setAttribute("d", at.length ? `M${at.map(Math.round).join(" ")}` : "");
    live.current?.setAttribute("stroke-width", String(wide));
  };
  /** The star or planet nearest to a point, if it is near enough to mean it. */
  const sphereAt = (point: Spot, near: number): Sphere | undefined => {
    const places = spots(now.current);
    const off = (one: Sphere) => Math.hypot(point.x - places.get(one.id)!.x, point.y - places.get(one.id)!.y) - one.size / 2;
    return now.current.spheres.filter((one) => off(one) <= near).sort((a, b) => off(a) - off(b))[0];
  };
  const dragging = (id: string, point: Spot, near: number, all: boolean, stamp: number) => {
    const before = now.current;
    let started = false;
    gesture.current = {
      move: ({ x, y }) => {
        if (!started && Math.hypot(x - point.x, y - point.y) < near) return;
        started = true;
        edit(shiftedBy(before, id, x - point.x, y - point.y, all), `move:${stamp}`);
      },
    };
  };
  const made = (stamping: Stamping, { x, y }: Spot, more: Partial<Sphere> = {}) => newSphere(stamping.look, x, y, { size: Math.max(2, Math.round(usualSize(stamping.look) * stamping.size)), ...(stamping.color ? colored(stamping.look, stamping.color) : {}), ...more });
  /** The star to make constellations of. A sun or a galaxy that was stamped last isn't one. */
  const joinable: Stamping = STAR_LOOKS.some(([id]) => id === star.look) ? star : { ...star, look: "eight" };
  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (gesture.current) return;
    const point = spot(event);
    const near = 7 / scale;
    box.current?.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.button === 1) {
      event.preventDefault();
      gesture.current = { move: (_, { movementX, movementY }) => stage.current!.scrollBy(-movementX, -movementY) };
      return;
    }
    if (event.button !== 0) return;
    settle();
    const stamp = event.timeStamp;
    const c = now.current;
    if (tool === "planets" && kind === "solar") {
      const on = sphereAt(point, 0);
      if (on) return setPicked(on.id), dragging(on.id, point, near, false, stamp);
      const middle = center && where.get(center.id);
      const one = made(planet, point, middle ? { round: { id: center.id, ...orbitThrough(middle, point, flatness(c)) } } : {});
      edit({ spheres: [...c.spheres, one], ...showing("spheres") }, `place:${stamp}`);
      setPicked(one.id);
      gesture.current = { move: (to) => edit(shiftedBy({ ...c, spheres: [...c.spheres, one] }, one.id, to.x - point.x, to.y - point.y, false), `place:${stamp}`) };
    } else if (tool === "stars" || tool === "planets") {
      setPicked(null);
      const stamping = tool === "stars" ? star : planet;
      const put: Spot[] = [];
      const place = (x: number, y: number, size = 1) => {
        const one = made({ ...stamping, size: stamping.size * size }, { x, y });
        if (put.some((other) => Math.hypot(other.x - x, other.y - y) < one.size * 1.3)) return "";
        put.push({ x, y });
        edit({ spheres: [...now.current.spheres, one], ...showing("spheres") }, `stamp:${stamp}`);
        return one.id;
      };
      const only = place(point.x, point.y);
      let last = point;
      gesture.current = {
        move: (to) => {
          const far = Math.hypot(to.x - last.x, to.y - last.y);
          if (!stamping.spread || far < 14) return;
          const tries = Math.min(12, 1 + Math.round((stamping.spread * far) / 30000));
          for (let index = 0; index < tries; index += 1) {
            const [along, angle, out] = [Math.random(), Math.random() * 2 * Math.PI, Math.sqrt(Math.random()) * (stamping.spread / 2)];
            place(last.x + (to.x - last.x) * along + Math.cos(angle) * out, last.y + (to.y - last.y) * along + Math.sin(angle) * out, 0.45 + 0.75 * Math.random());
          }
          last = to;
        },
        end: () => put.length === 1 && setPicked(only),
      };
    } else if (tool === "belts") {
      if (!center) return;
      const middle = where.get(center.id)!;
      const on = c.belts.find(({ round, far, wide }) => round === center.id && Math.abs(orbitThrough(middle, point, flatness(c)).far - far) < wide / 2);
      const one: Belt = on ?? { id: createId("belt"), round: center.id, far: 0, ...belt };
      const put = (to: Spot) => edit({ belts: [...c.belts.filter((other) => other !== on), { ...one, far: orbitThrough(middle, to, flatness(c)).far }], ...showing("lines") }, `belt:${stamp}`);
      if (!on) put(point);
      setPicked(one.id);
      gesture.current = { move: put };
    } else if (tool === "lines" && lining === "hand") {
      const at = [point.x, point.y];
      const { wide, dash } = c.join;
      showLive(at, wide);
      gesture.current = {
        move: ({ x, y }) => {
          if (Math.hypot(x - at[at.length - 2], y - at[at.length - 1]) < 4) return;
          at.push(x, y);
          showLive(at, wide);
        },
        end: () => {
          showLive([], wide);
          if (at.length < 6) return;
          const snap = (end: Spot) => {
            const one = sphereAt(end, 12 / scale);
            return one ? spots(now.current).get(one.id)! : null;
          };
          edit({ trails: [...now.current.trails, { id: createId("trail"), at: settled(thin(at, 8), snap), wide, dash }], ...showing("lines") });
        },
      };
    } else if (tool === "lines") {
      // From one to the next. Sky with nothing there gets a star.
      const on = sphereAt(point, near);
      if (on && !from) return setFrom(on.id);
      if (on && on.id === from) return setFrom(null);
      const one = on ?? made(kind === "systems" ? planet : joinable, point);
      const next = on ? c : { ...c, spheres: [...c.spheres, one] };
      edit({ spheres: next.spheres, ...(from && thingBy(c, from) ? joined(next, from, one.id) : {}), ...showing("lines") });
      setFrom(one.id);
    } else if (tool === "library") {
      const on = together ? sphereAt(point, near) : undefined;
      if (on && linked.includes(on.id)) return dragging(on.id, point, near, true, stamp);
      const put = withKnown(c, known, point, knownSize, knownAs === "star" ? joinable.look : planet.look, named);
      edit({ ...put.change, ...showing("spheres") });
      setPicked(put.star);
      setWhole(true);
    } else if (tool === "figures") {
      const on = thingAt(c, point, 0);
      if (on && thingBy(c, on)?.what === "figure" && picked === on) return dragging(on, point, near, false, stamp);
      const one: Figure = { id: createId("figure"), art: figure, x: Math.round(point.x), y: Math.round(point.y), size: FIGURE_SIZE, much: figured.much, ...(figured.painted ? { painted: true as const } : {}) };
      edit({ figures: [...c.figures, one], ...showing("figures") });
      setPicked(one.id);
    } else if (tool === "erase") {
      const take = (at: Spot) => {
        const on = thingAt(now.current, at, near);
        if (on) edit(taken(on), `erase:${stamp}`);
      };
      take(point);
      gesture.current = { move: take };
    } else if (tool === "move" || tool === "words") {
      const on = thingAt(c, point, near);
      if (tool === "words" && thingBy(c, on)?.what !== "words") {
        if (picked) return setPicked(null);
        const one: ChartWords = { id: createId("words"), kind: "words", text: t("New words"), x: Math.round(point.x), y: Math.round(point.y), size: wordSize, font };
        edit({ words: [...c.words, one], ...showing("names") });
        return setPicked(one.id);
      }
      setPicked(on);
      if (on) dragging(on, point, near, whole, stamp);
    }
  };
  const release = () => {
    gesture.current?.end?.();
    gesture.current = null;
    settle();
  };
  const track = (event: PointerEvent) => {
    const point = spot(event);
    ring.current?.setAttribute("cx", String(point.x));
    ring.current?.setAttribute("cy", String(point.y));
    gesture.current?.move(point, event);
    if (!gesture.current && from && tool === "lines" && lining === "join") {
      const at = where.get(from);
      if (at) showLive([at.x, at.y, point.x, point.y], chart.join.wide);
    }
  };
  useEffect(() => {
    if (!from || tool !== "lines" || lining !== "join") showLive([], 1);
  }, [from, tool, lining, chart]);

  /* ---------- Handles ---------- */

  /** The box that the handles are on. */
  const held = useMemo(() => {
    if (!thing) return null;
    if (thing.what === "sphere") {
      if (together) {
        const all = linked.map((id) => ({ ...where.get(id)!, r: chart.spheres.find((one) => one.id === id)!.size / 2 + 12 }));
        const [x, y, w, h] = [Math.min(...all.map(({ x, r }) => x - r)), Math.min(...all.map(({ y, r }) => y - r)), Math.max(...all.map(({ x, r }) => x + r)), Math.max(...all.map(({ y, r }) => y + r))];
        return { x: (x + w) / 2, y: (y + h) / 2, w: w - x, h: h - y, turn: 0 };
      }
      const { size, turn = 0 } = thing.it;
      return { ...where.get(thing.it.id)!, w: size, h: size, turn };
    }
    if (thing.what === "figure") {
      const { w, h } = figureOf(thing.it.art)!;
      return { x: thing.it.x, y: thing.it.y, w: w * thing.it.size, h: h * thing.it.size, turn: thing.it.turn ?? 0 };
    }
    if (thing.what === "words") return { x: thing.it.x, y: thing.it.y, ...wordsSize(thing.it), turn: thing.it.turn ?? 0 };
    if (thing.what === "title") {
      const said = titleWords(chart, thing.it, where);
      return { x: said.x, y: said.y, ...wordsSize(said), turn: 0 };
    }
    return null;
  }, [thing, together, where, chart]);
  const grip = (how: "size" | "turn") => (event: PointerEvent<SVGCircleElement>) => {
    if (!held || !thing) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const begin = spot(event);
    const before = now.current;
    const start = Math.max(1, Math.hypot(begin.x - held.x, begin.y - held.y));
    const key = `${how}:${event.timeStamp}`;
    gesture.current = {
      move: ({ x, y }, { shiftKey }) => {
        const by = Math.hypot(x - held.x, y - held.y) / start;
        const angle = (Math.atan2(x - held.x, held.y - y) * 180) / Math.PI;
        const turn = shiftKey ? Math.round(angle / 15) * 15 : Math.abs(angle) < 3 ? 0 : Math.round(angle);
        if (together) return edit(how === "size" ? spun(before, linked, held, between(by, 0.05, 20), 0) : spun(before, linked, held, 1, turn), key);
        if (how === "turn") return change({ turn: turn || undefined }, key);
        if (thing.what === "figure") change({ size: between(thing.it.size * by, 0.05, 10) }, key);
        else if (thing.what === "sphere") change({ size: Math.round(between(thing.it.size * by, 4, 2000)) }, key);
        else if (thing.what === "words" || thing.what === "title") change({ size: Math.round(between(thing.it.size * by, 14, 600)) }, key);
      },
    };
  };

  const stamping = tool === "stars" ? star : tool === "planets" && kind !== "solar" ? planet : null;
  const title = thing?.what === "sphere" ? titleOf(chart, thing.it.id) : undefined;
  const names = entriesOf(project, "place").map((entry) => entry.name.trim()).filter(Boolean);
  const night = chart.sky === "night";
  const centers = <Around chart={chart} value={center?.id ?? ""} onChange={setAround} />;
  const panel: Record<Tool, () => ReactNode> = {
    sky: () => <SkyPanel chart={chart} edit={edit} />,
    stars: () => <LookPanel groups={[[t("Stars"), STAR_LOOKS], [t("Suns"), SUN_LOOKS], [t("Deep Sky"), DEEP_LOOKS], [t("Decoration"), DECORATION_LOOKS]]} value={star} ink={chart.ink} ground={chart.color} night={night} scatter onChange={setStar} />,
    planets: () => (
      <LookPanel groups={[[t("Planets"), PLANET_LOOKS]]} value={planet} ink={chart.ink} ground={chart.color} night={night} scatter={kind !== "solar"} onChange={setPlanet}>
        {kind === "solar" && centers}
      </LookPanel>
    ),
    belts: () => (
      <>
        {centers}
        <Choice label={t("Of")} value={belt.how} options={[["rocks", t("Rocks")], ["dust", t("Dust")]]} onChange={(how) => setBelt({ ...belt, how })} />
        <Slider label={t("Width")} value={belt.wide} min={20} max={500} step={10} format={String} onChange={(wide) => setBelt({ ...belt, wide })} />
      </>
    ),
    lines: () => (
      <>
        <Modes label={t("Lines")} value={lining} options={[["join", t("Join Stars")], ["hand", t("By Hand")]]} onChange={(next) => (setLining(next), setFrom(null))} />
        <Slider label={t("Width")} value={chart.join.wide} min={1} max={20} step={1} format={String} onChange={(wide) => edit({ join: { ...chart.join, wide } }, "join wide")} />
        <Choice<Dash> label={t("Style")} value={chart.join.dash} options={DASHES} onChange={(dash) => edit({ join: { ...chart.join, dash } })} />
        {lining === "join" && <p className="muted small">{t("Click from star to star. Esc ends the line.")}</p>}
      </>
    ),
    library: () => (
      <LibraryPanel known={known} onKnown={setKnown}>
        <Choice label={t("As")} value={knownAs} options={[["star", t("Stars")], ["planet", t("Planets")]]} onChange={setKnownAs} />
        <Slider label={t("Size")} value={knownSize} min={200} max={2400} step={50} format={String} onChange={setKnownSize} />
        <Toggle label={t("With Its Name")} checked={named} onChange={setNamed} />
      </LibraryPanel>
    ),
    figures: () => (
      <>
        <FigureLook much={figured.much} painted={figured.painted} onChange={(next) => setFigured({ ...figured, ...next })} />
        <div className="mm-grid mm-stamps cm-figures" role="radiogroup" aria-label={t("Figures")}>
          {FIGURES.map(({ id, name }) => (
            <button key={id} type="button" role="radio" aria-checked={figure === id} aria-label={name} title={name} className={figure === id ? "on" : ""} onClick={() => (setFigure(id), setPicked(null))}>
              <img src={figureUrl(id)} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      </>
    ),
    words: () => <p className="muted small">{t("Click the chart to add words.")}</p>,
    move: () => <p className="muted small">{t("Drag anything to move it.")}</p>,
    erase: () => <p className="muted small">{t("Drag over anything to take it off.")}</p>,
    layers: () =>
      CHART_LAYERS.map(([id, name]) => {
        const off = !!chart.hidden?.includes(id);
        const label = `${off ? t("Show") : t("Hide")} ${name.toLowerCase()}`;
        return (
          <div key={id} className="mm-layer">
            <button type="button" className="ghost icon-button" aria-label={label} title={label} onClick={() => edit({ hidden: off ? chart.hidden!.filter((one) => one !== id) : [...(chart.hidden ?? []), id] })}>
              {off ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
            </button>
            <span>{name}</span>
          </div>
        );
      }),
  };
  const removal = (
    <button type="button" className="ghost small" onClick={remove}>
      <TrashIcon size={14} />{" "}{t("Remove")}
    </button>
  );
  const picking = thing && (
    <>
      {thing.what === "sphere" ? (
        <>
          {linked.length > 1 && <Modes label={t("Change")} value={whole ? "all" : "one"} options={[["one", isPlanet(thing.it.look) ? t("Planet") : t("Star")], ["all", t("Constellation")]]} onChange={(next) => setWhole(next === "all")} />}
          {together ? (
            <>
              <NameField key={`title-${picked}`} label={t("Name")} value={title?.text ?? ""} names={names} onChange={(text) => edit(titled(now.current, thing.it.id, text), `title:${picked}`)} />
              {title && <Slider label={t("Size")} value={title.size} min={20} max={300} step={2} format={String} onChange={(size) => swapOne("titles", title.id, { size }, "title size")} />}
            </>
          ) : (
            <SpherePanel chart={chart} one={thing.it} names={names} change={change} edit={edit} />
          )}
        </>
      ) : thing.what === "figure" ? (
        <>
          <FigureLook much={thing.it.much} painted={!!thing.it.painted} onChange={(next, key) => change({ ...next, ...("painted" in next ? { painted: next.painted || undefined } : {}) }, key)} />
          <Slider label={t("Size")} value={thing.it.size} min={0.1} max={4} step={0.05} format={percent} onChange={(size) => change({ size }, "size")} />
          <Slider label={t("Turn")} value={thing.it.turn ?? 0} min={-180} max={180} step={1} format={degrees} onChange={(turn) => change({ turn: turn || undefined }, "turn")} />
          <Toggle label={t("Flip")} checked={!!thing.it.flip} onChange={(flip) => change({ flip: flip || undefined })} />
        </>
      ) : thing.what === "words" ? (
        <>
          <NameField key={thing.it.id} label={t("Words")} value={thing.it.text} names={names} fresh={tool === "words"} onChange={(text) => text && change({ text }, "text")} />
          <Lettering value={thing.it.font} from={CHART_FONTS} onChange={(next) => (setFont(next), change({ font: next }))} />
          <Slider label={t("Size")} value={thing.it.size} min={20} max={400} step={2} format={String} onChange={(size) => (setWordSize(size), change({ size }, "size"))} />
          <Slider label={t("Bend")} value={thing.it.bend ?? 0} min={-180} max={180} step={5} format={degrees} onChange={(bend) => change({ bend: bend || undefined }, "bend")} />
          <Slider label={t("Turn")} value={thing.it.turn ?? 0} min={-180} max={180} step={1} format={degrees} onChange={(turn) => change({ turn: turn || undefined }, "turn")} />
        </>
      ) : thing.what === "title" ? (
        <>
          <NameField key={thing.it.id} label={t("Name")} value={thing.it.text} names={names} onChange={(text) => text && change({ text }, "text")} />
          <Slider label={t("Size")} value={thing.it.size} min={20} max={300} step={2} format={String} onChange={(size) => change({ size }, "size")} />
          <AllNames chart={chart} edit={edit} />
        </>
      ) : thing.what === "trail" ? (
        <>
          <Slider label={t("Width")} value={thing.it.wide} min={1} max={20} step={1} format={String} onChange={(wide) => change({ wide }, "wide")} />
          <Choice<Dash> label={t("Style")} value={thing.it.dash} options={DASHES} onChange={(dash) => change({ dash })} />
        </>
      ) : thing.what === "belt" ? (
        <>
          <Choice label={t("Of")} value={thing.it.how} options={[["rocks", t("Rocks")], ["dust", t("Dust")]]} onChange={(how) => change({ how })} />
          <Slider label={t("Width")} value={thing.it.wide} min={20} max={500} step={10} format={String} onChange={(wide) => change({ wide }, "wide")} />
          <Slider label={t("Distance")} value={thing.it.far} min={40} max={1600} step={10} format={String} onChange={(far) => change({ far }, "far")} />
        </>
      ) : null}
      {removal}
    </>
  );
  const ringWide = stamping?.spread ?? 0;
  const belted = thing?.what === "belt" ? where.get(thing.it.round) : null;
  const joining = tool === "lines" && from ? where.get(from) : null;

  return createPortal(
    <div ref={box} className="map-maker chart-maker" role="dialog" aria-modal="true" aria-label={t("{x} maker", { x: CHART_KINDS.find(([id]) => id === kind)![1] })} tabIndex={-1}>
      <div className="mm-top">
        <button type="button" className="icon-button" aria-label={t("Undo")} title={t("Undo")} disabled={!canUndo} onClick={undo}>
          <UndoIcon />
        </button>
        <button type="button" className="icon-button" aria-label={t("Redo")} title={t("Redo")} disabled={!canRedo} onClick={redo}>
          <RedoIcon />
        </button>
        <span className="spacer" />
        <button type="button" className="ghost icon-button" aria-label={t("Zoom Out")} title={t("Zoom Out")} disabled={zoom <= 1} onClick={() => zoomTo(zoom / 1.25)}>
          −
        </button>
        <span className="mm-zoom">{percent(zoom)}</span>
        <button type="button" className="ghost icon-button" aria-label={t("Zoom In")} title={t("Zoom In")} disabled={zoom >= 8} onClick={() => zoomTo(zoom * 1.25)}>
          <PlusIcon size={15} />
        </button>
        <button type="button" className="icon-button" aria-label={t("Show the Whole Chart")} title={t("Show the Whole Chart")} onClick={() => setZoom(1)}>
          <FitIcon size={16} />
        </button>
        <button type="button" className="primary" disabled={closing} onClick={() => void done()}>
          {closing ? t("Saving…") : t("Done")}
        </button>
      </div>
      <div className="mm-tools" role="radiogroup" aria-label={t("Tools")}>
        {toolsFor(kind).map(([name, label, Icon]) => (
          <button key={name} type="button" role="radio" aria-checked={tool === name} className={tool === name ? "on" : ""} onClick={() => (setTool(name), setPicked(null), setFrom(null))}>
            <Icon size={20} />
            {label}
          </button>
        ))}
      </div>
      <div className="mm-panel">
        {/* A tool keeps its own choices while it is used. What was picked is changed with Move. */}
        {((tool === "move" || tool === "words") && picking) || panel[tool]()}
        {broken && <p className="danger-text small">{t("Some of the chart couldn’t be loaded.")}</p>}
      </div>
      <div ref={stage} className="mm-stage">
        <div className={`mm-sheet ${tool}`} style={{ width: chart.w * scale, height: chart.h * scale }} onMouseDown={(event) => event.preventDefault()} onPointerDown={press} onPointerMove={track} onPointerUp={release} onPointerCancel={release}>
          <canvas ref={canvas} aria-label={t("The Chart")} role="img" />
          <svg viewBox={`0 0 ${chart.w} ${chart.h}`} aria-hidden="true">
            <path ref={live} className="live" style={{ stroke: chart.ink }} />
            {ringWide > 0 && !picked && <circle ref={ring} className="ring" r={ringWide / 2} cx={-9999} cy={-9999} />}
            {joining && <circle className="picked" cx={joining.x} cy={joining.y} r={chart.spheres.find((one) => one.id === from)!.size / 2 + 8 / scale} />}
            {belted && thing?.what === "belt" && <ellipse className="picked" cx={belted.x} cy={belted.y} rx={thing.it.far} ry={thing.it.far * flatness(chart)} />}
            {thing?.what === "trail" && <polyline className="picked-line" points={thing.it.at.join(" ")} />}
            {thing?.what === "link" && <line className="picked-line" x1={where.get(thing.it.a)!.x} y1={where.get(thing.it.a)!.y} x2={where.get(thing.it.b)!.x} y2={where.get(thing.it.b)!.y} />}
            {held && (
              <g transform={`translate(${held.x} ${held.y}) rotate(${held.turn})`}>
                <rect className="picked" x={-held.w / 2} y={-held.h / 2} width={held.w} height={held.h} />
                {thing?.what !== "title" && (
                  <>
                    <line className="picked-line" y1={-held.h / 2} y2={-held.h / 2 - 24 / scale} />
                    <circle className="grip turn" cy={-held.h / 2 - 24 / scale} r={7 / scale} onPointerDown={grip("turn")} />
                  </>
                )}
                <circle className="grip" cx={held.w / 2} cy={held.h / 2} r={7 / scale} onPointerDown={grip("size")} />
              </g>
            )}
          </svg>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Panels ---------- */

type Edit = (change: Partial<Chart>, key?: string) => void;
/** What the next star or planet is. `size` is how much of its usual size. */
type Stamping = { look: string; size: number; spread: number; color?: string };

/** Colors to choose from, or one's own. `none` is a name for leaving it to the ink. */
function Colors({ label, from, value, none, onChange }: { label: string; from: readonly (readonly [string, string])[]; value: string | undefined; none?: string; onChange: (color: string | undefined, key?: string) => void }) {
  const own = !!value && !from.some(([color]) => color === value);
  return (
    <div className="setting-line">
      <span className="setting-label">{label}</span>
      <div className="mm-inks" role="radiogroup" aria-label={label}>
        {none && <button type="button" role="radio" aria-checked={!value} aria-label={none} title={none} className={value ? "none" : "none on"} onClick={() => onChange(undefined)} />}
        {from.map(([color, name]) => (
          <button key={color} type="button" role="radio" aria-checked={value === color} aria-label={name} title={name} className={value === color ? "on" : ""} style={{ background: color }} onClick={() => onChange(color)} />
        ))}
        <input type="color" aria-label={t("{label}: your own", { label })} title={t("Your Own")} className={own ? "on" : ""} value={value ?? from[0][0]} onChange={(event) => onChange(event.target.value, label)} />
      </div>
    </div>
  );
}

function SkyPanel({ chart, edit }: { chart: Chart; edit: Edit }) {
  const night = chart.sky === "night";
  const shape = SHAPES.find(([, , w, h]) => w === chart.w && h === chart.h)?.[0] ?? "";
  return (
    <>
      <Modes label={t("Sky")} value={chart.sky} options={[["night", t("Night Sky")], ["paper", t("Paper")]]} onChange={(sky) => edit(underSky(chart, sky))} />
      {night && <Colors label={t("Sky")} from={SKIES} value={chart.color} onChange={(color, key) => color && edit({ color }, key)} />}
      <Colors label={t("Ink")} from={night ? LIGHT_INKS : INKS} value={chart.ink} onChange={(ink, key) => ink && edit({ ink }, key)} />
      <div className="mm-with">
        <Slider label={t("Stars")} value={chart.dust} min={0} max={1} step={0.05} format={percent} onChange={(dust) => edit({ dust }, "dust")} />
        <Again label={t("Other Stars")} onClick={() => edit({ seed: anyTear() })} />
      </div>
      <Slider label={t("Milky Way")} value={chart.glow} min={0} max={1} step={0.05} format={percent} onChange={(glow) => edit({ glow }, "glow")} />
      {chart.glow > 0 && <Colors label={t("Glow")} from={GLOWS} value={chart.glowColor} onChange={(glowColor, key) => glowColor && edit({ glowColor }, key)} />}
      {chart.kind === "solar" && <Slider label={t("Tilt")} value={chart.tilt} min={0} max={1} step={0.05} format={percent} onChange={(tilt) => edit({ tilt }, "tilt")} />}
      <Choice label={t("Frame")} value={chart.frame} options={[["full", t("Full Page")], ["round", t("Round")]]} onChange={(frame) => edit({ frame })} />
      <Choice label={t("Grid")} value={chart.grid === true ? "lines" : chart.grid || "none"} options={[["none", t("None")], ["lines", t("Lines")], ["astrolabe", t("Astrolabe")]]} onChange={(grid) => edit({ grid: grid === "astrolabe" ? grid : grid === "lines" })} />
      <Choice<string> label={t("Shape")} value={shape} options={SHAPES.map(([id, name]) => [id, name])} onChange={(id) => {
        const [, , w, h] = SHAPES.find(([one]) => one === id)!;
        edit(reshapedChart(chart, w, h));
      }} />
      <AllNames chart={chart} edit={edit} />
      <details className="cm-paper">
        <summary>{t("Paper")}</summary>
        <PaperPanel paper={chart.paper} onChange={(paper, key) => edit({ paper }, key)} />
      </details>
    </>
  );
}

/** How every name on the chart is written. */
function AllNames({ chart, edit }: { chart: Chart; edit: Edit }) {
  return (
    <details className="cm-paper">
      <summary>{t("Lettering of Names")}</summary>
      <Lettering value={chart.font} from={CHART_FONTS} onChange={(font) => edit({ font })} />
      <Slider label={t("Size")} value={chart.nameSize} min={16} max={140} step={2} format={String} onChange={(nameSize) => edit({ nameSize }, "name size")} />
    </details>
  );
}

/** One star or planet, as it looks on the chart. */
function Look({ look, color, ink, ground }: { look: string; color?: string; ink: string; ground: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const on = canvas.current;
    if (!on) return;
    let gone = false;
    const draw = () => {
      if (gone) return;
      const pen = on.getContext("2d")!;
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, 96, 96);
      pen.translate(48, 48);
      pen.imageSmoothingQuality = "high";
      drawSphere(pen, { look, ...colored(look, color), size: 84 }, ink, ground);
    };
    if (lookUrl(look)) prepareLook(look).then(draw, () => undefined);
    else draw();
    return () => void (gone = true);
  }, [look, color, ink, ground]);
  return look.startsWith("painted-") && !color ? <img src={lookUrl(look)!} alt="" loading="lazy" /> : <canvas ref={canvas} width={96} height={96} />;
}

function LookPanel({ groups, value, ink, ground, night, scatter, onChange, children }: { groups: [string, readonly (readonly [string, string])[]][]; value: Stamping; ink: string; ground: string; night: boolean; scatter: boolean; onChange: (value: Stamping) => void; children?: ReactNode }) {
  const behind = night ? ground : PAPER;
  return (
    <>
      {children}
      <Slider label={t("Size")} value={value.size} min={0.2} max={4} step={0.05} format={percent} onChange={(size) => onChange({ ...value, size })} />
      {scatter && <Slider label={t("Scatter")} value={value.spread} min={0} max={1200} step={50} format={(spread) => (spread ? String(spread) : t("Off"))} onChange={(spread) => onChange({ ...value, spread })} />}
      <Colors label={t("Color")} from={TINTS} value={value.color} none={isPainted(value.look) ? t("Its Own Colors") : t("Ink")} onChange={(color) => onChange({ ...value, color })} />
      <div className="mm-stamps cm-looks" style={{ "--sky": behind } as CSSProperties}>
        {groups.map(([group, looks]) => (
          <section key={group} aria-label={group}>
            {groups.length > 1 && <div className="mm-group">{group}</div>}
            <div className="mm-grid">
              {looks.map(([id, name]) => (
                <button key={id} type="button" aria-pressed={value.look === id} aria-label={name} title={name} className={value.look === id ? "on" : ""} onClick={() => onChange({ ...value, look: id })}>
                  <Look look={id} color={value.color} ink={ink} ground={behind} />
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

/** What the next planet, moon, or belt goes around. */
function Around({ chart, value, not = [], onChange }: { chart: Chart; value: string; not?: string[]; onChange: (id: string) => void }) {
  const count = { sun: 0, planet: 0 };
  const list = chart.spheres.map((one) => {
    const planet = isPlanet(one.look);
    const at = (count[planet ? "planet" : "sun"] += 1);
    return { id: one.id, name: one.name || (planet ? t("Planet {at}", { at }) : at > 1 ? t("Sun {at}", { at }) : t("The Sun")) };
  }).filter(({ id }) => !not.includes(id));
  return (
    <label className="bible-field">
      <span>{t("Goes Around")}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {(!list.length || not.length > 0) && <option value="">{t("Nothing")}</option>}
        {list.map(({ id, name }) => (
          <option key={id} value={id}>{name}</option>
        ))}
      </select>
    </label>
  );
}

function SpherePanel({ chart, one, names, change, edit }: { chart: Chart; one: Sphere; names: string[]; change: (next: object, key?: string) => void; edit: Edit }) {
  const planet = isPlanet(one.look);
  const where = spots(chart);
  return (
    <>
      <NameField key={one.id} label={t("Name")} value={one.name ?? ""} names={names} onChange={(name) => change({ name: name || undefined }, "name")} />
      {one.name && <Modes<Side> label={t("Where the Name Goes")} value={one.side ?? "below"} options={SIDES} onChange={(side) => change({ side })} />}
      <label className="bible-field">
        <span>{t("Look")}</span>
        <select value={one.look} onChange={(event) => change({ look: event.target.value })}>
          {(planet ? [[t("Planets"), PLANET_LOOKS] as const] : [[t("Stars"), STAR_LOOKS] as const, [t("Suns"), SUN_LOOKS] as const, [t("Deep Sky"), DEEP_LOOKS] as const, [t("Decoration"), DECORATION_LOOKS] as const]).map(([group, looks]) => (
            <optgroup key={group} label={group}>
              {looks.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <Slider label={t("Size")} value={one.size} min={6} max={900} step={2} format={String} onChange={(size) => change({ size }, "size")} />
      <Colors label={t("Color")} from={TINTS} value={isPainted(one.look) ? one.wash : one.color} none={isPainted(one.look) ? t("Its Own Colors") : t("Ink")} onChange={(color, key) => change(colored(one.look, color), key)} />
      {planet && <Toggle label={t("Rings")} checked={!!one.ring} onChange={(ring) => change({ ring: ring || undefined })} />}
      {(planet || one.round || chart.kind === "solar") && (
        <Around
          chart={chart}
          value={one.round?.id ?? ""}
          not={[one.id, ...satellites(chart, one.id)]}
          onChange={(id) => {
            const at = where.get(one.id)!;
            const middle = where.get(id);
            change(middle ? { round: { id, ...orbitThrough(middle, at, flatness(chart)) } } : { round: undefined, x: Math.round(at.x), y: Math.round(at.y) });
          }}
        />
      )}
      {one.round && <Slider label={t("Distance")} value={one.round.far} min={20} max={1600} step={5} format={String} onChange={(far) => change({ round: { ...one.round, far } }, "far")} />}
      {one.name && <AllNames chart={chart} edit={edit} />}
    </>
  );
}

/** A name that can be one of the Story Bible's places. */
function NameField({ label, value, names, fresh, onChange }: { label: string; value: string; names: string[]; fresh?: boolean; onChange: (text: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(value);
  useEffect(() => {
    if (fresh) (input.current?.focus(), input.current?.select());
  }, []);
  return (
    <label className="bible-field">
      <span>{label}</span>
      <input
        ref={input}
        list="chart-places"
        value={text}
        maxLength={200}
        onChange={(event) => {
          setText(event.target.value);
          onChange(event.target.value.trim());
        }}
      />
      <datalist id="chart-places">
        {names.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </label>
  );
}

function FigureLook({ much, painted, onChange }: { much: number; painted: boolean; onChange: (next: { much?: number; painted?: boolean }, key?: string) => void }) {
  return (
    <>
      <Choice label={t("Color")} value={painted ? "painted" : "ink"} options={[["ink", t("Ink")], ["painted", t("Original")]]} onChange={(next) => onChange({ painted: next === "painted" })} />
      <Slider label={t("Strength")} value={much} min={0.05} max={1} step={0.05} format={percent} onChange={(next) => onChange({ much: next }, "much")} />
    </>
  );
}

function LibraryPanel({ known, onKnown, children }: { known: Known; onKnown: (known: Known) => void; children: ReactNode }) {
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const list = CONSTELLATIONS.filter(({ name, means }) => !wanted || plain(`${name} ${means}`).includes(plain(wanted)));
  return (
    <>
      {children}
      <label className="cm-search">
        <SearchIcon size={15} />
        <input type="search" aria-label={t("Find a Constellation")} placeholder={t("Find a Constellation")} value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="mm-stamps cm-library" role="radiogroup" aria-label={t("Constellations")}>
        {list.map((one) => (
          <button key={one.id} type="button" role="radio" aria-checked={one.id === known.id} className={one.id === known.id ? "on" : ""} onClick={() => onKnown(one)}>
            <svg viewBox={`${one.w / 2 - 560} ${one.h / 2 - 560} 1120 1120`} aria-hidden="true">
              {one.links.map(([a, b]) => (
                <line key={`${a}-${b}`} x1={one.stars[a][0]} y1={one.stars[a][1]} x2={one.stars[b][0]} y2={one.stars[b][1]} />
              ))}
              {one.stars.map(([x, y, bright], index) => (
                <circle key={index} cx={x} cy={y} r={14 + bright * 9} />
              ))}
            </svg>
            <span>
              {one.name}
              {one.means !== one.name && <small>{one.means}</small>}
            </span>
          </button>
        ))}
        {!list.length && <p className="muted small">{t("No matches.")}</p>}
      </div>
    </>
  );
}
