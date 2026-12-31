import type { OwnBox } from "./types";

/**
 * Message designs that are drawings, not plain boxes. Those in BOX_ART were drawn with AI, and
 * the menu says so, since a store may ask. Each is drawn once here, around
 * a body `w` by `h` whose top left corner is 0,0, for a message; a response is its
 * mirror image. Its corners keep their shape and what is between them stretches, so
 * whatever isn't a straight line belongs inside `cut`.
 *
 * K is ink, P is the page showing through, and G is a tint of the ink. Sixteen units
 * are the height of the words.
 */
type Sides = [top: number, right: number, bottom: number, left: number];
export type BoxArt = {
  /** What it is called in Markdown, and the class it is drawn by. */
  id: string;
  label: string;
  /** Its style in a Word file. */
  word: string;
  w: number;
  h: number;
  /** How far it is drawn outside the body. */
  out: Sides;
  /** The parts that never stretch, measured from the edges of the whole drawing. */
  cut: Sides;
  /** The room around the words. */
  pad: Sides;
  art: string;
  /** The response, where it is more than a mirror image. */
  reply?: string;
  /** Its sender is on a tag. */
  tag?: true;
  /** Its top and bottom edges are dotted between what `cut` keeps. */
  dotted?: true;
  /** Small shapes that never stretch, each in the middle of an edge: on the line at its top or bottom, or inside the near or far side of all that is drawn. */
  loose?: [place: "top" | "bottom" | "near" | "far", w: number, h: number, d: string][];
  /** What it is in an ebook or in Word, which can't be trusted with a drawing. */
  plain: "round" | "square" | "rules" | "bar";
};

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

export const BOX_ART: BoxArt[] = [
  { id: "outlined", label: "Outline", word: "Outlined Message", w: 120, h: 44, out: [2, 2, 2, 14], cut: [32, 12, 12, 26], pad: [8, 16, 9, 16], plain: "round", art: shape("M10 0H110Q120 0 120 10V34Q120 44 110 44H10Q0 44 0 34V28L-13 22L0 16V10Q0 0 10 0Z") },
  { id: "handset", label: "Phone", word: "Phone Message", w: 120, h: 40, out: [0, 0, 3, 10], cut: [18, 19, 21, 30], pad: [6, 16, 7, 16], plain: "round", art: phone("G"), reply: phone("K") },
  { id: "shadowed", label: "Heavy shadow", word: "Shadowed Message", w: 120, h: 44, out: [2, 8, 18, 2], cut: [10, 12, 24, 44], pad: [8, 16, 9, 16], plain: "square", art: `${solid("M121 6H126V50H6V44H121Z")}${shape("M0 0H120V44H38L20 60V44H0Z", 2)}` },
  { id: "nameplate", label: "Nameplate", word: "Nameplate Message", w: 120, h: 44, out: [11, 1, 1, 1], cut: [18, 8, 8, 8], pad: [9, 16, 9, 16], plain: "square", tag: true, art: shape("M4 0H116Q120 0 120 4V40Q120 44 116 44H4Q0 44 0 40V4Q0 0 4 0Z") },
  { id: "barred", label: "Side bar", word: "Barred Message", w: 120, h: 40, out: [0, 0, 0, 0], cut: [2, 2, 2, 7], pad: [6, 14, 7, 18], plain: "bar", art: `${solid("M5 0H120V40H5Z", "G")}${solid("M0 0H5V40H0Z")}` },
  { id: "notched", label: "Notched rule", word: "Notched Message", w: 120, h: 44, out: [1, 1, 12, 1], cut: [4, 4, 14, 42], pad: [8, 12, 9, 12], plain: "rules", art: line("M0 44H22L30 54L38 44H120M0 0H120") },
  { id: "roses", label: "Rose corners", word: "Rose Message", w: 130, h: 64, out: [12, 12, 12, 12], cut: [42, 46, 42, 46], pad: [14, 22, 14, 22], plain: "round", art: `${line("M26 0H130V44M104 64H0V20")}${at(8, 6, 1.05, ROSE)}${at(17, -2, 0.9, LEAF, -14)}${at(1, 14, 0.9, LEAF, 100)}${at(122, 58, 1.05, ROSE, 180)}${at(113, 66, 0.9, LEAF, 166)}${at(129, 50, 0.9, LEAF, 280)}` },
  { id: "twohearts", label: "Two hearts", word: "Two Hearts Message", w: 130, h: 48, out: [5, 2, 2, 16], cut: [34, 19, 19, 40], pad: [10, 20, 10, 26], plain: "round", art: `${shape("M16 0H114Q130 0 130 16V32Q130 48 114 48H16Q0 48 0 32V16Q0 0 16 0Z")}${at(-2, 13, 1.35, shape(HEART, 1.2, "K"), -14)}${at(8, 25, 0.95, shape(HEART, 1.4), 14)}` },
  { id: "smoke", label: "Spell smoke", word: "Spell Smoke Message", w: 130, h: 56, out: [2, 14, 2, 22], cut: [30, 46, 30, 54], pad: [14, 24, 14, 24], plain: "round", art: `${line("M22 0H100c18 0 26 8 22 16c-3 7 -13 4 -10 -2M108 56H30c-18 0 -26 -8 -22 -16c3 -7 13 -4 10 2", 1.8)}${line("M22 0c-16 0 -26 10 -22 24M108 56c16 0 26 -10 22 -24", 1.8)}${at(-6, 34, 0.8, SPARK)}${at(-14, 46, 0.5, SPARK)}${at(136, 20, 0.8, SPARK)}` },
  { id: "datatab", label: "Data tab", word: "Data Tab Message", w: 130, h: 46, out: [11, 2, 7, 2], cut: [14, 17, 24, 78], pad: [9, 18, 10, 16], plain: "square", art: `${shape("M0 -10H64L74 0H130V32L116 46H0Z")}${solid("M0 -10H64L74 0H0Z")}${[3, 5, 5, 3, 5, 5].map((wide, step) => solid(`M${8 + step * 8} -7h${wide}v4h${-wide}Z`, "P")).join("")}${solid("M130 38V46H122Z")}${line("M0 51H40M46 51H54M60 51H64", 2)}` },
  { id: "gamewindow", label: "Game window", word: "Game Window Message", w: 128, h: 56, out: [0, 0, 0, 24], cut: [40, 16, 12, 40], pad: [15, 22, 15, 22], plain: "square", art: `${squares(4, "K", [1, 0, 30], [1, 13, 30], [0, 1, 1, 12], [31, 1, 1, 12], [2, 2, 28], [2, 11, 28], [2, 2, 1, 10], [29, 2, 1, 10])}${squares(4, "K", [-5, 4, 1, 6], [-4, 5, 1, 4], [-3, 6, 1, 2])}` },
  { id: "crystal", label: "Crystal", word: "Crystal Message", w: 130, h: 44, out: [1, 2, 1, 2], cut: [3, 26, 3, 26], pad: [9, 30, 10, 30], plain: "square", art: `${shape("M14 0H116L130 22L116 44H14L0 22Z")}${line("M14 0L22 22L14 44M116 0L108 22L116 44", 1)}`, loose: [["near", 24, 1, "M2 0H24V1H2Z"], ["far", 22, 1, "M0 0H22V1H0Z"]] },
  { id: "cockpit", label: "Cockpit", word: "Cockpit Message", w: 128, h: 44, out: [4, 2, 4, 16], cut: [6, 38, 6, 52], pad: [9, 24, 10, 24], plain: "square", dotted: true, art: line("M30 0H14L0 22L14 44H30M98 0H114L128 22L114 44H98", 2.4), loose: [["top", 10, 6, "M0 0H10L5 6Z"], ["bottom", 10, 6, "M0 6H10L5 0Z"], ["near", 10, 12, "M0 0L10 6L0 12Z"]] },
];

/** Made by people, and used as they made them: their pictures turned into outlines. public/bubbles names each one. */
export const FOUND_ART: BoxArt[] = [
  { id: "bracketed", label: "Bracketed corners", word: "Bracketed Message", w: 112, h: 38.4, out: [0, 0, 0, 0], cut: [12, 12, 12, 12], pad: [9, 16, 10, 16], plain: "square", art: solid("M0 0h112v1.6h-112zM0 1.6h1.6v36.8h-1.6zM8 1.6h1.6v3.2h-1.6zM102.4 1.6h1.6v3.2h-1.6zM110.4 1.6h1.6v36.8h-1.6zM3.2 3.2h4.8v1.6h-4.8zM104 3.2h4.8v1.6h-4.8zM3.2 4.8h1.6v4.8h-1.6zM107.2 4.8h1.6v4.8h-1.6zM1.6 8h1.6v1.6h-1.6zM108.8 8h1.6v1.6h-1.6zM1.6 28.8h3.2v1.6h-3.2zM107.2 28.8h3.2v1.6h-3.2zM3.2 30.4h1.6v4.8h-1.6zM107.2 30.4h1.6v4.8h-1.6zM4.8 33.6h4.8v1.6h-4.8zM102.4 33.6h4.8v1.6h-4.8zM8 35.2h1.6v3.2h-1.6zM102.4 35.2h1.6v3.2h-1.6zM1.6 36.8h6.4v1.6h-6.4zM9.6 36.8h92.8v1.6h-92.8zM104 36.8h6.4v1.6h-6.4z") },
  { id: "doubled", label: "Double border", word: "Double Border Message", w: 112, h: 38.4, out: [0, 0, 0, 0], cut: [9, 9, 9, 9], pad: [11, 18, 12, 18], plain: "square", art: solid("M3.2 0h105.6v1.6h-105.6zM3.2 1.6h1.6v3.2h-1.6zM107.2 1.6h1.6v3.2h-1.6zM0 3.2h3.2v1.6h-3.2zM6.4 3.2h99.2v1.6h-99.2zM108.8 3.2h3.2v1.6h-3.2zM0 4.8h1.6v30.4h-1.6zM6.4 4.8h1.6v3.2h-1.6zM104 4.8h1.6v3.2h-1.6zM110.4 4.8h1.6v30.4h-1.6zM3.2 6.4h3.2v1.6h-3.2zM105.6 6.4h3.2v1.6h-3.2zM3.2 8h1.6v24h-1.6zM107.2 8h1.6v24h-1.6zM4.8 30.4h3.2v1.6h-3.2zM104 30.4h3.2v1.6h-3.2zM6.4 32h1.6v3.2h-1.6zM104 32h1.6v3.2h-1.6zM1.6 33.6h3.2v1.6h-3.2zM8 33.6h96v1.6h-96zM107.2 33.6h3.2v1.6h-3.2zM3.2 35.2h1.6v3.2h-1.6zM107.2 35.2h1.6v3.2h-1.6zM4.8 36.8h102.4v1.6h-102.4z") },
  { id: "framed", label: "Plain border", word: "Framed Message", w: 112, h: 38.4, out: [0, 0, 0, 0], cut: [4, 4, 4, 4], pad: [8, 14, 9, 14], plain: "square", art: solid("M0 0h112v1.6h-112zM0 1.6h1.6v36.8h-1.6zM110.4 1.6h1.6v36.8h-1.6zM1.6 36.8h108.8v1.6h-108.8z") },
  { id: "twocut", label: "Two cut corners", word: "Two Cut Corners Message", w: 112, h: 40, out: [1.25, 1.25, 1.25, 1.25], cut: [16, 16, 16, 16], pad: [8, 16, 9, 16], plain: "square", art: '<path d="M13 0H112V27L99 40H0V13Z" fill="P" stroke="K" stroke-width="2.5"/>' },
  { id: "pixelated", label: "Pixels", word: "Pixelated Message", w: 115.2, h: 37.8, out: [0, 0, 10.8, 0], cut: [5.4, 5.4, 18, 23.4], pad: [8, 16, 9, 16], plain: "square", art: `${solid("M3.6 0h108v1.8h-108zM1.8 1.8h1.8v1.8h-1.8zM111.6 1.8h1.8v1.8h-1.8zM0 3.6h1.8v30.6h-1.8zM113.4 3.6h1.8v30.6h-1.8zM1.8 34.2h1.8v1.8h-1.8zM111.6 34.2h1.8v1.8h-1.8zM3.6 36h5.4v1.8h-5.4zM18 36h93.6v1.8h-93.6zM7.2 37.8h1.8v10.8h-1.8zM16.2 37.8h1.8v1.8h-1.8zM14.4 39.6h1.8v1.8h-1.8zM12.6 41.4h1.8v1.8h-1.8zM10.8 43.2h1.8v1.8h-1.8zM9 45h1.8v1.8h-1.8z")}${solid("M3.6 1.8h108v34.2h-108zM1.8 3.6h1.8v30.6h-1.8zM111.6 3.6h1.8v30.6h-1.8zM9 36h9v1.8h-9zM9 37.8h7.2v1.8h-7.2zM9 39.6h5.4v1.8h-5.4zM9 41.4h3.6v1.8h-3.6zM9 43.2h1.8v1.8h-1.8z", "P")}` },
  { id: "comic", label: "Comic balloon", word: "Comic Message", w: 159.8, h: 83.6, out: [0, 0, 24.5, 0], cut: [11, 11, 35, 48], pad: [9, 17, 10, 17], plain: "round", art: `${solid("M157.08 4.25L154.53 2.04L150.45 0.34L9.35 0.34L9.01 0.68L7.99 0.68L4.25 2.72L2.72 4.25L1.02 7.31L0.34 9.35L0.34 74.29L1.02 76.33L2.72 79.39L4.25 80.92L7.99 82.96L9.01 82.96L9.35 83.3L27.88 83.47L27.88 85.85L27.54 86.19L27.2 105.23L27.88 106.59L29.41 107.44L30.77 107.44L32.3 106.59L37.4 98.09L38.08 96.39L39.78 94.01L40.46 92.31L42.16 89.93L42.84 88.23L46.07 83.3L150.45 83.3L150.79 82.96L151.81 82.96L155.55 80.92L157.08 79.39L158.78 76.33L159.46 74.29L159.46 9.35L159.12 9.01L159.12 7.99Z", "P")}<path fill-rule="evenodd" fill="K" d="M157.08 4.25L154.53 2.04L150.45 0.34L9.35 0.34L9.01 0.68L7.99 0.68L4.25 2.72L2.72 4.25L1.02 7.31L0.34 9.35L0.34 74.29L1.02 76.33L2.72 79.39L4.25 80.92L7.99 82.96L9.01 82.96L9.35 83.3L27.88 83.47L27.88 85.85L27.54 86.19L27.2 105.23L27.88 106.59L29.41 107.44L30.77 107.44L32.3 106.59L37.4 98.09L38.08 96.39L39.78 94.01L40.46 92.31L42.16 89.93L42.84 88.23L46.07 83.3L150.45 83.3L150.79 82.96L151.81 82.96L155.55 80.92L157.08 79.39L158.78 76.33L159.46 74.29L159.46 9.35L159.12 9.01L159.12 7.99ZM155.04 6.29L152.49 4.08L149.77 3.06L10.03 3.06L9.69 3.4L8.67 3.4L6.29 4.76L4.76 6.29L3.06 10.03L3.06 73.61L3.74 75.65L4.76 77.35L6.29 78.88L8.67 80.24L9.69 80.24L10.03 80.58L30.6 80.75L30.26 98.43L29.92 98.77L30.09 104.72L44.37 80.58L149.77 80.58L150.11 80.24L151.13 80.24L153.51 78.88L155.04 77.35L156.74 73.61L156.74 10.03L156.4 9.69L156.4 8.67Z"/>` },
];
export const ALL_ART = [...BOX_ART, ...FOUND_ART];

const encoded = (svg: string) => `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/[<>#%{}]/g, (sign) => encodeURIComponent(sign))}")`;
const drawing = ({ w, h, out: [top, right, bottom, left], art, reply }: BoxArt, answer: boolean, ink: Record<"K" | "P" | "G", string>, mask = false): string => {
  const [wide, high] = [w + left + right, h + top + bottom];
  const drawn = ((answer && reply) || art).replace(/"([KPG])"/g, (_, tone: "K" | "P" | "G") => `"${ink[tone]}"`);
  const placed = `<g transform="${answer ? `translate(${w + right} ${top}) scale(-1 1)` : `translate(${left} ${top})`}">${drawn}</g>`;
  const area = `x="0" y="0" width="${wide}" height="${high}"`;
  // As a mask, white is ink and black is nothing, so what stands in front still hides what is behind it.
  const inside = mask ? `<mask id="m" maskUnits="userSpaceOnUse" ${area}>${placed}</mask><rect ${area} mask="url(#m)"/>` : placed;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${high}" viewBox="0 0 ${wide} ${high}">${inside}</svg>`;
  return encoded(svg);
};
const mirror = ([top, right, bottom, left]: Sides): Sides => [top, left, bottom, right];
const em = (sides: Sides) => sides.map((units) => (units ? `${+(units / 16).toFixed(3)}em` : "0")).join(" ");

type Look = {
  /** What comes before `.box-text`, for a line that is the box itself. */
  line: string;
  /** The same, for a line inside the box. */
  inside?: string;
  /** The color of the page, for words on ink. */
  page: string;
  /** The color of the ink, in print. */
  print?: string;
  /** How far a message is from the edge of the page, before what is drawn outside it. */
  edge: number;
};
type Drawn = {
  id: string;
  dotted?: true;
  loose?: BoxArt["loose"];
  /** In sixteenths of the words' height. */
  out: Sides;
  cut: Sides;
  pad: Sides;
  tag?: true;
  side: (answer: boolean) => {
    image: string;
    /** `cut` as the picture itself measures it, and which way round it is. */
    slice: Sides;
    flipped: boolean;
    /** Shown in its own colors, not as a shape filled with the words' color. */
    colors: boolean;
    /** The color of the words, when what is behind them isn't the page. */
    words?: string;
    /** Under the drawing, or a thin line shows where its pieces meet. */
    under?: string;
  };
};

const DOTS = Array.from({ length: 101 }, (_, dot) => `M${dot * 7 + 1} 0.500h1a0.500 0.500 0 0 1 0 1h-1a0.500 0.500 0 0 1 0 -1z`).join("");
/** One small shape. */
const bit = (d: string, w: number, h: number, turned = false, ink = "#000") => encoded(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path${turned ? ` transform="translate(${w} 0) scale(-1 1)"` : ""} fill="${ink}" d="${d}"/></svg>`);

/**
 * The styles that draw them. On a screen they take the color of the words, and in print
 * they are in ink.
 */
export function boxArtCss(look: Look): string {
  return ALL_ART.map((design) => {
    const { print, page } = look;
    return drawnCss(
      {
        ...design,
        side: (answer) => ({
          image: print ? drawing(design, answer, { K: print, P: "#fff", G: "#ddd" }) : drawing(design, answer, { K: "#fff", P: "#000", G: "#2b2b2b" }, true),
          slice: design.cut,
          flipped: answer,
          colors: !!print,
          words: answer && design.reply?.includes('fill="K"') ? page : undefined,
        }),
      },
      look,
    );
  }).join("\n");
}

function drawnCss(design: Drawn, { line: one, inside, page, print, edge }: Look): string {
  const lines = `:is(${[`${one}.box-text.box.${design.id}`, ...(inside ? [`${inside}.box-text.box.${design.id} > p`] : [])].join(", ")})`;
  // The drawing is kept inside the line's own box, so a page that ends above it can't cut off its top.
  const side = (answer: boolean) => {
    const { image, slice, flipped, colors, words, under } = design.side(answer);
    const turned = (sides: Sides) => (flipped ? mirror(sides) : sides);
    const [out, cut, pad] = [design.out, design.cut, design.pad].map(turned);
    const slices = turned(slice).join(" ");
    const here = `${lines}${answer ? ".right" : ":not(.right)"}`;
    const near = `${+Math.max(0, edge - design.out[3] / 16).toFixed(3)}em`;
    const exact = "print-color-adjust: exact; -webkit-print-color-adjust: exact;";
    const wide = (units: number) => `${+(units / 16).toFixed(3)}em`;
    // The dots are one long line, cut to fit: repeated, they would be blurred in print.
    const dots = design.dotted ? (["top", "bottom"] as const).map((edge) => [edge, 703, 2, DOTS, "content-box"] as const) : [];
    const bits =
      design.loose &&
      [...design.loose, ...dots]
        .map(([place, w, h, d, clip = "border-box"]) => {
          // Its middle is the body's, not that of all that is drawn.
          const [x, y] = [(out[3] - out[1]) / 2, (out[0] - out[2]) / 2];
          const near = (place === "near") !== answer;
          const spot =
            place === "top" || place === "bottom"
              ? `left calc(50% + ${wide(x)}) ${place} ${wide(out[place === "top" ? 0 : 2] - h / 2)}`
              : `${near ? "left" : "right"} ${wide(place === "near" ? 0 : design.out[1])} top calc(50% + ${wide(y)})`;
          return `${bit(d, w, h, answer, print)} ${spot} / ${wide(w)} ${wide(h)} no-repeat border-box ${clip}`;
        })
        .join(", ");
    return [
      `${here} { padding: ${em(pad.map((units, at) => units + out[at]) as Sides)}; margin-left: ${answer ? "auto" : near}; margin-right: ${answer ? near : "auto"}; background: none; }`,
      `${here}::before { ${
        colors
          ? `border: 0 solid transparent; border-width: ${em(cut)}; border-image: ${image} ${slices} fill stretch; background: ${under ? `linear-gradient(${under}, ${under}) ${wide(pad[3])} ${wide(pad[0])} / calc(100% - ${wide(pad[1] + pad[3])}) calc(100% - ${wide(pad[0] + pad[2])}) no-repeat border-box; ${exact}` : "none;"}`
          : `-webkit-mask-box-image: ${image} ${slices} fill / ${em(cut)} stretch;`
      } }`,
      ...(words ? [`${here} { -webkit-text-fill-color: ${words}; caret-color: ${words}; ${exact} }`] : []),
      ...(bits ? [`${here}::after { content: ""; position: absolute; inset: 0; width: auto; height: auto; margin: 0; padding: 0 ${wide(cut[1] - 2)} 0 ${wide(cut[3] - 2)}; border: 0; border-radius: 0; clip-path: none; pointer-events: none; ${print ? `background: ${bits}; ${exact}` : `background: currentColor; -webkit-mask: ${bits};`} }`] : []),
      // Ink behind the pieces of the drawing, or a thin line shows where they meet.
      ...(words === page && print && !under ? [`${here}::after { content: ""; position: absolute; inset: ${em(out)}; width: auto; height: auto; margin: 0; border: 0; border-radius: 1.1em; z-index: -1; background: ${print}; }`] : []),
      // A tag hangs over the edge its sender is on.
      ...(design.tag ? [`${here} .sender { margin-${answer ? "left" : "right"}: auto; }`] : []),
    ];
  };
  return [
    `${lines} { isolation: isolate; width: fit-content; max-width: 85%; min-width: ${+((design.cut[1] + design.cut[3]) / 16 + (design.dotted ? 1.4 : 0.2)).toFixed(2)}em; box-sizing: border-box; margin-top: 0.3em; margin-bottom: 0.5em; border: 0; border-radius: 0; }`,
    `${lines}::before { content: ""; position: absolute; inset: 0; width: auto; height: auto; margin: 0; z-index: -1; pointer-events: none;${print ? "" : " background: currentColor;"} }`,
    `${lines}::after { content: none; }`,
    ...(design.tag ? [`${lines} .sender { display: block; width: fit-content; margin-top: -${+((design.out[0] + design.pad[0]) / 16 / 0.9).toFixed(2)}em; margin-bottom: 0.2em; padding: 0 0.6em; border-radius: 0.2em; font-size: 0.9em; line-height: 1.5; background: ${print ?? "currentColor"}; -webkit-text-fill-color: ${page}; print-color-adjust: exact; -webkit-print-color-adjust: exact; }`] : []),
    ...side(false),
    ...side(true),
  ].join("\n");
}

/* ---------- Designs the writer added ---------- */

/** One ready to show: its picture and its mirror image, as data addresses. */
export type HeldBox = {
  box: OwnBox;
  picture: string;
  mirrored: string;
  /** The color of the words on its middle. "page" is for a middle filled with the words' own color. */
  words?: string;
  /** The color of its middle, when it has one. */
  under?: string;
};
const held = new Map<string, HeldBox>();
const hearers = new Set<() => void>();
export const heldBox = (id: string): HeldBox | undefined => held.get(id);
/** Told when a design arrives, leaves, or looks different. */
export const onOwnBoxes = (hear: () => void) => (hearers.add(hear), () => void hearers.delete(hear));
export function holdBox(next: HeldBox): void {
  held.set(next.box.id, next);
  hearers.forEach((hear) => hear());
}
export function dropBox(id: string): void {
  if (held.delete(id)) hearers.forEach((hear) => hear());
}

/** What a file says its designs are. They end up in the styles of the page, so nothing else gets through. */
export function parseBoxes(raw: unknown): OwnBox[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const boxes = raw.flatMap((item): OwnBox[] => {
    const { id, name, w, h, cut, frame, size, tint, flip } = (item ?? {}) as Record<string, unknown>;
    const within = (value: unknown, least: number, most: number): value is number => typeof value === "number" && value >= least && value <= most;
    if (typeof id !== "string" || !/^own-[0-9a-f]{6,}$/.test(id) || !within(w, 1, 5000) || !within(h, 1, 5000)) return [];
    const sides = (value: unknown): value is Sides => Array.isArray(value) && value.length === 4 && value.every((side) => within(side, 0, 5000)) && value[0] + value[2] < h && value[1] + value[3] < w;
    if (!sides(cut) || !sides(frame) || !within(size, 0.5, 40)) return [];
    return [{ id, name: typeof name === "string" ? name : "My own", file: `${id}.png`, w, h, cut: [...cut], frame: [...frame], size, tint: tint === true, flip: flip !== false }];
  });
  return boxes.length ? boxes : undefined;
}

/** The styles of the writer's own designs: all of them, or these. */
export const ownBoxCss = (look: Look, these: Iterable<HeldBox> = held.values()): string => [...these].map((one) => heldCss(one, look)).join("\n");

export function heldCss({ box, picture, mirrored, words, under }: HeldBox, look: Look): string {
  // Sixteenths of the words' height in one dot of the picture.
  const unit = (box.size * 16) / box.h;
  const units = (sides: Sides) => sides.map((dots) => dots * unit) as Sides;
  return drawnCss(
    {
      id: box.id,
      out: [0, 0, 0, 0],
      cut: units(box.cut),
      pad: units(box.frame),
      side: (answer) => {
        const flipped = answer && box.flip;
        return { image: `url("${flipped ? mirrored : picture}")`, slice: box.cut, flipped, colors: !!look.print || !box.tint, words: words === "page" ? look.page : words, under: box.tint ? undefined : under };
      },
    },
    look,
  );
}

/** A design's drawing for a button, without words. */
export const artSample = (design: BoxArt): string => {
  const { w, h, loose, tag } = design;
  const dots = design.dotted ? line(`M39 0H92M39 ${h}H92`, 1, 'stroke-dasharray="1 6"') : "";
  const extra = `${dots}${tag ? solid("M14 -10H60V9H14Z") : ""}${(loose ?? []).map(([place, wide, high, d]) => at(place === "near" ? -design.out[3] : place === "far" ? w + design.out[1] - wide : (w - wide) / 2, place === "top" ? -high / 2 : place === "bottom" ? h - high / 2 : (h - high) / 2, 1, solid(d))).join("")}`;
  return drawing({ ...design, art: design.art + extra }, false, { K: "#fff", P: "#000", G: "#444" }, true);
};
