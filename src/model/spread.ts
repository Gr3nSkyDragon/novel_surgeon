/** Something with a middle, such as an idea on a board. */
type Placed = { id: string; x: number; y: number };

/** Nudge ideas apart until none overlap, keeping the arrangement the writer made. x and y are each one's center. */
export function spreadOut(ideas: Placed[], size: (id: string) => { w: number; h: number }, gap = 14): Map<string, { x: number; y: number }> {
  const spots = ideas.map(({ id, x, y }) => ({ id, x, y, ...size(id) }));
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
