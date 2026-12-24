import type { TitlePage } from "./screenplay";
import { wrap, type ScriptLayout } from "./scriptPages";

/**
 * Writes a script as a PDF, letter by letter where layOut put it, in Courier
 * Prime: the same pages as on the screen, whatever computer it is made on, with
 * text that can be searched and read back in.
 */
export type ScriptFonts = { regular: Uint8Array; bold: Uint8Array; italic: Uint8Array; boldItalic: Uint8Array };

const PAGE = [612, 792] as const;
const LETTER = 7.2;
const LEADING = 12;
/** The baseline of the first line of text, an inch down the page. */
const TOP = PAGE[1] - 72 - 9.6;

type Font = { bytes: Uint8Array; glyph: (code: number) => number; name: string; scale: number; box: number[]; ascent: number; descent: number; italic: number };

export function readFont(bytes: Uint8Array, name: string): Font {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables = new Map<string, number>();
  for (let index = 0; index < view.getUint16(4); index += 1) {
    const at = 12 + index * 16;
    tables.set(String.fromCharCode(...bytes.subarray(at, at + 4)), view.getUint32(at + 8));
  }
  const cmap = tables.get("cmap")!;
  let table = -1;
  for (let index = 0; index < view.getUint16(cmap + 2); index += 1) {
    const at = cmap + view.getUint32(cmap + 4 + index * 8 + 4);
    if (view.getUint16(at) === 4) table = at;
  }
  if (table < 0) throw new Error("The script font could not be read.");
  const segments = view.getUint16(table + 6) / 2;
  const [ends, begins, deltas, ranges] = [14, 16 + segments * 2, 16 + segments * 4, 16 + segments * 6].map((offset) => table + offset);
  const glyph = (code: number) => {
    for (let index = 0; index < segments; index += 1) {
      if (code > view.getUint16(ends + index * 2)) continue;
      const begin = view.getUint16(begins + index * 2);
      if (code < begin) return 0;
      const delta = view.getUint16(deltas + index * 2);
      const range = view.getUint16(ranges + index * 2);
      if (!range) return (code + delta) & 0xffff;
      const found = view.getUint16(ranges + index * 2 + range + (code - begin) * 2);
      return found ? (found + delta) & 0xffff : 0;
    }
    return 0;
  };
  const head = tables.get("head")!;
  const hhea = tables.get("hhea")!;
  const scale = 1000 / view.getUint16(head + 18);
  const post = tables.get("post");
  return { bytes, glyph, name, scale, box: [36, 38, 40, 42].map((at) => Math.round(view.getInt16(head + at) * scale)), ascent: Math.round(view.getInt16(hhea + 4) * scale), descent: Math.round(view.getInt16(hhea + 6) * scale), italic: post === undefined ? 0 : view.getInt32(post + 4) / 65536 };
}

type Text = { x: number; y: number; text: string; bold?: boolean; italic?: boolean; underline?: boolean };

const hex = (value: number) => value.toString(16).padStart(4, "0");
const number = (value: number) => String(Math.round(value * 100) / 100);

export function buildScriptPdf(layout: ScriptLayout, fonts: ScriptFonts, titlePage?: TitlePage | null, title = titlePage?.title ?? ""): Uint8Array {
  const faces = [readFont(fonts.regular, "CourierPrime"), readFont(fonts.bold, "CourierPrime-Bold"), readFont(fonts.italic, "CourierPrime-Italic"), readFont(fonts.boldItalic, "CourierPrime-BoldItalic")];
  const used = faces.map(() => new Map<number, number>());
  const sheets: Text[][] = [];
  if (titlePage && (titlePage.title.trim() || titlePage.author.trim())) sheets.push(titleSheet(titlePage));
  layout.pages.forEach((page, index) => {
    const texts: Text[] = [];
    // Page one goes without its number.
    if (index > 0) texts.push({ x: 540 - `${index + 1}.`.length * LETTER, y: PAGE[1] - 36 - 9.6, text: `${index + 1}.` });
    for (const row of page.rows) {
      let x = row.left * LETTER;
      for (const run of row.runs) {
        texts.push({ ...run, x, y: TOP - row.y * LEADING });
        x += [...run.text].length * LETTER;
      }
    }
    sheets.push(texts);
  });

  const out = new Writer();
  const catalog = out.reserve();
  const tree = out.reserve();
  const info = out.add(`<< /Title ${utf16(title)} /Producer (Novel Surgeon) >>`);
  const contents = sheets.map((texts) => texts.map((item) => draw(item, faces, used)).join("\n"));
  const fontIds = faces.map((face, index) => (used[index].size ? embed(out, face, used[index]) : 0));
  const resources = `<< /Font << ${fontIds.map((id, index) => (id ? `/F${index} ${id} 0 R` : "")).join(" ")} >> >>`;
  const pages = contents.map((content) => {
    const stream = out.stream("", latin(content));
    return out.add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${PAGE[0]} ${PAGE[1]}] /Resources ${resources} /Contents ${stream} 0 R >>`);
  });
  out.set(tree, `<< /Type /Pages /Kids [${pages.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`);
  out.set(catalog, `<< /Type /Catalog /Pages ${tree} 0 R >>`);
  return out.finish(catalog, info);
}

/** The title a third of the way down, and how to reach the writer at the foot. */
function titleSheet(page: TitlePage): Text[] {
  const texts: Text[] = [];
  let y = 24;
  const middle = (text: string, underline = false) => {
    for (const [from, to] of wrap(text, 50)) {
      const row = text.slice(from, to).trim();
      if (row) texts.push({ x: (PAGE[0] + 36 - row.length * LETTER) / 2, y: PAGE[1] - (y + 1) * LEADING, text: row, ...(underline ? { underline } : {}) });
      y += 1;
    }
  };
  middle((page.title || "Untitled").toUpperCase(), true);
  y += 2;
  if (page.credit.trim()) middle(page.credit);
  y += 1;
  if (page.author.trim()) middle(page.author);
  y += 2;
  if (page.source.trim()) middle(page.source);
  const foot = page.contact.split("\n").map((row) => row.trim()).filter(Boolean);
  foot.forEach((row, index) => texts.push({ x: 108, y: 72 + (foot.length - 1 - index) * LEADING, text: row }));
  const draft = page.draft.split("\n").map((row) => row.trim()).filter(Boolean);
  draft.forEach((row, index) => texts.push({ x: 540 - row.length * LETTER, y: 72 + (draft.length - 1 - index) * LEADING, text: row }));
  return texts;
}

function draw({ x, y, text, bold, italic, underline }: Text, faces: Font[], used: Map<number, number>[]): string {
  const index = (bold ? 1 : 0) + (italic ? 2 : 0);
  const codes = [...text].map((char) => {
    const code = char.codePointAt(0)!;
    const glyph = faces[index].glyph(code) || faces[index].glyph(63);
    used[index].set(glyph, faces[index].glyph(code) ? code : 63);
    return hex(glyph);
  });
  const line = underline ? `\n${number(x)} ${number(y - 1.8)} ${number(codes.length * LETTER)} 0.6 re f` : "";
  return `BT /F${index} 12 Tf ${number(x)} ${number(y)} Td <${codes.join("")}> Tj ET${line}`;
}

function embed(out: Writer, face: Font, used: Map<number, number>): number {
  const file = out.stream(`/Length1 ${face.bytes.length}`, face.bytes);
  const descriptor = out.add(`<< /Type /FontDescriptor /FontName /${face.name} /Flags ${face.italic ? 97 : 33} /FontBBox [${face.box.join(" ")}] /ItalicAngle ${number(face.italic)} /Ascent ${face.ascent} /Descent ${face.descent} /CapHeight 600 /StemV 80 /FontFile2 ${file} 0 R >>`);
  const descendant = out.add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${face.name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descriptor} 0 R /DW 600 /CIDToGIDMap /Identity >>`);
  const map = [...used].map(([glyph, code]) => `<${hex(glyph)}> <${[...String.fromCodePoint(code)].flatMap((char) => char.split("").map((unit) => hex(unit.charCodeAt(0)))).join("")}>`);
  const parts: string[] = [];
  for (let at = 0; at < map.length; at += 100) parts.push(`${Math.min(100, map.length - at)} beginbfchar\n${map.slice(at, at + 100).join("\n")}\nendbfchar`);
  const unicode = out.stream("", latin(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n${parts.join("\n")}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`));
  return out.add(`<< /Type /Font /Subtype /Type0 /BaseFont /${face.name} /Encoding /Identity-H /DescendantFonts [${descendant} 0 R] /ToUnicode ${unicode} 0 R >>`);
}

const latin = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(text, (char) => char.charCodeAt(0) & 0xff);
const utf16 = (text: string) => `<feff${text.split("").map((char) => hex(char.charCodeAt(0))).join("")}>`;

/** The file's numbered objects, and the list at the end that says where each one is. */
class Writer {
  private objects: Uint8Array<ArrayBuffer>[] = [];
  reserve(): number {
    return this.objects.push(new Uint8Array(0));
  }
  set(id: number, body: string): void {
    this.objects[id - 1] = latin(body);
  }
  add(body: string): number {
    return this.objects.push(latin(body));
  }
  stream(entries: string, bytes: Uint8Array): number {
    return this.objects.push(join([latin(`<< /Length ${bytes.length} ${entries} >>\nstream\n`), bytes, latin("\nendstream")]));
  }
  finish(catalog: number, info: number): Uint8Array {
    const parts = [latin("%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n")];
    let at = parts[0].length;
    const places = this.objects.map((body, index) => {
      const part = join([latin(`${index + 1} 0 obj\n`), body, latin("\nendobj\n")]);
      const place = at;
      parts.push(part);
      at += part.length;
      return place;
    });
    parts.push(latin(`xref\n0 ${places.length + 1}\n0000000000 65535 f \n${places.map((place) => `${String(place).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${places.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${at}\n%%EOF\n`));
    return join(parts);
  }
}

function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

