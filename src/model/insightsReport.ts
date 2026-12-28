import { GENRES, genreSummary, novelSpread, quartiles, spreadSentence } from "../analysis/baselines";
import { MIN_BOOK_WORDS, MIN_CHAPTERS, STARTED_WORDS, lengthNorm, lengthRows } from "../analysis/chapterLength";
import { FILTER_KINDS } from "../analysis/filters";
import type { BookStats, Example, WordRow } from "../analysis/stats";
import { ABOUT_NUMBERS, FICTION_NAME, NO_TAG_COLOR, SUMMARY_LABELS, buildCallouts, storyCallouts, easeLabel, fmt, tagGroups, type SummaryKey } from "../analysis/summary";
import { ECHO_WINDOW, GROUP_COLORS, GROUP_LABELS, NAME_ECHO_WINDOW, explainNote, type Finding, type FindingGroup } from "../analysis/types";
import { WEEKDAYS, duration, hourName, hourShort, monthName, parseDay, peak, summarize, type WritingHistory } from "./history";
import { emphasis, type Cell, type Report, type ReportBlock, type ReportColumn } from "./report";
import { dialogueReport } from "./dialogue";
import { balanceScenes, castReport, povReport } from "./balance";
import { entryById } from "./bible";
import { sceneStarts } from "./corkboard";
import { actShares, pacingStructure, turningPoints } from "./pacing";
import type { Project } from "./types";

export type InsightsInput = {
  project: Project;
  /** The chapters' words, for the story's loose ends. */
  texts?: Record<string, string>;
  stats: BookStats;
  /** Line notes, without the ones the writer dismissed. */
  findings: Finding[];
  /** Set when the line notes could not all be read. */
  findingsNote?: string | null;
  history: WritingHistory | null;
  /** From verifyLog: -1 when the writing log is whole, otherwise the entry where it breaks. */
  chain?: number;
  now?: Date;
};

const whole = (value: number) => fmt(value, 0);
const times = (count: number, word = "time") => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;

/** Everything the Insights page shows about the whole book, tab by tab, as one document. */
export function insightsReport(input: InsightsInput): Report {
  const { project, stats, now = new Date() } = input;
  return {
    title: project.title,
    subtitle: `Insights report · ${now.toLocaleDateString(undefined, { dateStyle: "long" })}`,
    blocks: [
      ...overview(stats, project, input.texts ?? {}),
      ...wordChoice(stats),
      ...filterWords(stats),
      ...style(stats),
      ...rhythm(stats),
      ...structure(stats, project, input.texts ?? {}),
      ...balance(project, input.texts ?? {}),
      ...voices(project, input.texts ?? {}),
      ...lineNotes(input),
      ...history(input.history, input.chain, now),
      { type: "heading", level: 1, text: "About these numbers" },
      ...ABOUT_NUMBERS.flatMap(({ term, text }): ReportBlock[] => [
        { type: "heading", level: 3, text: term },
        { type: "text", text: text.map((part) => (typeof part === "string" ? part : { text: part.label, href: part.href })) },
      ]),
    ],
  };
}

function heading(level: 1 | 2 | 3, text: string, note?: string): ReportBlock[] {
  return [{ type: "heading", level, text }, ...(note ? [{ type: "text", text: note, muted: true } as const] : [])];
}

/** A table, or a line saying there is nothing to put in one. */
function table(columns: ReportColumn[], rows: Cell[][], empty = "Nothing stands out."): ReportBlock {
  return rows.length ? { type: "table", columns, rows } : { type: "text", text: empty, muted: true };
}

function chapterName(stats: BookStats, index: number): string {
  return `${index + 1}. ${stats.chapters[index]?.title || "Untitled chapter"}`;
}

/** Where a word turns up: how many chapters, and which has the most. */
function spread(stats: BookStats, row: WordRow): string {
  const chapters = row.byChapter.flatMap((count, index) => (count > 0 ? index : []));
  if (chapters.length === 0) return "";
  const most = peak(row.byChapter);
  if (chapters.length === 1) return chapterName(stats, most);
  const tied = chapters.filter((index) => row.byChapter[index] === row.byChapter[most]).length > 1;
  if (tied) return chapters.length <= 6 ? `Chapters ${chapters.map((index) => index + 1).join(", ")}` : `${chapters.length} chapters`;
  return `${chapters.length} chapters, most in ${chapterName(stats, most)} (${row.byChapter[most]})`;
}

const WORD: ReportColumn = { label: "Word", width: 1.4 };
const USES: ReportColumn = { label: "Uses", number: true, width: 0.7 };
const FOUND: ReportColumn = { label: "Where", width: 3 };
/** The last column only says something in a book with more than one chapter. */
function withPlaces(stats: BookStats, columns: ReportColumn[], rows: { cells: Cell[]; row: WordRow }[], empty?: string): ReportBlock {
  const many = stats.chapters.length > 1;
  return table(many ? [...columns, FOUND] : columns, rows.map(({ cells, row }) => (many ? [...cells, spread(stats, row)] : cells)), empty);
}

function examples(stats: BookStats, items: Example[]): ReportBlock {
  if (items.length === 0) return { type: "text", text: "Nothing to show.", muted: true };
  return {
    type: "list",
    items: items.map((item) => {
      const index = stats.chapters.findIndex((chapter) => chapter.id === item.chapterId);
      return [{ text: `“${item.text}”`, italic: true }, index >= 0 && stats.chapters.length > 1 ? ` (${chapterName(stats, index)})` : ""];
    }),
  };
}

function overview(stats: BookStats, project: Project, texts: Record<string, string>): ReportBlock[] {
  const totals = stats.totals;
  const chapters = stats.chapters.length;
  const callouts = [...storyCallouts(project, texts), ...buildCallouts(stats, new Set(project.dismissedCallouts ?? []))];
  return [
    ...heading(1, "Overview"),
    {
      type: "facts",
      items: [
        { label: "Words", value: whole(totals.words), note: `about ${whole(totals.readingMinutes)} min to read` },
        { label: "Unique words", value: whole(totals.uniqueWords), note: `variety score ${whole(totals.lexicalDiversity)} / 100` },
        { label: "Chapters", value: whole(chapters), note: `${whole(totals.words / Math.max(1, chapters))} words on average, median ${whole(quartiles(stats.chapters.map((item) => item.words))?.median ?? 0)}` },
        { label: "Average sentence", value: `${fmt(totals.avgSentence)} words`, note: times(totals.sentences, "sentence") },
        { label: "Paragraphs", value: whole(totals.paragraphs), note: `${whole(totals.avgParagraph)} words on average` },
        { label: "Reading ease", value: whole(totals.readingEase), note: `Flesch: ${easeLabel(totals.readingEase)} · grade ${fmt(totals.grade)}` },
        { label: "Dialogue", value: `${whole(totals.dialoguePct)}%`, note: "of words are inside quotes" },
        { label: "Average word", value: `${fmt(totals.avgWordLength)} letters`, note: `${fmt(totals.syllablesPerWord, 2)} syllables` },
        { label: "Questions", value: whole(totals.questions), note: times(totals.exclamations, "exclamation") },
      ],
    },
    ...heading(2, "Worth a look"),
    callouts.length
      ? { type: "list", items: callouts.map((item) => [...emphasis(item.text), ...(item.detail ? [` ${item.detail}`] : [])]) }
      : { type: "text", text: "Nothing stands out." },
  ];
}

function wordChoice(stats: BookStats): ReportBlock[] {
  const rate: ReportColumn = { label: "Per 1,000", number: true, width: 0.8 };
  return [
    ...heading(1, "Word choice"),
    ...heading(2, "Most used words", "Common words like the and said left out."),
    withPlaces(stats, [WORD, USES, rate], stats.topWords.map((row) => ({ row, cells: [{ text: row.word, bold: true }, whole(row.count), fmt(row.per1k)] }))),
    ...heading(2, "Most used words of all", "Every word counted, including the and and."),
    withPlaces(stats, [WORD, USES, rate], stats.topWordsAll.map((row) => ({ row, cells: [{ text: row.word, bold: true }, whole(row.count), fmt(row.per1k)] }))),
    ...heading(2, "Frequent unusual words", `At least 4× as often as in ${FICTION_NAME}.`),
    withPlaces(
      stats,
      [WORD, USES, { label: "Vs. fiction", number: true, width: 0.9 }],
      stats.distinctive.map((row) => ({ row, cells: [{ text: row.word, bold: true }, whole(row.count), `${row.listed ? "" : "≥ "}${whole(row.lift)}×`] })),
      "Nothing stands out yet.",
    ),
    ...heading(2, "Unique words", "Words that show up exactly once in the whole book."),
    stats.unique.words.length
      ? {
          type: "text",
          text: `${whole(stats.unique.words.length)} of the ${whole(stats.unique.vocabulary)} different words: ${stats.unique.words.map((item) => item.word).join(", ")}.`,
        }
      : { type: "text", text: "Every word turns up at least twice.", muted: true },
    ...heading(2, "Crutch words", `Compared with ${FICTION_NAME}.`),
    withPlaces(
      stats,
      [WORD, { label: "Kind", width: 1.3 }, USES, rate, { label: "Fiction", number: true, width: 0.8 }, { label: "Ratio", number: true, width: 0.7 }],
      stats.crutch.map((row) => ({
        row,
        cells: [{ text: row.word, bold: true }, stats.crutchByCategory.find((item) => item.category === row.category)?.label ?? "", whole(row.count), fmt(row.per1k, 2), fmt(row.norm, 2), { text: `${fmt(row.ratio)}×`, bold: row.ratio >= 1.5 }],
      })),
      "No crutch words turn up more than once.",
    ),
    ...heading(2, "Names and places", "Capitalized names and places."),
    withPlaces(stats, [WORD, USES], stats.names.map((row) => ({ row, cells: [{ text: row.word, bold: true }, whole(row.count)] })), "None found yet."),
  ];
}

function filterWords(stats: BookStats): ReportBlock[] {
  const { filters, emotions } = stats;
  const spread = novelSpread("filtersPer1k");
  const blocks: ReportBlock[] = [
    ...heading(1, "Filter words", "Saw, heard, felt, and knew put the character between the reader and the scene."),
    {
      type: "facts",
      items: [
        { label: "Filter words", value: whole(filters.count), note: `in ${whole(filters.narrationWords)} words of narration` },
        { label: "Per 1,000 words", value: fmt(filters.per1k), note: spread ? `novels: ${fmt(spread.p25)} to ${fmt(spread.p75)}` : "" },
        { label: "Used most", value: filters.words[0]?.word ?? "None", note: filters.words[0] ? times(filters.words[0].count) : "" },
      ],
    },
  ];
  if (spread) blocks.push({ type: "text", text: spreadSentence(spread, " per 1,000 words of narration"), muted: true });
  blocks.push(
    ...heading(2, "By word", "Each verb with all its forms."),
    withPlaces(
      stats,
      [WORD, { label: "Kind", width: 1.4 }, USES, { label: "Per 1,000", number: true, width: 0.8 }, { label: "Fiction", number: true, width: 0.8 }, { label: "Ratio", number: true, width: 0.7 }],
      filters.words.map((row) => ({
        row,
        cells: [{ text: row.word, bold: true }, FILTER_KINDS[row.kind].label, whole(row.count), fmt(row.per1k, 2), fmt(row.norm, 2), { text: `${fmt(row.ratio)}×`, bold: row.ratio >= 1.5 }],
      })),
      "No filter words found.",
    ),
    ...heading(2, "How to take one out"),
    { type: "list", items: filters.kinds.filter((item) => item.count > 0).map(({ kind, count }) => [{ text: `${FILTER_KINDS[kind].label} (${whole(count)}): `, bold: true }, `${FILTER_KINDS[kind].tip} `, { text: FILTER_KINDS[kind].before, italic: true }, " becomes ", { text: FILTER_KINDS[kind].after, italic: true }]) },
    ...heading(2, FILTER_KINDS.emotion.label, FILTER_KINDS.emotion.tip),
    withPlaces(
      stats,
      [WORD, USES, { label: "Per 1,000", number: true, width: 0.8 }],
      emotions.words.map((row) => ({ row, cells: [{ text: row.word, bold: true }, whole(row.count), fmt(row.per1k, 2)] })),
      "None found.",
    ),
  );
  return blocks;
}

function style(stats: BookStats): ReportBlock[] {
  const echoRows = (rows: BookStats["echoes"]["top"]) => rows.map((row): Cell[] => [{ text: row.word, bold: true }, whole(row.count), row.examples[0]?.text ?? ""]);
  const echoColumns: ReportColumn[] = [WORD, USES, { label: "For example", width: 4 }];
  return [
    ...heading(1, "Style"),
    ...heading(2, "Habits by kind", `Uses per 1,000 words, against the combined rate of the same words in ${FICTION_NAME}.`),
    table(
      [{ label: "Kind", width: 1.3 }, USES, { label: "Per 1,000", number: true, width: 0.8 }, { label: "Fiction", number: true, width: 0.7 }, { label: "Words found", width: 3 }],
      stats.crutchByCategory.map((item) => [{ text: item.label, bold: true }, whole(item.count), { text: fmt(item.per1k), bold: item.per1k > item.norm * 1.5 }, fmt(item.norm), item.words.join(", ") || "none"]),
    ),
    { type: "list", items: stats.crutchByCategory.map((item) => [{ text: `${item.label}: `, bold: true }, item.tip]) },
    ...heading(2, "Adverbs", `${times(stats.adverbs.count, "word")} ending in -ly, ${fmt(stats.adverbs.per1k)} per 1,000 words.`),
    withPlaces(stats, [WORD, USES], stats.adverbs.top.map((row) => ({ row, cells: [{ text: row.word, bold: true }, whole(row.count)] })), "None found."),
    ...heading(2, "Possible passive voice", `${stats.passive.count.toLocaleString()} found, ${fmt(stats.passive.per1k)} per 1,000 words. A form of “to be” followed by a past participle. Some examples:`),
    examples(stats, stats.passive.examples),
    ...heading(2, "Repeated phrases", "Runs of three or four words that recur."),
    table([{ label: "Phrase", width: 2 }, USES, { label: "For example", width: 4 }], stats.phrases.map((row) => [{ text: row.phrase, bold: true }, whole(row.count), row.examples[0]?.text ?? ""]), "No phrase repeats often enough to flag."),
    ...heading(2, "Echoes", `The same word again within about ${ECHO_WINDOW} words: ${times(stats.echoes.count)} in all.`),
    table(echoColumns, echoRows(stats.echoes.top), "No close repeats."),
    ...heading(2, "Names close together", `A name that comes back within ${NAME_ECHO_WINDOW} words: ${times(stats.echoes.names.count)} in all.`),
    table(echoColumns, echoRows(stats.echoes.names.top), "None found."),
  ];
}

function rhythm(stats: BookStats): ReportBlock[] {
  const { rhythm: rhythmOf, dialogue, totals } = stats;
  const total = rhythmOf.histogram.reduce((sum, bucket) => sum + bucket.count, 0);
  const blocks: ReportBlock[] = [
    ...heading(1, "Rhythm and dialogue"),
    {
      type: "facts",
      items: [
        { label: "Average sentence", value: `${fmt(totals.avgSentence)} words`, note: `shortest ${rhythmOf.shortest}, longest ${rhythmOf.longest}` },
        { label: "Length variety", value: fmt(rhythmOf.variety, 2), note: rhythmOf.variety >= 0.6 ? "Lively mix of lengths" : rhythmOf.variety >= 0.45 ? "A healthy mix" : "Fairly even, could vary more" },
        { label: "Speech tags", value: whole(dialogue.tags), note: `${whole(dialogue.plainShare)}% are plain said or asked` },
      ],
    },
    ...heading(2, "Sentence lengths", "How many sentences fall in each length band, in words."),
    { type: "chart", chart: { kind: "columns", title: "Sentences by length in words", items: rhythmOf.histogram.map((bucket) => ({ label: bucket.label, value: bucket.count })) } },
    table(
      [{ label: "Words in the sentence" }, { label: "Sentences", number: true }, { label: "Share", number: true }],
      rhythmOf.histogram.map((bucket) => [bucket.label, whole(bucket.count), total ? `${fmt((bucket.count / total) * 100)}%` : "0%"]),
    ),
    ...heading(2, "How sentences begin", "The most common first words."),
    table([{ label: "First word" }, { label: "Sentences", number: true }, { label: "Share", number: true }], stats.starters.map((row) => [{ text: row.word, bold: true }, whole(row.count), `${fmt(row.share)}%`])),
    ...heading(2, "Same opening, back to back", "Three or more sentences in a row that start with the same word."),
    examples(stats, stats.starterRuns.map((run) => ({ chapterId: run.example.chapterId, text: `${run.length}× ${run.word}: ${run.example.text}` }))),
    ...heading(2, "Long sentences", "35 words or more."),
    examples(stats, rhythmOf.longSentences),
    ...heading(2, "Flat stretches", "Four or more sentences in a row of nearly the same length."),
    examples(stats, rhythmOf.flatRuns),
    ...heading(2, "Speech tags"),
    table([{ label: "Tag" }, { label: "Uses", number: true }], dialogue.topTags.map((row) => [{ text: row.word, bold: true }, whole(row.count)]), "No speech tags found."),
    ...heading(2, "Tags with adverbs", "“She said quietly.”"),
    examples(stats, dialogue.adverbTags),
  ];
  return blocks;
}

function structure(stats: BookStats, project: Project, texts: Record<string, string>): ReportBlock[] {
  const tagOf = (id: string | null) => project.colorTags.find((tag) => tag.id === id);
  const groups = tagGroups(stats, project);
  const total = Math.max(1, stats.totals.words);
  const blocks: ReportBlock[] = [...heading(1, "Structure and tags"), ...heading(2, "Words by tag", "How your tagged chapters share the book.")];
  if (groups.some((group) => group.tag)) {
    blocks.push(
      { type: "chart", chart: { kind: "bars", title: "Words by tag", items: groups.map((group) => ({ label: group.tag?.name ?? "No tag", value: group.words, color: group.tag?.hex ?? NO_TAG_COLOR })) } },
      table(
        [{ label: "Tag", width: 2 }, { label: "Chapters", number: true }, { label: "Words", number: true }, { label: "Share", number: true }],
        groups.map((group) => [{ text: group.tag?.name ?? "No tag", dot: group.tag?.hex ?? NO_TAG_COLOR }, whole(group.chapters), whole(group.words), `${fmt((group.words / total) * 100)}%`]),
      ),
    );
  } else {
    blocks.push({ type: "text", text: "No chapters are tagged yet." });
  }

  const genre = genreSummary(project.analysisGenre)?.chapterWords ?? null;
  const genreName = GENRES.find((item) => item.id === project.analysisGenre)?.label.toLowerCase() ?? "";
  const words = stats.chapters.map((chapter) => chapter.words);
  const norm = lengthNorm(words);
  const own = quartiles(words.filter((value) => value >= STARTED_WORDS));
  blocks.push(...heading(2, "Chapter lengths", norm ? "Words in each chapter, colored by tag. The shaded band is the usual range for this book." : "Words in each chapter, colored by tag."));
  blocks.push({
    type: "chart",
    chart: {
      kind: "columns",
      title: "Words per chapter",
      items: stats.chapters.map((chapter, index) => ({ label: String(index + 1), value: chapter.words, color: tagOf(chapter.tagId)?.hex ?? NO_TAG_COLOR })),
      bands: norm ? [{ from: norm.low, to: norm.high, label: "Usual for this book" }] : [],
    },
  });
  if (own) {
    blocks.push({
      type: "text",
      text: norm
        ? `Your typical chapter is ${whole(norm.typical)} words (average ${whole(own.mean)}). The usual range is ${whole(norm.low)}–${whole(norm.high)} words.`
        : `Your typical chapter is ${whole(own.median)} words (average ${whole(own.mean)}). Chapters are not flagged until the book has ${MIN_CHAPTERS} chapters of 300 words or more and ${MIN_BOOK_WORDS.toLocaleString()} words in all.`,
    });
  }
  if (genre) blocks.push({ type: "text", text: `${genreName[0].toUpperCase()}${genreName.slice(1)} novels in the Gutenberg sample: median ${whole(genre.median)} words a chapter, middle half ${whole(genre.p25)}–${whole(genre.p75)}.` });

  const lengths = lengthRows(stats.chapters, genre);
  blocks.push(
    table(
      [{ label: "Chapter", width: 2.4 }, { label: "Tag", width: 1.3 }, { label: "Words", number: true, width: 0.8 }, { label: "For this book", width: 1.2 }, ...(genre ? [{ label: `For ${genreName}`, width: 1.5 }] : [])],
      lengths.map((row) => {
        const tag = tagOf(stats.chapters[row.index].tagId);
        const strays = row.book ? `${row.far ? "Very " : ""}${row.far ? row.book : row.book === "short" ? "Short" : "Long"}` : norm && row.words >= STARTED_WORDS ? "Typical" : "";
        return [
          chapterName(stats, row.index),
          tag ? { text: tag.name, dot: tag.hex } : "",
          whole(row.words),
          { text: strays, bold: !!row.book },
          ...(genre ? [{ text: row.genre ? `${row.genre === "short" ? "Shorter" : "Longer"} than 90%` : "Within range", bold: !!row.genre }] : []),
        ];
      }),
    ),
  );

  const shape = pacingStructure(project);
  if (shape)
    blocks.push(
      ...heading(2, shape.name, "Where each turning point would fall in this book, by its share of the words. These are rules of thumb, not targets."),
      table(
        [{ label: "Turning point", width: 1.6 }, { label: "Usually at", number: true, width: 0.7 }, { label: "Word", number: true, width: 0.7 }, { label: "Falls in", width: 1.8 }, { label: "Yours", width: 1.8 }],
        turningPoints(shape, project, stats.chapters, sceneStarts(texts)).map((turn) => [turn.name, `${turn.at}%`, whole(turn.word), chapterName(stats, turn.index), turn.own ? `${Math.round(turn.own.at)}%, ${chapterName(stats, turn.own.index)}` : ""]),
      ),
    );
  const acts = actShares(project, new Map(stats.chapters.map((chapter) => [chapter.id, chapter.words])));
  if (acts.length > 1) blocks.push(...heading(2, "Acts"), table([{ label: "Act", width: 2 }, { label: "Words", number: true }, { label: "Share", number: true }], acts.map((act) => [act.title, whole(act.words), `${whole(act.share * 100)}%`])));

  const keys: SummaryKey[] = ["avgSentence", "dialoguePct", "grade", "readingEase", "adverbsPer1k", "passivePer1k", "filtersPer1k", "crutchPer1k"];
  blocks.push(
    ...heading(2, "Pacing and style by chapter", "Adverbs, passive voice and crutch words are per 1,000 words; filter words are per 1,000 words of narration."),
    table(
      [{ label: "Chapter", width: 2.6 }, ...keys.map((key) => ({ label: SUMMARY_LABELS[key].replace(" / 1k", ""), number: true }))],
      stats.chapters.map((chapter, index) => [chapterName(stats, index), ...keys.map((key) => fmt(chapter[key]))]),
    ),
  );
  return blocks;
}

/** Who carries the book and who meets whom, when the scenes say. */
function balance(project: Project, texts: Record<string, string>): ReportBlock[] {
  const scenes = balanceScenes(project, texts);
  const pov = povReport(scenes);
  const cast = castReport(scenes);
  if (!pov.shares.length && !cast.people.length) return [];
  const name = (id: string) => entryById(project, id)?.name.trim() || "Unnamed";
  const place = (scene: { chapterId: string; index: number }) => `${project.chapters.find((chapter) => chapter.id === scene.chapterId)?.title || "Untitled chapter"}${scene.index ? `, scene ${scene.index + 1}` : ""}`;
  return [
    ...heading(1, "POV and cast"),
    ...heading(2, "Share of the book", "Of the words in scenes that have a POV."),
    table(
      [{ label: "POV", width: 2 }, { label: "Share", number: true }, { label: "Words", number: true }, { label: "Scenes", number: true }],
      pov.shares.map((item) => [name(item.id), `${whole(item.share * 100)}%`, whole(item.words), whole(item.scenes)]),
      "No scene has a POV yet.",
    ),
    ...heading(2, "Where the POV switches"),
    table([{ label: "Where", width: 2.4 }, { label: "From" }, { label: "To" }], pov.switches.map((item) => [place(item.at), name(item.from), name(item.to)]), "It never does."),
    ...heading(2, "Who shares scenes"),
    table([{ label: "Together", width: 2.4 }, { label: "Scenes", number: true }], cast.pairs.map((pair) => [`${name(pair.a)} and ${name(pair.b)}`, whole(pair.scenes.length)]), "Nobody shares a scene yet."),
  ];
}

/** How each character talks. */
function voices(project: Project, texts: Record<string, string>): ReportBlock[] {
  const { speakers } = dialogueReport(project, texts);
  if (!speakers.length) return [];
  const name = (id: string) => entryById(project, id)?.name.trim() || "Unnamed";
  const percent = (share: number | null) => (share === null ? "–" : `${whole(share * 100)}%`);
  const words = (uses: { word: string }[]) => uses.map((use) => use.word).join(", ") || "–";
  return [
    ...heading(1, "Voices"),
    ...heading(2, "How they talk", "Contractions are counted where one would fit. Questions and exclamations are out of each character’s sentences."),
    table(
      [{ label: "Character", width: 2 }, { label: "Lines", number: true }, { label: "Words a line", number: true }, { label: "Contractions", number: true }, { label: "Questions", number: true }, { label: "Exclamations", number: true }],
      speakers.map((one) => [name(one.id), whole(one.lines), one.length.toFixed(1), percent(one.contractions), percent(one.questions), percent(one.exclamations)]),
      "Nobody has been heard yet.",
    ),
    ...heading(2, "Their words", "What each says far more than the others do, and what they say most."),
    table([{ label: "Character" }, { label: "Theirs alone, or nearly", width: 2 }, { label: "Said most", width: 2 }], speakers.map((one) => [name(one.id), words(one.distinctive), words(one.favorites)]), "Nobody has been heard yet."),
  ];
}

const GROUPS: FindingGroup[] = ["repetition", "style", "rhythm", "dialogue", "narrative"];

function lineNotes({ stats, findings, findingsNote }: InsightsInput): ReportBlock[] {
  const blocks: ReportBlock[] = [...heading(1, "Line notes")];
  if (findingsNote) blocks.push({ type: "text", text: findingsNote });
  if (findings.length === 0) {
    if (!findingsNote) blocks.push({ type: "text", text: "No notes left." });
    return blocks;
  }
  const countIn = (list: Finding[], group: FindingGroup) => whole(list.filter((finding) => finding.group === group).length);
  const byChapter = stats.chapters.map((chapter) => findings.filter((finding) => finding.chapterId === chapter.id));
  blocks.push(
    table(
      [{ label: "Chapter", width: 2.4 }, ...GROUPS.map((group) => ({ label: GROUP_LABELS[group], number: true })), { label: "All", number: true, width: 0.7 }],
      [
        ...byChapter.map((list, index): Cell[] => [chapterName(stats, index), ...GROUPS.map((group) => countIn(list, group)), whole(list.length)]),
        [{ text: "The whole book", bold: true }, ...GROUPS.map((group) => ({ text: countIn(findings, group), bold: true })), { text: whole(findings.length), bold: true }],
      ],
    ),
  );
  const why = [...new Set(findings.map(explainNote).filter((text): text is string => !!text))];
  if (why.length) blocks.push(...heading(2, "What the notes mean"), { type: "list", items: why });
  byChapter.forEach((list, index) => {
    if (list.length === 0) return;
    blocks.push({ type: "heading", level: 2, text: chapterName(stats, index) });
    blocks.push({
      type: "notes",
      items: list.map((finding) => ({ kind: GROUP_LABELS[finding.group], dot: GROUP_COLORS[finding.group], message: finding.message, quote: finding.excerpt, where: `line ${finding.line}` })),
    });
  });
  return blocks;
}

function history(log: WritingHistory | null, chain: number | undefined, now: Date): ReportBlock[] {
  const blocks = heading(1, "Writing history");
  const summary = log ? summarize(log, now.getTime()) : null;
  if (!log || !summary || summary.daysWritten === 0) return [...blocks, { type: "text", text: "No writing has been recorded for this book yet." }];
  const date = (at: number | Date) => new Date(at).toLocaleDateString(undefined, { dateStyle: "medium" });
  blocks.push({
    type: "facts",
    items: [
      { label: "Book started", value: date(summary.startedAt) },
      { label: "Days written", value: whole(summary.daysWritten), note: `longest streak ${times(summary.longestStreak, "day")}` },
      { label: "Time writing", value: duration(summary.minutes), note: "minutes with edits, added up" },
      { label: "Words written", value: whole(summary.added), note: `${whole(summary.removed)} deleted along the way` },
      { label: "Last 7 days", value: `${whole(summary.last7)} words`, note: `${whole(summary.last30)} in the last 30` },
      ...(summary.bestMonth ? [{ label: "Most productive month", value: monthName(summary.bestMonth.key), note: `${whole(summary.bestMonth.added)} words` }] : []),
      ...(summary.bestDay ? [{ label: "Best day", value: date(parseDay(summary.bestDay.key)), note: `${whole(summary.bestDay.added)} words` }] : []),
      { label: "Favorite hour", value: hourName(peak(summary.byHour)), note: `${WEEKDAYS[peak(summary.byWeekday)]}s are your busiest day` },
    ],
  });
  if (log.log.length > 1) {
    blocks.push(...heading(2, "Your book over time", "Words in the manuscript, from the writing log."), {
      type: "chart",
      chart: { kind: "line", title: "Words in the manuscript over time", points: log.log.map((entry) => ({ at: entry.t, value: entry.words })) },
    });
  }
  const arrived = [
    ["Typed in Novel Surgeon", summary.typed],
    ["Pasted in large blocks", summary.pasted],
    ["Brought in with Import", summary.imported],
  ] as const;
  const total = arrived.reduce((sum, [, count]) => sum + count, 0);
  blocks.push(
    ...heading(2, "How the words arrived", "Typed, pasted, or imported."),
    table([{ label: "How", width: 2 }, { label: "Words", number: true }, { label: "Share", number: true }], arrived.map(([name, count]) => [name, whole(count), total ? `${fmt((count / total) * 100)}%` : "0%"])),
    {
      type: "text",
      muted: true,
      text: `The writing log holds ${times(log.log.length, "fingerprint")} of the manuscript${log.log.length && chain !== undefined ? (chain === -1 ? ", and the chain between them is unbroken" : `, but the chain breaks at entry ${chain + 1}: the log was edited outside Novel Surgeon`) : ""}. Download the log itself from Insights, under History.`,
    },
    ...heading(2, "Words by month"),
    { type: "chart", chart: { kind: "columns", title: "Words added each month", items: summary.byMonth.map((month) => ({ label: month.label, value: month.added })) } },
    ...heading(2, "Words by hour of the day"),
    { type: "chart", chart: { kind: "columns", title: "Words added by hour of the day", items: summary.byHour.map((value, hour) => ({ label: hourShort(hour), value })) } },
    ...heading(2, "Words by day of the week"),
    { type: "chart", chart: { kind: "bars", title: "Words added by day of the week", items: [1, 2, 3, 4, 5, 6, 0].map((day) => ({ label: WEEKDAYS[day], value: summary.byWeekday[day] })) } },
    ...heading(2, "Every day you wrote"),
    table(
      [{ label: "Day", width: 1.6 }, { label: "Typed", number: true }, { label: "Pasted", number: true }, { label: "Imported", number: true }, { label: "Deleted", number: true }, { label: "Time", number: true }],
      Object.entries(log.days)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, day]) => [date(parseDay(key)), whole(day.typed), whole(day.pasted), whole(day.imported), whole(day.removed), duration(day.minutes)]),
    ),
  );
  return blocks;
}
