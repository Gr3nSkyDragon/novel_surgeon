/** The family name written inside a font file, which is the name Word looks an embedded font up by. */
export function fontName(data: Uint8Array): string | null {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (let index = 0; index < view.getUint16(4); index += 1) {
    const record = 12 + index * 16;
    if (view.getUint32(record) !== 0x6e616d65) continue; // "name"
    const start = view.getUint32(record + 8);
    const strings = start + view.getUint16(start + 4);
    for (let item = 0; item < view.getUint16(start + 2); item += 1) {
      const at = start + 6 + item * 12;
      if (view.getUint16(at) !== 3 || view.getUint16(at + 6) !== 1) continue; // the family name, for Windows
      const from = strings + view.getUint16(at + 10);
      let name = "";
      for (let offset = 0; offset < view.getUint16(at + 8); offset += 2) name += String.fromCharCode(view.getUint16(from + offset));
      return name || null;
    }
  }
  return null;
}
