import { Dialect, LocalLinter, SuggestionKind, type BinaryModule, type LintKind } from "harper.js";
import type { GrammarMatch } from "./grammar";

/**
 * Harper, set up for fiction. It was made for emails and notes, so the rules
 * that mostly found fault with published novels are off, and what a character
 * says aloud is held to fewer of them than what the narrator writes.
 */

/** Rules that got published novels wrong, or that something else here does better: spelling is the spelling check's, and long sentences are Blue Pencil's. */
const OFF = [
  "SpellCheck", "ABitOfPlural", "AWhile", "AvoidCurses", "CompoundNouns", "Confident", "DiscourseMarkers", "DisjointPrefixes", "DoinToDoing", "FillerWords", "FindOut", "Gonna", "Gotta", "HopHope", "HowTo", "LetsConfusion",
  "MassNouns", "MergeWords", "MissingPreposition", "MissingTo", "ModalBeAdjective", "MultipleSequentialPronouns", "NominalWants", "Overall", "PossessiveYour", "PronounContraction", "QuantifierNumeralConflict", "QuiteQuiet", "RedundantThat", "SingleBe",
  "SplitWords", "TheirToTheyre", "ThereIsAgreement", "TheyToThem", "UpdatePlaceNames", "VerbToAdjective", "Wanna", "WayTooAdjective", "WrongNegative",
];
/** Kinds of note that are about taste or typesetting. */
const NOT_GRAMMAR = new Set<string>(["Capitalization", "Enhancement", "Formatting", "Nonstandard", "Readability", "Redundancy", "Regionalism", "Style"] satisfies LintKind[]);
/** In speech, "they was" and "I had took" are how someone talks. "It lost it's rope" is a slip anywhere. */
const HOW_THEY_TALK = new Set(["HavePronoun", "RegularIrregulars", "SimplePastToPastParticiple"]);
const SLIPS = new Set(["ItsPossessive"]);

/** Where someone is speaking: from each opening mark to its closing one, or to the paragraph's end when the speech goes on in the next. */
export function speechIn(text: string): [number, number][] {
  return [...text.matchAll(/“[^”]*(?:”|$)|"[^"]*(?:"|$)|(?<![\p{L}\p{N}])‘(?:[^’]|’(?=\p{L}))*(?:’|$)/gu)].map((match) => [match.index, match.index + match[0].length]);
}

/** Harper misses "it’s" for "its" and "she don’t" unless the apostrophe is a straight one. */
const CURLY = /(?<=\p{L})’(?=\p{L})/gu;

/** Harper marks words with `backticks`. */
const readable = (text: string) => text.replace(/`([^`]*)`/g, "“$1”").trim();

export type HarperReader = (texts: string[]) => Promise<GrammarMatch[][]>;

export async function openHarper(binary: BinaryModule, british: boolean): Promise<HarperReader> {
  const linter = new LocalLinter({ binary, dialect: british ? Dialect.British : Dialect.American });
  await linter.setup();
  const about = await linter.getLintDescriptions();
  const config = await linter.getLintConfig();
  for (const rule of OFF) config[rule] = false;
  // "OMG" and "prob" are left as they were typed.
  for (const [rule, what] of Object.entries(about)) if (/^Expands /.test(what)) config[rule] = false;
  await linter.setLintConfig(config);

  return async (texts) => {
    const out: GrammarMatch[][] = [];
    for (const text of texts) {
      const speech = speechIn(text);
      const found: GrammarMatch[] = [];
      for (const [rule, lints] of Object.entries(await linter.organizedLints(text.replace(CURLY, "'"), { language: "plaintext" }))) {
        for (const lint of lints) {
          const { start, end } = lint.span();
          const kind = lint.lint_kind();
          const word = text.slice(start, end);
          if (NOT_GRAMMAR.has(kind) || end <= start) continue;
          // "An’ then": a word cut short, not the article.
          if (rule === "AnA" && /^['’]/.test(text.slice(end))) continue;
          if (((kind === "Agreement" && !SLIPS.has(rule)) || HOW_THEY_TALK.has(rule)) && speech.some(([from, to]) => start >= from && end <= to)) continue;
          const fixes = lint.suggestions().map((fix) => (fix.kind() === SuggestionKind.Remove ? "" : fix.kind() === SuggestionKind.InsertAfter ? word + fix.get_replacement_text() : fix.get_replacement_text()));
          found.push({
            at: start,
            length: end - start,
            kind,
            message: readable(lint.message()),
            rule: { id: rule, label: readable(about[rule] ?? rule) },
            // In the book's own apostrophes.
            fixes: [...new Set(text.includes("'") ? fixes : fixes.map((fix) => fix.replaceAll("'", "’")))].slice(0, 4),
          });
        }
      }
      found.sort((a, b) => a.at - b.at || b.length - a.length);
      let end = 0;
      out.push(found.filter((match) => match.at >= end && ((end = match.at + match.length), true)));
    }
    return out;
  };
}
