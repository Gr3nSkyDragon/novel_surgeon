// Book covers, sized for Kindle. Amazon's ideal Kindle eBook cover is
// 1,600 × 2,560 pixels (height : width = 1.6 : 1); the minimum it accepts is
// 625 × 1,000. Covers here are always cut to that shape.

import { ASSETS_DIR } from "./types";

export const KINDLE = { width: 1600, height: 2560, minWidth: 625, minHeight: 1000 };
/** Width divided by height of a Kindle cover (0.625). */
export const COVER_RATIO = KINDLE.width / KINDLE.height;

/** Does the ebook cover go into this book's exports? It does unless the writer turned it off. */
export function coverInExports(project: { coverInExports?: boolean } | null | undefined): boolean {
  return project?.coverInExports !== false;
}

export const COVER_FILE = `${ASSETS_DIR}/cover.jpg`;
export const COVER_SOURCE_PREFIX = `${ASSETS_DIR}/cover-original`;
export const COVER_SETTINGS_FILE = `${ASSETS_DIR}/cover.json`;

/** Saved beside the rendered cover in assets/cover.json. */
export type CoverSettings = {
  source: string;
  crop: CoverCrop;
  /** When true, the projects page leaves the title off the cover picture. */
  hideShelfTitle?: boolean;
  /** The spare cover it was made from, by its file name (see server/covers.ts). */
  spare?: string;
};

/** How the picture fills the cover. Crop keeps proportions; stretch squeezes it to fit. */
export type CoverFit = "crop" | "stretch";

/** Where the crop sits: its center as a fraction of the picture, and how far it is zoomed in (1 = as large as fits). */
export type CoverCrop = { fit: CoverFit; cx: number; cy: number; zoom: number };

export const DEFAULT_CROP: CoverCrop = { fit: "crop", cx: 0.5, cy: 0.5, zoom: 1 };

/** The part of the picture (in its own pixels) that a crop shows. */
export function cropRect(width: number, height: number, crop: CoverCrop): { x: number; y: number; w: number; h: number } {
  if (crop.fit === "stretch") return { x: 0, y: 0, w: width, h: height };
  // The largest Kindle-shaped window that fits the picture, made smaller by zooming in.
  const fullW = Math.min(width, height * COVER_RATIO);
  const w = fullW / Math.max(1, crop.zoom);
  const h = w / COVER_RATIO;
  const x = clamp(crop.cx * width - w / 2, 0, width - w);
  const y = clamp(crop.cy * height - h / 2, 0, height - h);
  return { x, y, w, h };
}

/** Keep a crop's center where its window still fits inside the picture. */
export function settleCrop(width: number, height: number, crop: CoverCrop): CoverCrop {
  const rect = cropRect(width, height, crop);
  return { ...crop, cx: (rect.x + rect.w / 2) / width, cy: (rect.y + rect.h / 2) / height };
}

export type CoverAdvice = { tone: "good" | "note" | "warn"; text: string };

/** Plain-language warnings about a picture's shape and size for this fit. */
export function coverAdvice(width: number, height: number, crop: CoverCrop): CoverAdvice[] {
  const advice: CoverAdvice[] = [];
  const ratio = width / height;
  const off = ratio / COVER_RATIO;
  const shapeName = describeShape(ratio);
  if (Math.abs(off - 1) < 0.03) {
    advice.push({ tone: "good", text: "Kindle cover shape. Nothing is cut off." });
  } else if (crop.fit === "stretch") {
    const squeeze = off > 1 ? `squeezed to ${Math.round((1 / off) * 100)}% of its width` : `squeezed to ${Math.round(off * 100)}% of its height`;
    advice.push({
      tone: "warn",
      text: `This picture is ${shapeName}. Stretched to a Kindle cover it is ${squeeze}, so it will look distorted. Cropping keeps it in proportion.`,
    });
  } else {
    const rect = cropRect(width, height, { ...crop, zoom: 1 });
    const lost = off > 1 ? 1 - rect.w / width : 1 - rect.h / height;
    const side = off > 1 ? "from the sides" : "from the top and bottom";
    advice.push({
      tone: lost > 0.15 ? "warn" : "note",
      text: `This picture is ${shapeName}, so ${Math.round(lost * 100)}% is cut off ${side}. Drag the picture to choose what shows.`,
    });
  }
  const rect = cropRect(width, height, crop);
  const usedW = crop.fit === "stretch" ? width : rect.w;
  const usedH = crop.fit === "stretch" ? height : rect.h;
  if (usedW < KINDLE.minWidth || usedH < KINDLE.minHeight) {
    advice.push({
      tone: "warn",
      text: `The part used is only ${Math.round(usedW)} × ${Math.round(usedH)} pixels. Kindle needs at least ${KINDLE.minWidth} × ${KINDLE.minHeight.toLocaleString()}, so it will look blurry.`,
    });
  } else if (usedW < KINDLE.width * 0.98) {
    advice.push({
      tone: "note",
      text: `The part used is ${Math.round(usedW)} × ${Math.round(usedH)} pixels, under Kindle's ideal ${KINDLE.width.toLocaleString()} × ${KINDLE.height.toLocaleString()}. It may look soft on sharp screens.`,
    });
  }
  return advice;
}

function describeShape(ratio: number): string {
  if (ratio > 1.2) return "wide (landscape)";
  if (ratio > 0.9) return "roughly square";
  if (ratio > COVER_RATIO) return "wider than a Kindle cover";
  return "taller and narrower than a Kindle cover";
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(low, high));
}
