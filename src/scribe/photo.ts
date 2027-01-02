import { t } from "../i18n";
import { findPage, LOOK } from "./find";
import { findRows, ROWS_LOOK, type Row } from "./rows";
import { flatSize, flatten, wholeOf, type Corners } from "./shape";

/** The photo is kept larger than a reader needs, so a page that fills only part of it stays sharp. */
const PHOTO = 2800;
/** The longest side of a page that is kept. */
export const KEPT = 2400;

export type Found = { corners: Corners; /** The corners were found, not just those of the photo. */ found?: boolean };

function sheetOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  return [canvas, canvas.getContext("2d", { willReadFrequently: true })!];
}

export async function openPhoto(file: Blob): Promise<HTMLCanvasElement> {
  const found = await createImageBitmap(file).catch(() => {
    throw new Error(t("Couldn't open that picture. Try another."));
  });
  const shrink = Math.min(1, PHOTO / Math.max(found.width, found.height));
  const [canvas, pen] = sheetOf(Math.max(1, Math.round(found.width * shrink)), Math.max(1, Math.round(found.height * shrink)));
  pen.drawImage(found, 0, 0, canvas.width, canvas.height);
  found.close();
  return canvas;
}

/** Puts the corners on the page, if it can be made out. */
export function snap(photo: HTMLCanvasElement): Found {
  const shrink = Math.min(1, LOOK / Math.max(photo.width, photo.height));
  const [canvas, pen] = sheetOf(Math.max(3, Math.round(photo.width * shrink)), Math.max(3, Math.round(photo.height * shrink)));
  pen.imageSmoothingQuality = "high";
  pen.drawImage(photo, 0, 0, canvas.width, canvas.height);
  const page = findPage(pen.getImageData(0, 0, canvas.width, canvas.height));
  if (!page) return { corners: wholeOf(photo.width, photo.height) };
  return { corners: page.map(({ x, y }) => ({ x: (x * photo.width) / canvas.width, y: (y * photo.height) / canvas.height })) as Corners, found: true };
}

export function turn(photo: HTMLCanvasElement): HTMLCanvasElement {
  const [canvas, pen] = sheetOf(photo.height, photo.width);
  pen.translate(photo.height, 0);
  pen.rotate(Math.PI / 2);
  pen.drawImage(photo, 0, 0);
  return canvas;
}

export async function jpegOf(canvas: HTMLCanvasElement): Promise<Blob> {
  const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  if (!jpeg) throw new Error(t("Couldn't keep that missive. Try again."));
  return jpeg;
}

export async function cut({ photo, corners }: { photo: HTMLCanvasElement; corners: Corners }, longest: number): Promise<Blob> {
  const size = flatSize(corners, longest);
  const flat = flatten(photo.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, photo.width, photo.height), corners, size);
  const [canvas, pen] = sheetOf(size.width, size.height);
  const paper = pen.createImageData(size.width, size.height);
  paper.data.set(flat.data);
  pen.putImageData(paper, 0, 0);
  return jpegOf(canvas);
}

/** Where the rows of writing are on a flat page. */
export async function rowsOf(page: Blob): Promise<Row[]> {
  const image = await createImageBitmap(page);
  const canvas = document.createElement("canvas");
  canvas.width = ROWS_LOOK;
  canvas.height = Math.round((image.height * ROWS_LOOK) / image.width);
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return findRows(pen.getImageData(0, 0, canvas.width, canvas.height));
}
