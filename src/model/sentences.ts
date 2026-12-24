const ENDS = /[.!?…]+["”’')\]]*(?=\s|$)/g;
const SHORT = /(?:^|[\s“"(])(?:Mr|Mrs|Ms|Dr|St|Prof|Capt|Col|Lt|Sgt|Rev|No|vs|etc|\p{Lu})\.$/u;

/** The sentence a place in a paragraph is in, with the space after it belonging to the one before. */
export function sentenceAt(text: string, at: number): { from: number; to: number } {
  let from = 0;
  for (const match of text.matchAll(ENDS)) {
    const end = match.index + match[0].length;
    if (SHORT.test(text.slice(0, end))) continue;
    // “Go!” she said: the sentence isn't over when the next word is small.
    if (/^\s+\p{Ll}/u.test(text.slice(end, end + 12))) continue;
    // The cursor after a full stop is still in that sentence until the next one is begun.
    if (at <= end || (at > end && !text.slice(end).trim())) return { from, to: end };
    from = end + (/^\s+/.exec(text.slice(end))?.[0].length ?? 0);
    if (at < from) return { from: Math.max(0, from), to: endOf(text, from) };
  }
  return { from, to: text.length };
}

function endOf(text: string, from: number): number {
  return from >= text.length ? text.length : sentenceAt(text.slice(from), 0).to + from;
}
