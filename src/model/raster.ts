import { t } from "../i18n";
/** Drawing SVG as pictures, for files that can't hold outlines. Needs a browser. */

/** The address must be a data URL when the SVG holds HTML: browsers refuse to read a canvas back otherwise. */
export async function drawSvg(address: string, width: number, height: number, background?: string): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = address;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(image, 0, 0, width, height);
  return canvas;
}

export async function canvasBytes(canvas: HTMLCanvasElement, type: "image/png" | "image/jpeg", quality?: number): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
  if (!blob) throw new Error(t("The picture could not be drawn."));
  return new Uint8Array(await blob.arrayBuffer());
}

export async function svgPng(svg: string, width: number, height: number): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    return await canvasBytes(await drawSvg(url, width, height), "image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A picture as a data address, every inked part in one color if given. */
export async function colored(address: string, color: string | null): Promise<string> {
  const image = new Image();
  image.src = address;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0);
  if (color) {
    context.globalCompositeOperation = "source-in";
    context.fillStyle = color;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas.toDataURL("image/png");
}
