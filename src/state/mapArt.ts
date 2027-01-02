import { placeLabels, type PrintedMap } from "../model/maps";

/** The longest side of a printed map, in dots: sharp on a whole page of a large paperback. */
const LONGEST = 2700;
const INK = "#221c14";
/** The text of a usual paperback's page, in inches: what the names are sized for, so they print at about 8.5 points. */
const PAGE = { width: 4.55, height: 6.8 };

/** A picture made of shapes, such as the family tree, as a canvas this many dots on its longest side. */
export async function drawSvg(svg: string, longest = LONGEST): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    const scale = longest / Math.max(picture.naturalWidth, picture.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
    canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function toBlob(canvas: HTMLCanvasElement, type: "image/png" | "image/jpeg"): Promise<Blob> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.9));
  if (!blob) throw new Error("The picture could not be drawn.");
  return blob;
}

/** A map with its pins and their names drawn on, as a JPEG: every kind of export can hold one of those. */
export async function drawMap(map: PrintedMap, bytes: Uint8Array): Promise<Uint8Array> {
  if (map.svg) return new Uint8Array(await (await toBlob(await drawSvg(map.svg), "image/jpeg")).arrayBuffer());
  const picture = await createImageBitmap(new Blob([bytes.slice()]));
  // A small picture is drawn larger, so that the names on it stay sharp.
  const scale = LONGEST / Math.max(picture.width, picture.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const { width, height } = canvas;
  const pen = canvas.getContext("2d")!;
  // Paper white behind a see-through picture, which would turn black as a JPEG.
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, width, height);
  pen.imageSmoothingQuality = "high";
  pen.drawImage(picture, 0, 0, width, height);
  picture.close();
  const size = (8.5 / 72) * Math.max(width / PAGE.width, height / PAGE.height);
  pen.font = `600 ${size}px Georgia, "Times New Roman", serif`;
  pen.textBaseline = "middle";
  pen.lineJoin = "round";
  const { ink, edge } = map.night ?? { ink: INK, edge: "#ffffff" };
  const labels = placeLabels(map.pins, width, height, size, (text) => pen.measureText(text).width);
  for (const { dot } of labels) {
    pen.beginPath();
    pen.arc(dot.x, dot.y, size * 0.27, 0, Math.PI * 2);
    pen.fillStyle = ink;
    pen.strokeStyle = edge;
    pen.lineWidth = size * 0.16;
    pen.stroke();
    pen.fill();
  }
  for (const { x, y, h, name } of labels) {
    // An edge around each letter keeps it readable on any part of the picture.
    pen.strokeStyle = `${edge}eb`;
    pen.lineWidth = size * 0.24;
    pen.strokeText(name, x + size * 0.25, y + h / 2);
    pen.fillStyle = ink;
    pen.fillText(name, x + size * 0.25, y + h / 2);
  }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  if (!blob) throw new Error("The map could not be drawn.");
  return new Uint8Array(await blob.arrayBuffer());
}
