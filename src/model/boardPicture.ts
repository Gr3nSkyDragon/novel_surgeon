import { t } from "../i18n";
import { canvasBytes, drawSvg } from "./raster";

/**
 * The open board as a picture: every bubble, line and photo, not
 * just the part on screen. The board is copied as it stands on the page into
 * one SVG that carries its own styles and photos, and that is drawn to scale.
 */

/** Room around the outermost bubbles, in board units (the size on screen at 100%). */
const MARGIN = 48;
/** At most this many pixels along one side, and in all: more than that and browsers give up. */
const MAX_SIDE = 12000;
const MAX_PIXELS = 60_000_000;
/** Photos larger than this are scaled down first, so a board full of them stays a sensible file. */
const MAX_PHOTO = 2400;

/** Things on a board that are tools, not content. */
const TOOLS = ".react-flow__handle, .edge-grab, .react-flow__edgelabel-renderer, .react-flow__viewport-portal, .react-flow__resize-control, .react-flow__edge-interaction, .picture-empty";

export type BoardPicture = { canvas: HTMLCanvasElement; /** In board units. */ width: number; height: number };

/** Returns null when there is no board on screen, or nothing on it. */
export async function drawBoard(): Promise<BoardPicture | null> {
  const viewport = document.querySelector<HTMLElement>(".board-canvas .react-flow__viewport");
  const nodes = [...(viewport?.querySelectorAll<HTMLElement>(".react-flow__node") ?? [])];
  if (!viewport || nodes.length === 0) return null;
  const box = boardBox(viewport, nodes);
  const width = Math.ceil(box.right - box.left + 2 * MARGIN);
  const height = Math.ceil(box.bottom - box.top + 2 * MARGIN);
  const scale = boardScale(width, height);

  const copy = viewport.cloneNode(true) as HTMLElement;
  closeEditors(viewport, copy);
  copy.querySelectorAll(TOOLS).forEach((element) => element.remove());
  copy.querySelectorAll(".selected").forEach((element) => element.classList.remove("selected"));
  copy.style.transform = `translate(${MARGIN - box.left}px, ${MARGIN - box.top}px)`;
  await Promise.all([...copy.querySelectorAll("img")].map(embedPhoto));

  // The same classes around it as on the page, so the same styles apply.
  const flow = viewport.closest<HTMLElement>(".react-flow")!;
  const background = getComputedStyle(flow).backgroundColor;
  const look = getComputedStyle(flow);
  const frame = document.createElement("div");
  frame.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  frame.className = flow.closest(".board-canvas")!.className;
  frame.style.cssText = `position: relative; width: ${width}px; height: ${height}px; font-family: ${look.fontFamily}; font-size: ${look.fontSize}; line-height: ${look.lineHeight}; color: ${look.color};`;
  const inner = document.createElement("div");
  inner.className = flow.className;
  inner.style.cssText = `position: relative; width: ${width}px; height: ${height}px; overflow: hidden;`;
  inner.append(copy);
  frame.append(inner);

  const page = document.documentElement;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  // The theme hangs on the page's root element; inside the picture, that is the svg itself.
  for (const { name, value } of page.attributes) if (name === "class" || name.startsWith("data-")) svg.setAttribute(name, value);
  svg.setAttribute("style", `${page.getAttribute("style") ?? ""}; font-size: ${getComputedStyle(page).fontSize}`);
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("width", String(Math.round(width * scale)));
  svg.setAttribute("height", String(Math.round(height * scale)));
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = pageStyles();
  const holder = document.createElementNS("http://www.w3.org/2000/svg", "foreignObject");
  holder.setAttribute("width", String(width));
  holder.setAttribute("height", String(height));
  holder.append(frame);
  svg.append(style, holder);

  const address = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  return { canvas: await drawSvg(address, Math.round(width * scale), Math.round(height * scale), background), width, height };
}

/** A bubble still being typed in is drawn the way it will look when the writer is done. */
function closeEditors(original: HTMLElement, copy: HTMLElement): void {
  const open = original.querySelectorAll(".inline-editor");
  copy.querySelectorAll(".inline-editor").forEach((editor, index) => {
    const picture = !!editor.closest(".bubble.picture");
    const topic = !!editor.closest(".bubble.topic");
    const shown = [...open[index].querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-field]")]
      .filter((field) => field.value.trim())
      .map((field) => {
        const line = document.createElement(topic ? "span" : field.dataset.field === "label" ? "strong" : "p");
        if (picture) line.className = "caption";
        line.textContent = field.value;
        return line;
      });
    editor.replaceWith(...shown);
  });
}

/** Three times life size, less for a board so big that would not fit in a picture. */
export function boardScale(width: number, height: number): number {
  return Math.min(3, MAX_SIDE / Math.max(width, height), Math.sqrt(MAX_PIXELS / (width * height)));
}

/** The corners of everything on the board, lines included: a bent line can reach past the bubbles. */
function boardBox(viewport: HTMLElement, nodes: HTMLElement[]) {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  const add = (x: number, y: number, w: number, h: number) => {
    box.left = Math.min(box.left, x);
    box.top = Math.min(box.top, y);
    box.right = Math.max(box.right, x + w);
    box.bottom = Math.max(box.bottom, y + h);
  };
  for (const node of nodes) {
    const place = new DOMMatrixReadOnly(getComputedStyle(node).transform);
    add(place.m41, place.m42, node.offsetWidth, node.offsetHeight);
  }
  for (const line of viewport.querySelectorAll<SVGPathElement>(".react-flow__edge-path")) {
    const { x, y, width, height } = line.getBBox();
    add(x, y, width, height);
  }
  return box;
}

/** Every style on the page except fonts, which a picture can't load anyway. */
function pageStyles(): string {
  let css = "";
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) if (!(rule instanceof CSSFontFaceRule)) css += `${rule.cssText}\n`;
    } catch {
      // A sheet from somewhere else can't be read; none of ours are.
    }
  }
  return css;
}

/** Puts the photo itself into the copy, in place of its address. */
async function embedPhoto(image: HTMLImageElement): Promise<void> {
  image.removeAttribute("loading");
  image.removeAttribute("decoding");
  const response = await fetch(image.src);
  if (!response.ok) throw new Error(t("A picture on the board could not be read."));
  let blob = await response.blob();
  const bitmap = await createImageBitmap(blob).catch(() => null);
  if (bitmap && Math.max(bitmap.width, bitmap.height) > MAX_PHOTO) {
    const shrink = MAX_PHOTO / Math.max(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * shrink);
    canvas.height = Math.round(bitmap.height * shrink);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const type = blob.type === "image/jpeg" ? "image/jpeg" : "image/png";
    blob = new Blob([(await canvasBytes(canvas, type, 0.92)).slice()], { type });
  }
  bitmap?.close();
  image.src = await new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => fail(new Error(t("A picture on the board could not be read.")));
    reader.readAsDataURL(blob);
  });
}

/** PDF pages can be no longer than 200 inches. */
const MAX_POINTS = 14400;

/** One page the shape of the board, holding its picture. */
export async function boardPdf({ canvas, width, height }: BoardPicture, title: string): Promise<Uint8Array> {
  return picturePdf(await canvasBytes(canvas, "image/jpeg", 0.93), canvas.width, canvas.height, width, height, title);
}

/** The smallest PDF there is: one page, filled by one JPEG. Sizes are in CSS pixels, 96 to the inch. */
export function picturePdf(jpeg: Uint8Array, pixelsWide: number, pixelsHigh: number, width: number, height: number, title: string): Uint8Array {
  const points = Math.min(0.75, MAX_POINTS / Math.max(width, height));
  const w = (width * points).toFixed(2);
  const h = (height * points).toFixed(2);
  const text = new TextEncoder();
  const parts: Uint8Array[] = [];
  const starts: number[] = [];
  let length = 0;
  const add = (part: Uint8Array | string) => {
    const bytes = typeof part === "string" ? text.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (head: string, body?: Uint8Array) => {
    starts.push(length);
    add(`${starts.length} 0 obj\n${head}\n`);
    if (body) {
      add("stream\n");
      add(body);
      add("\nendstream\n");
    }
    add("endobj\n");
  };
  const draw = text.encode(`q ${w} 0 0 ${h} 0 0 cm /Board Do Q`);
  // Titles are written as UTF-16, which holds any letter.
  const name = [...`\uFEFF${title}`].flatMap((letter) => Array.from({ length: letter.length }, (_, at) => letter.charCodeAt(at).toString(16).padStart(4, "0"))).join("");
  add("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Board 4 0 R >> >> /Contents 5 0 R >>`);
  object(`<< /Type /XObject /Subtype /Image /Width ${pixelsWide} /Height ${pixelsHigh} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
  object(`<< /Length ${draw.length} >>`, draw);
  object(`<< /Title <${name}> /Producer (Novel Surgeon) >>`);
  const table = length;
  add(`xref\n0 ${starts.length + 1}\n0000000000 65535 f \n${starts.map((start) => `${String(start).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${starts.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
