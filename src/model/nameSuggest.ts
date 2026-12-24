import { bible } from "./bible";
import { entryNames } from "./bibleMentions";
import type { Project } from "./types";

/** Finishing a Story Bible name while it is typed, so an invented one is always spelled the same. */

const TITLES = /^(?:The|Of|Mr|Mrs|Ms|Dr|Miss|Sir|Lady|Lord|Captain|King|Queen|Prince|Princess|Father|Mother|Aunt|Uncle|Brother|Sister|Old|Young)\.?$/;

/** Every name the prose may use, short ones first: entries, their other names, and what characters are called for short. */
export function suggestableNames(project: Project): string[] {
  const names = new Set<string>();
  for (const entry of bible(project).entries) {
    for (const name of entryNames(entry)) {
      names.add(name.replace(/\s+/g, " "));
      const [first, ...rest] = name.split(/\s+/);
      if (entry.kind === "character" && rest.length && !TITLES.test(first) && first.length > 2) names.add(first);
    }
  }
  return [...names].filter((name) => name.length > 2).sort((a, b) => a.length - b.length || a.localeCompare(b));
}

/** Accents and apostrophes don't count: "Zoe" finds "Zoë". One letter in is one letter out, so lengths stay true. */
const fold = (text: string) => [...text].map((letter) => letter.normalize("NFD")[0]).join("").replace(/[’‘]/g, "'").toLowerCase();

export type Suggestion = { /** How many typed letters the name takes the place of. */ typed: number; options: string[] };

const MOST = 5;

/** What the last words typed may be the beginning of. `text` is the paragraph up to the cursor. */
export function suggestNames(names: string[], text: string, recent: string[] = []): Suggestion | null {
  const starts = [...text.matchAll(/(?<![\p{L}\p{N}'’-])[\p{L}\p{N}]/gu)].map((match) => match.index).slice(-4);
  // The longest beginning first: "Mara H" is Mara Holt, not whoever begins with H.
  for (const start of starts) {
    const typed = text.slice(start);
    if (typed.length < 2 || /\s{2}|\s$/.test(typed)) continue;
    const key = fold(typed);
    const fits = names.filter((name) => fold(name).startsWith(key));
    if (!fits.length) continue;
    // A name that is whole already is left alone, whatever longer one begins with it.
    if (fits.some((name) => name.length === typed.length)) {
      const same = fits.find((name) => name.length === typed.length)!;
      return same === typed || same.toLowerCase() === typed.toLowerCase() || fold(same) !== key ? null : { typed: typed.length, options: [same] };
    }
    // In small letters it is most likely a word of its own, until there is enough of it.
    const options = fits.filter((name) => typed[0] === name[0] || typed.length >= 4 || typed[0] !== typed[0].toLowerCase());
    if (!options.length) continue;
    const rank = (name: string) => (recent.includes(name) ? recent.indexOf(name) : recent.length);
    return { typed: typed.length, options: [...options].sort((a, b) => rank(a) - rank(b)).slice(0, MOST) };
  }
  return null;
}
