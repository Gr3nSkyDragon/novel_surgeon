import type { Contour } from "./trace";

/** One letter: its outlines in font units, y upward from the baseline, with ink to the left of each line. */
export type Glyph = { letter: string; advance: number; contours: Contour[] };

export const UNITS = 2000;
/** January 1, 2026, in seconds since 1904. */
const MADE = 3850070400;
/** A font file can't hold more points than this in one letter. */
export const MOST_POINTS = 30000;

/**
 * Writes a TrueType font holding the given letters. Word is the fussy reader:
 * it wants a Latin code page and a family name of at most 31 letters.
 */
export function buildFont(family: string, letters: Glyph[]): Uint8Array {
  const name = fontFamily(family);
  const glyphs = [...letters].sort((left, right) => left.letter.codePointAt(0)! - right.letter.codePointAt(0)!);
  // Glyph 0 stands for "missing" and glyph 1 is the space; both are empty.
  const drawn = [null, null, ...glyphs].map((glyph) => (glyph ? outline(glyph) : { bytes: new Uint8Array(0), box: [0, 0, 0, 0], points: 0, contours: 0 }));
  const boxes = drawn.slice(2).map((glyph) => glyph.box);
  const box = [0, 1].map((at) => Math.min(...boxes.map((item) => item[at]))).concat([2, 3].map((at) => Math.max(...boxes.map((item) => item[at]))));
  const ascent = Math.max(0.8 * UNITS, box[3]);
  const descent = Math.max(0.2 * UNITS, -box[1]);
  const advances = [UNITS / 2, UNITS / 4, ...glyphs.map((glyph) => Math.max(0, Math.round(glyph.advance)))];

  const loca = bytes();
  const glyf = bytes();
  for (const glyph of drawn) {
    loca.u32(glyf.length);
    glyf.raw(glyph.bytes);
  }
  loca.u32(glyf.length);

  const hmtx = bytes();
  drawn.forEach((glyph, index) => hmtx.u16(advances[index]).i16(glyph.box[0]));

  const codes = [0x20, ...glyphs.map((glyph) => glyph.letter.codePointAt(0)!)];
  const tables: Record<string, Writer> = {
    "OS/2": bytes()
      .u16(4).i16(Math.round(advances.slice(2).reduce((sum, item) => sum + item, 0) / Math.max(1, glyphs.length)))
      .u16(400).u16(5).u16(0)
      .many(10, (out) => out.i16(0))
      .i16(0).many(10, (out) => out.u8(0))
      .u32(1).u32(0).u32(0).u32(0)
      .text("NSRG").u16(0x40).u16(Math.min(...codes)).u16(Math.max(...codes))
      .i16(ascent).i16(-descent).i16(0).u16(ascent).u16(descent)
      .u32(1).u32(0)
      .i16(0).i16(0.7 * UNITS).u16(0).u16(0x20).u16(0),
    cmap: characterMap(codes),
    glyf,
    head: bytes()
      .u32(0x00010000).u32(0x00010000).u32(0).u32(0x5f0f3cf5)
      .u16(0x000b).u16(UNITS)
      // Both dates are fixed, so the same letters always make the same file.
      .u32(0).u32(MADE).u32(0).u32(MADE)
      .i16(box[0]).i16(box[1]).i16(box[2]).i16(box[3])
      .u16(0).u16(8).i16(2).i16(1).i16(0),
    hhea: bytes()
      .u32(0x00010000).i16(ascent).i16(-descent).i16(0)
      .u16(Math.max(...advances)).i16(box[0])
      .i16(Math.min(...drawn.map((glyph, index) => advances[index] - glyph.box[2]))).i16(box[2])
      .i16(1).i16(0).i16(0).many(4, (out) => out.i16(0)).i16(0)
      .u16(drawn.length),
    hmtx,
    loca,
    maxp: bytes()
      .u32(0x00010000).u16(drawn.length)
      .u16(Math.max(...drawn.map((glyph) => glyph.points))).u16(Math.max(...drawn.map((glyph) => glyph.contours)))
      .u16(0).u16(0).u16(2).many(8, (out) => out.u16(0)),
    name: names(name),
    post: bytes().u32(0x00030000).u32(0).i16(0).i16(0).u32(0).many(4, (out) => out.u32(0)),
  };
  return assemble(tables);
}

/** A family name every program takes: plain letters, 31 at most. */
export function fontFamily(name: string): string {
  const plain = name.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/[^A-Za-z0-9 -]+/g, " ").replace(/\s+/g, " ").trim();
  return `NS ${plain || "Drop Caps"}`.slice(0, 31).trim();
}

/** A letter's outlines in TrueType's packed form. Straight lines only: the tracing is fine enough for print. */
function outline({ contours }: Glyph): { bytes: Uint8Array; box: number[]; points: number; contours: number } {
  const points: { x: number; y: number }[] = [];
  const ends: number[] = [];
  for (const contour of contours) {
    const line: { x: number; y: number }[] = [];
    // TrueType fills to the right of its lines, so each is written backward.
    for (let at = contour.length - 2; at >= 0; at -= 2) {
      const point = { x: Math.round(contour[at]), y: Math.round(contour[at + 1]) };
      const last = line[line.length - 1];
      if (!last || last.x !== point.x || last.y !== point.y) line.push(point);
    }
    if (line.length < 3) continue;
    points.push(...line);
    ends.push(points.length - 1);
  }
  if (points.length === 0) return { bytes: new Uint8Array(0), box: [0, 0, 0, 0], points: 0, contours: 0 };
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y } of points) {
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  const out = bytes().i16(ends.length);
  for (const side of box) out.i16(side);
  for (const end of ends) out.u16(end);
  out.u16(0);
  const flags = bytes();
  const across = bytes();
  const up = bytes();
  let [x, y] = [0, 0];
  for (const point of points) {
    const [dx, dy] = [point.x - x, point.y - y];
    let flag = 1;
    if (dx === 0) flag |= 16;
    else if (Math.abs(dx) < 256) {
      flag |= dx > 0 ? 2 | 16 : 2;
      across.u8(Math.abs(dx));
    } else across.i16(dx);
    if (dy === 0) flag |= 32;
    else if (Math.abs(dy) < 256) {
      flag |= dy > 0 ? 4 | 32 : 4;
      up.u8(Math.abs(dy));
    } else up.i16(dy);
    flags.u8(flag);
    [x, y] = [point.x, point.y];
  }
  out.raw(flags.done()).raw(across.done()).raw(up.done());
  while (out.length % 4) out.u8(0);
  return { bytes: out.done(), box, points: points.length, contours: ends.length };
}

/** Which glyph draws which character: one segment for each, since the letters rarely follow on from one another. */
function characterMap(codes: number[]): Writer {
  const sorted = codes.map((code, index) => ({ code, glyph: index + 1 })).sort((left, right) => left.code - right.code);
  const segments = [...sorted, { code: 0xffff, glyph: 0x10000 }];
  const doubled = segments.length * 2;
  const power = 2 ** Math.floor(Math.log2(segments.length));
  const table = bytes().u16(4).u16(16 + doubled * 4).u16(0).u16(doubled).u16(power * 2).u16(Math.log2(power)).u16(doubled - power * 2);
  for (const { code } of segments) table.u16(code);
  table.u16(0);
  for (const { code } of segments) table.u16(code);
  for (const { code, glyph } of segments) table.u16((glyph - code) & 0xffff);
  for (const _ of segments) table.u16(0);
  return bytes().u16(0).u16(1).u16(3).u16(1).u32(12).raw(table.done());
}

function names(family: string): Writer {
  const values: [number, string][] = [[1, family], [2, "Regular"], [3, `Novel Surgeon: ${family}`], [4, family], [5, "Version 1.0"], [6, family.replace(/[^A-Za-z0-9-]/g, "")]];
  const out = bytes().u16(0).u16(values.length).u16(6 + values.length * 12);
  const text = bytes();
  for (const [id, value] of values) {
    out.u16(3).u16(1).u16(0x409).u16(id).u16(value.length * 2).u16(text.length);
    for (const letter of value) text.u16(letter.charCodeAt(0));
  }
  return out.raw(text.done());
}

function assemble(tables: Record<string, Writer>): Uint8Array {
  const list = Object.entries(tables).sort(([left], [right]) => (left < right ? -1 : 1)).map(([tag, writer]) => ({ tag, data: writer.done() }));
  const power = 2 ** Math.floor(Math.log2(list.length));
  const header = bytes().u32(0x00010000).u16(list.length).u16(power * 16).u16(Math.log2(power)).u16(list.length * 16 - power * 16);
  const body = bytes();
  const start = 12 + list.length * 16;
  let head = 0;
  for (const { tag, data } of list) {
    if (tag === "head") head = start + body.length;
    header.text(tag).u32(checksum(data)).u32(start + body.length).u32(data.length);
    body.raw(data);
    while (body.length % 4) body.u8(0);
  }
  const font = header.raw(body.done()).done();
  new DataView(font.buffer).setUint32(head + 8, (0xb1b0afba - checksum(font)) >>> 0);
  return font;
}

function checksum(data: Uint8Array): number {
  let sum = 0;
  for (let at = 0; at < data.length; at += 4) sum = (sum + ((data[at] << 24) | ((data[at + 1] ?? 0) << 16) | ((data[at + 2] ?? 0) << 8) | (data[at + 3] ?? 0))) >>> 0;
  return sum;
}

/** Collects big-endian numbers, which is how font files store them. */
class Writer {
  length = 0;
  private data = new Uint8Array(256);

  raw(value: ArrayLike<number>): this {
    if (this.length + value.length > this.data.length) {
      const bigger = new Uint8Array(Math.max(this.data.length * 2, this.length + value.length));
      bigger.set(this.data.subarray(0, this.length));
      this.data = bigger;
    }
    this.data.set(value, this.length);
    this.length += value.length;
    return this;
  }
  u8(value: number): this {
    return this.raw([value & 255]);
  }
  u16(value: number): this {
    const whole = Math.round(value);
    return this.raw([(whole >> 8) & 255, whole & 255]);
  }
  i16(value: number): this {
    return this.u16(Math.max(-32768, Math.min(32767, Math.round(value))));
  }
  u32(value: number): this {
    return this.u16(Math.floor(value / 65536)).u16(value % 65536);
  }
  text(value: string): this {
    return this.raw([...value].map((letter) => letter.charCodeAt(0)));
  }
  many(count: number, write: (target: this) => void): this {
    for (let index = 0; index < count; index += 1) write(this);
    return this;
  }
  done(): Uint8Array {
    return this.data.slice(0, this.length);
  }
}

function bytes(): Writer {
  return new Writer();
}
