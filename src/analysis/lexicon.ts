// Word lists for the prose statistics.
//
// Every "typical" rate here is measured, not estimated: word and phrase rates
// come from Google Books Ngram's English Fiction corpus (books published
// 2000–2019, CC BY 3.0), built by scripts/baselines/. See data/*.json for the
// source details stored alongside the numbers.

import crutchNorms from "./data/crutch-norms.json";
import fictionWords from "./data/fiction-words.json";

/** Function words left out of "most used words" unless the writer asks for them. */
export const STOP_WORDS = new Set(
  `a about above after again against all almost alone along already also although always am among an and another any anybody
anyone anything anyway are around as at away back be became because become been before behind being below beside besides
between beyond both but by can cannot could did do does doing done down during each either else enough even ever every
everyone everything for from further had has have having he her here hers herself him himself his how however i if in
into is it its itself just last least less let like many may me might mine more most much must my myself near neither
never next no nobody none nor not nothing now of off often on once one only onto or other others otherwise our ours
ourselves out over own per perhaps quite rather really same several shall she should since so some somebody someone
something sometimes still such than that the their theirs them themselves then there these they this those though
through thus till to together too toward towards under until up upon us very was we well were what whatever when
whenever where wherever whether which while who whoever whom whose why will with within without would yet you your
yours yourself yourselves i'm i'd i'll i've you're you'd you'll you've he's he'd he'll she's she'd she'll it's it'd
we're we'd we'll we've they're they'd they'll they've that's there's here's what's who's let's can't couldn't didn't
doesn't don't hadn't hasn't haven't isn't mustn't shan't shouldn't wasn't weren't won't wouldn't ain't aren't o oh ok
okay yes yeah s t d ll ve re m said says say got get gets go goes went gone come came comes make made makes`
    .split(/\s+/)
    .filter(Boolean),
);

/** Rate per million words in published fiction, for the 30,000 most frequent words. */
const FICTION_RATES = new Map<string, number>();
fictionWords.words.split(" ").forEach((word, index) => FICTION_RATES.set(word, fictionWords.rates[index]));

/** The rate of the least frequent listed word: anything unlisted is rarer than this. */
export const FICTION_FLOOR = fictionWords.rates[fictionWords.rates.length - 1];

/** Where these rates come from, for the "About these numbers" notes. */
export const FICTION_SOURCE = {
  name: fictionWords.source,
  years: fictionWords.years as [number, number],
  wordTokens: fictionWords.wordTokens,
  url: fictionWords.url,
  license: fictionWords.license,
  listed: FICTION_RATES.size,
};

/**
 * A word's rate per million words in published fiction. Words outside the
 * list get the list's floor and `listed: false`, meaning "at most this often".
 */
export function fictionRate(word: string): { perMillion: number; listed: boolean } {
  const rate = FICTION_RATES.get(word);
  return rate === undefined ? { perMillion: FICTION_FLOOR, listed: false } : { perMillion: rate, listed: true };
}

export type CrutchCategory = "softener" | "intensifier" | "filter" | "gesture" | "sudden" | "hedge" | "starter";

export const CRUTCH_LABELS: Record<CrutchCategory, { label: string; tip: string }> = {
  softener: {
    label: "Softeners",
    tip: "Words like just, really and quite soften a sentence. One now and then is voice; many in a row read as hesitation.",
  },
  intensifier: {
    label: "Intensifiers",
    tip: "Very, so, totally and friends often prop up a weaker word. A stronger verb or noun usually does the job alone.",
  },
  filter: {
    label: "Filter words",
    tip: "Saw, heard, felt, noticed put a narrator between the reader and the moment. Try showing the thing itself.",
  },
  gesture: {
    label: "Stock gestures",
    tip: "Nods, shrugs, sighs and smiles are handy beats, but they repeat fast. Vary them or let the dialogue stand.",
  },
  sudden: {
    label: "Sudden words",
    tip: "Suddenly and immediately announce speed instead of creating it. Short sentences often do it better.",
  },
  hedge: {
    label: "Hedges",
    tip: "Seemed, somehow, almost, a little: hedges blur a claim. Keep the ones that are true to the character.",
  },
  starter: {
    label: "Stalling verbs",
    tip: "Began to and started to delay the action. Often the plain verb is enough: she ran, not she started to run.",
  },
};

/** word (or short phrase) -> category. */
const CRUTCH_CATEGORIES: Record<string, CrutchCategory> = {
  just: "softener",
  really: "softener",
  quite: "softener",
  rather: "softener",
  actually: "softener",
  simply: "softener",
  basically: "softener",
  "kind of": "softener",
  "sort of": "softener",
  "a bit": "softener",
  "a little": "softener",
  very: "intensifier",
  so: "intensifier",
  extremely: "intensifier",
  totally: "intensifier",
  completely: "intensifier",
  absolutely: "intensifier",
  utterly: "intensifier",
  incredibly: "intensifier",
  literally: "intensifier",
  saw: "filter",
  heard: "filter",
  felt: "filter",
  noticed: "filter",
  realized: "filter",
  realised: "filter",
  watched: "filter",
  wondered: "filter",
  knew: "filter",
  decided: "filter",
  "could see": "filter",
  "could hear": "filter",
  "could feel": "filter",
  nodded: "gesture",
  shrugged: "gesture",
  sighed: "gesture",
  smiled: "gesture",
  grinned: "gesture",
  frowned: "gesture",
  glanced: "gesture",
  stared: "gesture",
  gazed: "gesture",
  blinked: "gesture",
  swallowed: "gesture",
  winced: "gesture",
  smirked: "gesture",
  "rolled her eyes": "gesture",
  "rolled his eyes": "gesture",
  suddenly: "sudden",
  immediately: "sudden",
  abruptly: "sudden",
  instantly: "sudden",
  "all of a sudden": "sudden",
  seemed: "hedge",
  somehow: "hedge",
  almost: "hedge",
  nearly: "hedge",
  slightly: "hedge",
  somewhat: "hedge",
  maybe: "hedge",
  perhaps: "hedge",
  probably: "hedge",
  "began to": "starter",
  "started to": "starter",
  "managed to": "starter",
  "tried to": "starter",
};

const CRUTCH_RATES: Record<string, number> = crutchNorms.rates;

/**
 * word (or short phrase) -> category and its measured rate per 1,000 words in
 * published fiction (Google Books Ngram, English Fiction, 2000–2019).
 */
export const CRUTCH_WORDS: Record<string, { category: CrutchCategory; norm: number }> = Object.fromEntries(
  Object.entries(CRUTCH_CATEGORIES).map(([word, category]) => [word, { category, norm: CRUTCH_RATES[word] ?? 0 }]),
);

/** -ly words that are not manner adverbs. */
export const LY_EXCEPTIONS = new Set(
  `only early family reply holy ugly likely lonely friendly silly belly july italy fly apply supply rally ally bully jelly lily
rely imply comply multiply assembly anomaly monopoly butterfly firefly emily molly billy sally kelly holly polly lily ally
daily weekly monthly yearly hourly nightly costly lovely lively elderly deadly curly burly surly oily woolly chilly hilly
smelly jolly folly gully sully dolly bubbly wobbly prickly cuddly ghostly heavenly orderly scholarly cowardly kindly
homely timely unlikely unruly wily melancholy anomaly rely belly reply italy`
    .split(/\s+/)
    .filter(Boolean),
);

export const SPEECH_VERBS = new Set(
  `said says say asked asks replied answered whispered shouted yelled muttered murmured cried called added continued explained
insisted demanded snapped hissed growled laughed sighed breathed admitted agreed told screamed exclaimed stammered gasped
chuckled snarled retorted mumbled blurted protested pleaded offered suggested warned announced declared interrupted
responded remarked observed noted grumbled barked sobbed whimpered teased joked conceded corrected repeated began finished`
    .split(/\s+/)
    .filter(Boolean),
);

export const PLAIN_TAGS = new Set(["said", "says", "say", "asked", "asks"]);

export const BE_FORMS = new Set(["am", "is", "are", "was", "were", "be", "been", "being", "is", "it's", "that's"]);

export const IRREGULAR_PARTICIPLES = new Set(
  `taken given written seen known shown done made found told held left kept brought bought caught taught thought sent built
heard lost meant met paid put read sold set shot shut spent struck understood won beaten broken chosen driven eaten fallen
forgotten forgiven frozen gotten hidden ridden risen shaken spoken stolen sworn thrown torn woken worn born borne drawn
grown flown blown sung begun drunk hung led fed bred bound ground wound spun hit cut hurt let split spread bitten
swept wept slept dealt felt burnt dreamt laid sought fought`
    .split(/\s+/)
    .filter(Boolean),
);

/** -ed words that are usually adjectives or nouns, not passive participles. */
export const ED_NOT_PASSIVE = new Set(
  `need feed bed red seed speed indeed hundred bleed breed weed shed sled fled led wed greed proceed exceed succeed naked
wicked sacred beloved rugged ragged crooked aged learned blessed tired scared excited bored worried pleased surprised
interested married supposed used ashamed afraid annoyed amazed confused determined embarrassed exhausted frightened
relieved satisfied shocked stunned terrified concerned prepared dressed engaged involved related talented`
    .split(/\s+/)
    .filter(Boolean),
);
