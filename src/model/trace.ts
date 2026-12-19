/**
 * Turns pictures into outlines. A writer's own drop cap letters arrive as
 * pictures or as a font file of any kind; tracing both the same way makes one
 * plain font that the desk, print, e-books and Word all accept.
 */

/** How much ink each pixel holds, 0 (none) to 255. */
export type Ink = { data: Uint8Array; width: number; height: number };

/**
 * Ink from a picture's pixels. Dark on light counts as ink, and so does
 * anything drawn on a clear background, whatever its color. `colorful` says
 * whether the picture has colors that one ink would lose.
 */
export function inkOf(pixels: Uint8ClampedArray | Uint8Array, width: number, height: number): Ink & { colorful: boolean } {
  let clear = 0;
  let light = 0;
  let dark = 0;
  let vivid = 0;
  const count = width * height;
  for (let at = 0; at < count * 4; at += 4) {
    if (pixels[at + 3] < 128) {
      clear += 1;
      continue;
    }
    const [red, green, blue] = [pixels[at], pixels[at + 1], pixels[at + 2]];
    const bright = luminance(red, green, blue);
    if (bright > 150) light += 1;
    else dark += 1;
    if (Math.max(red, green, blue) - Math.min(red, green, blue) > 60) vivid += 1;
  }
  const solid = light + dark;
  // A drawing in one light tone on nothing, such as white letters: its shape is the ink, not its darkness.
  const shape = clear > count * 0.02 && (dark < solid * 0.03 || light < solid * 0.03);
  const data = new Uint8Array(count);
  for (let pixel = 0, at = 0; pixel < count; pixel += 1, at += 4) {
    const alpha = pixels[at + 3];
    data[pixel] = shape ? alpha : (alpha * (255 - luminance(pixels[at], pixels[at + 1], pixels[at + 2]))) / 255;
  }
  return { data, width, height, colorful: vivid > Math.max(20, (shape ? solid : dark) * 0.12) };
}

function luminance(red: number, green: number, blue: number): number {
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export type Box = { left: number; top: number; right: number; bottom: number };

/** The smallest box around the ink, ignoring the faint noise of a scan. Null for a blank picture. */
export function inkBox({ data, width, height }: Ink, least = 60): Box | null {
  // One stray speck should not count, so a row or column needs a few inked pixels.
  const rows = new Uint32Array(height);
  const columns = new Uint32Array(width);
  for (let y = 0, at = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1, at += 1) {
      if (data[at] < least) continue;
      rows[y] += 1;
      columns[x] += 1;
    }
  }
  const span = (counts: Uint32Array, across: number): [number, number] | null => {
    const enough = Math.max(1, Math.floor(across / 400));
    let from = 0;
    while (from < counts.length && counts[from] < enough) from += 1;
    if (from === counts.length) return null;
    let to = counts.length;
    while (counts[to - 1] < enough) to -= 1;
    return [from, to];
  };
  const across = span(columns, height);
  const down = span(rows, width);
  return across && down ? { left: across[0], right: across[1], top: down[0], bottom: down[1] } : null;
}

/** A closed outline: x, y, x, y... Ink lies to its left, so holes run the other way around. */
export type Contour = number[];

/**
 * The outlines of the ink, by marching squares. Where an edge crosses between
 * two pixels is worked out from how dark each is, so the outline is smooth.
 */
export function traceInk({ data, width, height }: Ink, { tolerance = 0.35, smallest = 3 } = {}): Contour[] {
  // A clear border, so outlines that touch the edge still close.
  const w = width + 2;
  const h = height + 2;
  const level = 127.5;
  const ink = (x: number, y: number) => (x < 1 || y < 1 || x > width || y > height ? 0 : data[(y - 1) * width + x - 1]);
  // Two edges belong to each pixel: the one to its right (even) and the one below it (odd).
  const next = new Int32Array(w * h * 2).fill(-1);
  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      const [a, b, c, d] = [ink(x, y), ink(x + 1, y), ink(x + 1, y + 1), ink(x, y + 1)];
      const corners = (a > level ? 1 : 0) | (b > level ? 2 : 0) | (c > level ? 4 : 0) | (d > level ? 8 : 0);
      if (corners === 0 || corners === 15) continue;
      const top = (y * w + x) * 2;
      const left = top + 1;
      const right = left + 2;
      const bottom = top + w * 2;
      const joined = a + b + c + d > level * 4;
      switch (corners) {
        case 1: next[left] = top; break;
        case 2: next[top] = right; break;
        case 3: next[left] = right; break;
        case 4: next[right] = bottom; break;
        case 6: next[top] = bottom; break;
        case 7: next[left] = bottom; break;
        case 8: next[bottom] = left; break;
        case 9: next[bottom] = top; break;
        case 11: next[bottom] = right; break;
        case 12: next[right] = left; break;
        case 13: next[right] = top; break;
        case 14: next[top] = left; break;
        case 5:
          if (joined) { next[right] = top; next[left] = bottom; } else { next[left] = top; next[right] = bottom; }
          break;
        case 10:
          if (joined) { next[top] = left; next[bottom] = right; } else { next[top] = right; next[bottom] = left; }
          break;
      }
    }
  }
  const contours: Contour[] = [];
  for (let start = 0; start < next.length; start += 1) {
    if (next[start] < 0) continue;
    const points: Contour = [];
    let edge = start;
    while (next[edge] >= 0) {
      const pixel = edge >> 1;
      const x = pixel % w;
      const y = (pixel - x) / w;
      const here = ink(x, y);
      const there = edge & 1 ? ink(x, y + 1) : ink(x + 1, y);
      const along = (level - here) / (there - here);
      // Pixel centers sit half a pixel in; the border moved everything by one.
      points.push(x - 0.5 + (edge & 1 ? 0 : along), y - 0.5 + (edge & 1 ? along : 0));
      const following = next[edge];
      next[edge] = -1;
      edge = following;
    }
    if (points.length < 6 || Math.abs(area(points)) < smallest) continue;
    const simple = simplify(points, tolerance);
    if (simple.length >= 6) contours.push(simple);
  }
  return contours;
}

/** Positive where the ink is inside, negative for a hole. */
export function area(points: Contour): number {
  let sum = 0;
  for (let at = 0; at < points.length; at += 2) {
    const to = (at + 2) % points.length;
    sum += points[to] * points[at + 1] - points[at] * points[to + 1];
  }
  return sum / 2;
}

/** Leaves out points that lie almost on the line between their neighbors (Douglas–Peucker). */
function simplify(points: Contour, tolerance: number): Contour {
  const count = points.length / 2;
  const keep = new Uint8Array(count);
  // A closed line needs two fixed ends: the first point and the one farthest from it.
  let far = 0;
  let farthest = -1;
  for (let index = 1; index < count; index += 1) {
    const distance = (points[index * 2] - points[0]) ** 2 + (points[index * 2 + 1] - points[1]) ** 2;
    if (distance > farthest) [far, farthest] = [index, distance];
  }
  keep[0] = keep[far] = 1;
  const spans: [number, number][] = [[0, far], [far, count]];
  while (spans.length) {
    const [from, to] = spans.pop()!;
    const [ax, ay] = [points[from * 2], points[from * 2 + 1]];
    const end = to % count;
    const [bx, by] = [points[end * 2] - ax, points[end * 2 + 1] - ay];
    const length = Math.hypot(bx, by) || 1;
    let worst = 0;
    let at = -1;
    for (let index = from + 1; index < to; index += 1) {
      const off = Math.abs((points[index * 2] - ax) * by - (points[index * 2 + 1] - ay) * bx) / length;
      if (off > worst) [worst, at] = [off, index];
    }
    if (worst <= tolerance) continue;
    keep[at] = 1;
    spans.push([from, at], [at, to]);
  }
  return points.filter((_, at) => keep[at >> 1]);
}
