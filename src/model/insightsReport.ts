import { many, t } from "../i18n";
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

/** Everything the Insights page shows about the whole book, tab by tab, as one document. */
export function insightsReport(input: InsightsInput): Report {
  const { project, stats, now = new Date() } = input;
  return {
    title: project.title,
    subtitle: t("Insights Report · {now}", { now: now.toLocaleDateString(undefined, { dateStyle: "long" }) }),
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
      { type: "heading", level: 1, text: t("About These Numbers") },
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
function table(columns: ReportColumn[], rows: Cell[][], empty = t("Nothing stands out.")): ReportBlock {
  return rows.length ? { type: "table", columns, rows } : { type: "text", text: empty, muted: true };
}

function chapterName(stats: BookStats, index: number): string {
  return `${index + 1}. ${stats.chapters[index]?.title || t("Untitled Chapter")}`;
}

/** Where a word turns up: how many chapters, and which has the most. */
function spread(stats: BookStats, row: WordRow): string {
  const chapters = row.byChapter.flatMap((count, index) => (count > 0 ? index : []));
  if (chapters.length === 0) return "";
  const most = peak(row.byChapter);
  if (chapters.length === 1) return chapterName(stats, most);
  const tied = chapters.filter((index) => row.byChapter[index] === row.byChapter[most]).length > 1;
  if (tied) return chapters.length <= 6 ? t("Chapters {map}", { map: chapters.map((index) => index + 1).join(", ") }) : t("{chapters} chapters", { chapters: chapters.length });
  return t("{chapters} chapters, most in {chapterName} ({x})", { chapters: chapters.length, chapterName: chapterName(stats, most), x: row.byChapter[most] });
}

const WORD: ReportColumn = { label: t("Word"), width: 1.4 };
const USES: ReportColumn = { label: t("Uses"), number: true, width: 0.7 };
const FOUND: ReportColumn = { label: t("Where"), width: 3 };
/** The last column only says something in a book with more than one chapter. */
function withPlaces(stats: BookStats, columns: ReportColumn[], rows: { cells: Cell[]; row: WordRow }[], empty?: string): ReportBlock {
  const many = stats.chapters.length > 1;
  return table(many ? [...columns, FOUND] : columns, rows.map(({ cells, row }) => (many ? [...cells, spread(stats, row)] : cells)), empty);
}

function examples(stats: BookStats, items: Example[]): ReportBlock {
  if (items.length === 0) return { type: "text", text: t("Nothing to show."), muted: true };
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
        { label: t("Words"), value: whole(totals.words), note: t("about {whole} min to read", { whole: whole(totals.readingMinutes) }) },
        { label: t("Unique Words"), value: whole(totals.uniqueWords), note: t("variety score {whole} / 100", { whole: whole(totals.lexicalDiversity) }) },
        { label: t("Chapters"), value: whole(chapters), note: t("{whole} words on average, median {whole2}", { whole: whole(totals.words / Math.max(1, chapters)), whole2: whole(quartiles(stats.chapters.map((item) => item.words))?.median ?? 0) }) },
        { label: t("Average Sentence"), value: t("{fmt} words", { fmt: fmt(totals.avgSentence) }), note: many(totals.sentences, "sentence") },
        { label: t("Paragraphs"), value: whole(totals.paragraphs), note: t("{whole} words on average", { whole: whole(totals.avgParagraph) }) },
        { label: t("Reading Ease"), value: whole(totals.readingEase), note: t("Flesch: {easeLabel} · grade {fmt}", { easeLabel: easeLabel(totals.readingEase), fmt: fmt(totals.grade) }) },
        { label: t("Dialogue"), value: `${whole(totals.dialoguePct)}%`, note: t("of words are inside quotes") },
        { label: t("Average Word"), value: t("{fmt} letters", { fmt: fmt(totals.avgWordLength) }), note: t("{fmt} syllables", { fmt: fmt(totals.syllablesPerWord, 2) }) },
        { label: t("Questions"), value: whole(totals.questions), note: many(totals.exclamations, "exclamation") },
      ],
    },
    ...heading(2, t("Worth a Look")),
    callouts.length
      ? { type: "list", items: callouts.map((item) => [...emphasis(item.text), ...(item.detail ? [` ${item.detail}`] : [])]) }
      : { type: "text", text: t("Nothing stands out.") },
  ];
}

function wordChoice(stats: BookStats): ReportBlock[] {
  const rate: ReportColumn = { label: t("Per 1,000"), number: true, width: 0.8 };
  return [
    ...heading(1, t("Word Choice")),
    ...heading(2, t("Most Used Words"), t("Common words like the and said left out.")),
    withPlaces(stats, [WORD, USES, rate], stats.topWords.map((row) => ({ row, cells: [{ text: row.word, bold: true }, whole(row.count), fmt(row.per1k)] }))),
    ...heading(2, t("Most Used Words of All"), t("Every word counted, including the and and.")),
    withPlaces(stats, [WORD, USES, rate], stats.topWordsAll.map((row) => ({ row, cells: [{ text: row.word, bold: true }, whole(row.count), fmt(row.per1k)] }))),
    ...heading(2, t("Frequent Unusual Words"), t("At least 4× as often as in {FICTIONNAME}.", { FICTIONNAME: FICTION_NAME })),
    withPlaces(
      stats,
      [WORD, USES, { label: t("Vs. fiction"), number: true, width: 0.9 }],
      stats.distinctive.map((row) => ({ row, cells: [{ text: row.word, bold: true }, whole(row.count), `${row.listed ? "" : "≥ "}${whole(row.lift)}×`] })),
      t("Nothing stands out yet."),
    ),
    ...heading(2, t("Unique Words"), t("Words that show up exactly once in the whole book.")),
    stats.unique.words.length
      ? {
          type: "text",
          text: t("{whole} of the {whole2} different words: {map}.", { whole: whole(stats.unique.words.length), whole2: whole(stats.unique.vocabulary), map: stats.unique.words.map((item) => item.word).join(", ") }),
        }
      : { type: "text", text: t("Every word turns up at least twice."), muted: true },
    ...heading(2, t("Crutch Words"), t("Compared with {FICTIONNAME}.", { FICTIONNAME: FICTION_NAME })),
    withPlaces(
      stats,
      [WORD, { label: t("Kind"), width: 1.3 }, USES, rate, { label: t("Fiction"), number: true, width: 0.8 }, { label: t("Ratio"), number: true, width: 0.7 }],
      stats.crutch.map((row) => ({
        row,
        cells: [{ text: row.word, bold: true }, stats.crutchByCategory.find((item) => item.category === row.category)?.label ?? "", whole(row.count), fmt(row.per1k, 2), fmt(row.norm, 2), { text: `${fmt(row.ratio)}×`, bold: row.ratio >= 1.5 }],
      })),
      t("No crutch words turn up more than once."),
    ),
    ...heading(2, t("Names and Places"), t("Capitalized names and places.")),
    withPlaces(stats, [WORD, USES], stats.names.map((row) => ({ row, cells: [{ text: row.word, bold: true }, whole(row.count)] })), t("None found yet.")),
  ];
}

function filterWords(stats: BookStats): ReportBlock[] {
  const { filters, emotions } = stats;
  const spread = novelSpread("filtersPer1k");
  const blocks: ReportBlock[] = [
    ...heading(1, t("Filter Words"), t("Saw, heard, felt, and knew put the character between the reader and the scene.")),
    {
      type: "facts",
      items: [
        { label: t("Filter Words"), value: whole(filters.count), note: t("in {whole} words of narration", { whole: whole(filters.narrationWords) }) },
        { label: t("Per 1,000 Words"), value: fmt(filters.per1k), note: spread ? t("novels: {fmt} to {fmt2}", { fmt: fmt(spread.p25), fmt2: fmt(spread.p75) }) : "" },
        { label: t("Used Most"), value: filters.words[0]?.word ?? t("None"), note: filters.words[0] ? many(filters.words[0].count, "time") : "" },
      ],
    },
  ];
  if (spread) blocks.push({ type: "text", text: spreadSentence(spread, t(" per 1,000 words of narration")), muted: true });
  blocks.push(
    ...heading(2, t("By Word"), t("Each verb with all its forms.")),
    withPlaces(
      stats,
      [WORD, { label: t("Kind"), width: 1.4 }, USES, { label: t("Per 1,000"), number: true, width: 0.8 }, { label: t("Fiction"), number: true, width: 0.8 }, { label: t("Ratio"), number: true, width: 0.7 }],
      filters.words.map((row) => ({
        row,
        cells: [{ text: row.word, bold: true }, FILTER_KINDS[row.kind].label, whole(row.count), fmt(row.per1k, 2), fmt(row.norm, 2), { text: `${fmt(row.ratio)}×`, bold: row.ratio >= 1.5 }],
      })),
      t("No filter words found."),
    ),
    ...heading(2, t("How to Take One Out")),
    { type: "list", items: filters.kinds.filter((item) => item.count > 0).map(({ kind, count }) => [{ text: `${FILTER_KINDS[kind].label} (${whole(count)}): `, bold: true }, `${FILTER_KINDS[kind].tip} `, { text: FILTER_KINDS[kind].before, italic: true }, " becomes ", { text: FILTER_KINDS[kind].after, italic: true }]) },
    ...heading(2, FILTER_KINDS.emotion.label, FILTER_KINDS.emotion.tip),
    withPlaces(
      stats,
      [WORD, USES, { label: t("Per 1,000"), number: true, width: 0.8 }],
      emotions.words.map((row) => ({ row, cells: [{ text: row.word, bold: true }, whole(row.count), fmt(row.per1k, 2)] })),
      t("None found."),
    ),
  );
  return blocks;
}

function style(stats: BookStats): ReportBlock[] {
  const echoRows = (rows: BookStats["echoes"]["top"]) => rows.map((row): Cell[] => [{ text: row.word, bold: true }, whole(row.count), row.examples[0]?.text ?? ""]);
  const echoColumns: ReportColumn[] = [WORD, USES, { label: t("For Example"), width: 4 }];
  return [
    ...heading(1, "Style"),
    ...heading(2, t("Habits by Kind"), t("Uses per 1,000 words, against the combined rate of the same words in {FICTIONNAME}.", { FICTIONNAME: FICTION_NAME })),
    table(
      [{ label: t("Kind"), width: 1.3 }, USES, { label: t("Per 1,000"), number: true, width: 0.8 }, { label: t("Fiction"), number: true, width: 0.7 }, { label: t("Words Found"), width: 3 }],
      stats.crutchByCategory.map((item) => [{ text: item.label, bold: true }, whole(item.count), { text: fmt(item.per1k), bold: item.per1k > item.norm * 1.5 }, fmt(item.norm), item.words.join(", ") || "none"]),
    ),
    { type: "list", items: stats.crutchByCategory.map((item) => [{ text: `${item.label}: `, bold: true }, item.tip]) },
    ...heading(2, "Adverbs", t("{many} ending in -ly, {fmt} per 1,000 words.", { many: many(stats.adverbs.count, "word"), fmt: fmt(stats.adverbs.per1k) })),
    withPlaces(stats, [WORD, USES], stats.adverbs.top.map((row) => ({ row, cells: [{ text: row.word, bold: true }, whole(row.count)] })), t("None found.")),
    ...heading(2, t("Possible Passive Voice"), t("{count} found, {fmt} per 1,000 words. A form of “to be” followed by a past participle. Some examples:", { count: stats.passive.count.toLocaleString(), fmt: fmt(stats.passive.per1k) })),
    examples(stats, stats.passive.examples),
    ...heading(2, t("Repeated Phrases"), t("Runs of three or four words that recur.")),
    table([{ label: t("Phrase"), width: 2 }, USES, { label: t("For Example"), width: 4 }], stats.phrases.map((row) => [{ text: row.phrase, bold: true }, whole(row.count), row.examples[0]?.text ?? ""]), t("No phrase repeats often enough to flag.")),
    ...heading(2, "Echoes", t("The same word again within about {ECHOWINDOW} words: {many} in all.", { ECHOWINDOW: ECHO_WINDOW, many: many(stats.echoes.count, "time") })),
    table(echoColumns, echoRows(stats.echoes.top), t("No close repeats.")),
    ...heading(2, t("Names Close Together"), t("A name that comes back within {NAMEECHOWINDOW} words: {many} in all.", { NAMEECHOWINDOW: NAME_ECHO_WINDOW, many: many(stats.echoes.names.count, "time") })),
    table(echoColumns, echoRows(stats.echoes.names.top), t("None found.")),
  ];
}

function rhythm(stats: BookStats): ReportBlock[] {
  const { rhythm: rhythmOf, dialogue, totals } = stats;
  const total = rhythmOf.histogram.reduce((sum, bucket) => sum + bucket.count, 0);
  const blocks: ReportBlock[] = [
    ...heading(1, t("Rhythm and Dialogue")),
    {
      type: "facts",
      items: [
        { label: t("Average Sentence"), value: t("{fmt} words", { fmt: fmt(totals.avgSentence) }), note: t("shortest {shortest}, longest {longest}", { shortest: rhythmOf.shortest, longest: rhythmOf.longest }) },
        { label: t("Length Variety"), value: fmt(rhythmOf.variety, 2), note: rhythmOf.variety >= 0.6 ? t("Lively mix of lengths") : rhythmOf.variety >= 0.45 ? t("A healthy mix") : t("Fairly even, could vary more") },
        { label: t("Speech Tags"), value: whole(dialogue.tags), note: `${whole(dialogue.plainShare)}% are plain said or asked` },
      ],
    },
    ...heading(2, t("Sentence Lengths"), t("How many sentences fall in each length band, in words.")),
    { type: "chart", chart: { kind: "columns", title: t("Sentences by Length in Words"), items: rhythmOf.histogram.map((bucket) => ({ label: bucket.label, value: bucket.count })) } },
    table(
      [{ label: t("Words in the Sentence") }, { label: t("Sentences"), number: true }, { label: t("Share"), number: true }],
      rhythmOf.histogram.map((bucket) => [bucket.label, whole(bucket.count), total ? `${fmt((bucket.count / total) * 100)}%` : "0%"]),
    ),
    ...heading(2, t("How Sentences Begin"), t("The most common first words.")),
    table([{ label: t("First Word") }, { label: t("Sentences"), number: true }, { label: t("Share"), number: true }], stats.starters.map((row) => [{ text: row.word, bold: true }, whole(row.count), `${fmt(row.share)}%`])),
    ...heading(2, t("Same Opening, Back to Back"), t("Three or more sentences in a row that start with the same word.")),
    examples(stats, stats.starterRuns.map((run) => ({ chapterId: run.example.chapterId, text: `${run.length}× ${run.word}: ${run.example.text}` }))),
    ...heading(2, t("Long Sentences"), t("35 words or more.")),
    examples(stats, rhythmOf.longSentences),
    ...heading(2, t("Flat Stretches"), t("Four or more sentences in a row of nearly the same length.")),
    examples(stats, rhythmOf.flatRuns),
    ...heading(2, t("Speech Tags")),
    table([{ label: t("Tag") }, { label: t("Uses"), number: true }], dialogue.topTags.map((row) => [{ text: row.word, bold: true }, whole(row.count)]), t("No speech tags found.")),
    ...heading(2, t("Tags with Adverbs"), t("“She said quietly.”")),
    examples(stats, dialogue.adverbTags),
  ];
  return blocks;
}

function structure(stats: BookStats, project: Project, texts: Record<string, string>): ReportBlock[] {
  const tagOf = (id: string | null) => project.colorTags.find((tag) => tag.id === id);
  const groups = tagGroups(stats, project);
  const total = Math.max(1, stats.totals.words);
  const blocks: ReportBlock[] = [...heading(1, t("Structure and Tags")), ...heading(2, t("Words by Tag"), t("How your tagged chapters share the book."))];
  if (groups.some((group) => group.tag)) {
    blocks.push(
      { type: "chart", chart: { kind: "bars", title: t("Words by Tag"), items: groups.map((group) => ({ label: group.tag?.name ?? t("No Tag"), value: group.words, color: group.tag?.hex ?? NO_TAG_COLOR })) } },
      table(
        [{ label: t("Tag"), width: 2 }, { label: t("Chapters"), number: true }, { label: t("Words"), number: true }, { label: t("Share"), number: true }],
        groups.map((group) => [{ text: group.tag?.name ?? t("No Tag"), dot: group.tag?.hex ?? NO_TAG_COLOR }, whole(group.chapters), whole(group.words), `${fmt((group.words / total) * 100)}%`]),
      ),
    );
  } else {
    blocks.push({ type: "text", text: t("No chapters are tagged yet.") });
  }

  const genre = genreSummary(project.analysisGenre)?.chapterWords ?? null;
  const genreName = GENRES.find((item) => item.id === project.analysisGenre)?.label.toLowerCase() ?? "";
  const words = stats.chapters.map((chapter) => chapter.words);
  const norm = lengthNorm(words);
  const own = quartiles(words.filter((value) => value >= STARTED_WORDS));
  blocks.push(...heading(2, t("Chapter Lengths"), norm ? t("Words in each chapter, colored by tag. The shaded band is the usual range for this book.") : t("Words in each chapter, colored by tag.")));
  blocks.push({
    type: "chart",
    chart: {
      kind: "columns",
      title: t("Words per Chapter"),
      items: stats.chapters.map((chapter, index) => ({ label: String(index + 1), value: chapter.words, color: tagOf(chapter.tagId)?.hex ?? NO_TAG_COLOR })),
      bands: norm ? [{ from: norm.low, to: norm.high, label: t("Usual for This Book") }] : [],
    },
  });
  if (own) {
    blocks.push({
      type: "text",
      text: norm
        ? t("Your typical chapter is {whole} words (average {whole2}). The usual range is {whole3}–{whole4} words.", { whole: whole(norm.typical), whole2: whole(own.mean), whole3: whole(norm.low), whole4: whole(norm.high) })
        : t("Your typical chapter is {whole} words (average {whole2}). Chapters are not flagged until the book has {MINCHAPTERS} chapters of 300 words or more and {MINBOOKWORDS} words in all.", { whole: whole(own.median), whole2: whole(own.mean), MINCHAPTERS: MIN_CHAPTERS, MINBOOKWORDS: MIN_BOOK_WORDS.toLocaleString() }),
    });
  }
  if (genre) blocks.push({ type: "text", text: t("{x}{genreName} novels in the Gutenberg sample: median {whole} words a chapter, middle half {whole2}–{whole3}.", { x: genreName[0].toUpperCase(), genreName: genreName.slice(1), whole: whole(genre.median), whole2: whole(genre.p25), whole3: whole(genre.p75) }) });

  const lengths = lengthRows(stats.chapters, genre);
  blocks.push(
    table(
      [{ label: t("Chapter"), width: 2.4 }, { label: t("Tag"), width: 1.3 }, { label: t("Words"), number: true, width: 0.8 }, { label: t("For This Book"), width: 1.2 }, ...(genre ? [{ label: t("For {genreName}", { genreName }), width: 1.5 }] : [])],
      lengths.map((row) => {
        const tag = tagOf(stats.chapters[row.index].tagId);
        const strays = row.book ? `${row.far ? "Very " : ""}${row.far ? row.book : row.book === "short" ? t("Short") : t("Long")}` : norm && row.words >= STARTED_WORDS ? t("Typical") : "";
        return [
          chapterName(stats, row.index),
          tag ? { text: tag.name, dot: tag.hex } : "",
          whole(row.words),
          { text: strays, bold: !!row.book },
          ...(genre ? [{ text: row.genre ? t("{x} than 90%", { x: row.genre === "short" ? t("Shorter") : t("Longer") }) : t("Within range"), bold: !!row.genre }] : []),
        ];
      }),
    ),
  );

  const shape = pacingStructure(project);
  if (shape)
    blocks.push(
      ...heading(2, shape.name, t("Where each turning point would fall in this book, by its share of the words. These are rules of thumb, not targets.")),
      table(
        [{ label: t("Turning Point"), width: 1.6 }, { label: t("Usually At"), number: true, width: 0.7 }, { label: t("Word"), number: true, width: 0.7 }, { label: t("Falls In"), width: 1.8 }, { label: t("Yours"), width: 1.8 }],
        turningPoints(shape, project, stats.chapters, sceneStarts(texts)).map((turn) => [turn.name, `${turn.at}%`, whole(turn.word), chapterName(stats, turn.index), turn.own ? `${Math.round(turn.own.at)}%, ${chapterName(stats, turn.own.index)}` : ""]),
      ),
    );
  const acts = actShares(project, new Map(stats.chapters.map((chapter) => [chapter.id, chapter.words])));
  if (acts.length > 1) blocks.push(...heading(2, "Acts"), table([{ label: t("Act"), width: 2 }, { label: t("Words"), number: true }, { label: t("Share"), number: true }], acts.map((act) => [act.title, whole(act.words), `${whole(act.share * 100)}%`])));

  const keys: SummaryKey[] = ["avgSentence", "dialoguePct", "grade", "readingEase", "adverbsPer1k", "passivePer1k", "filtersPer1k", "crutchPer1k"];
  blocks.push(
    ...heading(2, t("Pacing and Style by Chapter"), "Adverbs, passive voice and crutch words are per 1,000 words; filter words are per 1,000 words of narration."),
    table(
      [{ label: t("Chapter"), width: 2.6 }, ...keys.map((key) => ({ label: SUMMARY_LABELS[key].replace(" / 1k", ""), number: true }))],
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
  const name = (id: string) => entryById(project, id)?.name.trim() || t("Unnamed");
  const place = (scene: { chapterId: string; index: number }) => `${project.chapters.find((chapter) => chapter.id === scene.chapterId)?.title || t("Untitled Chapter")}${scene.index ? `, scene ${scene.index + 1}` : ""}`;
  return [
    ...heading(1, t("POV and Cast")),
    ...heading(2, t("Share of the Book"), t("Of the words in scenes that have a POV.")),
    table(
      [{ label: t("POV"), width: 2 }, { label: t("Share"), number: true }, { label: t("Words"), number: true }, { label: t("Scenes"), number: true }],
      pov.shares.map((item) => [name(item.id), `${whole(item.share * 100)}%`, whole(item.words), whole(item.scenes)]),
      t("No scene has a POV yet."),
    ),
    ...heading(2, t("Where the POV Switches")),
    table([{ label: t("Where"), width: 2.4 }, { label: t("From") }, { label: t("To") }], pov.switches.map((item) => [place(item.at), name(item.from), name(item.to)]), t("It never does.")),
    ...heading(2, t("Who Shares Scenes")),
    table([{ label: t("Together"), width: 2.4 }, { label: t("Scenes"), number: true }], cast.pairs.map((pair) => [t("{name} and {name2}", { name: name(pair.a), name2: name(pair.b) }), whole(pair.scenes.length)]), t("Nobody shares a scene yet.")),
  ];
}

/** How each character talks. */
function voices(project: Project, texts: Record<string, string>): ReportBlock[] {
  const { speakers } = dialogueReport(project, texts);
  if (!speakers.length) return [];
  const name = (id: string) => entryById(project, id)?.name.trim() || t("Unnamed");
  const percent = (share: number | null) => (share === null ? "–" : `${whole(share * 100)}%`);
  const words = (uses: { word: string }[]) => uses.map((use) => use.word).join(", ") || "–";
  return [
    ...heading(1, "Voices"),
    ...heading(2, t("How They Talk"), t("Contractions are counted where one would fit. Questions and exclamations are out of each character’s sentences.")),
    table(
      [{ label: t("Character"), width: 2 }, { label: t("Lines"), number: true }, { label: t("Words a Line"), number: true }, { label: t("Contractions"), number: true }, { label: t("Questions"), number: true }, { label: t("Exclamations"), number: true }],
      speakers.map((one) => [name(one.id), whole(one.lines), one.length.toFixed(1), percent(one.contractions), percent(one.questions), percent(one.exclamations)]),
      t("Nobody has been heard yet."),
    ),
    ...heading(2, t("Their Words"), t("What each says far more than the others do, and what they say most.")),
    table([{ label: t("Character") }, { label: t("Theirs Alone, or Nearly"), width: 2 }, { label: t("Said Most"), width: 2 }], speakers.map((one) => [name(one.id), words(one.distinctive), words(one.favorites)]), t("Nobody has been heard yet.")),
  ];
}

const GROUPS: FindingGroup[] = ["repetition", "style", "rhythm", "dialogue", "narrative"];

function lineNotes({ stats, findings, findingsNote }: InsightsInput): ReportBlock[] {
  const blocks: ReportBlock[] = [...heading(1, t("Line Notes"))];
  if (findingsNote) blocks.push({ type: "text", text: findingsNote });
  if (findings.length === 0) {
    if (!findingsNote) blocks.push({ type: "text", text: t("No notes left.") });
    return blocks;
  }
  const countIn = (list: Finding[], group: FindingGroup) => whole(list.filter((finding) => finding.group === group).length);
  const byChapter = stats.chapters.map((chapter) => findings.filter((finding) => finding.chapterId === chapter.id));
  blocks.push(
    table(
      [{ label: t("Chapter"), width: 2.4 }, ...GROUPS.map((group) => ({ label: GROUP_LABELS[group], number: true })), { label: t("All"), number: true, width: 0.7 }],
      [
        ...byChapter.map((list, index): Cell[] => [chapterName(stats, index), ...GROUPS.map((group) => countIn(list, group)), whole(list.length)]),
        [{ text: t("The Whole Book"), bold: true }, ...GROUPS.map((group) => ({ text: countIn(findings, group), bold: true })), { text: whole(findings.length), bold: true }],
      ],
    ),
  );
  const why = [...new Set(findings.map(explainNote).filter((text): text is string => !!text))];
  if (why.length) blocks.push(...heading(2, t("What the Notes Mean")), { type: "list", items: why });
  byChapter.forEach((list, index) => {
    if (list.length === 0) return;
    blocks.push({ type: "heading", level: 2, text: chapterName(stats, index) });
    blocks.push({
      type: "notes",
      items: list.map((finding) => ({ kind: GROUP_LABELS[finding.group], dot: GROUP_COLORS[finding.group], message: finding.message, quote: finding.excerpt, where: t("line {line}", { line: finding.line }) })),
    });
  });
  return blocks;
}

function history(log: WritingHistory | null, chain: number | undefined, now: Date): ReportBlock[] {
  const blocks = heading(1, t("Writing History"));
  const summary = log ? summarize(log, now.getTime()) : null;
  if (!log || !summary || summary.daysWritten === 0) return [...blocks, { type: "text", text: t("No writing has been recorded for this book yet.") }];
  const date = (at: number | Date) => new Date(at).toLocaleDateString(undefined, { dateStyle: "medium" });
  blocks.push({
    type: "facts",
    items: [
      { label: t("Book Started"), value: date(summary.startedAt) },
      { label: t("Days Written"), value: whole(summary.daysWritten), note: t("longest streak {times}", { times: many(summary.longestStreak, "day") }) },
      { label: t("Time Writing"), value: duration(summary.minutes), note: t("minutes with edits, added up") },
      { label: t("Words Written"), value: whole(summary.added), note: t("{whole} deleted along the way", { whole: whole(summary.removed) }) },
      { label: t("Last 7 Days"), value: t("{whole} words", { whole: whole(summary.last7) }), note: t("{whole} in the last 30", { whole: whole(summary.last30) }) },
      ...(summary.bestMonth ? [{ label: t("Most Productive Month"), value: monthName(summary.bestMonth.key), note: t("{whole} words", { whole: whole(summary.bestMonth.added) }) }] : []),
      ...(summary.bestDay ? [{ label: t("Best Day"), value: date(parseDay(summary.bestDay.key)), note: t("{whole} words", { whole: whole(summary.bestDay.added) }) }] : []),
      { label: t("Favorite Hour"), value: hourName(peak(summary.byHour)), note: t("{x}s are your busiest day", { x: WEEKDAYS[peak(summary.byWeekday)] }) },
    ],
  });
  if (log.log.length > 1) {
    blocks.push(...heading(2, t("Your Book Over Time"), t("Words in the manuscript, from the writing log.")), {
      type: "chart",
      chart: { kind: "line", title: t("Words in the Manuscript Over Time"), points: log.log.map((entry) => ({ at: entry.t, value: entry.words })) },
    });
  }
  const arrived = [
    [t("Typed in Novel Surgeon"), summary.typed],
    [t("Pasted in Large Blocks"), summary.pasted],
    [t("Brought in with Import"), summary.imported],
  ] as const;
  const total = arrived.reduce((sum, [, count]) => sum + count, 0);
  blocks.push(
    ...heading(2, t("How the Words Arrived"), t("Typed, pasted, or imported.")),
    table([{ label: t("How"), width: 2 }, { label: t("Words"), number: true }, { label: t("Share"), number: true }], arrived.map(([name, count]) => [name, whole(count), total ? `${fmt((count / total) * 100)}%` : "0%"])),
    {
      type: "text",
      muted: true,
      text: t("The writing log holds {many} of the manuscript{x}. Download the log itself from Insights, under History.", { many: many(log.log.length, "fingerprint"), x: log.log.length && chain !== undefined ? (chain === -1 ? t(", and the chain between them is unbroken") : t(", but the chain breaks at entry {chain}: the log was edited outside Novel Surgeon", { chain: chain + 1 })) : "" }),
    },
    ...heading(2, t("Words by Month")),
    { type: "chart", chart: { kind: "columns", title: t("Words Added Each Month"), items: summary.byMonth.map((month) => ({ label: month.label, value: month.added })) } },
    ...heading(2, t("Words by hour of the day")),
    { type: "chart", chart: { kind: "columns", title: t("Words Added by Hour of the Day"), items: summary.byHour.map((value, hour) => ({ label: hourShort(hour), value })) } },
    ...heading(2, t("Words by day of the week")),
    { type: "chart", chart: { kind: "bars", title: t("Words Added by Day of the Week"), items: [1, 2, 3, 4, 5, 6, 0].map((day) => ({ label: WEEKDAYS[day], value: summary.byWeekday[day] })) } },
    ...heading(2, t("Every Day You Wrote")),
    table(
      [{ label: t("Day"), width: 1.6 }, { label: t("Typed"), number: true }, { label: t("Pasted"), number: true }, { label: t("Imported"), number: true }, { label: t("Deleted"), number: true }, { label: t("Time"), number: true }],
      Object.entries(log.days)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, day]) => [date(parseDay(key)), whole(day.typed), whole(day.pasted), whole(day.imported), whole(day.removed), duration(day.minutes)]),
    ),
  );
  return blocks;
}
