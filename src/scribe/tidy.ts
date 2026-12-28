/** What is done to the words before anyone sees them, and the names offered for those that look misread. */

const PRINTED = /^[\p{Script=Han}\p{P}\s]+$/u;

/** Takes out what the notebook had printed on the page already: "DATE:", the page number, and a motto in Chinese. A reader without the sign for a corner writes \\ or L. */
export function tidy(read: string): string {
  const lines = read.replace(/\r/g, "").split("\n").map((line) => line.trimEnd());
  const english = /[a-z]{3}/i.test(read);
  const written = lines.map((line) => line.replace(/^\s*DATE\s*[:：]\s*/, "").replace(/^(\s*)(?:\\ ?|L )(?=\S)/, "$1└ "));
  const filled = written.flatMap((line, index) => (line.trim() ? [index] : []));
  // Only at the edges of the page, so a year or a number among the notes stays.
  const edges = new Set([...filled.slice(0, 2), ...filled.slice(-2)]);
  return written
    .filter((line, index) => {
      const text = line.trim();
      if (!text || !edges.has(index)) return true;
      return !(english && /\p{Script=Han}/u.test(text) && PRINTED.test(text)) && !/^\d{1,3}$/.test(text);
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    // Some readers set marks apart: "it 's", "( so )", quotes with a space inside.
    .replace(/(\p{L}) (['’](?:s|t|re|ve|ll|d|m))(?!\p{L})/gu, "$1$2")
    .replace(/\( (?=\S)/g, "(")
    .replace(/(\S) \)/g, "$1)")
    .replace(/(^|\s)" ([^"\n]+?) "(?=[\s.,;:!?)]|$)/gm, '$1"$2"')
    .trim();
}

export type Fix = { from: string; to: string };

/** How many letters have to change to make one word the other. */
function apart(one: string, other: string): number {
  let row = Array.from({ length: other.length + 1 }, (_, index) => index);
  for (let y = 1; y <= one.length; y += 1) {
    const next = [y];
    for (let x = 1; x <= other.length; x += 1) next.push(Math.min(row[x] + 1, next[x - 1] + 1, row[x - 1] + (one[y - 1] === other[x - 1] ? 0 : 1)));
    row = next;
  }
  return row[other.length];
}

const WORD = /\p{L}+/gu;

/** Capitalized words a letter or two away from a name in the book. Only ever offered: a word can be right and still be close. */
export function nameFixes(text: string, names: string[]): Fix[] {
  const known = new Map(names.flatMap((name) => name.match(WORD) ?? []).filter((word) => word.length >= 5).map((word) => [word.toLowerCase(), word]));
  const fixes: Fix[] = [];
  for (const from of new Set(text.match(WORD) ?? [])) {
    const plain = from.toLowerCase();
    if (from[0] === plain[0] || from.length < 4 || known.has(plain)) continue;
    const near = [...known].map(([word, to]) => ({ to, by: apart(plain, word), most: word.length >= 8 ? 2 : 1 })).filter(({ by, most }) => by <= most).sort((a, b) => a.by - b.by);
    if (near.length && near[1]?.by !== near[0].by) fixes.push({ from, to: near[0].to });
  }
  return fixes;
}

export const applyFix = (text: string, { from, to }: Fix): string => text.replace(new RegExp(`(?<!\\p{L})${from}(?!\\p{L})`, "gu"), () => to);
