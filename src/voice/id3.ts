/** The label on an MP3 (ID3v2.3): titles, the cover, and chapter marks that audiobook players show. */
export type Mp3Label = {
  title: string;
  album: string;
  artist?: string;
  track?: [number, number];
  cover?: { bytes: Uint8Array; mime: string } | null;
  /** For a whole book in one file: where each chapter starts and ends, in seconds. */
  chapters?: { title: string; start: number; end: number }[];
};

export function id3(label: Mp3Label): Uint8Array {
  const frames = [text("TIT2", label.title), text("TALB", label.album), text("TCON", "Audiobook")];
  if (label.artist) frames.push(text("TPE1", label.artist));
  if (label.track) frames.push(text("TRCK", label.track.join("/")));
  if (label.chapters?.length) {
    const ids = label.chapters.map((_, at) => latin(`ch${at}\0`));
    frames.push(frame("CTOC", join([latin("toc\0"), Uint8Array.of(3, label.chapters.length), ...ids])));
    label.chapters.forEach((chapter, at) => {
      const none = 0xffffffff;
      frames.push(frame("CHAP", join([ids[at], number(Math.round(chapter.start * 1000)), number(Math.round(chapter.end * 1000)), number(none), number(none), text("TIT2", chapter.title)])));
    });
  }
  if (label.cover) frames.push(frame("APIC", join([latin(`\0${label.cover.mime}\0`), Uint8Array.of(3, 0), label.cover.bytes])));
  const body = join(frames);
  // The label's length is written seven bits to a byte, so it never looks like sound.
  const size = Uint8Array.of(...[21, 14, 7, 0].map((shift) => (body.length >> shift) & 127));
  return join([latin("ID3"), Uint8Array.of(3, 0, 0), size, body]);
}

function frame(id: string, body: Uint8Array): Uint8Array {
  return join([latin(id), number(body.length), Uint8Array.of(0, 0), body]);
}

/** UTF-16 with its mark: what this version of the label uses for anything beyond plain English. */
function text(id: string, value: string): Uint8Array {
  const body = new Uint8Array(3 + value.length * 2);
  body.set([1, 0xff, 0xfe]);
  for (let at = 0; at < value.length; at += 1) body.set([value.charCodeAt(at) & 255, value.charCodeAt(at) >> 8], 3 + at * 2);
  return frame(id, body);
}

const latin = (value: string) => Uint8Array.from(value, (letter) => letter.charCodeAt(0));
const number = (value: number) => Uint8Array.of(value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255);

export function join(parts: Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}
