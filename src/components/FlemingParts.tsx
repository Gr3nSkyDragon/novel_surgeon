import { t } from "../i18n";
import { useEffect, useRef, useState } from "react";
import type { Light } from "../model/tutorial";
import { findClose, findLit, topWindow, type Lit } from "./tour";
import "./fleming.css";

/** What the tutorial and the lessons share: the light, and the pieces of Fleming's panel. */

/** How long the book has to be left alone before going on, so that someone still typing isn't interrupted. */
export const SETTLED = 2500;
export const DONE = 700;
/** How often to look again for what to light, and for a window to have closed. */
export const LOOK_MS = 120;
/** A way through that isn't there yet may only be loading. */
const LOST_MS = 2000;
/** Without getting anywhere, the light calls louder, and then there is an offer to be shown. */
export const STUCK = 10_000;
export const LOST = 30_000;
/** Between one press and the next when showing. */
export const SHOW_MS = 900;
/** The panel to the edge of the window, as in fleming.css. */
const EDGE = 24;

/** Fleming's name, and what the panel is for. */
export function Name({ badge }: { badge: string }) {
  return (
    <span className="fleming-name">
      <strong>{t("Fleming")}</strong> <span className="muted">{badge}</span>
    </span>
  );
}

/** Keeps the light on what to press next, wherever it goes, and counts how long there has been no progress. */
export function useSpotlight(lights: (() => Light[] | undefined) | undefined, done: boolean, scene: string | null, unlit = false) {
  const spot = useRef<HTMLDivElement>(null);
  const lit = useRef<Lit | null>(null);
  const [stuck, setStuck] = useState(0);
  const [corner, setCorner] = useState("");
  const isDone = useRef(done);
  isDone.current = done;
  const wanted = useRef(lights);
  wanted.current = lights;
  useEffect(() => {
    if (!scene) return;
    const ring = spot.current;
    const began = performance.now();
    let since = began;
    let looked = -Infinity;
    let lostAt = 0;
    let frame = 0;
    const look = (time: number) => {
      let found: Lit | null = null;
      if (isDone.current) found = findClose();
      else if (wanted.current && !(unlit && time - began < STUCK && !topWindow() && !document.querySelector(".tools-menu"))) {
        const { lit: next, blocked } = findLit(wanted.current() ?? []);
        found = next;
        lostAt = next || !blocked ? 0 : lostAt || time;
        // The wrong window is open, or it has nothing left to do in it.
        if (!next && lostAt && time - lostAt > LOST_MS) found = findClose();
      }
      if (found?.element !== lit.current?.element) {
        since = time;
        // The page scrolls itself.
        if (found && !found.element.classList.contains("ProseMirror")) found.element.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      lit.current = found;
      const waited = time - since;
      setStuck(waited >= LOST ? LOST : waited >= STUCK ? STUCK : 0);
    };
    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      if (time - looked >= LOOK_MS) {
        looked = time;
        look(time);
      }
      const box = spot.current;
      const element = lit.current?.element;
      if (!box) return;
      if (!element?.isConnected) {
        box.hidden = true;
        return;
      }
      const rect = element.getBoundingClientRect();
      const writing = element.classList.contains("ProseMirror") || element.closest(".ProseMirror") !== null;
      const room = 5;
      const top = Math.max(2, rect.top - room);
      const left = Math.max(2, rect.left - room);
      const bottom = Math.min(innerHeight - 2, rect.bottom + room);
      const right = Math.min(innerWidth - 2, rect.right + room);
      box.hidden = bottom <= top || right <= left;
      box.classList.toggle("open", writing);
      Object.assign(box.style, { top: `${top}px`, left: `${left}px`, width: `${right - left}px`, height: `${bottom - top}px` });
      if (time === looked && !writing) {
        // Fleming moves out of the way of what is lit, and of the menu it is in.
        const panel = document.querySelector(".fleming")?.getBoundingClientRect();
        if (!panel) return;
        const kept = [{ top, left, right, bottom }, ...[...document.querySelectorAll(".popover-menu")].map((menu) => menu.getBoundingClientRect())];
        const free = (x: number, y: number) => kept.every((item) => item.right < x || item.left > x + panel.width || item.bottom < y || item.top > y + panel.height);
        const notes = document.querySelector(".app.with-notes:not(.swapped) .notes-sidebar")?.getBoundingClientRect().width ?? document.querySelector(".app.swapped > .sidebar")?.getBoundingClientRect().width ?? 0;
        const covered = document.querySelector(".app.swapped > .notes-sidebar")?.getBoundingClientRect().width ?? 0;
        // It sits above the reading and dictation bars.
        const bar = document.querySelector(".reader, .reader-first, .page-dictation")?.getBoundingClientRect();
        const low = (bar ? bar.top : innerHeight) - panel.height - EDGE;
        setCorner(free(innerWidth - notes - panel.width - EDGE, low) ? "" : free(covered + EDGE, low) ? "left" : "top");
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      lit.current = null;
      if (ring) ring.hidden = true;
    };
  }, [scene, unlit]);
  return { spot, lit, stuck, corner };
}

export function Answers({ answers, busy }: { answers: { label: string; run: () => void }[]; busy?: boolean }) {
  return (
    <div className="fleming-answers">
      {answers.map(({ label, run }) => (
        <button key={label} type="button" disabled={busy} onClick={run}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Read out as it changes. */
export function Said({ line }: { line: string }) {
  return <p className="fleming-line" aria-live="polite">{line}</p>;
}
