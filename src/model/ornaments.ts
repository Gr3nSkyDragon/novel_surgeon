import { t } from "../i18n";
import { colored, svgPng } from "./raster";
import pieces from "./data/ornaments.json";

/**
 * Printers' ornaments: a headpiece over each chapter's title, a tailpiece under
 * its last line, and the mark between scenes. The drawings are single-color
 * outlines in public/ornaments/pieces, all public domain (see the README there).
 */
export type Ornament = {
  id: string;
  name: string;
  use: OrnamentUse;
  w: number;
  h: number;
  /** The writer's own pieces only: the picture, and the same with ink as its shape if it takes the ornament color. */
  own?: { picture: string; mask?: string };
};
export type OrnamentUse = "head" | "tail" | "scene";
export type OrnamentSize = "small" | "medium" | "large" | "huge";

export type OrnamentStyle = {
  /** "none" or an ornament's id. */
  headpiece: string;
  headSize: OrnamentSize;
  /** How chapter titles are lined up, with or without a headpiece. */
  headAlign: "left" | "center" | "right";
  /** Where the title goes: above the headpiece, on top of it, or below it. */
  headPlace: "above" | "on" | "below";
  /** What is behind a title on a headpiece. "none" leaves the art as it is, for pieces drawn with a space for words. */
  headBack: "none" | "blur" | "solid";
  tailpiece: string;
  tailSize: OrnamentSize;
  /** One of the typed marks (SCENE_TEXT) or an ornament's id. */
  sceneBreak: string;
  sceneSize: OrnamentSize;
  ornColor: "ink" | "accent" | "custom";
  ornHex: string;
};

export const DEFAULT_ORNAMENTS: OrnamentStyle = {
  headpiece: "none",
  headSize: "medium",
  headAlign: "center",
  headPlace: "below",
  headBack: "blur",
  tailpiece: "none",
  tailSize: "medium",
  sceneBreak: "stars",
  sceneSize: "medium",
  ornColor: "ink",
  ornHex: "#8b2e2e",
};

/**
 * Scene breaks that are typed, not drawn. "space" is an empty line. All but the
 * three stars are set in the scene marks font (SCENE_FONT), which goes into the
 * finished book, since most e-readers have no font with these characters.
 */
export const SCENE_TEXT: Record<string, { name: string; text: string }> = {
  stars: { name: t("Three Stars"), text: "* * *" },
  asterism: { name: t("Asterism"), text: "⁂" },
  fleuron: { name: t("Fleuron"), text: "❦" },
  "fleuron-right": { name: t("Leaf, Pointing Right"), text: "❧" },
  "fleuron-left": { name: t("Leaf, Pointing Left"), text: "☙" },
  "fleuron-pair": { name: t("Facing Leaves"), text: "☙ ❧" },
  "star-four": { name: t("Four-Pointed Star"), text: "✦" },
  "star-open": { name: t("Open Star"), text: "✧" },
  "star-three": { name: t("Star Trio"), text: "✦ ✦ ✦" },
  pinwheel: { name: t("Pinwheel Star"), text: "✵" },
  propeller: { name: t("Teardrop Asterisk"), text: "❋" },
  "teardrop-spokes": { name: t("Spoked Asterisk"), text: "✽" },
  diamond: { name: t("Diamond"), text: "◆" },
  "diamond-open": { name: t("Open Diamond"), text: "◇" },
  "diamond-three": { name: t("Diamond Trio"), text: "◇ ◆ ◇" },
  "diamond-cross": { name: t("Four Diamonds"), text: "❖" },
  florette: { name: t("Florette"), text: "✿" },
  "florette-open": { name: t("Open Florette"), text: "❀" },
  "florette-eight": { name: t("Eight-Petal Florette"), text: "❁" },
  fleur: { name: t("Fleur-de-lis"), text: "⚜" },
  space: { name: t("Empty Line"), text: "" },
};

/** The font the typed marks are set in: made from Noto fonts by scripts/build_scene_font.py. */
export const SCENE_FONT = { family: "Novel Surgeon Scene Marks", file: "scene-marks.ttf" };

/** The characters the scene marks font has, as a CSS unicode-range. */
export const SCENE_FONT_RANGE = "U+2042, U+25C6, U+25C7, U+2619, U+269C, U+2726, U+2727, U+2735, U+273D, U+273F-2741, U+274B, U+2756, U+2766, U+2767";

/** Where the scene marks font is served from. */
export function sceneFontUrl(): string {
  return `${import.meta.env?.BASE_URL ?? "/"}fonts/symbols/${SCENE_FONT.file}`;
}

/** Whether the book's scene break is a typed mark that needs the scene marks font. */
export function needsSceneFont(style: OrnamentStyle): boolean {
  return !chosenOrnament(style, "scene") && /[^\x00-\x7f]/.test(sceneText(style));
}

export const ORNAMENTS = pieces as Ornament[];

const BY_ID = new Map(ORNAMENTS.map((piece) => [piece.id, piece]));
// A rule the app drew itself once. Books that have it get the plainest one that came from a printer.
BY_ID.set("short-rule", BY_ID.get("dividers-654")!);

/** Make a piece of the writer's own available everywhere the built-in ones are, or (null) take it away again. */
export function registerOrnament(id: string, piece: Ornament | null): void {
  if (piece) BY_ID.set(id, piece);
  else BY_ID.delete(id);
}

/** The pictures behind a piece of the writer's own, once it is loaded. */
export function ownOrnament(id: string): Ornament["own"] {
  return BY_ID.get(id)?.own;
}

/** The ornament chosen for one use, or null for none (or for one this version doesn't have). */
export function chosenOrnament(style: OrnamentStyle, use: OrnamentUse): Ornament | null {
  return BY_ID.get(use === "head" ? style.headpiece : use === "tail" ? style.tailpiece : style.sceneBreak) ?? null;
}

/** Pieces the writer has moved to another group, by id. */
export type OrnamentMoves = Record<string, OrnamentUse>;

/** The group a piece is listed under: the one the writer moved it to, or the one it was made for. */
export function groupOf(piece: Pick<Ornament, "id" | "use">, moves: OrnamentMoves): OrnamentUse {
  return moves[piece.id] ?? piece.use;
}

/** The moves with one more piece moved. A piece put back where it began needs no entry. */
export function moveOrnament(moves: OrnamentMoves, piece: Pick<Ornament, "id" | "use">, use: OrnamentUse): OrnamentMoves {
  const { [piece.id]: _before, ...rest } = moves;
  return use === piece.use ? rest : { ...rest, [piece.id]: use };
}

/** Read saved moves, ignoring anything malformed. */
export function parseMoves(value: unknown): OrnamentMoves {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, OrnamentUse] => entry[1] === "head" || entry[1] === "tail" || entry[1] === "scene"));
}

/** The typed mark for a scene break, when no drawing is chosen. */
export function sceneText(style: OrnamentStyle): string {
  return (SCENE_TEXT[style.sceneBreak] ?? SCENE_TEXT.stars).text;
}

const SCALE: Record<OrnamentSize, number> = { small: 0.7, medium: 1, large: 1.4, huge: 1.9 };

/**
 * The widest and tallest an ornament may be, in em of the text. A printed page
 * is about 30 em wide and 45 tall, so nothing can crowd the words off it.
 */
const LIMITS: Record<OrnamentUse, { width: number; height: number }> = {
  head: { width: 30, height: 15 },
  tail: { width: 24, height: 13 },
  scene: { width: 16, height: 3.4 },
};

/**
 * How wide to draw an ornament, in em of the text. The drawings come in every
 * size and shape, so like the drop caps they are never shown at their own size:
 * wide ones are drawn wide and low, tall ones narrow, so that they all carry
 * about the same weight. Everything drawn also stays within the text column.
 * `use` is where it is being put, which need not be what it was drawn for.
 */
export function ornamentWidth(piece: Pick<Ornament, "use" | "w" | "h">, size: OrnamentSize, use: OrnamentUse = piece.use): number {
  const ratio = piece.w / piece.h;
  const natural = use === "head" ? Math.min(26, 10 * ratio ** 0.6) : use === "tail" ? 7 * ratio ** 0.55 : Math.min(11, 1.6 * ratio ** 0.7);
  const { width, height } = LIMITS[use];
  return Math.round(Math.min(natural * (SCALE[size] ?? 1), width, height * ratio) * 100) / 100;
}

export function ornamentSize(style: OrnamentStyle, use: OrnamentUse): OrnamentSize {
  return use === "head" ? style.headSize : use === "tail" ? style.tailSize : style.sceneSize;
}

/** Where an ornament's drawing is served from. */
export function ornamentUrl(id: string): string {
  return `${import.meta.env?.BASE_URL ?? "/"}ornaments/pieces/${id}.svg`;
}

/** The settings as CSS: each drawing is a mask filled with the chosen color, so it suits any paper. */
export function ornamentVars(style: OrnamentStyle): { vars: Record<string, string>; data: Record<string, string> } {
  const vars: Record<string, string> = {
    "--orn-color": style.ornColor === "accent" ? "var(--accent)" : style.ornColor === "custom" ? style.ornHex : "var(--ink)",
  };
  const data: Record<string, string> = { headAlign: style.headAlign, headPlace: style.headPlace, headBack: style.headBack };
  for (const use of ["head", "tail", "scene"] as const) {
    const piece = chosenOrnament(style, use);
    data[`${use}piece`] = piece ? "on" : "off";
    const own = piece?.own;
    vars[`--${use}-art`] = !piece || (own && !own.mask) ? "none" : `url("${own?.mask ?? ornamentUrl(piece.id)}")`;
    vars[`--${use}-fill`] = own && !own.mask ? `url("${own.picture}") center / 100% 100% no-repeat` : "var(--orn-color)";
    vars[`--${use}-width`] = piece ? `${ornamentWidth(piece, ornamentSize(style, use), use)}em` : "0";
    vars[`--${use}-ratio`] = piece ? `${piece.w} / ${piece.h}` : "1";
  }
  vars["--scene-text"] = `"${sceneText(style) || "\\00a0"}"`;
  return { vars, data };
}

/** One ornament ready to go into a finished book. */
export type Art = { use: OrnamentUse; w: number; h: number; path: string; color: string; /** A picture to show instead of the path, as a data address. */ picture?: string; /** Width in em. */ em: number; /** Ready-made SVG to draw instead of the path or picture. */ marks?: string };
export type BookArt = Partial<Record<OrnamentUse, Art>>;

/** Fetch the drawings a book uses, in their printed color. */
export async function loadBookArt(style: OrnamentStyle, colors: { ink: string; accent: string }, read: (id: string) => Promise<string> = readPiece): Promise<BookArt> {
  const art: BookArt = {};
  const color = style.ornColor === "accent" ? colors.accent : style.ornColor === "custom" ? style.ornHex : colors.ink;
  await Promise.all(
    (["head", "tail", "scene"] as const).map(async (use) => {
      const piece = chosenOrnament(style, use);
      if (!piece) return;
      const em = ornamentWidth(piece, ornamentSize(style, use), use);
      if (piece.own) {
        const picture = await colored(piece.own.mask ?? piece.own.picture, piece.own.mask ? color : null);
        art[use] = { use, w: piece.w, h: piece.h, path: "", color, picture, em };
        return;
      }
      const path = / d="([^"]+)"/.exec(await read(piece.id))?.[1];
      if (!path) throw new Error(t("The ornament “{name}” could not be read.", { name: piece.name }));
      art[use] = { use, w: piece.w, h: piece.h, path, color, em };
    }),
  );
  return art;
}

async function readPiece(id: string): Promise<string> {
  const response = await fetch(ornamentUrl(id));
  if (!response.ok) throw new Error(t("An ornament could not be loaded."));
  return response.text();
}

/** What is inside an ornament's SVG. */
export function artMarks(art: Art): string {
  if (art.marks) return art.marks;
  if (art.picture) return `<image href="${art.picture}" width="${art.w}" height="${art.h}" preserveAspectRatio="none"/>`;
  return `<path fill="${art.color}" d="${art.path}"/>`;
}

export function artSvg(art: Art, width = art.w): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${art.w} ${art.h}" width="${width}" height="${(width * art.h) / art.w}">${artMarks(art)}</svg>`;
}

/** An ornament as a picture with a clear background, sharp enough for print, for files that can't hold outlines. */
export async function artPng(art: Art): Promise<Uint8Array> {
  const width = Math.round(Math.min(2000, Math.max(200, art.em * 64)));
  return svgPng(artSvg(art, width), width, Math.max(1, Math.round((width * art.h) / art.w)));
}
