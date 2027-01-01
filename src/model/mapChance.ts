/** Chance that comes out the same every time, so that a map looks the same whenever it is drawn. */
export const chance = (x: number, y: number, seed: number) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
/** Wanders smoothly between -1 and 1. */
export function drift(x: number, y: number, seed: number): number {
  const [cx, cy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - cx, y - cy];
  const [sx, sy] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
  const top = chance(cx, cy, seed) * (1 - sx) + chance(cx + 1, cy, seed) * sx;
  const low = chance(cx, cy + 1, seed) * (1 - sx) + chance(cx + 1, cy + 1, seed) * sx;
  return (top * (1 - sy) + low * sy) * 2 - 1;
}

/** How far a coast strays from a smooth line at a point, at each of its turns from broad to fine. */
export function stray(x: number, y: number): [number, number] {
  const way = (seed: number, fine: number) => (drift(x / 70, y / 70, seed) + drift(x / 21, y / 21, seed + 1) * 0.5 + drift(x / 8, y / 8, fine) * 0.25) * STRAY;
  return [way(1, 9), way(3, 10)];
}
export const STRAY = 15;
