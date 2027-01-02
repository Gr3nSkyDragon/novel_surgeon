import { t } from "../i18n";
import { bible, entryById, type Entry } from "./bible";
import { RELATION_KINDS, mapEntries, relationsOf, type Relation, type RelationKind } from "./relations";
import { escapeHtml as escapeXml } from "./markdown";
import type { PrintedMap } from "./maps";
import type { Project } from "./types";

/**
 * The family tree: the Story Bible's parents, children and couples laid out by
 * generation, or everyone by the house or faction they belong to. It is worked
 * out from the relationships each time, so it is never out of date, on screen
 * or in print.
 */
export type TreeBy = "generations" | "houses";
/** How the tree is shown, kept in the book so it prints the same. */
export type TreeLook = { by?: TreeBy; /** Romances, rivalries, and the other ties are drawn too. */ ties?: boolean };

export type TreeCard = { id: string; name: string; line: string; house: number; x: number; y: number };
export type TreeLine = { d: string; kind: RelationKind };
export type House = { name: string; hex: string };
export type TreeBox = { name: string; house: number; x: number; y: number; w: number; h: number };
export type FamilyTree = { width: number; height: number; cards: TreeCard[]; lines: TreeLine[]; houses: House[]; boxes: TreeBox[] };

export const CARD = { w: 184, h: 56 };
const GAP = 26;
const ROW = CARD.h + 78;
const EDGE = 24;
const HOUSE_COLORS = ["#b5523b", "#3d7cc9", "#4f9a5a", "#c9a227", "#8a6fc0", "#2f9c95", "#c2608f", "#7a8594"];

/** The house someone belongs to: a group they are a member of, or the outermost subgroup they are in. */
export function houseOf(project: Project, entry: Entry): string | undefined {
  for (const link of relationsOf(project, entry.id)) {
    const other = link.kind === "member" && entryById(project, link.from === entry.id ? link.to : link.from);
    if (other && other.kind === "group") return other.name.trim() || undefined;
  }
  return entry.folder?.split("/")[0];
}

const isPerson = (entry: Entry | undefined): entry is Entry => !!entry && entry.kind !== "group";

/** Everyone with a parent, a child, a spouse, or family. */
export function treeEntries(project: Project): Entry[] {
  const kin = new Set(relationsOf(project).flatMap((link) => (link.kind === "parent" || link.kind === "spouse" || link.kind === "family" ? [link.from, link.to] : [])));
  return bible(project).entries.filter((entry) => kin.has(entry.id) && isPerson(entry));
}

/** Which generation each is in, the oldest being 0. Couples are in the same one, and a loop of parents is cut where it closes. */
export function generations(ids: string[], links: Relation[]): { rank: Map<string, number>; units: string[][] } {
  const on = new Set(ids);
  const real = links.filter((link) => on.has(link.from) && on.has(link.to));
  const home = new Map(ids.map((id) => [id, [id]]));
  for (const { from, to } of real.filter((link) => link.kind === "spouse")) {
    const [one, other] = [home.get(from)!, home.get(to)!];
    if (one === other) continue;
    one.push(...other);
    for (const id of other) home.set(id, one);
  }
  const units = [...new Set(home.values())];
  const parents = new Map(units.map((unit) => [unit, new Set<string[]>()]));
  const children = new Map(units.map((unit) => [unit, new Set<string[]>()]));
  const above = (unit: string[], sought: string[], seen = new Set<string[]>()): boolean => unit === sought || (!seen.has(unit) && !!seen.add(unit) && [...parents.get(unit)!].some((up) => above(up, sought, seen)));
  for (const { from, to } of real.filter((link) => link.kind === "parent")) {
    const [up, down] = [home.get(from)!, home.get(to)!];
    if (above(up, down)) continue;
    parents.get(down)!.add(up);
    children.get(up)!.add(down);
  }
  const ranks = new Map<string[], number>();
  const rankOf = (unit: string[]): number => {
    const known = ranks.get(unit);
    if (known !== undefined) return known;
    const rank = Math.max(-1, ...[...parents.get(unit)!].map(rankOf)) + 1;
    ranks.set(unit, rank);
    return rank;
  };
  units.forEach(rankOf);
  // Someone who marries in brings their own parents to the row over them, not to the top.
  for (const unit of [...units].sort((a, b) => ranks.get(b)! - ranks.get(a)!)) {
    const below = [...children.get(unit)!].map((child) => ranks.get(child)!);
    if (below.length) ranks.set(unit, Math.max(ranks.get(unit)!, Math.min(...below) - 1));
  }
  // Family whose place isn't said goes beside the one they are family to.
  for (const { from, to } of real.filter((link) => link.kind === "family")) {
    for (const [loose, other] of [[from, to], [to, from]].map((pair) => pair.map((id) => home.get(id)!))) {
      if (!parents.get(loose)!.size && !children.get(loose)!.size && loose !== other) ranks.set(loose, ranks.get(other)!);
    }
  }
  return { rank: new Map(ids.map((id) => [id, ranks.get(home.get(id)!)!])), units };
}

/** In a marriage of three or more, the one with the most spouses stands in the middle. */
function sideBySide(unit: string[], links: Relation[]): string[] {
  if (unit.length < 3) return unit;
  const count = (id: string) => links.filter((link) => link.kind === "spouse" && (link.from === id || link.to === id)).length;
  const order: string[] = [];
  for (const [index, id] of [...unit].sort((a, b) => count(b) - count(a)).entries()) {
    if (index % 2) order.push(id);
    else order.unshift(id);
  }
  return order;
}

export function familyTree(project: Project, look: TreeLook = project.bible?.tree ?? {}): FamilyTree {
  const links = relationsOf(project);
  const by = look.by ?? "generations";
  const people = by === "houses" ? mapEntries(project).filter(isPerson) : treeEntries(project);
  const names = [...new Set(people.flatMap((entry) => houseOf(project, entry) ?? []))].sort((a, b) => a.localeCompare(b));
  const houses = names.map((name, index) => ({ name, hex: HOUSE_COLORS[index % HOUSE_COLORS.length] }));
  const ids = people.map((entry) => entry.id);
  const { rank, units } = generations(ids, links);
  const at = new Map<string, { x: number; y: number }>();
  const boxes: TreeBox[] = [];
  let width = 0;

  if (by === "houses") {
    const house = (id: string) => houseOf(project, people.find((entry) => entry.id === id)!) ?? "";
    let left = EDGE;
    for (const name of [...names, ""]) {
      const inside = ids.filter((id) => house(id) === name);
      if (!inside.length) continue;
      const pad = 16;
      const rows = new Map<number, string[]>();
      // Couples stay together within their house, and a row too long to read starts another.
      for (const unit of units) for (const id of sideBySide(unit, links)) if (inside.includes(id)) rows.set(rank.get(id)!, [...(rows.get(rank.get(id)!) ?? []), id]);
      const lines = [...rows].sort(([a], [b]) => a - b).flatMap(([, row]) => Array.from({ length: Math.ceil(row.length / 4) }, (_, n) => row.slice(n * 4, n * 4 + 4)));
      const wide = Math.max(...lines.map((row) => row.length)) * (CARD.w + GAP) - GAP;
      const top = EDGE + 44;
      lines.forEach((row, n) => row.forEach((id, k) => at.set(id, { x: left + pad + (wide - (row.length * (CARD.w + GAP) - GAP)) / 2 + k * (CARD.w + GAP), y: top + n * ROW })));
      boxes.push({ name: name || t("No House"), house: names.indexOf(name), x: left, y: EDGE, w: wide + pad * 2, h: 44 + (lines.length - 1) * ROW + CARD.h + pad });
      left += wide + pad * 2 + GAP;
    }
    width = left - GAP + EDGE;
  } else {
    const unitOf = new Map(units.flatMap((unit) => unit.map((id) => [id, unit] as const)));
    /** The couples and single people a unit's parents are in, above it. */
    const upOf = (unit: string[]): string[][] => {
      const homes = links.filter((link) => link.kind === "parent" && unit.includes(link.to)).map((link) => unitOf.get(link.from));
      return [...new Set(homes)].filter((up): up is string[] => !!up && rank.get(up[0])! < rank.get(unit[0])!);
    };
    const under = new Map<string[], string[][]>();
    for (const unit of units) {
      const up = upOf(unit)[0];
      if (up) under.set(up, [...(under.get(up) ?? []), unit]);
    }
    const own = (unit: string[]) => unit.length * (CARD.w + GAP) - GAP;
    const span = (unit: string[]): number => Math.max(own(unit), (under.get(unit) ?? []).reduce((sum, child) => sum + span(child) + GAP, -GAP));
    const place = (unit: string[], left: number): void => {
      const wide = span(unit);
      const below = under.get(unit) ?? [];
      let x = left + (wide - below.reduce((sum, child) => sum + span(child) + GAP, -GAP)) / 2;
      for (const child of below) {
        place(child, x);
        x += span(child) + GAP;
      }
      // Over the middle of their children, where there is room.
      const ends = below.flatMap((child) => child.filter((id) => links.some((link) => link.kind === "parent" && link.to === id && unit.includes(link.from))).map((id) => at.get(id)!.x + CARD.w / 2));
      const middle = ends.length ? (Math.min(...ends) + Math.max(...ends)) / 2 : left + wide / 2;
      const start = Math.min(left + wide - own(unit), Math.max(left, middle - own(unit) / 2));
      sideBySide(unit, links).forEach((id, n) => at.set(id, { x: start + n * (CARD.w + GAP), y: EDGE + rank.get(id)! * ROW }));
    };
    // Families joined by a marriage go next to each other.
    const roots = units.filter((unit) => !upOf(unit).length);
    const rootOf = (unit: string[]): string[] => (upOf(unit)[0] ? rootOf(upOf(unit)[0]) : unit);
    const order: string[][] = [];
    const visit = (root: string[]) => {
      if (order.includes(root)) return;
      order.push(root);
      for (const unit of units) {
        const ends = upOf(unit).map(rootOf);
        if (ends.includes(root)) ends.forEach(visit);
      }
    };
    roots.forEach(visit);
    let left = EDGE;
    for (const root of order) {
      place(root, left);
      left += span(root) + GAP * 1.6;
    }
    width = left - GAP * 1.6 + EDGE;
  }

  const cards = people.map((entry): TreeCard => ({ id: entry.id, name: entry.name.trim() || t("Unnamed"), line: entry.role?.trim() || entry.summary.trim(), house: names.indexOf(houseOf(project, entry) ?? ""), ...at.get(entry.id)! }));
  return {
    width: Math.max(Math.ceil(width), CARD.w + EDGE * 2),
    height: Math.ceil(Math.max(0, ...cards.map((card) => card.y + CARD.h), ...boxes.map((box) => box.y + box.h)) + EDGE),
    cards,
    lines: drawLines(links, at, !!look.ties),
    houses,
    boxes,
  };
}

type Spot = { x: number; y: number };

function drawLines(links: Relation[], at: Map<string, Spot>, ties: boolean): TreeLine[] {
  const here = links.filter((link) => at.has(link.from) && at.has(link.to));
  const middle = ({ x, y }: Spot) => ({ x: x + CARD.w / 2, y: y + CARD.h / 2 });
  const lines: TreeLine[] = [];
  /** Side by side, with nobody between them. */
  const beside = (a: Spot, b: Spot) => a.y === b.y && Math.abs(Math.abs(a.x - b.x) - CARD.w - GAP) < 1;
  const arc = (from: Spot, to: Spot, kind: RelationKind) => {
    const [a, b] = [middle(from), middle(to)];
    if (from.y === to.y) {
      const lift = Math.min(34, 16 + Math.abs(a.x - b.x) / 40);
      lines.push({ kind, d: `M ${a.x} ${from.y} C ${a.x} ${from.y - lift}, ${b.x} ${to.y - lift}, ${b.x} ${to.y}` });
    } else {
      const [up, down] = from.y < to.y ? [from, to] : [to, from];
      const [top, low] = [middle(up), middle(down)];
      // To the side of the middle, where the lines of descent are.
      const side = low.x < top.x ? -CARD.w / 4 : CARD.w / 4;
      const [x1, y1, x2, y2] = [top.x + side, up.y + CARD.h, low.x + CARD.w / 4, down.y];
      lines.push({ kind, d: `M ${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2}` });
    }
  };
  const couples = here.filter((link) => link.kind === "spouse");
  for (const { from, to } of couples) {
    const [a, b] = [at.get(from)!, at.get(to)!];
    if (beside(a, b)) lines.push({ kind: "spouse", d: `M ${Math.min(a.x, b.x) + CARD.w} ${a.y + CARD.h / 2} H ${Math.max(a.x, b.x)}` });
    else arc(a, b, "spouse");
  }
  // Each child hangs from the line between its parents, or from the parent it has.
  const starts: string[] = [];
  for (const child of new Set(here.filter((link) => link.kind === "parent").map((link) => link.to))) {
    const parents = here.filter((link) => link.kind === "parent" && link.to === child).map((link) => link.from);
    const pair = couples.find((link) => parents.includes(link.from) && parents.includes(link.to) && beside(at.get(link.from)!, at.get(link.to)!));
    const from = [
      ...(pair ? [{ x: (middle(at.get(pair.from)!).x + middle(at.get(pair.to)!).x) / 2, y: middle(at.get(pair.from)!).y }] : []),
      ...parents.filter((id) => id !== pair?.from && id !== pair?.to).map((id) => ({ x: middle(at.get(id)!).x, y: at.get(id)!.y + CARD.h })),
    ];
    const to = at.get(child)!;
    for (const start of from) {
      const key = `${start.x}|${start.y}`;
      if (!starts.includes(key)) starts.push(key);
      // Each family's lines turn at their own height, so two never run together.
      const turn = (start.y < to.y ? to.y : start.y + ROW) - 22 - (starts.indexOf(key) % 4) * 9;
      lines.push({ kind: "parent", d: `M ${start.x} ${start.y} V ${turn} H ${to.x + CARD.w / 2} V ${to.y}` });
    }
  }
  for (const link of here) {
    if (link.kind === "family" || (ties && link.kind !== "parent" && link.kind !== "spouse" && link.kind !== "member")) arc(at.get(link.from)!, at.get(link.to)!, link.kind);
  }
  return lines;
}

/* ---------- As a picture ---------- */

export type TreeInk = { paper: string; card: string; ink: string; muted: string; line: string };
export const PRINT_INK: TreeInk = { paper: "#ffffff", card: "#ffffff", ink: "#221c14", muted: "#5d5343", line: "#7d7365" };

/** Cuts words to about what fits. Wide letters, as in Chinese and Japanese, count twice. */
function fit(text: string, most: number): string {
  let room = most;
  const letters = [...text];
  for (const [index, letter] of letters.entries()) {
    room -= /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60]/.test(letter) ? 2 : 1;
    if (room < 0) return `${letters.slice(0, index - 1).join("").trimEnd()}…`;
  }
  return text;
}

/** The tree as an SVG that needs nothing else. `live` lets its cards be chosen on screen. */
export function treeSvg(tree: FamilyTree, ink: TreeInk = PRINT_INK, live = false): string {
  const font = `font-family="Georgia, 'Times New Roman', serif"`;
  const used = RELATION_KINDS.filter((kind) => tree.lines.some((line) => line.kind === kind.id && kind.id !== "parent"));
  // What the colors and dashes mean, under the tree.
  const key = [
    ...(tree.boxes.length ? [] : tree.houses.map((house) => ({ name: house.name, mark: (x: number, y: number) => `<rect x="${x}" y="${y - 7}" width="6" height="14" rx="2" fill="${house.hex}"/>`, wide: 14 }))),
    ...used.map((kind) => ({ name: kind.label, mark: (x: number, y: number) => `<path d="M ${x} ${y} h 24" stroke="${kind.hex}" stroke-width="2.5"${kind.dash ? ` stroke-dasharray="${kind.dash}"` : ""}/>`, wide: 32 })),
  ];
  const room = Math.max(tree.width, 320);
  let [x, y] = [EDGE, tree.height + 10];
  const legend = key.map((item) => {
    const name = fit(item.name, 30);
    const wide = item.wide + name.length * 7.4 + 22;
    if (x > EDGE && x + wide > room - EDGE) [x, y] = [EDGE, y + 24];
    const drawn = `${item.mark(x, y)}<text x="${x + item.wide}" y="${y + 4.5}" font-size="13" fill="${ink.muted}">${escapeXml(name)}</text>`;
    x += wide;
    return drawn;
  });
  const height = key.length ? y + 22 : tree.height;
  const lines = tree.lines.map(({ d, kind }) => {
    const { hex, dash } = RELATION_KINDS.find((item) => item.id === kind)!;
    return `<path d="${d}" fill="none" stroke="${kind === "parent" ? ink.line : hex}" stroke-width="${kind === "parent" ? 1.8 : 2.4}"${dash ? ` stroke-dasharray="${dash}"` : ""} stroke-linejoin="round"/>`;
  });
  const boxes = tree.boxes.map((box) => {
    const hex = tree.houses[box.house]?.hex ?? ink.line;
    return `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="14" fill="${hex}" fill-opacity="0.09" stroke="${hex}" stroke-opacity="0.55"/><text x="${box.x + 16}" y="${box.y + 28}" font-size="17" font-weight="700" fill="${ink.ink}">${escapeXml(fit(box.name, Math.floor((box.w - 32) / 9)))}</text>`;
  });
  const cards = tree.cards.map((card) => {
    const hex = tree.houses[card.house]?.hex;
    const open = live ? `<g data-entry="${escapeXml(card.id)}" role="button" tabindex="0" aria-label="${escapeXml(card.name)}">` : "<g>";
    const middle = card.x + CARD.w / 2;
    return `${open}<title>${escapeXml([card.name, card.line].filter(Boolean).join(". "))}</title><rect x="${card.x}" y="${card.y}" width="${CARD.w}" height="${CARD.h}" rx="9" fill="${ink.card}" stroke="${ink.line}"/>${hex ? `<rect x="${card.x}" y="${card.y + 9}" width="5" height="${CARD.h - 18}" fill="${hex}"/>` : ""}<text x="${middle}" y="${card.y + (card.line ? 25 : 33)}" text-anchor="middle" font-size="15" font-weight="700" fill="${ink.ink}">${escapeXml(fit(card.name, 20))}</text>${card.line ? `<text x="${middle}" y="${card.y + 43}" text-anchor="middle" font-size="12" fill="${ink.muted}">${escapeXml(fit(card.line, 27))}</text>` : ""}</g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${room} ${Math.ceil(height)}" width="${room}" height="${Math.ceil(height)}" ${font}>${ink.paper ? `<rect width="100%" height="100%" fill="${ink.paper}"/>` : ""}${boxes.join("")}${lines.join("")}${cards.join("")}${legend.join("")}</svg>`;
}

/* ---------- In the book ---------- */

export type TreePlace = "no" | "front" | "back";

export function treePlace(project: Project): TreePlace {
  if (project.back?.family && !project.back.family.hidden) return "back";
  return project.front?.maps?.tree && !project.front.maps.hidden ? "front" : "no";
}

/** Prints the tree with the maps at the front, on a page of its own at the back, or not at all. */
export function printTree(project: Project, place: TreePlace): Project {
  const { tree: _, ...front } = project.front?.maps ?? { hidden: true };
  // With no maps page yet, it comes for the tree alone.
  const fresh = !project.front?.maps || project.front.maps.hidden;
  const maps = place === "front" ? { ...front, hidden: undefined, tree: true as const } : front;
  let next = project;
  if (place === "front" || project.front?.maps) next = { ...next, front: { ...next.front, maps } };
  if (place === "front" && fresh && next.bible?.maps) next = { ...next, bible: { ...next.bible, maps: next.bible.maps.map((map) => ({ ...map, leftOut: true })) } };
  if (place === "back") return { ...next, back: { ...next.back, family: { text: "", ...next.back?.family, hidden: undefined } } };
  return next.back?.family ? { ...next, back: { ...next.back, family: { ...next.back.family, hidden: true } } } : next;
}

/** The tree as a page of the book. With nobody on it, there is none. */
export function printedTree(project: Project, name: string): PrintedMap[] {
  const tree = familyTree(project);
  if (!tree.cards.length) return [];
  const svg = treeSvg(tree);
  const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(svg)!;
  return [{ id: "family-tree", name, file: "", w: Number(w), h: Number(h), svg, pins: tree.cards.map((card) => ({ x: card.x / tree.width, y: card.y / tree.height, name: card.name })) }];
}

export const setTreeLook = (project: Project, look: TreeLook): Project => {
  const now = { ...project.bible?.tree, ...look };
  const { tree: _, ...rest } = bible(project);
  const kept = parseTree(now);
  return { ...project, bible: { ...rest, ...(kept ? { tree: kept } : {}) } };
};

export function parseTree(value: unknown): TreeLook | undefined {
  const raw = value as TreeLook | null | undefined;
  const look: TreeLook = { ...(raw?.by === "houses" ? { by: "houses" as const } : {}), ...(raw?.ties === true ? { ties: true } : {}) };
  return Object.keys(look).length ? look : undefined;
}
