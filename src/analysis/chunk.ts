export type TextChunk = {
  text: string;
  lineOffset: number;
};

const CHUNK_WORDS = 4000;

export function chunkText(source: string, maxWords = CHUNK_WORDS): TextChunk[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const chunks: TextChunk[] = [];
  let start = 0;
  let words = 0;
  for (let index = 0; index < lines.length; index += 1) {
    words += lines[index].split(/\s+/).filter(Boolean).length;
    const atEnd = index === lines.length - 1;
    if (!atEnd && words >= maxWords) {
      chunks.push({ text: lines.slice(start, index + 1).join("\n"), lineOffset: start });
      start = index + 1;
      words = 0;
    }
  }
  if (start < lines.length) chunks.push({ text: lines.slice(start).join("\n"), lineOffset: start });
  return chunks.length > 0 ? chunks : [{ text: source, lineOffset: 0 }];
}
