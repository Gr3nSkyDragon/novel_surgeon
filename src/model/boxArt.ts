import type { OwnBox } from "./types";

/**
 * Message designs that are drawings, not plain boxes. They were drawn with AI, and the menu
 * says so, since a store may ask. Each is drawn once here, around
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
  { id: "clipped", label: "Cut corners", word: "Clipped Message", w: 120, h: 44, out: [8, 2, 2, 8], cut: [22, 14, 14, 22], pad: [8, 16, 9, 16], plain: "square", art: `${shape("M10 0H120V34L110 44H0V10Z")}${line("M-6 8V-6H8", 2.6)}` },
  { id: "nameplate", label: "Nameplate", word: "Nameplate Message", w: 120, h: 44, out: [11, 1, 1, 1], cut: [18, 8, 8, 8], pad: [9, 16, 9, 16], plain: "square", tag: true, art: shape("M4 0H116Q120 0 120 4V40Q120 44 116 44H4Q0 44 0 40V4Q0 0 4 0Z") },
  { id: "barred", label: "Side bar", word: "Barred Message", w: 120, h: 40, out: [0, 0, 0, 0], cut: [2, 2, 2, 7], pad: [6, 14, 7, 18], plain: "bar", art: `${solid("M5 0H120V40H5Z", "G")}${solid("M0 0H5V40H0Z")}` },
  { id: "notched", label: "Notched rule", word: "Notched Message", w: 120, h: 44, out: [1, 1, 12, 1], cut: [4, 4, 14, 42], pad: [8, 12, 9, 12], plain: "rules", art: line("M0 44H22L30 54L38 44H120M0 0H120") },
  { id: "roses", label: "Rose corners", word: "Rose Message", w: 130, h: 64, out: [12, 12, 12, 12], cut: [42, 46, 42, 46], pad: [14, 22, 14, 22], plain: "round", art: `${line("M26 0H130V44M104 64H0V20")}${at(8, 6, 1.05, ROSE)}${at(17, -2, 0.9, LEAF, -14)}${at(1, 14, 0.9, LEAF, 100)}${at(122, 58, 1.05, ROSE, 180)}${at(113, 66, 0.9, LEAF, 166)}${at(129, 50, 0.9, LEAF, 280)}` },
  { id: "twohearts", label: "Two hearts", word: "Two Hearts Message", w: 130, h: 48, out: [5, 2, 2, 16], cut: [34, 19, 19, 40], pad: [10, 20, 10, 26], plain: "round", art: `${shape("M16 0H114Q130 0 130 16V32Q130 48 114 48H16Q0 48 0 32V16Q0 0 16 0Z")}${at(-2, 13, 1.35, shape(HEART, 1.2, "K"), -14)}${at(8, 25, 0.95, shape(HEART, 1.4), 14)}` },
  { id: "smoke", label: "Spell smoke", word: "Spell Smoke Message", w: 130, h: 56, out: [2, 14, 2, 22], cut: [30, 46, 30, 54], pad: [14, 24, 14, 24], plain: "round", art: `${line("M22 0H100c18 0 26 8 22 16c-3 7 -13 4 -10 -2M108 56H30c-18 0 -26 -8 -22 -16c3 -7 13 -4 10 2", 1.8)}${line("M22 0c-16 0 -26 10 -22 24M108 56c16 0 26 -10 22 -24", 1.8)}${at(-6, 34, 0.8, SPARK)}${at(-14, 46, 0.5, SPARK)}${at(136, 20, 0.8, SPARK)}` },
  { id: "datatab", label: "Data tab", word: "Data Tab Message", w: 130, h: 46, out: [11, 2, 7, 2], cut: [14, 17, 24, 78], pad: [9, 18, 10, 16], plain: "square", art: `${shape("M0 -10H64L74 0H130V32L116 46H0Z")}${solid("M0 -10H64L74 0H0Z")}${[3, 5, 5, 3, 5, 5].map((wide, step) => solid(`M${8 + step * 8} -7h${wide}v4h${-wide}Z`, "P")).join("")}${solid("M130 38V46H122Z")}${line("M0 51H40M46 51H54M60 51H64", 2)}` },
  { id: "gamewindow", label: "Game window", word: "Game Window Message", w: 128, h: 56, out: [0, 0, 0, 24], cut: [40, 16, 12, 40], pad: [15, 22, 15, 22], plain: "square", art: `${squares(4, "K", [1, 0, 30], [1, 13, 30], [0, 1, 1, 12], [31, 1, 1, 12], [2, 2, 28], [2, 11, 28], [2, 2, 1, 10], [29, 2, 1, 10])}${squares(4, "K", [-5, 4, 1, 6], [-4, 5, 1, 4], [-3, 6, 1, 2])}` },
  { id: "pixel", label: "Pixel shadow", word: "Pixel Message", w: 120, h: 48, out: [0, 12, 16, 0], cut: [12, 20, 28, 36], pad: [10, 18, 11, 18], plain: "square", art: `${squares(4, "K", [30, 2, 2, 12], [2, 12, 28, 2])}${squares(4, "K", [1, 0, 28], [1, 11, 28], [0, 1, 1, 10], [29, 1, 1, 10])}${squares(4, "P", [2, 12, 5, 2], [3, 11, 4, 1])}${squares(4, "K", [2, 11, 1, 2], [3, 13, 1, 2], [4, 14], [5, 13], [6, 12])}` },
];

const drawing = ({ w, h, out: [top, right, bottom, left], art, reply }: BoxArt, answer: boolean, ink: Record<"K" | "P" | "G", string>, mask = false): string => {
  const [wide, high] = [w + left + right, h + top + bottom];
  const drawn = ((answer && reply) || art).replace(/"([KPG])"/g, (_, tone: "K" | "P" | "G") => `"${ink[tone]}"`);
  const placed = `<g transform="${answer ? `translate(${w + right} ${top}) scale(-1 1)` : `translate(${left} ${top})`}">${drawn}</g>`;
  const area = `x="0" y="0" width="${wide}" height="${high}"`;
  // As a mask, white is ink and black is nothing, so what stands in front still hides what is behind it.
  const inside = mask ? `<mask id="m" maskUnits="userSpaceOnUse" ${area}>${placed}</mask><rect ${area} mask="url(#m)"/>` : placed;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${high}" viewBox="0 0 ${wide} ${high}">${inside}</svg>`;
  return `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/[<>#%{}]/g, (sign) => encodeURIComponent(sign))}")`;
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

/**
 * The styles that draw them. On a screen they take the color of the words, and in print
 * they are in ink.
 */
export function boxArtCss(look: Look): string {
  return BOX_ART.map((design) => {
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
    return [
      `${here} { padding: ${em(pad.map((units, at) => units + out[at]) as Sides)}; margin-left: ${answer ? "auto" : near}; margin-right: ${answer ? near : "auto"}; background: none; }`,
      `${here}::before { ${
        colors
          ? `border: 0 solid transparent; border-width: ${em(cut)}; border-image: ${image} ${slices} fill stretch; background: ${under ? `linear-gradient(${under}, ${under}) ${wide(pad[3])} ${wide(pad[0])} / calc(100% - ${wide(pad[1] + pad[3])}) calc(100% - ${wide(pad[0] + pad[2])}) no-repeat border-box; ${exact}` : "none;"}`
          : `-webkit-mask-box-image: ${image} ${slices} fill / ${em(cut)} stretch;`
      } }`,
      ...(words ? [`${here} { -webkit-text-fill-color: ${words}; caret-color: ${words}; ${exact} }`] : []),
      // Ink behind the pieces of the drawing, or a thin line shows where they meet.
      ...(words === page && print && !under ? [`${here}::after { content: ""; position: absolute; inset: ${em(out)}; width: auto; height: auto; margin: 0; border: 0; border-radius: 1.1em; z-index: -1; background: ${print}; }`] : []),
      // A tag hangs over the edge its sender is on.
      ...(design.tag ? [`${here} .sender { margin-${answer ? "left" : "right"}: auto; }`] : []),
    ];
  };
  return [
    `${lines} { isolation: isolate; width: fit-content; max-width: 85%; min-width: ${+((design.cut[1] + design.cut[3]) / 16 + 0.2).toFixed(2)}em; box-sizing: border-box; margin-top: 0.3em; margin-bottom: 0.5em; border: 0; border-radius: 0; }`,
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
export const artSample = (design: BoxArt): string => drawing(design.tag ? { ...design, art: `${design.art}${solid("M14 -10H60V9H14Z")}` } : design, false, { K: "#fff", P: "#000", G: "#444" }, true);
