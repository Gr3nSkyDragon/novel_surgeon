/** The Idea Garden's pages, and the order the writer keeps them in. */
export const GARDEN = ["scratchpad", "research", "brainstorm", "plotgrid", "plotlines", "storygraph", "timeline"] as const;
export type GardenPage = (typeof GARDEN)[number];

export const inGarden = (view: string): view is GardenPage => (GARDEN as readonly string[]).includes(view);

/** Each page once. One these saved choices have never heard of goes at the end. */
export function parseGarden(value: unknown): GardenPage[] {
  const left = new Set<GardenPage>(GARDEN);
  const kept = (Array.isArray(value) ? value : []).filter((id): id is GardenPage => left.delete(id as GardenPage));
  return [...kept, ...left];
}

/** Puts a page at a place, counted without the page itself. */
export function placePage(order: GardenPage[], id: GardenPage, at: number): GardenPage[] {
  const rest = order.filter((item) => item !== id);
  return [...rest.slice(0, Math.max(0, at)), id, ...rest.slice(Math.max(0, at))];
}
