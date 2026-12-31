/** Writes website/designs, the designs drawn with AI. They are not in the app, but the SVG files can be added to it: npm run designs, after changing them here. */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BoxArt } from "../src/model/boxArt.ts";

const line = (d: string, width = 1.6, more = "") => `<path d="${d}" fill="none" stroke="K" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" ${more}/>`;
const shape = (d: string, width = 1.6, fill = "P") => `<path d="${d}" fill="${fill}" stroke="K" stroke-width="${width}" stroke-linejoin="round"/>`;
const solid = (d: string, fill = "K") => `<path d="${d}" fill="${fill}"/>`;
const at = (x: number, y: number, size: number, drawn: string, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${drawn}</g>`;
/** Whole squares `u` units wide. */
const squares = (u: number, fill: string, ...all: [x: number, y: number, w?: number, h?: number][]) =>
  `<path shape-rendering="crispEdges" fill="${fill}" d="${all.map(([x, y, w = 1, h = 1]) => `M${x * u} ${y * u}h${w * u}v${h * u}h${-w * u}z`).join("")}"/>`;

const ROSE = line("M0 0c0 -3 4 -3 4 0c0 4 -7 4 -7 -1c0 -6 11 -6 11 1c0 7 -14 7 -14 -2c0 -8 10 -9 14 -5", 1.3);
const LEAF = shape("M0 0Q5 -7 14 -5Q10 3 0 0Z", 1.1, "G");
const HEART = "M0 3.500C-1.500 -1 -8 -1.500 -8 -6.500C-8 -11 -2 -11.500 0 -7.500C2 -11.500 8 -11 8 -6.500C8 -1.500 1.500 -1 0 3.500Z";
const SPARK = solid("M0 -7L1.400 -1.400L7 0L1.400 1.400L0 7L-1.400 1.400L-7 0L-1.400 -1.400Z");
const phone = (fill: string) => solid("M18 0H102Q120 0 120 18V22Q120 40 102 40H16Q6 40 -9 42Q0 34 0 22V18Q0 0 18 0Z", fill);

/** A rectangle 120 by `h`, with corners `r` round. */
const boxed = (h: number, r: number) => (r ? `M${r} 0H${120 - r}Q120 0 120 ${r}V${h - r}Q120 ${h} ${120 - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z` : `M0 0H120V${h}H0Z`);
type Drawn = Omit<BoxArt, "word">;
const bubbles = [14, 0].map((r): Drawn => ({ id: r ? "ai-roundbubble" : "ai-squarebubble", label: r ? "Round bubble" : "Square bubble", w: 120, h: 40, out: [0, 0, 8, 0], cut: [r + 2, r + 2, r + 10, 33], pad: [4, 14, 5, 14], plain: r ? "round" : "square", art: `${solid(boxed(40, r), "G")}${solid("M17.6 40H30.4L17.6 48Z", "G")}` }));
const dialogues = [14, 0].map((r): Drawn => ({ id: r ? "ai-rounddialogue" : "ai-dialogue", label: r ? "Round dialogue box" : "Square dialogue box", w: 120, h: 44, out: [1, 1, 8, 1], cut: [r + 3, r + 3, r + 10, 33], pad: [7, 14, 8, 14], plain: r ? "round" : "square", wide: true, named: true, art: `${shape(boxed(44, r), 1.2)}${solid("M17.6 44H30.4L17.6 52Z")}` }));

/** What each part means is in BoxArt. */
export const DRAWN: Drawn[] = [
  ...bubbles,
  ...dialogues,
  { id: "ai-outlined", label: "Outline", w: 120, h: 44, out: [2, 2, 2, 14], cut: [32, 12, 12, 26], pad: [8, 16, 9, 16], plain: "round", art: shape("M10 0H110Q120 0 120 10V34Q120 44 110 44H10Q0 44 0 34V28L-13 22L0 16V10Q0 0 10 0Z") },
  { id: "ai-handset", label: "Phone", w: 120, h: 40, out: [0, 0, 3, 10], cut: [18, 19, 21, 30], pad: [6, 16, 7, 16], plain: "round", art: phone("G"), reply: phone("K") },
  { id: "ai-shadowed", label: "Heavy shadow", w: 120, h: 44, out: [2, 8, 18, 2], cut: [10, 12, 24, 44], pad: [8, 16, 9, 16], plain: "square", art: `${solid("M121 6H126V50H6V44H121Z")}${shape("M0 0H120V44H38L20 60V44H0Z", 2)}` },
  { id: "ai-nameplate", label: "Nameplate", w: 120, h: 44, out: [11, 1, 1, 1], cut: [18, 8, 8, 8], pad: [9, 16, 9, 16], plain: "square", tag: true, art: shape("M4 0H116Q120 0 120 4V40Q120 44 116 44H4Q0 44 0 40V4Q0 0 4 0Z") },
  { id: "ai-barred", label: "Side bar", w: 120, h: 40, out: [0, 0, 0, 0], cut: [2, 2, 2, 7], pad: [6, 14, 7, 18], plain: "bar", art: `${solid("M5 0H120V40H5Z", "G")}${solid("M0 0H5V40H0Z")}` },
  { id: "ai-notched", label: "Notched rule", w: 120, h: 44, out: [1, 1, 12, 1], cut: [4, 4, 14, 42], pad: [8, 12, 9, 12], plain: "rules", art: line("M0 44H22L30 54L38 44H120M0 0H120") },
  { id: "ai-roses", label: "Rose corners", w: 130, h: 64, out: [12, 12, 12, 12], cut: [42, 46, 42, 46], pad: [14, 22, 14, 22], plain: "round", art: `${line("M26 0H130V44M104 64H0V20")}${at(8, 6, 1.05, ROSE)}${at(17, -2, 0.9, LEAF, -14)}${at(1, 14, 0.9, LEAF, 100)}${at(122, 58, 1.05, ROSE, 180)}${at(113, 66, 0.9, LEAF, 166)}${at(129, 50, 0.9, LEAF, 280)}` },
  { id: "ai-twohearts", label: "Two hearts", w: 130, h: 48, out: [5, 2, 2, 16], cut: [34, 19, 19, 40], pad: [10, 20, 10, 26], plain: "round", art: `${shape("M16 0H114Q130 0 130 16V32Q130 48 114 48H16Q0 48 0 32V16Q0 0 16 0Z")}${at(-2, 13, 1.35, shape(HEART, 1.2, "K"), -14)}${at(8, 25, 0.95, shape(HEART, 1.4), 14)}` },
  { id: "ai-smoke", label: "Spell smoke", w: 130, h: 56, out: [2, 14, 2, 22], cut: [30, 46, 30, 54], pad: [14, 24, 14, 24], plain: "round", art: `${line("M22 0H100c18 0 26 8 22 16c-3 7 -13 4 -10 -2M108 56H30c-18 0 -26 -8 -22 -16c3 -7 13 -4 10 2", 1.8)}${line("M22 0c-16 0 -26 10 -22 24M108 56c16 0 26 -10 22 -24", 1.8)}${at(-6, 34, 0.8, SPARK)}${at(-14, 46, 0.5, SPARK)}${at(136, 20, 0.8, SPARK)}` },
  { id: "ai-datatab", label: "Data tab", w: 130, h: 46, out: [11, 2, 7, 2], cut: [14, 17, 24, 78], pad: [9, 18, 10, 16], plain: "square", art: `${shape("M0 -10H64L74 0H130V32L116 46H0Z")}${solid("M0 -10H64L74 0H0Z")}${[3, 5, 5, 3, 5, 5].map((wide, step) => solid(`M${8 + step * 8} -7h${wide}v4h${-wide}Z`, "P")).join("")}${solid("M130 38V46H122Z")}${line("M0 51H40M46 51H54M60 51H64", 2)}` },
  { id: "ai-gamewindow", label: "Game window", w: 128, h: 56, out: [0, 0, 0, 24], cut: [40, 16, 12, 40], pad: [15, 22, 15, 22], plain: "square", art: `${squares(4, "K", [1, 0, 30], [1, 13, 30], [0, 1, 1, 12], [31, 1, 1, 12], [2, 2, 28], [2, 11, 28], [2, 2, 1, 10], [29, 2, 1, 10])}${squares(4, "K", [-5, 4, 1, 6], [-4, 5, 1, 4], [-3, 6, 1, 2])}` },
  { id: "ai-crystal", label: "Crystal", w: 130, h: 44, out: [1, 2, 1, 2], cut: [3, 26, 3, 26], pad: [9, 30, 10, 30], plain: "square", art: `${shape("M14 0H116L130 22L116 44H14L0 22Z")}${line("M14 0L22 22L14 44M116 0L108 22L116 44", 1)}`, loose: [["near", 24, 1, "M2 0H24V1H2Z"], ["far", 22, 1, "M0 0H22V1H0Z"]] },
  { id: "ai-cockpit", label: "Cockpit", w: 128, h: 44, out: [4, 2, 4, 16], cut: [6, 38, 6, 52], pad: [9, 24, 10, 24], plain: "square", dotted: true, art: line("M30 0H14L0 22L14 44H30M98 0H114L128 22L114 44H98", 2.4), loose: [["top", 10, 6, "M0 0H10L5 6Z"], ["bottom", 10, 6, "M0 6H10L5 0Z"], ["near", 10, 12, "M0 0L10 6L0 12Z"]] },
];

export const designsFile = (): string => `${JSON.stringify({ madeWith: "AI", designs: DRAWN }, null, 1)}\n`;

/** One as a picture, for the app's own Add. */
export function svgOf({ w, h, out: [top, right, bottom, left], cut, art, loose = [], dotted }: Drawn): string {
  const bits = loose.map(([place, bw, bh, d]) => {
    const x = place === "near" ? -left : place === "far" ? w + right - bw : (w - bw) / 2;
    const y = place === "top" ? -bh / 2 : place === "bottom" ? h - bh / 2 : (h - bh) / 2;
    return `<g transform="translate(${x} ${y})">${solid(d)}</g>`;
  });
  if (dotted) bits.push(`<path d="${[0, h].map((y) => `M${cut[3] - left} ${y}H${w + right - cut[1]}`).join("")}" fill="none" stroke="K" stroke-width="2" stroke-dasharray="2 5"/>`);
  const drawn = (art + bits.join("")).replace(/"([KPG])"/g, (_, tone: "K" | "P" | "G") => `"${{ K: "#000", P: "#fff", G: "#ddd" }[tone]}"`);
  const [wide, high] = [w + left + right, h + top + bottom];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${high}" viewBox="${-left} ${-top} ${wide} ${high}">${drawn}</svg>\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(new URL("../website/designs/", import.meta.url), { recursive: true });
  writeFileSync(new URL("../website/designs/message-designs.json", import.meta.url), designsFile());
  for (const design of DRAWN) writeFileSync(new URL(`../website/designs/${design.id.slice(3)}.svg`, import.meta.url), svgOf(design));
}
