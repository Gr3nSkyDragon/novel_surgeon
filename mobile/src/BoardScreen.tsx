import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Sheet } from "./App";
import { Icon } from "./Icon";
import {
  COLORS, MAX_SCALE, MIN_SCALE, addIdea, clearSpot, connected, groupIdeas, insideLoop, linkBetween, patchIdeas, removeIdeas, spreadOut, toggleLink, withPicture, withoutPicture,
  type Canvas, type Idea, type Spot,
} from "./model/board";
import { picturesFrom } from "./origins";
import { keepPicture, ownPictures } from "./pictures";
import type { BoardDoc, Doc } from "./store";
import { typedAround, withLive } from "../../src/dictation/liveText";
import { usePartial } from "./voice/dictation";
import { joinSpoken } from "../../src/model/scratch";
import type { Voice } from "./VoiceBar";

type View = { x: number; y: number; zoom: number };
type Size = { w: number; h: number };

/** How far a finger may wander and still count as a tap or a hold. */
const SLOP = 9;
const HOLD = 380;
const HOVER = 550;
const WIDTH = 168;

type Gesture =
  | { kind: "press"; from: Spot; target: string | null; group: string | null; held: boolean; timer: number }
  | { kind: "pan"; from: Spot; view: View }
  | { kind: "drag"; from: Spot; lead: string; ids: string[]; over: string | null; timer: number }
  | { kind: "loop"; spots: Spot[] }
  /** Drawing a line out of an idea by its handle. */
  | { kind: "wire"; from: string; start: Spot; moved: boolean }
  | { kind: "zoom"; gap: number; mid: Spot; view: View }
  | { kind: "resize"; id: string; gap: number; scale: number }
  /** A finger left over from a pinch: does nothing until it lifts. */
  | { kind: "done" };

/** Where each board was last looked at, while the app is open. */
const views = new Map<string, View>();
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function BoardScreen({ doc, bookId, change, voice }: { doc: BoardDoc; /** The desktop book this came with, if it did. */ bookId?: string; change: (doc: Doc, key?: string) => void; voice: Voice }) {
  const { canvas } = doc;
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const wanted = [...new Set(canvas.ideas.flatMap((idea) => idea.picture || []))].sort().join("\n");
  useEffect(() => {
    if (!wanted) return;
    const paths = wanted.split("\n");
    let made: Record<string, string> = {};
    let gone = false;
    const drop = () => Object.values(made).forEach((address) => URL.revokeObjectURL(address));
    // Added on this phone, or else in the desktop book this board came with.
    void ownPictures(paths)
      .then(async (own) => {
        const here = Object.fromEntries(own.map(({ path, blob }) => [path, URL.createObjectURL(blob)]));
        const rest = paths.filter((path) => !here[path]);
        return { ...here, ...(bookId && rest.length ? await picturesFrom(bookId, rest) : {}) };
      })
      .then((found) => ((made = found), gone ? drop() : setPictures(found)))
      .catch(() => {});
    return () => ((gone = true), drop());
  }, [bookId, wanted]);
  /** The idea a picture is being picked for. One with no words yet may be gone by then, so where it was is kept too. */
  const [picking, setPicking] = useState<{ id: string; spot: Spot; color: string; joined: string[] } | null>(null);
  const [trouble, setTrouble] = useState("");
  const [, remeasure] = useState(0);
  const [view, setView] = useState<View>(() => views.get(doc.id) ?? { x: 0, y: 0, zoom: 1 });
  const [selected, setSelected] = useState<string[]>([]);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ ids: string[]; dx: number; dy: number; target: string | null } | null>(null);
  const [loop, setLoop] = useState<Spot[] | null>(null);
  const [lifted, setLifted] = useState<string | null>(null);
  const [sizing, setSizing] = useState<{ id: string; scale: number } | null>(null);
  /** The line being drawn, and what it would join. */
  const [wire, setWire] = useState<{ from: string; to: Spot; over: string | null } | null>(null);
  /** Connecting by tapping: every idea tapped is joined to this one, or parted from it. */
  const [linking, setLinking] = useState<string | null>(null);
  const [sizes, setSizes] = useState(new Map<string, Size>());
  const box = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, Spot>());
  const gesture = useRef<Gesture | null>(null);
  const live = useRef({ canvas, view, selected, editing, drag, loop, sizing, wire, linking });
  /** Where the board was before it slid an idea clear of the keyboard. */
  const home = useRef<View | null>(null);
  live.current = { canvas, view, selected, editing, drag, loop, sizing, wire, linking };
  views.set(doc.id, view);

  const put = useCallback((next: Canvas, key = "") => change({ ...doc, canvas: next }, key), [change, doc]);

  // Measure the ideas, for the group outlines and for spreading out.
  useLayoutEffect(() => {
    const found = new Map<string, Size>();
    for (const item of world.current!.querySelectorAll<HTMLElement>("[data-idea]")) found.set(item.dataset.idea!, { w: item.offsetWidth, h: item.offsetHeight });
    const same = found.size === sizes.size && [...found].every(([id, size]) => sizes.get(id)?.w === size.w && sizes.get(id)?.h === size.h);
    if (!same) setSizes(found);
  });

  /** A clear place near the middle of the screen. */
  const nextSpot = (from: typeof canvas): Spot => {
    const rect = box.current!.getBoundingClientRect();
    return clearSpot(from.ideas, toWorld({ x: rect.width / 2, y: rect.height * 0.42 }), (id) => sizes.get(id) ?? { w: WIDTH, h: 60 });
  };
  useLayoutEffect(() => {
    voice.current = {
      hear: (text) => {
        // Into the idea being written, or a new one for each thing said.
        const parts = text.split(/\n+/).map((part) => part.trim().replace(/(?<!\.)[.,]$/, "")).filter(Boolean);
        if (editing) return put(patchIdeas(canvas, [editing], (idea) => ({ text: joinSpoken(idea.text, parts.join("\n")) })));
        let next = canvas;
        for (const part of parts) {
          const added = addIdea(next, (next === canvas && landing.current) || nextSpot(next), next.ideas.at(-1)?.color ?? COLORS[0]);
          next = patchIdeas(added.canvas, [added.id], () => ({ text: part }));
        }
        put(next);
      },
    };
  });

  const local = (event: { clientX: number; clientY: number }): Spot => {
    const rect = box.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const toWorld = (spot: Spot, at = live.current.view): Spot => ({ x: (spot.x - at.x) / at.zoom, y: (spot.y - at.y) / at.zoom });
  const ideaAt = (spot: Spot, skip: string[] = []): string | null => {
    const at = toWorld(spot);
    const hit = live.current.canvas.ideas.findLast((idea) => {
      const size = sizes.get(idea.id);
      return size && !skip.includes(idea.id) && Math.abs(at.x - idea.x) < size.w / 2 && Math.abs(at.y - idea.y) < size.h / 2;
    });
    return hit?.id ?? null;
  };

  /** Whether the idea being written was already an empty bubble, such as one whose picture was removed. Those stay. */
  const blank = useRef(false);
  /** Finish writing. An idea left empty is taken away again. */
  const finish = () => {
    const id = live.current.editing;
    if (!id) return;
    setEditing(null);
    if (home.current) setView(home.current);
    home.current = null;
    const idea = live.current.canvas.ideas.find((item) => item.id === id);
    if (!idea) return;
    if (!idea.text.trim() && idea.picture === undefined && !blank.current) {
      put(removeIdeas(live.current.canvas, [id]), `text:${id}`);
      setSelected([]);
    } else if (idea.text !== idea.text.trim()) put(patchIdeas(live.current.canvas, [id], () => ({ text: idea.text.trim() })), `text:${id}`);
  };

  const write = (id: string, at?: Idea, fresh = false) => {
    const idea = at ?? live.current.canvas.ideas.find((item) => item.id === id)!;
    home.current ??= live.current.view;
    blank.current = !fresh && !idea.text.trim() && idea.picture === undefined;
    flushSync(() => {
      setEditing(id);
      setSelected([id]);
      setGroupId(null);
      // Bring it clear of the keyboard, which covers the lower half.
      const rect = box.current!.getBoundingClientRect();
      const now = live.current.view;
      const zoom = Math.max(now.zoom, 0.8);
      const x = idea.x * now.zoom + now.x;
      const y = idea.y * now.zoom + now.y;
      const half = (WIDTH * idea.scale * zoom) / 2 + 12;
      const wantX = clamp(x, Math.min(half, rect.width / 2), Math.max(rect.width - half, rect.width / 2));
      const wantY = clamp(y, Math.min(70, rect.height / 3), rect.height * 0.33);
      setView({ zoom, x: wantX - idea.x * zoom, y: wantY - idea.y * zoom });
    });
    const field = world.current!.querySelector<HTMLTextAreaElement>("textarea");
    field?.focus({ preventScroll: true });
    field?.setSelectionRange(field.value.length, field.value.length);
  };

  /** A new idea there, already joined to `from` if there is one. */
  const create = (spot: Spot, from?: string) => {
    const at = toWorld(spot);
    // Carries on in the color of the last idea.
    const added = addIdea(live.current.canvas, { x: Math.round(at.x), y: Math.round(at.y) }, live.current.canvas.ideas.at(-1)?.color ?? COLORS[0]);
    flushSync(() => (setLinking(null), put(from ? toggleLink(added.canvas, from, added.id) : added.canvas, `text:${added.id}`)));
    write(added.id, undefined, true);
  };

  const pick = (id: string | undefined) => {
    const board = live.current.canvas;
    const idea = board.ideas.find((item) => item.id === id);
    const rect = box.current!.getBoundingClientRect();
    const middle = toWorld({ x: rect.width / 2, y: rect.height * 0.42 });
    setTrouble("");
    setPicking(
      idea
        ? { id: idea.id, spot: { x: idea.x, y: idea.y }, color: idea.color, joined: board.links.flatMap((link) => (link.a === id ? link.b : link.b === id ? link.a : [])) }
        : { id: "", spot: clearSpot(board.ideas, middle, (other) => sizes.get(other) ?? { w: WIDTH, h: 60 }), color: board.ideas.at(-1)?.color ?? COLORS[0], joined: [] },
    );
    (document.activeElement as HTMLElement | null)?.blur();
  };
  const take = async (file: File | undefined) => {
    if (!file || !picking) return;
    setTrouble("");
    try {
      const { picture, tall } = await keepPicture(file);
      let next = live.current.canvas;
      let { id } = picking;
      if (!next.ideas.some((idea) => idea.id === id)) {
        const added = addIdea(next, picking.spot, picking.color);
        ({ canvas: next, id } = added);
        for (const other of picking.joined) if (next.ideas.some((idea) => idea.id === other)) next = toggleLink(next, id, other);
      }
      put(withPicture(next, id, picture, tall));
      setGroupId(null);
      setSelected([id]);
      setPicking(null);
    } catch (reason) {
      setTrouble((reason as Error).message);
    }
  };
  const pickingFor = picking && canvas.ideas.find((idea) => idea.id === picking.id);

  const buzz = () => navigator.vibrate?.(12);

  const down = (event: React.PointerEvent) => {
    if ((event.target as HTMLElement).closest("textarea, input")) return;
    box.current!.setPointerCapture(event.pointerId);
    const at = local(event);
    fingers.current.set(event.pointerId, at);
    const now = gesture.current;
    if (now && "timer" in now) clearTimeout(now.timer);

    if (fingers.current.size === 2) {
      setDrag(null);
      setWire(null);
      setLoop(null);
      setLifted(null);
      const [a, b] = [...fingers.current.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const gap = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
      // Fingers on one idea, or around the selected one, resize it. Anywhere else they zoom.
      const under = ideaAt(a);
      const middle = ideaAt(mid);
      const id = under && under === ideaAt(b) ? under : middle && live.current.selected.length === 1 && live.current.selected[0] === middle ? middle : null;
      const idea = live.current.canvas.ideas.find((item) => item.id === id);
      gesture.current = idea ? { kind: "resize", id: idea.id, gap, scale: idea.scale } : { kind: "zoom", gap, mid, view: live.current.view };
      return;
    }
    if (fingers.current.size > 2) return;
    const handle = (event.target as HTMLElement).closest<HTMLElement>("[data-wire]")?.dataset.wire;
    if (handle) {
      gesture.current = { kind: "wire", from: handle, start: at, moved: false };
      return;
    }
    const target = ideaAt(at);
    const group = target ? null : ((event.target as HTMLElement).closest<HTMLElement>("[data-group]")?.dataset.group ?? null);
    const press: Gesture = { kind: "press", from: at, target, group, held: false, timer: 0 };
    press.timer = window.setTimeout(() => {
      press.held = true;
      buzz();
      if (target) setLifted(target);
      else if (!group) {
        finish();
        (document.activeElement as HTMLElement | null)?.blur();
        gesture.current = { kind: "loop", spots: [at] };
        setLoop([at]);
      }
    }, HOLD);
    gesture.current = press;
  };

  const move = (event: React.PointerEvent) => {
    if (!fingers.current.has(event.pointerId)) return;
    const at = local(event);
    fingers.current.set(event.pointerId, at);
    const now = gesture.current;
    if (!now) return;

    if (now.kind === "zoom" || now.kind === "resize") {
      const [a, b] = [...fingers.current.values()];
      const ratio = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) / now.gap;
      if (now.kind === "resize") {
        setSizing({ id: now.id, scale: clamp(now.scale * ratio, MIN_SCALE, MAX_SCALE) });
        return;
      }
      home.current = null;
      const zoom = clamp(now.view.zoom * ratio, 0.15, 3);
      const held = toWorld(now.mid, now.view);
      setView({ zoom, x: (a.x + b.x) / 2 - held.x * zoom, y: (a.y + b.y) / 2 - held.y * zoom });
      return;
    }
    if (now.kind === "press") {
      if (Math.hypot(at.x - now.from.x, at.y - now.from.y) < SLOP) return;
      clearTimeout(now.timer);
      const { canvas: board, selected: chosen } = live.current;
      const members = board.groups.find((group) => group.id === now.group)?.ideaIds;
      if (now.target || members) {
        finish();
        const lead = now.target ?? members![0];
        const ids = members ?? (now.held ? [lead] : chosen.length > 1 && chosen.includes(lead) ? chosen : connected(board, lead));
        gesture.current = { kind: "drag", from: now.from, lead, ids, over: null, timer: 0 };
      } else {
        home.current = null;
        gesture.current = { kind: "pan", from: now.from, view: live.current.view };
      }
    }
    const act = gesture.current!;
    if (act.kind === "wire") {
      act.moved ||= Math.hypot(at.x - act.start.x, at.y - act.start.y) >= SLOP;
      if (!act.moved) return;
      const over = ideaAt(at, [act.from]);
      if (over && over !== live.current.wire?.over) buzz();
      setWire({ from: act.from, to: toWorld(at), over });
    }
    if (act.kind === "pan") setView({ ...act.view, x: act.view.x + at.x - act.from.x, y: act.view.y + at.y - act.from.y });
    if (act.kind === "loop") {
      act.spots.push(at);
      setLoop([...act.spots]);
    }
    if (act.kind === "drag") {
      const { zoom } = live.current.view;
      const over = ideaAt(at, act.ids);
      if (over !== act.over) {
        clearTimeout(act.timer);
        act.over = over;
        setDrag((shown) => shown && { ...shown, target: null });
        if (over) {
          act.timer = window.setTimeout(() => {
            buzz();
            setDrag((shown) => shown && { ...shown, target: over });
          }, HOVER);
        }
      }
      setDrag((shown) => ({ ids: act.ids, dx: (at.x - act.from.x) / zoom, dy: (at.y - act.from.y) / zoom, target: shown?.target ?? null }));
    }
  };

  const up = (event: React.PointerEvent) => {
    if (!fingers.current.delete(event.pointerId)) return;
    const now = gesture.current;
    if (!now) return;
    if ("timer" in now) clearTimeout(now.timer);
    const left = fingers.current.size;
    gesture.current = left ? { kind: "done" } : null;
    setLifted(null);
    const board = live.current.canvas;
    const cancelled = event.type === "pointercancel";

    if (now.kind === "resize") {
      const last = live.current.sizing;
      setSizing(null);
      if (last && !cancelled) put(patchIdeas(board, [last.id], () => ({ scale: Math.round(last.scale * 100) / 100 })));
    } else if (now.kind === "drag") {
      const last = live.current.drag;
      setDrag(null);
      if (!last || cancelled) return;
      if (last.target) put(toggleLink(board, now.lead, last.target));
      else put(patchIdeas(board, now.ids, (idea) => ({ x: Math.round(idea.x + last.dx), y: Math.round(idea.y + last.dy) })));
    } else if (now.kind === "wire") {
      const last = live.current.wire;
      setWire(null);
      if (cancelled) return;
      if (!now.moved) setLinking(now.from);
      else if (last?.over) put(toggleLink(board, now.from, last.over));
      // Let go on empty space: a new idea there, joined on. Right beside the idea it came from is a change of mind.
      else if (last && ideaAt(local(event)) !== now.from) create(local(event), now.from);
    } else if (now.kind === "loop") {
      setLoop(null);
      if (cancelled) return;
      const around = now.spots.map((spot) => toWorld(spot));
      setGroupId(null);
      setSelected(board.ideas.filter((idea) => insideLoop(around, idea)).map((idea) => idea.id));
    } else if (now.kind === "press" && !cancelled) {
      const joining = live.current.linking;
      if (joining && board.ideas.some((idea) => idea.id === joining)) {
        if (!now.target) create(now.from, joining);
        else if (now.target === joining) setLinking(null);
        else {
          buzz();
          put(toggleLink(board, joining, now.target));
        }
      } else if (now.group) {
        finish();
        setGroupId(now.group);
        setSelected(board.groups.find((group) => group.id === now.group)?.ideaIds ?? []);
      } else if (now.target) {
        const chosen = live.current.selected;
        if (live.current.editing !== now.target) finish();
        // A second tap on an idea opens it for writing.
        if (chosen.length === 1 && chosen[0] === now.target && !now.held) write(now.target);
        else {
          setGroupId(null);
          setSelected([now.target]);
        }
      } else if (live.current.editing || live.current.selected.length) {
        finish();
        (document.activeElement as HTMLElement | null)?.blur();
        setSelected([]);
        setGroupId(null);
      } else create(now.from);
    }
  };

  const wheel = (event: React.WheelEvent) => {
    const at = local(event);
    setView((now) => {
      const zoom = clamp(now.zoom * Math.exp(-event.deltaY / 500), 0.15, 3);
      const held = toWorld(at, now);
      return { zoom, x: at.x - held.x * zoom, y: at.y - held.y * zoom };
    });
  };

  const fit = () => {
    if (!canvas.ideas.length) return setView({ x: 0, y: 0, zoom: 1 });
    const rect = box.current!.getBoundingClientRect();
    const area = bounds(canvas.ideas, sizes);
    const zoom = clamp(Math.min((rect.width - 40) / area.w, (rect.height - 130) / area.h), 0.15, 1.2);
    setView({ zoom, x: rect.width / 2 - (area.x + area.w / 2) * zoom, y: (rect.height - 60) / 2 - (area.y + area.h / 2) * zoom });
  };

  // Where the idea being said will land, held still while it is said.
  const partial = usePartial();
  const landing = useRef<Spot | null>(null);
  if (!partial || editing) landing.current = null;
  else landing.current ??= nextSpot(canvas);
  const coming = landing.current;
  const shown = canvas.ideas.map((idea) => {
    const moved = drag?.ids.includes(idea.id) ? { ...idea, x: idea.x + drag.dx, y: idea.y + drag.dy } : idea;
    return sizing?.id === idea.id ? { ...moved, scale: sizing.scale } : moved;
  });
  const byId = new Map(shown.map((idea) => [idea.id, idea]));
  const lead = gesture.current?.kind === "drag" ? gesture.current.lead : null;
  const group = canvas.groups.find((item) => item.id === groupId);
  const parting = !!(drag?.target && lead && linkBetween(canvas, lead, drag.target));
  const far = view.zoom < 0.6;
  const one = selected.length === 1 && !group && !editing && !drag && !loop && !sizing ? byId.get(selected[0]) : undefined;
  const joining = linking ? byId.get(linking) : undefined;
  const wired = wire && byId.get(wire.from);

  return (
    <main className="board">
      <div
        ref={box}
        className="canvas"
        style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${28 * view.zoom * (far ? 3 : 1)}px ${28 * view.zoom * (far ? 3 : 1)}px` }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onWheel={wheel}
        onContextMenu={(event) => event.preventDefault()}
        // The click that follows a tap must not take the cursor from a new idea.
        onMouseDown={(event) => !(event.target as HTMLElement).closest("textarea, input") && event.preventDefault()}
      >
        <div ref={world} className={far ? "world far" : "world"} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`, "--zoom": view.zoom } as React.CSSProperties}>
          {canvas.groups.map((item) => {
            const inside = item.ideaIds.flatMap((id) => byId.get(id) ?? []);
            if (!inside.length) return null;
            const area = bounds(inside, sizes);
            return (
              <div key={item.id} data-group={item.id} className={item.id === groupId ? "group chosen" : "group"} style={{ left: area.x - 18, top: area.y - 44, width: area.w + 36, height: area.h + 62, "--color": item.color } as React.CSSProperties}>
                <span>{item.name || "Unnamed group"}</span>
              </div>
            );
          })}
          <svg className="links" width="1" height="1" aria-hidden="true">
            {canvas.links.map((link) => {
              const a = byId.get(link.a);
              const b = byId.get(link.b);
              return a && b && <line key={link.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={a.color} />;
            })}
          </svg>
          {wired && wire && (
            <svg className="wires" width="1" height="1" aria-hidden="true">
              <line x1={wired.x} y1={wired.y} x2={wire.over ? byId.get(wire.over)!.x : wire.to.x} y2={wire.over ? byId.get(wire.over)!.y : wire.to.y} />
            </svg>
          )}
          {shown.map((idea) => (
            <div
              key={idea.id}
              data-idea={idea.id}
              className={["idea", selected.includes(idea.id) && "chosen", lifted === idea.id && "lifted", drag?.ids.includes(idea.id) && "moving", (drag?.target === idea.id || wire?.over === idea.id || linking === idea.id) && "target", /\S{25}/.test(idea.text) && "endless", idea.picture !== undefined && "pictured"].filter(Boolean).join(" ")}
              style={{ left: idea.x, top: idea.y, "--scale": idea.scale, "--color": idea.color, "--wide": `${idea.wide ?? 0}px` } as React.CSSProperties}
            >
              {idea.picture && pictures[idea.picture] && <img src={pictures[idea.picture]} alt="" draggable={false} style={idea.tall ? { aspectRatio: `1 / ${idea.tall}` } : undefined} onLoad={() => remeasure((count) => count + 1)} />}
              {editing === idea.id ? (
                <Writer idea={idea} live={partial} onWrite={(text) => put(patchIdeas(canvas, [idea.id], () => ({ text })), `text:${idea.id}`)} onDone={finish} />
              ) : (
                <button type="button" onClick={(event) => event.detail === 0 && write(idea.id)}>
                  {idea.text || (idea.picture !== undefined && !pictures[idea.picture] ? "Picture" : idea.picture === undefined ? "\u200b" : "")}
                </button>
              )}
            </div>
          ))}
          {coming && (
            <div className="idea coming" style={{ left: coming.x, top: coming.y, "--scale": 1, "--color": canvas.ideas.at(-1)?.color ?? COLORS[0] } as React.CSSProperties}>
              <p>{partial.trim()}</p>
            </div>
          )}
          {one && !joining && !wire && (
            <button type="button" className="wire" data-wire={one.id} aria-label="Connect to another idea" style={{ left: one.x, top: one.y + (sizes.get(one.id)?.h ?? 50) / 2 + 2 / view.zoom }} onClick={(event) => event.detail === 0 && setLinking(one.id)}>
              <i><Icon name="link" /></i>
            </button>
          )}
        </div>
        {loop && (
          <svg className="loop" aria-hidden="true">
            <polygon points={loop.map((spot) => `${spot.x},${spot.y}`).join(" ")} />
          </svg>
        )}
      </div>

      {canvas.ideas.length === 0 && !coming && (
        <div className="empty">
          <p>Tap anywhere to put an idea there.</p>
          <ul>
            <li>Drag an idea and what it's linked to comes along. Hold first to move it alone.</li>
            <li>Tap an idea, then drag from its round link button to another idea to connect them.</li>
            <li>Enter starts a new row in an idea. Tap Done, or anywhere else, when you've finished it.</li>
            <li>Add a photo to an idea, or on its own, with the picture button.</li>
            <li>Hold on empty space, then circle ideas to group them.</li>
            <li>Pinch an idea to resize it, or the board to zoom.</li>
          </ul>
        </div>
      )}
      {drag?.target && <p className="says" role="status">{parting ? "Let go to disconnect" : "Let go to connect"}</p>}
      {wire && <p className="says" role="status">{!wire.over ? "Let go to add a connected idea" : linkBetween(canvas, wire.from, wire.over) ? "Let go to disconnect" : "Let go to connect"}</p>}

      {!drag && !loop && !editing && !wire && (
        <div className="dock">
          {joining ? (
            <div className="panel linking">
              <p role="status">Tap ideas to connect or disconnect them, or an empty spot for a new one.</p>
              <button type="button" onClick={() => setLinking(null)}>Done</button>
            </div>
          ) : selected.length === 0 ? (
            <>
              <button type="button" className="icon round" aria-label="Add a picture" onClick={() => pick(undefined)}><Icon name="picture" /></button>
              <button type="button" className="icon round" aria-label="Show the whole board" onClick={fit}><Icon name="fit" /></button>
            </>
          ) : (
            <div className="panel">
              {group && <input id="group-name" aria-label="Group name" placeholder="Name this group" autoComplete="off" value={group.name} onChange={(event) => put({ ...canvas, groups: canvas.groups.map((item) => (item.id === group.id ? { ...item, name: event.target.value } : item)) }, `group:${group.id}`)} />}
              <div className="swatches" role="group" aria-label="Color">
                {COLORS.map((color) => (
                  <button key={color} type="button" aria-label={`Color ${color}`} style={{ background: color }}
                    onClick={() => put(group ? { ...canvas, groups: canvas.groups.map((item) => (item.id === group.id ? { ...item, color } : item)) } : patchIdeas(canvas, selected, () => ({ color })))} />
                ))}
              </div>
              {one?.picture !== undefined && <button type="button" className="unpicture" onClick={() => put(withoutPicture(canvas, one.id))}>Remove picture</button>}
              <div className="does">
                {selected.length === 1 && !group && <button type="button" onClick={() => write(selected[0])}><Icon name="edit" />Write</button>}
                {selected.length === 1 && !group && <button type="button" onClick={() => setLinking(selected[0])}><Icon name="link" />Connect</button>}
                {selected.length === 1 && !group && <button type="button" onClick={() => pick(selected[0])}><Icon name="picture" />Picture</button>}
                {selected.length === 2 && !group && <button type="button" onClick={() => put(toggleLink(canvas, selected[0], selected[1]))}><Icon name="link" />{linkBetween(canvas, selected[0], selected[1]) ? "Disconnect" : "Connect"}</button>}
                {selected.length > 1 && !group && (
                  <button type="button" onClick={() => {
                    const made = groupIdeas(canvas, selected, canvas.ideas.find((idea) => idea.id === selected[0])!.color);
                    flushSync(() => (put(made.canvas), setGroupId(made.id)));
                    document.getElementById("group-name")?.focus();
                  }}><Icon name="group" />Group</button>
                )}
                {selected.length > 1 && (
                  <button type="button" onClick={() => {
                    const spots = spreadOut(canvas.ideas.filter((idea) => selected.includes(idea.id)), (id) => sizes.get(id) ?? { w: WIDTH, h: 50 });
                    put(patchIdeas(canvas, selected, (idea) => spots.get(idea.id)!));
                  }}><Icon name="spread" />Tidy</button>
                )}
                {group && <button type="button" onClick={() => (put({ ...canvas, groups: canvas.groups.filter((item) => item.id !== group.id) }), setGroupId(null))}><Icon name="close" />Ungroup</button>}
                <button type="button" onClick={() => (put(removeIdeas(canvas, selected)), setSelected([]), setGroupId(null))}><Icon name="trash" />Delete{selected.length > 1 ? ` ${selected.length}` : ""}</button>
              </div>
            </div>
          )}
        </div>
      )}
      {editing && (
        // A tap here must not take the cursor before the idea is known.
        <div className="dock" onMouseDown={(event) => event.preventDefault()}>
          <button type="button" className="icon round" aria-label="Put a picture in this idea" onClick={() => pick(editing)}><Icon name="picture" /></button>
          <button type="button" className="done" onClick={finish}>Done</button>
        </div>
      )}
      {picking && (
        <Sheet title="Picture" onClose={() => setPicking(null)}>
          <div className="actions">
            <PictureButton label="Take a picture" icon="camera" capture onPick={take} />
            <PictureButton label="Choose a picture" icon="picture" onPick={take} />
            {pickingFor?.picture !== undefined && <button type="button" onClick={() => (put(withoutPicture(canvas, picking.id)), setPicking(null))}>Remove picture</button>}
          </div>
          {trouble && <p role="alert">{trouble}</p>}
        </Sheet>
      )}
    </main>
  );
}

function PictureButton({ label, icon, capture, onPick }: { label: string; icon: "camera" | "picture"; capture?: boolean; onPick: (file: File | undefined) => void }) {
  return (
    <label className="pick from">
      <span><Icon name={icon} /> {label}</span>
      <input type="file" accept="image/*" capture={capture ? "environment" : undefined} aria-label={label} onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        onPick(file);
      }} />
    </label>
  );
}

function bounds(ideas: Idea[], sizes: Map<string, Size>) {
  const edges = ideas.map((idea) => ({ idea, size: sizes.get(idea.id) ?? { w: WIDTH, h: 50 } }));
  const x = Math.min(...edges.map(({ idea, size }) => idea.x - size.w / 2));
  const y = Math.min(...edges.map(({ idea, size }) => idea.y - size.h / 2));
  return { x, y, w: Math.max(...edges.map(({ idea, size }) => idea.x + size.w / 2)) - x, h: Math.max(...edges.map(({ idea, size }) => idea.y + size.h / 2)) - y };
}

function Writer({ idea, live, onWrite, onDone }: { idea: Idea; live: string; onWrite: (text: string) => void; onDone: () => void }) {
  const shown = live ? withLive(idea.text, live) : null;
  return (
    <>
    <div className="typed" aria-hidden="true">{(shown?.value ?? idea.text) || "Type or dictate"}{"\u200b"}</div>
    <textarea
      id="idea-text"
      rows={1}
      aria-label="Idea"
      placeholder="Type or dictate"
      autoCapitalize="sentences"
      enterKeyHint="enter"
      value={shown?.value ?? idea.text}
      onChange={(event) => {
        const { value } = event.target;
        const text = shown ? typedAround(shown, value)?.text : value;
        if (text !== undefined) onWrite(text);
      }}
      onBlur={onDone}
    />
    </>
  );
}
