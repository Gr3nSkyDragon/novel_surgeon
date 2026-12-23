import { createId } from "../../../src/model/ids";

/** A brainstorm: ideas stay exactly where they are put. x and y are an idea's center. */
export type Idea = { id: string; text: string; x: number; y: number; scale: number; color: string; /** A picture from the desktop, by its file in the book, and how wide it is. */ picture?: string; wide?: number; /** Its height for a width of 1, for one added here. */ tall?: number };
export type Link = { id: string; a: string; b: string };
export type Group = { id: string; name: string; color: string; ideaIds: string[] };
export type Canvas = { ideas: Idea[]; links: Link[]; groups: Group[] };
export type Spot = { x: number; y: number };

/** The desktop board's own colors. */
export const COLORS = ["#c4842d", "#3d7ea6", "#4f8f6a", "#b85c6e", "#7c3aed", "#0f766e", "#ca8a04", "#475569"];
export const MIN_SCALE = 0.6;
export const MAX_SCALE = 3;

export const emptyCanvas = (): Canvas => ({ ideas: [], links: [], groups: [] });

export function addIdea(canvas: Canvas, at: Spot, color: string): { canvas: Canvas; id: string } {
  const idea: Idea = { id: createId("idea"), text: "", x: at.x, y: at.y, scale: 1, color };
  return { canvas: { ...canvas, ideas: [...canvas.ideas, idea] }, id: idea.id };
}

export function patchIdeas(canvas: Canvas, ids: Iterable<string>, patch: (idea: Idea) => Partial<Idea>): Canvas {
  const wanted = new Set(ids);
  return { ...canvas, ideas: canvas.ideas.map((idea) => (wanted.has(idea.id) ? { ...idea, ...patch(idea) } : idea)) };
}

export function removeIdeas(canvas: Canvas, ids: Iterable<string>): Canvas {
  const gone = new Set(ids);
  return {
    ideas: canvas.ideas.filter((idea) => !gone.has(idea.id)),
    links: canvas.links.filter((link) => !gone.has(link.a) && !gone.has(link.b)),
    groups: canvas.groups.map((group) => ({ ...group, ideaIds: group.ideaIds.filter((id) => !gone.has(id)) })).filter((group) => group.ideaIds.length > 0),
  };
}

/** An idea and everything joined to it, however many links away. */
export function connected(canvas: Canvas, id: string): string[] {
  const found = new Set([id]);
  for (const at of found) {
    for (const link of canvas.links) {
      if (link.a === at) found.add(link.b);
      if (link.b === at) found.add(link.a);
    }
  }
  return [...found];
}

export const linkBetween = (canvas: Canvas, a: string, b: string) => canvas.links.find((link) => (link.a === a && link.b === b) || (link.a === b && link.b === a));

/** Join two ideas, or part them if they are joined already. */
export function toggleLink(canvas: Canvas, a: string, b: string): Canvas {
  if (a === b) return canvas;
  const link = linkBetween(canvas, a, b);
  return { ...canvas, links: link ? canvas.links.filter((item) => item !== link) : [...canvas.links, { id: createId("link"), a, b }] };
}

/** An idea is in one group at a time: a new group takes it from its old one. */
export function groupIdeas(canvas: Canvas, ids: string[], color: string): { canvas: Canvas; id: string } {
  const taken = new Set(ids);
  const group: Group = { id: createId("group"), name: "", color, ideaIds: ids };
  const others = canvas.groups.map((item) => ({ ...item, ideaIds: item.ideaIds.filter((id) => !taken.has(id)) })).filter((item) => item.ideaIds.length > 0);
  return { canvas: { ...canvas, groups: [...others, group] }, id: group.id };
}

export function insideLoop(loop: Spot[], spot: Spot): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i];
    const b = loop[j];
    if (a.y > spot.y !== b.y > spot.y && spot.x < ((b.x - a.x) * (spot.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Nudge ideas apart until none overlap, keeping the arrangement the writer made. */
export function spreadOut(ideas: Idea[], size: (id: string) => { w: number; h: number }, gap = 14): Map<string, Spot> {
  const spots = ideas.map((idea) => ({ id: idea.id, x: idea.x, y: idea.y, ...size(idea.id) }));
  for (let round = 0; round < 200; round += 1) {
    let moved = false;
    for (let i = 0; i < spots.length; i += 1) {
      for (let j = i + 1; j < spots.length; j += 1) {
        const a = spots[i];
        const b = spots[j];
        const overX = (a.w + b.w) / 2 + gap - Math.abs(b.x - a.x);
        const overY = (a.h + b.h) / 2 + gap - Math.abs(b.y - a.y);
        if (overX <= 0.5 || overY <= 0.5) continue;
        moved = true;
        const axis = overX < overY ? "x" : "y";
        const push = (Math.min(overX, overY) / 2) * (b[axis] >= a[axis] ? 1 : -1);
        a[axis] -= push;
        b[axis] += push;
      }
    }
    if (!moved) break;
  }
  return new Map(spots.map((spot) => [spot.id, { x: Math.round(spot.x), y: Math.round(spot.y) }]));
}

/** How wide a picture starts out. */
export const PICTURE_WIDTH = 150;
/** Puts a picture in an idea, in place of any it had. */
export const withPicture = (canvas: Canvas, id: string, picture: string, tall: number): Canvas => patchIdeas(canvas, [id], (idea) => ({ picture, tall, wide: idea.wide || PICTURE_WIDTH }));
export const withoutPicture = (canvas: Canvas, id: string): Canvas => patchIdeas(canvas, [id], () => ({ picture: undefined, tall: undefined, wide: undefined }));

/** The nearest clear spot to `near`, looking outward in rings, for an idea that was spoken rather than placed. */
export function clearSpot(ideas: Idea[], near: Spot, size: (id: string) => { w: number; h: number }): Spot {
  const clear = (spot: Spot) => ideas.every((idea) => Math.abs(idea.x - spot.x) > size(idea.id).w / 2 + 92 || Math.abs(idea.y - spot.y) > size(idea.id).h / 2 + 34);
  for (let ring = 0; ring < 40; ring += 1) {
    for (let step = 0; step < Math.max(1, ring * 6); step += 1) {
      const turn = (step / Math.max(1, ring * 6)) * Math.PI * 2;
      const spot = { x: Math.round(near.x + Math.cos(turn) * ring * 50), y: Math.round(near.y + Math.sin(turn) * ring * 50) };
      if (clear(spot)) return spot;
    }
  }
  return near;
}
