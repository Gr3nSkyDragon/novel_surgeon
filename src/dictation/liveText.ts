import { useLayoutEffect, useRef, type RefObject } from "react";
import { joinSpoken } from "../model/scratch";

/** Where spoken words go in a text: in place of whatever is selected. */
export type Spot = { from: number; to: number };
export type Shown = { value: string; before: string; rest: string; spaced: boolean; from: number; to: number };

/** A text with the words being said right now showing in it, without their being part of it yet. */
export function withLive(text: string, live: string, spot: Spot = { from: text.length, to: text.length }): Shown {
  const before = text.slice(0, spot.from);
  const joined = joinSpoken(before, live);
  const rest = text.slice(spot.to);
  const spaced = /^\S/.test(rest) && /\S$/.test(joined);
  return { value: joined + (spaced ? " " : "") + rest, before, rest, spaced, from: joined.startsWith(before) ? before.length : 0, to: joined.length };
}

/**
 * What someone typed around the words still being said, put back into the
 * text itself. Null for a change to those words, which are not there to change yet.
 */
export function typedAround(shown: Shown, next: string): { text: string; spot: Spot } | null {
  const { value, before, rest, spaced, from, to } = shown;
  const most = Math.min(value.length, next.length);
  let same = 0;
  while (same < most && value[same] === next[same]) same += 1;
  if (same >= to) {
    const typed = next.slice(to);
    return { text: before + (spaced && typed.startsWith(" ") ? typed.slice(1) : typed), spot: { from: before.length, to: before.length } };
  }
  const tail = value.length - from;
  if (from === before.length && next.length >= tail && next.endsWith(value.slice(from))) {
    const start = next.slice(0, next.length - tail);
    return { text: start + rest, spot: { from: start.length, to: start.length } };
  }
  return null;
}

/** A text box that shows words at its cursor as they are said. */
export function useLiveText(field: RefObject<HTMLTextAreaElement | null>, text: string, live: string, write: (text: string) => void) {
  const spot = useRef<Spot | null>(null);
  const last = useRef<Shown | null>(null);
  const box = field.current;
  if (live && !spot.current) spot.current = box ? { from: box.selectionStart, to: box.selectionEnd } : { from: text.length, to: text.length };
  const shown = live ? withLive(text, live, spot.current!) : null;
  const value = shown?.value ?? text;
  // Changing the text sends the cursor to its end, so note where it was.
  const moved = !!shown && !!box && box.value !== value;
  const caret = box?.selectionStart ?? 0;
  useLayoutEffect(() => {
    const old = last.current;
    last.current = shown;
    if (!shown) spot.current = null;
    if (!shown || !moved || !field.current) return;
    const at = !old || (caret > old.from && caret <= old.to) ? shown.to : caret > old.to ? caret + shown.to - old.to : caret;
    field.current.setSelectionRange(at, at);
    if (at === value.length) field.current.scrollTop = field.current.scrollHeight;
  });
  return {
    value,
    onChange: (next: string) => {
      if (!shown) return write(next);
      const typed = typedAround(shown, next);
      if (!typed) return;
      spot.current = typed.spot;
      write(typed.text);
    },
    /** Where the finished words go. */
    spot: (): Spot => spot.current ?? { from: field.current?.selectionStart ?? text.length, to: field.current?.selectionEnd ?? text.length },
  };
}
