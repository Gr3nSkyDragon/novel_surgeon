import type { Pixels } from "./shape";

/** A row of writing, in parts of the page's width: where it starts, how much there is, and how far the margin would lean there if the whole page is tilted. */
export type Row = { left: number; ink: number; lean: number };

/** The width a page is looked at in. */
export const ROWS_LOOK = 640;
const TILT = 5;

/** The rows of writing on a flat page, top to bottom. Readers seldom say how far in a line stands, so it is measured. */
export function findRows({ data, width, height }: Pixels): Row[] {
  const gray = new Float32Array(width * height);
  for (let at = 0; at < gray.length; at += 1) gray[at] = data[at * 4] * 0.3 + data[at * 4 + 1] * 0.59 + data[at * 4 + 2] * 0.11;
  // Writing is darker than the paper right around it, whatever shadow lies over both.
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let run = 0;
    for (let x = 0; x < width; x += 1) {
      run += gray[y * width + x];
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + run;
    }
  }
  const reach = Math.round(width / 32);
  const dark = new Float32Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const [top, bottom] = [Math.max(0, y - reach), Math.min(height, y + reach + 1)];
    for (let x = 0; x < width; x += 1) {
      const [from, to] = [Math.max(0, x - reach), Math.min(width, x + reach + 1)];
      const around = (sums[bottom * (width + 1) + to] - sums[top * (width + 1) + to] - sums[bottom * (width + 1) + from] + sums[top * (width + 1) + from]) / ((bottom - top) * (to - from));
      dark[y * width + x] = 1 - gray[y * width + x] / Math.max(1, around);
    }
  }
  const edge = Math.round(width * 0.015);
  let spots: [number, number][] = [];
  for (let y = edge; y < height - edge; y += 1) for (let x = edge; x < width - edge; x += 1) if (dark[y * width + x] > 0.2) spots.push([x, y]);
  if (spots.length < 50) return [];

  // The tilt at which the rows stand out most.
  const size = height + 2 * Math.ceil(width * Math.tan((TILT * Math.PI) / 180));
  const shift = (size - height) / 2;
  const profile = (slope: number) => {
    const rows = new Float32Array(size);
    for (const [x, y] of spots) rows[Math.round(y - (x - width / 2) * slope + shift)] += 1;
    return rows;
  };
  let slope = 0;
  let best = 0;
  for (let step = -TILT * 4; step <= TILT * 4; step += 1) {
    const tried = Math.tan((step * Math.PI) / 720);
    const rows = profile(tried);
    let sharp = 0;
    for (let y = 2; y < size; y += 1) sharp += (rows[y] - rows[y - 2]) ** 2;
    if (sharp > best) [best, slope] = [sharp, tried];
  }

  // Ruled lines go right across, and are gone but for where writing crosses them.
  const ruled = profile(slope).map((count) => Number(count > width * 0.45));
  const thin = (x: number, y: number) => {
    let tall = 1;
    for (const way of [-1, 1]) for (let next = y + way; next >= 0 && next < height && dark[next * width + x] > 0.2; next += way) tall += 1;
    return tall <= Math.ceil(width / 130);
  };
  spots = spots.filter(([x, y]) => !ruled[Math.round(y - (x - width / 2) * slope + shift)] || !thin(x, y));

  // How far apart the rows are: the shift at which the page looks most like itself.
  const rows = profile(slope);
  const mean = spots.length / size;
  let gap = 0;
  let like = -Infinity;
  for (let far = Math.round(width / 45); far < width / 7; far += 1) {
    let sum = 0;
    for (let y = far; y < size; y += 1) sum += (rows[y] - mean) * (rows[y - far] - mean);
    if (sum / (size - far) > like) [like, gap] = [sum / (size - far), far];
  }
  const soft = Math.max(1, Math.round(gap / 7));
  const smooth = rows.map((_, y) => {
    let sum = 0;
    let weight = 0;
    for (let near = -2 * soft; near <= 2 * soft; near += 1) {
      const share = Math.exp(-(near * near) / (2 * soft * soft));
      sum += (rows[y + near] ?? 0) * share;
      weight += share;
    }
    return sum / weight;
  });
  const peaks: number[] = [];
  const order = [...smooth.keys()].sort((a, b) => smooth[b] - smooth[a]);
  for (const y of order) {
    if (smooth[y] < 2) break;
    if (peaks.every((peak) => Math.abs(peak - y) > gap * 0.6)) peaks.push(y);
  }
  peaks.sort((a, b) => a - b);

  // A tilted page leans at its margin too.
  const lean = peaks.map((peak) => ((peak - shift) * slope) / width);
  const columns = peaks.map(() => new Float32Array(width));
  const half = gap * 0.36;
  for (const [x, y] of spots) {
    const at = y - (x - width / 2) * slope + shift;
    const row = peaks.findIndex((peak) => Math.abs(peak - at) <= half);
    if (row >= 0) columns[row][x] += 1;
  }
  const near = Math.round(width / 25);
  const found = columns.flatMap((column, index) => {
    const total = column.reduce((sum, value) => sum + value, 0);
    if (total < gap * 0.8) return [];
    // Starts where there is writing to follow, not at a speck.
    let left = -1;
    let used = 0;
    for (let x = 0; x < width; x += 1) {
      if (!column[x]) continue;
      if (left < 0) {
        let ahead = 0;
        for (let next = x; next < Math.min(width, x + near); next += 1) ahead += column[next];
        if (ahead < gap * 0.3) continue;
        left = x;
      }
      used = x;
    }
    if (left < 0) return [];
    let ink = 0;
    let last = -near;
    for (let x = left; x <= used; x += 1) if (column[x]) { ink += Math.min(x - last, near / 2); last = x; }
    return [{ left: left / width, lean: lean[index], ink: ink / width, thick: total / Math.max(1, ink) }];
  });
  // The notebook's own lines are thinner than any writing.
  const usual = found.map(({ thick }) => thick).sort((a, b) => a - b)[Math.floor(found.length * 0.6)];
  return found.filter(({ thick }) => thick > usual * 0.55).map(({ left, lean: leans, ink }) => ({ left, lean: leans, ink }));
}
