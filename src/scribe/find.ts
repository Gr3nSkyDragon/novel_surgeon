import { sound, type Corners, type Pixels, type Spot } from "./shape";

/** The size a photo is looked at in: enough for the edges, too small for the words. */
export const LOOK = 320;

/** A straight edge: the points where x * nx + y * ny = far. The normal points to the brighter side. */
type Line = { nx: number; ny: number; far: number; turn: number };

const TURNS = 180;
const STEP = (2 * Math.PI) / TURNS;
const NORMALS = Array.from({ length: TURNS }, (_, turn) => [Math.cos(turn * STEP), Math.sin(turn * STEP)]);

/** The most (or least) within `reach` of each point. */
function spread(from: Float32Array, width: number, height: number, reach: number, pick: (a: number, b: number) => number): Float32Array {
  const pass = (source: Float32Array, step: number, count: number, line: number, lines: number) => {
    const out = new Float32Array(source.length);
    for (let row = 0; row < lines; row += 1) {
      for (let at = 0; at < count; at += 1) {
        let best = source[row * line + at * step];
        for (let near = Math.max(0, at - reach); near <= Math.min(count - 1, at + reach); near += 1) best = pick(best, source[row * line + near * step]);
        out[row * line + at * step] = best;
      }
    }
    return out;
  };
  return pass(pass(from, 1, width, width, height), width, height, 1, width);
}

const meet = (a: Line, b: Line): Spot => {
  const all = a.nx * b.ny - a.ny * b.nx;
  return { x: (a.far * b.ny - b.far * a.ny) / all, y: (a.nx * b.far - b.nx * a.far) / all };
};
/** How far apart two directions are, in steps, at most half a turn. */
const apart = (a: number, b: number) => {
  const gap = Math.abs(a - b) % TURNS;
  return Math.min(gap, TURNS - gap);
};

/**
 * Where the page is in a photo, or null when it can't be told. A page is four
 * straight edges with paper on the inner side of each. That also finds the
 * fold or the rings between it and the next page.
 */
export function findPage({ data, width, height }: Pixels): Corners | null {
  // Paper is pale in every color, and what lies around it seldom is.
  const pale = new Float32Array(width * height);
  for (let at = 0; at < pale.length; at += 1) pale[at] = Math.min(data[at * 4], data[at * 4 + 1], data[at * 4 + 2]);
  // Takes out writing and ruled lines, which are thin and dark.
  const plain = spread(spread(pale, width, height, 2, Math.max), width, height, 2, Math.min);

  const across = new Float32Array(plain.length);
  const down = new Float32Array(plain.length);
  const strong: number[] = [];
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const at = y * width + x;
      const [a, b, c, d, e, f, g, h] = [plain[at - width - 1], plain[at - width], plain[at - width + 1], plain[at - 1], plain[at + 1], plain[at + width - 1], plain[at + width], plain[at + width + 1]];
      across[at] = (c + 2 * e + h - a - 2 * d - f) / 8;
      down[at] = (f + 2 * g + h - a - 2 * b - c) / 8;
      strong.push(Math.hypot(across[at], down[at]));
    }
  }
  const enough = Math.max(3, [...strong].sort((a, b) => a - b)[Math.floor(strong.length * 0.8)]);

  // Every edge point votes for the lines it could be on.
  const reach = Math.ceil(Math.hypot(width, height));
  const votes = new Float32Array(TURNS * (2 * reach + 1));
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const at = y * width + x;
      const size = Math.hypot(across[at], down[at]);
      if (size < enough) continue;
      const turn = Math.round(Math.atan2(down[at], across[at]) / STEP);
      for (let near = turn - 5; near <= turn + 5; near += 1) {
        const way = (near + TURNS) % TURNS;
        votes[way * (2 * reach + 1) + Math.round(x * NORMALS[way][0] + y * NORMALS[way][1]) + reach] += Math.min(size, enough * 3);
      }
    }
  }
  const lines: Line[] = [];
  const order = Array.from(votes.keys()).filter((at) => votes[at] > enough * Math.min(width, height) * 0.15).sort((a, b) => votes[b] - votes[a]);
  for (const at of order) {
    const turn = Math.floor(at / (2 * reach + 1));
    const far = (at % (2 * reach + 1)) - reach;
    if (lines.some((line) => apart(line.turn, turn) <= 4 && Math.abs(line.far - far) <= 6)) continue;
    lines.push({ nx: NORMALS[turn][0], ny: NORMALS[turn][1], far, turn });
    if (lines.length === 40) break;
  }

  /** How much of a side has an edge under it. */
  const held = (from: Spot, to: Spot) => {
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    const [nx, ny] = [(from.y - to.y) / long, (to.x - from.x) / long];
    let found = 0;
    const count = 40;
    for (let step = 0; step < count; step += 1) {
      const part = (step + 0.5) / count;
      const [x, y] = [from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part];
      for (let off = -2; off <= 2; off += 1) {
        const [column, row] = [Math.round(x + nx * off), Math.round(y + ny * off)];
        if (column < 1 || row < 1 || column >= width - 1 || row >= height - 1) continue;
        const at = row * width + column;
        if (across[at] * nx + down[at] * ny > enough * 0.6) {
          found += 1;
          break;
        }
      }
    }
    return found / count;
  };

  let ink = 0;
  for (let at = 0; at < pale.length; at += 1) ink += (plain[at] - pale[at]) / pale.length;
  /** The edge of a shadow has writing on both sides of it. The edge of a page doesn't. */
  const cuts = (from: Spot, to: Spot) => {
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    const [nx, ny] = [(from.y - to.y) / long, (to.x - from.x) / long];
    const written = (side: number) => {
      let [sum, count] = [0, 0];
      for (let step = 0; step < 60; step += 1) {
        for (let off = 3; off <= 10; off += 1) {
          const x = Math.round(from.x + ((to.x - from.x) * (step + 0.5)) / 60 + nx * off * side);
          const y = Math.round(from.y + ((to.y - from.y) * (step + 0.5)) / 60 + ny * off * side);
          if (x < 0 || y < 0 || x >= width || y >= height) continue;
          sum += plain[y * width + x] - pale[y * width + x];
          count += 1;
        }
      }
      return count ? sum / count : 0;
    };
    return Math.min(written(1), written(-1)) > ink * 0.8;
  };
  const sidesOf = (corners: Corners) => corners.map((at, side) => held(at, corners[(side + 1) % 4]));
  const total = (sides: number[]) => sides.reduce((sum, side) => sum + side, 0);

  const slack = 0.03 * Math.max(width, height);
  const inside = ({ x, y }: Spot) => x > -slack && y > -slack && x < width + slack && y < height + slack;
  const quarter = TURNS / 4;
  let best: { corners: Corners; score: number } | null = null;
  const facing = lines.flatMap((a, index) => lines.slice(index + 1).filter((b) => apart(a.turn, b.turn) > TURNS / 2 - 15 && -(b.far + a.far) > 0.25 * Math.min(width, height)).map((b) => [a, b] as const));
  for (const [index, [a, c]] of facing.entries()) {
    for (const [one, two] of facing.slice(index + 1)) {
      if (Math.abs(apart(a.turn, one.turn) - quarter) > 14 || Math.abs(apart(c.turn, two.turn) - quarter) > 14) continue;
      // In order around the page.
      const [b, d] = a.nx * one.ny - a.ny * one.nx > 0 ? [one, two] : [two, one];
      const corners: Corners = [meet(d, a), meet(a, b), meet(b, c), meet(c, d)];
      if (!corners.every(inside) || !sound(corners)) continue;
      const area = Math.abs(corners.reduce((sum, at, side) => sum + at.x * corners[(side + 1) % 4].y - corners[(side + 1) % 4].x * at.y, 0)) / 2 / (width * height);
      if (area < 0.15) continue;
      const sides = sidesOf(corners);
      if (Math.min(...sides) < 0.35) continue;
      const score = total(sides) / 4 + 0.35 * Math.sqrt(area);
      if ((!best || score > best.score) && !corners.some((at, side) => cuts(at, corners[(side + 1) % 4]))) best = { corners, score };
    }
  }
  if (!best) return null;
  // A page is seldom quite flat, so each corner may move a little to where its two sides fit better.
  let { corners } = best;
  let fit = total(sidesOf(corners));
  for (const far of [12, 6, 3, 1]) {
    for (let side = 0; side < 4; side += 1) {
      for (const [x, y] of [[-far, 0], [far, 0], [0, -far], [0, far]]) {
        const moved = corners.map((at, index) => (index === side ? { x: at.x + x, y: at.y + y } : at)) as Corners;
        const better = inside(moved[side]) && sound(moved) ? total(sidesOf(moved)) : 0;
        if (better > fit + 0.02) [corners, fit] = [moved, better];
      }
    }
  }
  // From the top left.
  const first = corners.reduce((low, at, index) => (at.x + at.y < corners[low].x + corners[low].y ? index : low), 0);
  return [0, 1, 2, 3].map((index) => {
    const { x, y } = corners[(first + index) % 4];
    return { x: Math.min(Math.max(x, 0), width), y: Math.min(Math.max(y, 0), height) };
  }) as Corners;
}
