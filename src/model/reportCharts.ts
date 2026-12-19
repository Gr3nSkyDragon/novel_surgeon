import { escapeHtml } from "./markdown";

/**
 * Charts for reports, as plain SVG that prints sharply and can be drawn as a
 * picture for Word. They sit still on white paper, so every one carries its
 * own labels, and the tables beside them hold the exact figures.
 */

export type ChartItem = { label: string; value: number; color?: string };

export type Chart =
  /** Upright columns, in order: lengths, chapters, months. */
  | { kind: "columns"; title: string; items: ChartItem[]; bands?: { from: number; to: number; label: string }[] }
  /** Ranked bars with their labels beside them. */
  | { kind: "bars"; title: string; items: ChartItem[]; unit?: string }
  /** One line over time. */
  | { kind: "line"; title: string; points: { at: number; value: number }[] };

/** One hue for every plain figure. Only tags bring their own colors. */
const FILL = "#3b6ea5";
const BAND = "#e9e4d8";
const INK = "#1f1d1a";
const MUTED = "#66615a";
const GRID = "#dedad2";
const WIDTH = 660;
const FONT = `font-family="'Segoe UI', 'Helvetica Neue', Arial, sans-serif"`;

export function chartSize(chart: Chart): { w: number; h: number } {
  return { w: WIDTH, h: chart.kind === "bars" ? 8 + chart.items.length * 22 : 218 };
}

export function chartSvg(chart: Chart): string {
  const { w, h } = chartSize(chart);
  const body = chart.kind === "columns" ? columns(chart, h) : chart.kind === "bars" ? bars(chart) : line(chart, h);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${escapeHtml(chart.title)}" ${FONT}>${body}</svg>`;
}

function label(x: number, y: number, text: string, extra = "", size = 10.5): string {
  return `<text x="${n(x)}" y="${n(y)}" font-size="${size}" fill="${MUTED}" ${extra}>${escapeHtml(text)}</text>`;
}

function n(value: number): string {
  return String(Math.round(value * 10) / 10);
}

function short(value: number): string {
  return value >= 10000 ? `${Math.round(value / 1000)}K` : value >= 1000 ? `${n(value / 1000)}K` : n(value);
}

/** A round top for the axis, and the steps up to it. */
export function axis(max: number): { top: number; ticks: number[] } {
  const rough = Math.max(max, 1) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= rough)!;
  const count = Math.ceil(Math.max(max, 1) / step - 1e-9);
  return { top: step * count, ticks: Array.from({ length: count + 1 }, (_, index) => index * step) };
}

const LEFT = 40;
const TOP = 26;
const BOTTOM = 24;

function frame(top: number, ticks: number[], height: number): { y: (value: number) => number; grid: string } {
  const y = (value: number) => TOP + (1 - value / top) * (height - TOP - BOTTOM);
  const grid = ticks
    .map((tick) => `<line x1="${LEFT}" x2="${WIDTH}" y1="${n(y(tick))}" y2="${n(y(tick))}" stroke="${tick ? GRID : MUTED}" stroke-width="${tick ? 0.75 : 1}"/>${label(LEFT - 6, y(tick) + 3.5, short(tick), `text-anchor="end"`)}`)
    .join("");
  return { y, grid };
}

function columns(chart: Extract<Chart, { kind: "columns" }>, height: number): string {
  const { items, bands = [] } = chart;
  const { top, ticks } = axis(Math.max(...items.map((item) => item.value), ...bands.map((band) => band.to), 1));
  const { y, grid } = frame(top, ticks, height);
  const slot = (WIDTH - LEFT) / Math.max(1, items.length);
  const width = Math.min(46, Math.max(1, slot - Math.max(2, slot * 0.25)));
  const highest = items.reduce((best, item, index) => (item.value > items[best].value ? index : best), 0);
  // Labels and figures go on every column while they fit, then on every second, fifth...
  const longest = Math.max(...items.map((item) => item.label.length), 1);
  const every = [1, 2, 5, 10, 20, 50].find((step) => step * slot >= longest * 6 + 6) ?? items.length;
  const numbered = slot >= 34;
  const shaded = bands.map((band) => `<rect x="${LEFT}" width="${WIDTH - LEFT}" y="${n(y(band.to))}" height="${n(y(band.from) - y(band.to))}" fill="${BAND}"/>`).join("");
  const drawn = items
    .map((item, index) => {
      const x = LEFT + slot * index + (slot - width) / 2;
      const tall = Math.max(0, y(0) - y(item.value));
      const round = Math.min(3, width / 2, tall);
      const shape = tall > 0 ? `<path fill="${escapeHtml(item.color ?? FILL)}" d="M${n(x)} ${n(y(0))}v${n(round - tall)}q0 ${n(-round)} ${n(round)} ${n(-round)}h${n(width - 2 * round)}q${n(round)} 0 ${n(round)} ${n(round)}v${n(tall - round)}z"/>` : "";
      const value = item.value > 0 && (numbered || index === highest) ? `<text x="${n(x + width / 2)}" y="${n(y(item.value) - 5)}" font-size="10.5" fill="${INK}" text-anchor="middle">${numbered && slot < 52 ? short(item.value) : item.value.toLocaleString()}</text>` : "";
      return shape + value + (index % every === 0 ? label(x + width / 2, height - 8, item.label, `text-anchor="middle"`) : "");
    })
    .join("");
  // Named above the plot, where no column or figure can reach.
  const names = bands.map((band, index) => `<rect x="${LEFT + index * 200}" y="1" width="12" height="9" fill="${BAND}" stroke="${GRID}"/>${label(LEFT + 17 + index * 200, 9.5, band.label)}`).join("");
  return shaded + grid + drawn + names;
}

function bars(chart: Extract<Chart, { kind: "bars" }>): string {
  const longest = Math.max(...chart.items.map((item) => item.label.length), 1);
  const left = Math.min(220, longest * 6.4 + 14);
  const room = WIDTH - left - 96;
  const top = Math.max(...chart.items.map((item) => item.value), 1);
  return chart.items
    .map((item, index) => {
      const y = 4 + index * 22;
      const width = (item.value / top) * room;
      const name = item.label.length * 6.4 > 206 ? `${item.label.slice(0, 31)}…` : item.label;
      const round = Math.min(3, width);
      return `<text x="${n(left - 8)}" y="${y + 13}" font-size="11" fill="${INK}" text-anchor="end">${escapeHtml(name)}</text>${
        width > 0 ? `<path fill="${escapeHtml(item.color ?? FILL)}" d="M${n(left)} ${y + 2}h${n(width - round)}q${n(round)} 0 ${n(round)} ${n(round)}v${n(14 - 2 * round)}q0 ${n(round)} ${n(-round)} ${n(round)}h${n(round - width)}z"/>` : ""
      }${label(left + width + 6, y + 13, `${item.value.toLocaleString(undefined, { maximumFractionDigits: 1 })}${chart.unit ?? ""}`, "", 11)}`;
    })
    .join("");
}

function line(chart: Extract<Chart, { kind: "line" }>, height: number): string {
  const points = thin(chart.points, 400);
  const { top, ticks } = axis(Math.max(...points.map((point) => point.value), 1));
  const { y, grid } = frame(top, ticks, height);
  const from = points[0].at;
  const span = Math.max(1, points[points.length - 1].at - from);
  const x = (at: number) => LEFT + 6 + ((at - from) / span) * (WIDTH - LEFT - 12);
  const date = (at: number) => new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const last = points[points.length - 1];
  return `${grid}<path fill="none" stroke="${FILL}" stroke-width="2" stroke-linejoin="round" d="${points.map((point, index) => `${index ? "L" : "M"}${n(x(point.at))} ${n(y(point.value))}`).join("")}"/><circle cx="${n(x(last.at))}" cy="${n(y(last.value))}" r="4" fill="${FILL}" stroke="#fff" stroke-width="2"/><text x="${WIDTH - 6}" y="${n(Math.max(11, y(last.value) - 9))}" font-size="10.5" fill="${INK}" text-anchor="end">${last.value.toLocaleString()}</text>${label(LEFT, height - 8, date(from))}${label(WIDTH, height - 8, date(last.at), `text-anchor="end"`)}`;
}

/** At most `limit` points, always with the first and last. */
function thin<T>(points: T[], limit: number): T[] {
  if (points.length <= limit) return points;
  return Array.from({ length: limit }, (_, index) => points[Math.round((index * (points.length - 1)) / (limit - 1))]);
}
