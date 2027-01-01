import { stray } from "./mapChance";
import { shifted, shiftedLine, type MapDrawing, type MapItem, type Stroke } from "./mapDrawing";

/**
 * The land as outlines, for moving and reshaping it. Each outline is a closed
 * stroke that is either land or water, and lies over the ones before it: an
 * island, then the lake on it, then the islet in the lake.
 */

/** How far apart the points of an outline are once it has been pulled about. */
const GAP = 6;
/** Outlines smaller than this are only specks. */
const SPECK = 40;

const areaOf = (at: number[]): number => {
  let all = 0;
  for (let i = 0, j = at.length - 2; i < at.length; j = i, i += 2) all += at[j] * at[i + 1] - at[i] * at[j + 1];
  return all / 2;
};

export function inRing(at: number[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = at.length - 2; i < at.length; j = i, i += 2) if (at[i + 1] > y !== at[j + 1] > y && x < ((at[j] - at[i]) * (y - at[i + 1])) / (at[j + 1] - at[i + 1]) + at[i]) inside = !inside;
  return inside;
}

/** Leaves out the points that a line through the others passes within `off` of anyway. */
function simpler(at: number[], off: number): number[] {
  const count = at.length / 2;
  if (count < 8) return at;
  const keep = new Uint8Array(count + 1);
  const half = count >> 1;
  keep[0] = keep[half] = keep[count] = 1;
  const spans = [[0, half], [half, count]];
  while (spans.length) {
    const [from, to] = spans.pop()!;
    const [ax, ay, bx, by] = [at[from * 2], at[from * 2 + 1], at[(to % count) * 2], at[(to % count) * 2 + 1]];
    const long = Math.hypot(bx - ax, by - ay);
    let [most, far] = [-1, off];
    for (let i = from + 1; i < to; i += 1) {
      const [x, y] = [at[i * 2], at[i * 2 + 1]];
      const away = long ? Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / long : Math.hypot(x - ax, y - ay);
      if (away > far) [most, far] = [i, away];
    }
    if (most > 0) (keep[most] = 1), spans.push([from, most], [most, to]);
  }
  return at.filter((_, index) => keep[index >> 1]);
}

const tidy = (value: number) => Math.round(value * 10) / 10;

/**
 * The outlines in a picture of the land, where `land` is how much of each dot
 * is land, up to 255. `place` says where a dot is on the sheet. What lies past
 * the picture is sea, or land when `around` is set.
 */
export function outlines(land: Uint8Array | Uint8ClampedArray, w: number, h: number, around: boolean, place: { x: number; y: number; scale: number }): Stroke[] {
  const MID = 127.5;
  const wide = w + 2;
  const value = (x: number, y: number) => (x < 1 || y < 1 || x > w || y > h ? (around ? 255 : 0) : land[(y - 1) * w + x - 1]);
  // Each step goes from one crossing of the grid to the next, with the land always on the same hand.
  const next = new Map<number, number>();
  for (let y = 0; y <= h; y += 1)
    for (let x = 0; x <= w; x += 1) {
      const corners = [value(x, y), value(x + 1, y), value(x + 1, y + 1), value(x, y + 1)];
      const inside = corners.map((one) => one > MID);
      if (inside[0] === inside[1] && inside[1] === inside[2] && inside[2] === inside[3]) continue;
      const edges = [2 * (y * wide + x), 2 * (y * wide + x + 1) + 1, 2 * ((y + 1) * wide + x), 2 * (y * wide + x) + 1];
      const joined = (corners[0] + corners[1] + corners[2] + corners[3]) / 4 > MID;
      for (let side = 0; side < 4; side += 1) {
        if (inside[side] || !inside[(side + 1) % 4]) continue;
        // Two corners across from each other are one piece of land only when the middle is land too.
        let to = side;
        do to = (to + (joined ? 3 : 1)) % 4;
        while (!(inside[to] && !inside[(to + 1) % 4]));
        next.set(edges[side], edges[to]);
      }
    }
  const where = (edge: number): [number, number] => {
    const [x, y] = [(edge >> 1) % wide, Math.floor((edge >> 1) / wide)];
    const down = edge & 1;
    const [a, b] = [value(x, y), down ? value(x, y + 1) : value(x + 1, y)];
    const along = (MID - a) / (b - a);
    return [tidy((x - 0.5 + (down ? 0 : along)) / place.scale + place.x), tidy((y - 0.5 + (down ? along : 0)) / place.scale + place.y)];
  };
  const found: { size: number; stroke: Stroke }[] = [];
  for (const start of next.keys()) {
    const at: number[] = [];
    for (let edge: number | undefined = start; edge !== undefined; ) {
      const to: number | undefined = next.get(edge);
      if (to === undefined) break;
      next.delete(edge);
      at.push(...where(edge));
      edge = to;
    }
    const size = areaOf(at);
    if (Math.abs(size) >= SPECK) found.push({ size: Math.abs(size), stroke: closed(simpler(at, 0.5), size > 0) });
  }
  // What lies within another is smaller than it.
  return found.sort((a, b) => b.size - a.size).map(({ stroke }) => stroke);
}

const closed = (at: number[], water: boolean): Stroke => ({ ...(water ? { water: true as const } : {}), wide: 4, at, shape: "in", exact: true });

/** The outline a point is in, with all that lies within it. Null out in the open. */
export function pieceAt(rings: Stroke[], x: number, y: number): Stroke[] | null {
  let found = -1;
  rings.forEach((ring, index) => inRing(ring.at, x, y) && (found = index));
  if (found < 0) return null;
  const outer = rings[found].at;
  return rings.slice(found).filter((ring, index) => !index || inRing(outer, ring.at[0], ring.at[1]));
}

/** Moves a piece and what stands on it, or everything when there is none. */
export function movePiece(drawing: MapDrawing, rings: Stroke[], piece: Stroke[] | null, dx: number, dy: number): Partial<MapDrawing> {
  const going = new Set(piece ?? rings);
  const outer = piece?.[0].at;
  const on = (x: number, y: number) => !outer || inRing(outer, x, y);
  const mostly = (at: number[]) => at.reduce((count, x, index) => count + (index % 2 ? 0 : on(x, at[index + 1]) ? 1 : -1), 0) > 0;
  const shift = (at: number[]) => at.map((value, index) => tidy(value + (index % 2 ? dy : dx)));
  const rides = (item: MapItem) => (item.kind === "line" ? mostly(item.at) : on(item.x, item.y));
  return {
    strokes: [...rings.filter((ring) => !going.has(ring)), ...rings.filter((ring) => going.has(ring)).map((ring) => ({ ...ring, at: shift(ring.at) }))],
    ...(drawing.coastRubs ? { coastRubs: drawing.coastRubs.map((rub) => (mostly(rub.at) ? { ...rub, at: shiftedLine(rub.at, dx, dy) } : rub)) } : {}),
    items: drawing.items.map((item) => (rides(item) ? ({ ...item, ...shifted(item, dx, dy) } as MapItem) : item)),
  };
}

/** Pulls at the coast under a brush: most in its middle, and not at all past its rim. Where that stretches the coast smooth, it is made rough again. */
export function pushed(rings: Stroke[], x: number, y: number, dx: number, dy: number, wide: number): Stroke[] {
  const reach = wide / 2;
  const stretch = 1 + (1.6 * Math.hypot(dx, dy)) / reach;
  return rings.map((ring) => {
    const { at } = ring;
    const out: number[] = [];
    let hit = false;
    for (let i = 0; i < at.length; i += 2) {
      const [ax, ay] = [at[i], at[i + 1]];
      const [bx, by] = [at[(i + 2) % at.length], at[(i + 3) % at.length]];
      const long = Math.hypot(bx - ax, by - ay);
      // A long straight part needs more points before it can bend.
      const near = Math.hypot(ax - x, ay - y) < reach + long;
      const parts = near ? Math.min(400, Math.max(1, Math.ceil((long * stretch) / GAP))) : 1;
      for (let part = 0; part < parts; part += 1) {
        const [px, py] = [ax + ((bx - ax) * part) / parts, ay + ((by - ay) * part) / parts];
        const far = Math.hypot(px - x, py - y) / reach;
        const much = far < 1 ? (1 - far * far) ** 2 : 0;
        if (much) hit = true;
        if (part && !near) continue;
        const [tx, ty] = [px + dx * much, py + dy * much];
        const stretched = far < 1 ? Math.min(1, ((Math.hypot(dx, dy) / reach) * 4 * far * (1 - far * far)) / 1.2) : 0;
        const [sx, sy] = stretched ? stray(tx, ty) : [0, 0];
        out.push(tidy(tx + sx * stretched), tidy(ty + sy * stretched));
      }
    }
    return hit ? { ...ring, at: out } : ring;
  });
}
