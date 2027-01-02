import { t } from "../i18n";
import { picturePdf } from "../model/boardPicture";
import { cropRect, type CoverCrop } from "../model/cover";
import { bookAuthor, hasFrontPage } from "../model/frontPages";
import type { CoverSize } from "../model/kdpCover";
import { dropFontUrl, fontById } from "../model/pageStyle";
import { backLogo, backText, coverParts, frontArt, spinePlan, spineWords, type BackText, type Box, type Measure, type PaperbackCover, type SpinePlan } from "../model/paperback";
import { canvasBytes, colored } from "../model/raster";
import type { Project } from "../model/types";
import type { ProjectStore } from "../storage/store";
import { loadCoverPicture, mimeFor } from "./coverPicture";

/** Drawing a paperback's cover. The preview and the PDF come from the same code, so they always agree. */

type Reads = Pick<ProjectStore, "readBytes">;

export type PaperbackArt = {
  front: { image: HTMLImageElement; crop: CoverCrop } | null;
  logo: HTMLImageElement | null;
  /** The writer's own finished cover, when it is a picture. */
  ready: HTMLImageElement | null;
};

/** The publisher logo on the copyright page, if the book has one. */
export function publisherLogo(project: Project): { file: string; name: string } | null {
  return (hasFrontPage(project, "copyright") && project.front?.copyright?.logo) || null;
}

async function openImage(bytes: Uint8Array, mime: string): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  try {
    return await openAddress(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function openAddress(address: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = address;
  await image.decode();
  return image;
}

export async function loadPaperbackArt(project: Project, store: Reads, cover: PaperbackCover): Promise<PaperbackArt> {
  if (cover.kind === "ready") {
    const file = cover.ready?.file;
    const bytes = file && !file.endsWith(".pdf") ? await store.readBytes(file).catch(() => null) : null;
    return { front: null, logo: null, ready: bytes && file ? await openImage(bytes, mimeFor(file)) : null };
  }
  const saved = await loadCoverPicture(store);
  const front = saved && { image: await openAddress(saved.picture.url), crop: saved.crop };
  if (saved) URL.revokeObjectURL(saved.picture.url);
  const file = publisherLogo(project)?.file;
  const bytes = file ? await store.readBytes(file).catch(() => null) : null;
  let logo = bytes && file ? await openImage(bytes, mimeFor(file)) : null;
  if (logo && bytes && cover.logo.color) {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/png" }));
    try {
      logo = await openAddress(await colored(url, cover.logo.color));
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return { front, logo, ready: null };
}

/** The color along the cover's left edge, where it meets the spine. */
export async function edgeColor(store: Reads): Promise<string | null> {
  const saved = await loadCoverPicture(store);
  if (!saved) return null;
  try {
    const { x, y, w, h } = cropRect(saved.picture.width, saved.picture.height, saved.crop);
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [4, 64];
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.imageSmoothingQuality = "high";
    context.drawImage(await openAddress(saved.picture.url), x, y, w * 0.04, h, 0, 0, 4, 64);
    const { data } = context.getImageData(0, 0, 4, 64);
    const sum = [0, 0, 0];
    for (let at = 0; at < data.length; at += 4) for (let part = 0; part < 3; part += 1) sum[part] += data[at + part];
    return `#${sum.map((part) => Math.round(part / (data.length / 4)).toString(16).padStart(2, "0")).join("")}`;
  } finally {
    URL.revokeObjectURL(saved.picture.url);
  }
}

/* ---------- Letters ---------- */

const loaded = new Map<string, Promise<unknown>>();
const familyOf = (id: string) => t("Novel Surgeon Cover {id}", { id });

/** What a canvas calls this font. The bundled faces are loaded again under a name of their own, since the app's copies are resized to suit drop caps. */
function stackOf(id: string): string {
  const font = fontById(id);
  return font.file ? t("\"{familyOf}\", serif", { familyOf: familyOf(font.id) }) : font.stack;
}

export async function loadCoverFonts(cover: PaperbackCover): Promise<void> {
  const ids = new Set([cover.spine.title.font, cover.spine.author.font, cover.spine.number.font, cover.back.font]);
  await Promise.all(
    [...ids].map((id) => {
      const font = fontById(id);
      if (font.faces) return document.fonts.load(`200px ${font.stack}`).catch(() => undefined);
      if (!font.file) return undefined;
      let wait = loaded.get(font.id);
      if (!wait) {
        wait = new FontFace(familyOf(font.id), `url("${dropFontUrl(font)}")`).load().then((face) => document.fonts.add(face));
        // Tried again next time if it fails; meanwhile the words are drawn in a plain serif.
        wait.catch(() => loaded.delete(font.id));
        loaded.set(font.id, wait);
      }
      return wait.catch(() => undefined);
    }),
  );
}

let ruler: CanvasRenderingContext2D | null = null;
const measure: Measure = (font, text) => {
  ruler ??= document.createElement("canvas").getContext("2d")!;
  ruler.font = `200px ${stackOf(font)}`;
  const { width, actualBoundingBoxAscent, actualBoundingBoxDescent } = ruler.measureText(text);
  return { width: width / 200, up: actualBoundingBoxAscent / 200, down: actualBoundingBoxDescent / 200 };
};

/* ---------- The cover ---------- */

export type PaperbackPlan = {
  front: ReturnType<typeof frontArt> | null;
  spine: SpinePlan;
  back: BackText | null;
  logo: Box | null;
};

/** Works out where everything goes. The fonts must be loaded first, since lines break by how wide their letters are. */
export function planPaperback(project: Project, cover: PaperbackCover, art: PaperbackArt, size: CoverSize): PaperbackPlan {
  const shape = art.logo && { w: art.logo.naturalWidth, h: art.logo.naturalHeight };
  const logo = shape && cover.logo.back ? backLogo(size, shape, cover.logo) : null;
  return {
    front: art.front && frontArt(size, art.front.image.naturalWidth, art.front.image.naturalHeight, art.front.crop, cover.fit),
    spine: spinePlan(size, cover, spineWords(project, cover, bookAuthor(project)), shape, measure),
    back: backText(size, cover.back, logo, measure),
    logo,
  };
}

/** Draw the whole sheet, at this many dots to the inch. */
export function drawPaperback(canvas: HTMLCanvasElement, size: CoverSize, cover: PaperbackCover, art: PaperbackArt, plan: PaperbackPlan, dpi: number): void {
  canvas.width = Math.round(size.width * dpi);
  canvas.height = Math.round(size.height * dpi);
  const context = canvas.getContext("2d");
  if (!context) throw new Error(t("Couldn’t draw the cover."));
  context.imageSmoothingQuality = "high";
  const picture = (image: HTMLImageElement, to: Box, from: Box = { x: 0, y: 0, w: image.naturalWidth, h: image.naturalHeight }) =>
    context.drawImage(image, from.x, from.y, from.w, from.h, to.x * dpi, to.y * dpi, to.w * dpi, to.h * dpi);

  if (cover.kind === "ready") {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (!art.ready) return;
    const { naturalWidth: w, naturalHeight: h } = art.ready;
    const scale = Math.min(w / size.width, h / size.height);
    const [across, down] = [size.width * scale, size.height * scale];
    picture(art.ready, { x: 0, y: 0, w: size.width, h: size.height }, { x: (w - across) / 2, y: (h - down) / 2, w: across, h: down });
    return;
  }

  context.fillStyle = cover.color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (art.front && plan.front) picture(art.front.image, plan.front.to, plan.front.from);
  // The front's edge falls between two dots, so the spine's color is laid over it to keep the fold clean.
  const { spine } = coverParts(size);
  context.fillRect(0, 0, Math.round((spine.x + spine.w) * dpi), canvas.height);

  if (plan.back) {
    const { panel, lines, align, size: letter } = plan.back;
    if (cover.back.shade) {
      context.globalAlpha = cover.back.shadeStrength;
      context.fillStyle = cover.back.shadeColor;
      context.beginPath();
      context.roundRect(panel.x * dpi, panel.y * dpi, panel.w * dpi, panel.h * dpi, 0.06 * dpi);
      context.fill();
      context.globalAlpha = 1;
    }
    context.fillStyle = cover.back.color;
    context.font = `${letter * dpi}px ${stackOf(cover.back.font)}`;
    context.textAlign = align;
    for (const line of lines) context.fillText(line.text, line.x * dpi, line.y * dpi);
  }
  if (art.logo && plan.logo) picture(art.logo, plan.logo);

  for (const piece of plan.spine.pieces) {
    context.save();
    context.fillStyle = piece.color;
    context.font = `${piece.size * dpi}px ${stackOf(piece.font)}`;
    context.translate(piece.x * dpi, piece.y * dpi);
    if (piece.turned) {
      context.rotate(Math.PI / 2);
      context.textAlign = "left";
      context.fillText(piece.text, 0, piece.shift * dpi);
    } else {
      context.textAlign = "center";
      context.fillText(piece.text, 0, 0);
    }
    context.restore();
  }
  if (art.logo && plan.spine.logo) picture(art.logo, plan.spine.logo);
}

/** Sharper than the 300 dots per inch KDP asks for, since the words are part of the picture. */
const PRINT_DPI = 400;

/** The finished cover as a PDF of one page, exactly the size KDP needs. A PDF of the writer's own is passed on untouched. */
export async function paperbackPdf(project: Project, store: Reads, size: CoverSize): Promise<Uint8Array> {
  const cover = project.paperback;
  if (!cover) throw new Error(t("This book has no paperback cover yet."));
  if (cover.kind === "ready" && cover.ready?.file.endsWith(".pdf")) {
    const bytes = await store.readBytes(cover.ready.file).catch(() => null);
    if (!bytes) throw new Error(t("The paperback cover “{name}” is missing. Choose it again.", { name: cover.ready.name }));
    return bytes;
  }
  const [art] = await Promise.all([loadPaperbackArt(project, store, cover), loadCoverFonts(cover)]);
  if (cover.kind === "ready" && !art.ready) throw new Error(t("The paperback cover “{name}” is missing. Choose it again.", { name: cover.ready?.name ?? "" }));
  if (cover.kind === "made" && !art.front) throw new Error(t("This book has no ebook cover to make a paperback cover from."));
  const canvas = document.createElement("canvas");
  drawPaperback(canvas, size, cover, art, planPaperback(project, cover, art, size), PRINT_DPI);
  const jpeg = await canvasBytes(canvas, "image/jpeg", 0.95);
  return picturePdf(jpeg, canvas.width, canvas.height, size.width * 96, size.height * 96, `${project.title}: paperback cover`);
}
