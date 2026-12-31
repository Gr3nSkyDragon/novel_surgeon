/**
 * A picture in a chapter: a line of its own in the Markdown, the way Pandoc
 * writes one. `![A map](assets/1a2b….jpg){.right width=40% ratio=1.5}`
 */
export type PicturePlace = "left" | "center" | "right";
export type Picture = {
  /** Path inside the book's folder. */
  src: string;
  /** What it shows, for readers who can't see it. */
  alt?: string;
  /** The words go around one on the left or the right. */
  place: PicturePlace;
  /** Its share of the text's width, in percent. */
  width: number;
  /** Its width over its height, so that its room is kept before it has loaded. */
  ratio: number;
  /** Alone on a page in ebooks, where screens differ too much to count on the words fitting beside it. */
  own?: true;
  /** At its side, with no words next to it. */
  apart?: true;
  /** Scene breaks can stand next to it, and not only words. */
  scenes?: true;
};

const LINE = /^!\[([^\]\n]*)\]\((assets\/[0-9a-f]{24}\.(?:jpg|png|webp|gif))\)(?:\{([^{}\n]*)\})?$/;
export const PICTURE_WIDTHS = { min: 15, max: 100 };
export const pictureWidth = (width: number) => Math.round(Math.min(PICTURE_WIDTHS.max, Math.max(PICTURE_WIDTHS.min, width || 40)));
const PLACES: readonly string[] = ["left", "center", "right"];
export const isPlace = (value: unknown): value is PicturePlace => PLACES.includes(value as string);

export function readPicture(line: string): Picture | null {
  const match = line.includes("](assets/") ? LINE.exec(line.trim()) : null;
  if (!match) return null;
  const [, alt, src, more = ""] = match;
  const classes = [...more.matchAll(/\.([a-z-]+)/g)].map((found) => found[1]);
  const number = (name: string) => Number(new RegExp(`${name}=([\\d.]+)`).exec(more)?.[1]);
  const ratio = number("ratio");
  return {
    src,
    ...(alt.trim() ? { alt: alt.trim() } : {}),
    place: classes.find(isPlace) ?? "center",
    width: pictureWidth(number("width") || 100),
    ratio: ratio > 0.05 && ratio < 20 ? ratio : 1.5,
    ...(classes.includes("own-page") ? { own: true as const } : {}),
    ...(classes.includes("no-wrap") ? { apart: true as const } : {}),
    ...(classes.includes("wrap-scenes") ? { scenes: true as const } : {}),
  };
}

/** A description can't have what would end it. */
export const cleanAlt = (alt: string) => alt.replace(/\[/g, "(").replace(/\]/g, ")").replace(/\s+/g, " ").trim();

export const writePicture = ({ src, alt = "", place, width, ratio, own, apart, scenes }: Picture): string =>
  `![${cleanAlt(alt)}](${src}){.${place} width=${pictureWidth(width)}% ratio=${Math.round(ratio * 1000) / 1000}${own ? " .own-page" : ""}${apart ? " .no-wrap" : ""}${scenes ? " .wrap-scenes" : ""}}`;

/** The classes that place a picture. */
export const pictureClass = ({ place, apart }: Pick<Picture, "place" | "apart">) => `picture ${place}${apart ? " apart" : ""}`;

const ANYWHERE = /!\[[^\]\n]*\]\((assets\/[0-9a-f]{24}\.(?:jpg|png|webp|gif))\)/g;
/** The pictures in these chapters, on lines of their own and inside paragraphs. */
export function picturesIn(texts: Iterable<string>): string[] {
  const found = new Set<string>();
  for (const text of texts) {
    if (!text.includes("](assets/")) continue;
    for (const [, src] of text.matchAll(ANYWHERE)) found.add(src);
  }
  return [...found];
}

/** Stands for a picture where only words can go. */
export const pictureWords = ({ alt }: Pick<Picture, "alt">) => (alt ? `[Picture: ${alt}]` : "[Picture]");
