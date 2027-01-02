import { t } from "../i18n";
/** How many filter words of one chapter are listed with their sentences. All of them are counted. */
export const MAX_FILTER_EXAMPLES = 300;

/**
 * Filter words: "she saw the door open" puts the character between the reader
 * and the door; "the door opened" does not. Only the narration is searched,
 * since people are free to say "I saw" aloud, and a word only counts where it
 * looks like a verb with someone doing it ("a thought" and "a felt hat" don't).
 */
export type FilterKind = "sight" | "sound" | "touch" | "thought" | "seeming" | "emotion";

export const FILTER_KINDS: Record<FilterKind, { label: string; tip: string; before: string; after: string }> = {
  sight: { label: t("Seeing"), tip: t("Show what is there."), before: t("She saw the lamp go out across the river."), after: t("Across the river, the lamp went out.") },
  sound: { label: t("Hearing"), tip: t("Let the sound happen."), before: t("He heard a board creak overhead."), after: t("A board creaked overhead.") },
  touch: { label: t("Feeling, Smelling, Tasting"), tip: t("Give the sensation itself."), before: t("She felt the cold come through her coat."), after: t("The cold came through her coat.") },
  thought: { label: t("Thinking and Knowing"), tip: t("The thought can stand on its own."), before: t("He wondered if she would come back."), after: t("Would she come back?") },
  seeming: { label: t("Seeming"), tip: t("Commit to it, unless the doubt is the point."), before: t("The house seemed to lean toward the water."), after: t("The house leaned toward the water.") },
  emotion: { label: t("Telling Emotions"), tip: t("Show the physical reaction, gesture, or action instead of naming the feeling."), before: t("She was furious at what he had done."), after: t("Her knuckles went white around the mug.") },
};

type FilterVerb = {
  /** The form it is listed under, and whose rate in published fiction it is compared with. */
  name: string;
  kind: FilterKind;
  /** Forms that are as often a noun or an adjective: they need a clear subject in front. */
  strict?: boolean;
};

/** Every form that can filter: past, and present with he or she. */
const FORMS = new Map<string, FilterVerb>();
/** Plain forms (see, feel): they filter after I, we, you and they, and after could or can. */
const PLAIN = new Map<string, FilterVerb>();

function verb(kind: FilterKind, name: string, plain: string, third: string, strict: string[] = []): void {
  for (const form of [name, third]) FORMS.set(form, { name, kind, strict: strict.includes(form) });
  PLAIN.set(plain, { name, kind });
}

verb("sight", "saw", "see", "sees", ["saw"]);
verb("sight", "watched", "watch", "watches", ["watches"]);
verb("sight", "noticed", "notice", "notices", ["notices"]);
verb("sight", "spotted", "spot", "spots", ["spotted", "spots"]);
verb("sight", "observed", "observe", "observes", ["observed"]);
verb("sight", "glimpsed", "glimpse", "glimpses", ["glimpses"]);
verb("sound", "heard", "hear", "hears", ["heard"]);
verb("touch", "felt", "feel", "feels", ["felt"]);
verb("touch", "smelled", "smell", "smells", ["smells"]);
verb("touch", "tasted", "taste", "tastes", ["tastes"]);
verb("touch", "sensed", "sense", "senses", ["senses"]);
verb("thought", "thought", "think", "thinks", ["thought"]);
verb("thought", "knew", "know", "knows");
verb("thought", "realized", "realize", "realizes");
verb("thought", "realised", "realise", "realises");
verb("thought", "wondered", "wonder", "wonders", ["wonders"]);
verb("thought", "decided", "decide", "decides", ["decided"]);
verb("thought", "remembered", "remember", "remembers");
verb("thought", "believed", "believe", "believes", ["believed"]);
verb("thought", "recognized", "recognize", "recognizes", ["recognized"]);
verb("thought", "understood", "understand", "understands", ["understood"]);
verb("seeming", "seemed", "seem", "seems");
for (const [form, name] of [["appeared", "appeared to"], ["appears", "appeared to"]]) FORMS.set(form, { name, kind: "seeming" });

/** The British spelling counts under the American one. */
const SAME: Record<string, string> = { realised: "realized" };

/** Whether a word is one of these verbs, so that no other list reports it a second time. */
export function isFilter(word: string): boolean {
  return FORMS.has(word);
}

/** Whether a word, in any form, could be one of these verbs. */
export const mayFilter = (word: string): boolean => FORMS.has(word) || PLAIN.has(word);

const SUBJECTS = new Set(["i", "he", "she", "they", "we", "you", "who", "everyone", "someone", "nobody", "everybody", "somebody"]);
const PLAIN_SUBJECTS = new Set(["i", "we", "you", "they"]);
const CAN = new Set(["could", "can"]);
/** Words allowed between the subject and the verb. */
const BETWEEN = new Set(["had", "has", "have", "just", "also", "still", "then", "never", "always", "only", "almost", "even", "not", "now", "both", "all", "once", "again", "could", "can", "soon", "often"]);
/** "She turned and saw": the subject came earlier. */
const JOINED = new Set(["and", "then", "but", "or"]);
/** What stands before a noun or adjective, or turns the verb into something else ("was felt", "to see"). */
const NOT_BEFORE = new Set(
  `a an the my your his her its our their this these those no any some every each another of in with by at for to from on into
without than as is are was were be been being am first second last next more most such what which whose`.split(/\s+/),
);

/** Words that open a sentence with a capital without being a name. */
const NOT_NAMES = new Set(["it", "that", "there", "here", "when", "while", "where", "how", "why", "if", "because", "so", "yet"]);

export type FilterHit = {
  verb: string;
  kind: FilterKind;
  /** From the subject to the verb, as written: "Mara suddenly saw". What the manuscript lights up. */
  phrase: string;
  /** The words around it, with the filter itself at [from, to). */
  text: string;
  from: number;
  to: number;
};

/** Where people are speaking. A quotation left open runs to the end of its paragraph, as it does when a speech goes on into the next one. */
export function speechSpans(paragraph: string): [number, number][] {
  return [...paragraph.matchAll(/“[^”]*(?:”|$)|"[^"]*(?:"|$)/g)].map((match) => [match.index, match.index + match[0].length]);
}

type Token = { raw: string; word: string; at: number };

/** The filter words of one paragraph's narration, but for any in `taken`, which another check reports (see emotions.ts). */
export function findFilters(paragraph: string, tokens: Token[], spans = speechSpans(paragraph), taken: [number, number][] = []): FilterHit[] {
  const hits: FilterHit[] = [];
  const spoken = (at: number) => spans.some(([from, to]) => at >= from && at < to);
  tokens.forEach((token, index) => {
    if (spoken(token.at) || taken.some(([from, to]) => token.at >= from && token.at < to)) return;
    // A word in another sentence, or on the far side of a quotation, says nothing about this one.
    const near = (from: number): Token | undefined => {
      const other = tokens[from];
      return other && !spoken(other.at) && !/[.!?…;:"“”]/.test(paragraph.slice(other.at + other.raw.length, tokens[from + 1].at)) ? other : undefined;
    };
    let start = index - 1;
    while (start >= 0 && near(start) && (BETWEEN.has(tokens[start].word) || /[a-z]ly$/.test(tokens[start].word))) start -= 1;
    const subject = start >= 0 ? near(start) : undefined;
    const before = index > 0 ? near(index - 1) : undefined;
    const able = before && CAN.has(before.word);

    let found = FORMS.get(token.word);
    if (found) {
      if (before && NOT_BEFORE.has(before.word)) return;
      if (token.word.startsWith("appear") && tokens[index + 1]?.word !== "to") return;
      // “Cold night,” he observed: a speech tag, not a filter.
      if (found.name === "observed" && /[”"]\s+(?:\S+\s+){0,4}$/.test(paragraph.slice(Math.max(0, token.at - 80), token.at))) return;
      const named = subject && /^\p{Lu}/u.test(subject.raw) && !NOT_BEFORE.has(subject.word) && !NOT_NAMES.has(subject.word);
      // After and or but, another verb must come before it: "the saw and felt" is not one.
      if (found.strict && !(subject && (SUBJECTS.has(subject.word) || named || (JOINED.has(subject.word) && start > 0)))) return;
    } else {
      found = PLAIN.get(token.word);
      if (!found || !(able || (subject && PLAIN_SUBJECTS.has(subject.word)))) return;
    }
    const first = subject && (SUBJECTS.has(subject.word) || /^\p{Lu}/u.test(subject.raw)) ? start : before ? index - 1 : index;
    const end = token.at + token.raw.length;
    const [from, to] = [able ? before.at : token.at, end];
    hits.push({
      verb: SAME[found.name] ?? found.name,
      kind: found.kind,
      phrase: paragraph.slice(tokens[first].at, end),
      ...inItsSentence(paragraph, from, to),
    });
  });
  return hits;
}

/** The sentence around [from, to) of a paragraph, and where in it those words are. */
export function inItsSentence(paragraph: string, from: number, to: number): Pick<FilterHit, "text" | "from" | "to"> {
  const left = sentenceStart(paragraph, from);
  const right = sentenceEnd(paragraph, to);
  const moved = left.at - (left.cut ? 1 : 0);
  return { text: `${left.cut ? "…" : ""}${paragraph.slice(left.at, right.at)}${right.cut ? "…" : ""}`, from: from - moved, to: to - moved };
}

const REACH = 110;

function sentenceStart(text: string, at: number): { at: number; cut: boolean } {
  let start = 0;
  for (const match of text.slice(0, at).matchAll(/[.!?…]+["”’')]*\s+/g)) start = match.index + match[0].length;
  if (at - start <= REACH) return { at: start, cut: false };
  const space = text.indexOf(" ", at - REACH);
  return { at: space + 1, cut: true };
}

function sentenceEnd(text: string, at: number): { at: number; cut: boolean } {
  const match = /[.!?…]+["”’')]*(?=\s|$)/.exec(text.slice(at));
  const end = match ? at + match.index + match[0].length : text.length;
  if (end - at <= REACH) return { at: end, cut: false };
  return { at: text.lastIndexOf(" ", at + REACH), cut: true };
}
