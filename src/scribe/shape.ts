/** Finding a page in a photo and laying it flat. */
export type Spot = { x: number; y: number };
/** Top left, top right, bottom right, bottom left. */
export type Corners = [Spot, Spot, Spot, Spot];
export type Pixels = { data: Uint8ClampedArray; width: number; height: number };

export const wholeOf = (width: number, height: number): Corners => [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }];

/** Whether the corners still go around the page in order. */
export function sound(corners: Corners): boolean {
  return corners.every((at, index) => {
    const next = corners[(index + 1) % 4];
    const after = corners[(index + 2) % 4];
    return (next.x - at.x) * (after.y - next.y) - (next.y - at.y) * (after.x - next.x) > 0;
  });
}

/** The corners after the photo is turned a quarter to the right. */
export function turned([a, b, c, d]: Corners, height: number): Corners {
  const turn = ({ x, y }: Spot): Spot => ({ x: height - y, y: x });
  return [turn(d), turn(a), turn(b), turn(c)];
}

const between = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** How large the page is when flat, no longer than the reader needs. */
export function flatSize([a, b, c, d]: Corners, longest: number): { width: number; height: number } {
  const width = Math.max(between(a, b), between(d, c));
  const height = Math.max(between(a, d), between(b, c));
  const shrink = Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * shrink)), height: Math.max(1, Math.round(height * shrink)) };
}

/** Where a point of the flat page, from 0 to 1 each way, is in the photo. */
export function placeIn([a, b, c, d]: Corners): (across: number, down: number) => Spot {
  const [x1, y1, x2, y2] = [b.x - c.x, b.y - c.y, d.x - c.x, d.y - c.y];
  const [x3, y3] = [a.x - b.x + c.x - d.x, a.y - b.y + c.y - d.y];
  const all = x1 * y2 - x2 * y1;
  const g = (x3 * y2 - x2 * y3) / all;
  const h = (x1 * y3 - x3 * y1) / all;
  return (across, down) => {
    const deep = g * across + h * down + 1;
    return {
      x: ((b.x - a.x + g * b.x) * across + (d.x - a.x + h * d.x) * down + a.x) / deep,
      y: ((b.y - a.y + g * b.y) * across + (d.y - a.y + h * d.y) * down + a.y) / deep,
    };
  };
}

/** The page on its own, seen from straight above. */
export function flatten(photo: Pixels, corners: Corners, size: { width: number; height: number }): Pixels {
  const place = placeIn(corners);
  const { width, height } = size;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0, to = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1, to += 4) {
      const spot = place((x + 0.5) / width, (y + 0.5) / height);
      const left = Math.min(Math.max(spot.x - 0.5, 0), photo.width - 1);
      const top = Math.min(Math.max(spot.y - 0.5, 0), photo.height - 1);
      const [column, row] = [Math.floor(left), Math.floor(top)];
      const [right, low] = [left - column, top - row];
      const from = (row * photo.width + column) * 4;
      const over = column + 1 < photo.width ? 4 : 0;
      const under = row + 1 < photo.height ? photo.width * 4 : 0;
      for (let part = 0; part < 3; part += 1) {
        const upper = photo.data[from + part] * (1 - right) + photo.data[from + over + part] * right;
        const lower = photo.data[from + under + part] * (1 - right) + photo.data[from + under + over + part] * right;
        data[to + part] = upper * (1 - low) + lower * low;
      }
      data[to + 3] = 255;
    }
  }
  return { data, width, height };
}
