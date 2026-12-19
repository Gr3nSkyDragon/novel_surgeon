// Word lists for the prose statistics. Rates are rough per-1,000-word norms for
// contemporary fiction, meant as a yardstick rather than a rule.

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

/**
 * Roughly the most common English words after the function words above, in
 * frequency order. A word's position gives its expected rate (Zipf), so a word
 * missing from this list that keeps turning up stands out as unusual.
 */
const COMMON_ORDER = `time people year way day man thing woman life child world school state family student group country problem
hand part place case week company system program question work government number night point home water room mother area
money story fact month lot right study book eye job word business issue side kind head house service friend father power
hour game line end member law car city community name president team minute idea kid body information back parent face
level office door health person art war history party result change morning reason research girl guy moment air teacher
force education foot boy age policy process music market sense nation plan college interest death experience effect use
class control care field development role effort rate heart drug show leader light voice wife police mind price report
decision son view relationship town road arm difference value building action model season society tax director position
player record paper space ground form event official matter center couple site project activity star table need court
oil situation cost industry figure street image phone data picture practice piece land product doctor wall patient worker
news test movie north love support technology step baby computer type attention film tree source organization hair window
evidence population truth fire floor rest bed fear sound sister brother daughter husband stone river sea sky sun wind rain
snow dark darkness shadow hands eyes feet arms fingers lips mouth skin blood bone breath silence smile tears dream memory
letter church king queen lord god soul spirit horse dog cat bird bread wine glass cup chair kitchen garden field forest
hill mountain island village castle ship boat bridge gate path stairs corner edge top bottom inside outside front middle
look looked see saw seen know knew think thought take took want wanted give gave find found tell told ask asked seem
seemed feel felt try tried leave left call called keep kept begin began help talk turn turned start started show heard
hear play run ran move moved live lived believe hold held bring brought happen happened write wrote sit sat stand stood
lose lost pay paid meet met include continue set learn lead understand watch watched follow followed stop stopped create
speak spoke read allow add spend grow open opened walk walked win offer remember remembered consider appear appeared buy
wait waited serve die died send sent expect build stay fall fell cut reach kill remain suggest raise pass sell require
report decide pull pulled return explain hope develop carry break receive agree support hit produce eat cover catch draw
choose wish drop push pushed close closed reach smiled nodded laughed whispered shook stared waited sighed reached
good new first long great little own old big high different small large next early young important few public bad able
late hard best better sure free true whole real full special easy clear recent certain personal open red difficult
available likely short single medical current wrong private past foreign fine common poor natural significant similar
hot dead central happy serious ready simple left physical general environmental financial blue democratic dark various
entire close legal religious cold final main green nice huge popular traditional cultural white black brown grey gray
quiet soft warm bright deep heavy thin thick empty strange wild slow quick sharp sweet sick tired afraid alive alone
again away later today tonight yesterday tomorrow soon maybe probably finally suddenly slowly quickly almost already
two three four five six seven eight nine ten hundred thousand second third`
  .split(/\s+/)
  .filter(Boolean);

export const COMMON_RANK = new Map<string, number>();
COMMON_ORDER.forEach((word, index) => {
  if (!COMMON_RANK.has(word)) COMMON_RANK.set(word, index + 150);
});

/** Expected share of all words for a given word, from its Zipf rank. */
export function expectedShare(word: string): number {
  const rank = COMMON_RANK.get(word);
  // Words outside the list are treated as rank ~4000: rare enough that heavy use is notable.
  return 0.08 / (rank ?? 4000);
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

/** word (or short phrase) -> category and typical rate per 1,000 words of fiction. */
export const CRUTCH_WORDS: Record<string, { category: CrutchCategory; norm: number }> = {
  just: { category: "softener", norm: 1.6 },
  really: { category: "softener", norm: 0.6 },
  quite: { category: "softener", norm: 0.3 },
  rather: { category: "softener", norm: 0.3 },
  actually: { category: "softener", norm: 0.3 },
  simply: { category: "softener", norm: 0.15 },
  basically: { category: "softener", norm: 0.03 },
  "kind of": { category: "softener", norm: 0.15 },
  "sort of": { category: "softener", norm: 0.12 },
  "a bit": { category: "softener", norm: 0.2 },
  "a little": { category: "softener", norm: 0.35 },
  very: { category: "intensifier", norm: 0.9 },
  so: { category: "intensifier", norm: 2.0 },
  extremely: { category: "intensifier", norm: 0.04 },
  totally: { category: "intensifier", norm: 0.05 },
  completely: { category: "intensifier", norm: 0.12 },
  absolutely: { category: "intensifier", norm: 0.08 },
  utterly: { category: "intensifier", norm: 0.04 },
  incredibly: { category: "intensifier", norm: 0.04 },
  literally: { category: "intensifier", norm: 0.03 },
  saw: { category: "filter", norm: 0.6 },
  heard: { category: "filter", norm: 0.4 },
  felt: { category: "filter", norm: 0.8 },
  noticed: { category: "filter", norm: 0.1 },
  realized: { category: "filter", norm: 0.15 },
  realised: { category: "filter", norm: 0.05 },
  watched: { category: "filter", norm: 0.25 },
  wondered: { category: "filter", norm: 0.15 },
  knew: { category: "filter", norm: 0.6 },
  decided: { category: "filter", norm: 0.15 },
  "could see": { category: "filter", norm: 0.12 },
  "could hear": { category: "filter", norm: 0.06 },
  "could feel": { category: "filter", norm: 0.06 },
  nodded: { category: "gesture", norm: 0.15 },
  shrugged: { category: "gesture", norm: 0.07 },
  sighed: { category: "gesture", norm: 0.07 },
  smiled: { category: "gesture", norm: 0.25 },
  grinned: { category: "gesture", norm: 0.07 },
  frowned: { category: "gesture", norm: 0.06 },
  glanced: { category: "gesture", norm: 0.12 },
  stared: { category: "gesture", norm: 0.15 },
  gazed: { category: "gesture", norm: 0.05 },
  blinked: { category: "gesture", norm: 0.05 },
  swallowed: { category: "gesture", norm: 0.06 },
  winced: { category: "gesture", norm: 0.03 },
  smirked: { category: "gesture", norm: 0.02 },
  "rolled her eyes": { category: "gesture", norm: 0.01 },
  "rolled his eyes": { category: "gesture", norm: 0.01 },
  suddenly: { category: "sudden", norm: 0.15 },
  immediately: { category: "sudden", norm: 0.08 },
  abruptly: { category: "sudden", norm: 0.03 },
  instantly: { category: "sudden", norm: 0.04 },
  "all of a sudden": { category: "sudden", norm: 0.01 },
  seemed: { category: "hedge", norm: 0.5 },
  somehow: { category: "hedge", norm: 0.1 },
  almost: { category: "hedge", norm: 0.3 },
  nearly: { category: "hedge", norm: 0.15 },
  slightly: { category: "hedge", norm: 0.1 },
  somewhat: { category: "hedge", norm: 0.04 },
  maybe: { category: "hedge", norm: 0.3 },
  perhaps: { category: "hedge", norm: 0.2 },
  probably: { category: "hedge", norm: 0.2 },
  "began to": { category: "starter", norm: 0.15 },
  "started to": { category: "starter", norm: 0.08 },
  "managed to": { category: "starter", norm: 0.05 },
  "tried to": { category: "starter", norm: 0.2 },
};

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
