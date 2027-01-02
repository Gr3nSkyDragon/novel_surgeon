import { many, t, tn, tnx, tx } from "../i18n";
import { Fragment, useEffect, useMemo, useState } from "react";
import { GENRES, genreSummary, novelSpread, quartiles, spreadSentence } from "../analysis/baselines";
import { MIN_BOOK_WORDS, MIN_CHAPTERS, STARTED_WORDS, lengthNorm, lengthRows } from "../analysis/chapterLength";
import { FILTER_KINDS, MAX_FILTER_EXAMPLES, type FilterKind } from "../analysis/filters";
import type { BookStats, DistinctiveRow, EchoRow, Example, WordRow } from "../analysis/stats";
import { analyzeStats } from "../analysis/statsClient";
import { ABOUT_NUMBERS, FICTION_NAME, NO_TAG_COLOR, SUMMARY_LABELS, buildCallouts, storyCallouts, easeLabel, fmt, tagGroups, type InsightsTab, type SummaryKey } from "../analysis/summary";
import { ECHO_WINDOW, GROUP_COLORS, GROUP_LABELS, NAME_ECHO_WINDOW, explainNote, type FindingGroup } from "../analysis/types";
import { actShares, pacingStructure, turningPoints, turnRooms } from "../model/pacing";
import { countWords } from "../model/history";
import { manuscriptOrder } from "../model/project";
import { systemShare } from "../model/statTracker";
import type { Project } from "../model/types";
import { insightsAtTab, useInsightsTab } from "../state/insightsNav";
import { useStudio, useStudioActions } from "../state/studio";
import { BarList, Columns, Donut, Meter, Spark, TooltipLayer, type BarRow, type ColumnBand, type Slice } from "./charts";
import { Card, Tile } from "./cards";
import { BalanceView } from "./BalanceView";
import { DialogueView } from "./DialogueView";
import { GroupedTabs, type TabGroup } from "./GroupedTabs";
import { sceneStarts } from "../model/corkboard";
import { StructurePick } from "./StructurePick";
import { TurnPick } from "./TurnPick";
import { ContinuityView } from "./ContinuityView";
import { HistoryView } from "./HistoryView";
import { CloseIcon, EyeIcon, TableIcon } from "./Icons";

type Tab = InsightsTab;

/** Its tabs, by what they look at. */
const tabGroups = (noteCount: number): TabGroup<Tab>[] => [
  { label: t("Overview"), tabs: [{ id: "overview", label: t("Overview") }] },
  {
    label: t("Prose"),
    tabs: [
      { id: "words", label: t("Word choice") },
      { id: "filters", label: t("Filter words") },
      { id: "style", label: t("Style") },
      { id: "rhythm", label: t("Rhythm & dialogue") },
    ],
  },
  {
    label: t("Story"),
    tabs: [
      { id: "structure", label: t("Structure & tags") },
      { id: "balance", label: t("POV & cast") },
      { id: "dialogue", label: t("Voices") },
      { id: "continuity", label: t("Continuity") },
    ],
  },
  { label: t("Line notes"), tabs: [{ id: "notes", label: t("Line notes"), count: noteCount }] },
  { label: t("History"), tabs: [{ id: "history", label: t("History") }] },
];

const GROUPS: FindingGroup[] = ["repetition", "style", "rhythm", "dialogue", "narrative", "grammar"];

export function InsightsView() {
  const studio = useStudio();
  const tab = useInsightsTab();
  const setTab = insightsAtTab;
  const [scope, setScope] = useState<string>("book");
  // Arriving from a highlight's "See it in Line notes": open that tab.
  useEffect(() => {
    if (studio.noteFocus) {
      insightsAtTab("notes");
      setScope("book");
    }
  }, [studio.noteFocus]);
  const [scoped, setScoped] = useState<BookStats | null>(null);
  const project = studio.project;

  // A single chapter is analyzed on its own channel so it never cancels the book run.
  useEffect(() => {
    if (scope === "book" || !project) {
      setScoped(null);
      return;
    }
    const chapter = project.chapters.find((item) => item.id === scope);
    if (!chapter) {
      setScope("book");
      return;
    }
    let canceled = false;
    void analyzeStats([{ id: chapter.id, title: chapter.title, prose: studio.texts[chapter.id] ?? "", tagId: chapter.colorTagId }], "scope")
      .then((next) => {
        if (!canceled) setScoped(next);
      })
      .catch(() => undefined);
    return () => {
      canceled = true;
    };
  }, [scope, project, studio.texts]);

  if (!project) return null;
  const stats = scope === "book" ? studio.stats : scoped;
  const order = manuscriptOrder(project);
  const titles = order.map((id) => project.chapters.find((chapter) => chapter.id === id)?.title ?? t("Chapter"));
  const noteCount = studio.findings.filter((finding) => scope === "book" || finding.chapterId === scope).length;

  return (
    <TooltipLayer>
      <div className="insights">
        <div className="insights-head">
          <GroupedTabs label={t("Insights sections")} groups={tabGroups(noteCount)} value={tab} onChange={setTab} />
          {tab !== "history" && tab !== "continuity" && tab !== "balance" && (
          <label className="field-inline">
            {t("Looking at")}
            <select value={scope} onChange={(event) => setScope(event.target.value)}>
              <option value="book">{t("The whole book")}</option>
              {order.map((id, index) => (
                <option key={id} value={id}>
                  {index + 1}. {titles[index]}
                </option>
              ))}
            </select>
          </label>
          )}
          {(studio.statsBusy || studio.analyzing) && <span className="muted small busy-dot">{t("Updating…")}</span>}
        </div>

        {tab === "history" ? (
          <HistoryView />
        ) : tab === "continuity" ? (
          <ContinuityView project={project} />
        ) : tab === "balance" ? (
          <BalanceView project={project} />
        ) : tab === "dialogue" ? (
          <DialogueView project={project} scope={scope} />
        ) : tab === "notes" ? (
          <LineNotes scope={scope} />
        ) : !stats ? (
          <div className="insights-loading">
            <div className="skeleton" />
            <div className="skeleton" />
            <div className="skeleton short" />
          </div>
        ) : stats.totals.words === 0 ? (
          <div className="empty-state">
            <h2>{t("Nothing to measure yet")}</h2>
            <p className="muted">{t("Write a few paragraphs first.")}</p>
          </div>
        ) : (
          <div className="insights-body">
            {tab === "overview" && <Overview stats={stats} project={project} book={scope === "book"} onTab={setTab} />}
            {tab === "words" && <WordChoice stats={stats} titles={scope === "book" ? titles : [stats.chapters[0]?.title ?? ""]} />}
            {tab === "filters" && <Filters stats={stats} titles={scope === "book" ? titles : [stats.chapters[0]?.title ?? ""]} />}
            {tab === "style" && <Style stats={stats} titles={scope === "book" ? titles : [stats.chapters[0]?.title ?? ""]} onTab={setTab} />}
            {tab === "rhythm" && <Rhythm stats={stats} />}
            {tab === "structure" && <Structure stats={stats} project={project} book={scope === "book"} />}
          </div>
        )}
      </div>
    </TooltipLayer>
  );
}

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */

function ShowButton({ terms, label, chapterId }: { terms: string[]; label: string; chapterId?: string }) {
  const actions = useStudioActions();
  return (
    <button
      type="button"
      className="show-button"
      title={t("Highlight {label} in the manuscript", { label })}
      onClick={() => actions.setSpotlight({ label, terms }, { chapterId })}
    >
      <EyeIcon size={14} />{" "}{t("Show")}
    </button>
  );
}

function ExampleList({ examples, needle }: { examples: Example[]; needle?: (example: Example) => string[] }) {
  const studio = useStudio();
  const titleOf = (id: string) => studio.project?.chapters.find((chapter) => chapter.id === id)?.title ?? "";
  if (examples.length === 0) return <p className="muted small">{t("Nothing to show.")}</p>;
  return (
    <ul className="examples">
      {examples.map((example, index) => (
        <li key={index}>
          <button
            type="button"
            onClick={() => {
              const terms = needle?.(example) ?? [];
              if (terms.length) studio.setSpotlight({ label: terms[0], terms }, { chapterId: example.chapterId });
              else studio.selectChapter(example.chapterId, { scroll: true });
            }}
          >
            <q>{example.text}</q>
            <span className="muted small">{titleOf(example.chapterId)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

function Overview({ stats, project, book, onTab }: { stats: BookStats; project: Project; /** The whole book, not one chapter of it. */ book: boolean; onTab: (tab: Tab) => void }) {
  const totals = stats.totals;
  const actions = useStudioActions();
  const hidden = project.dismissedCallouts ?? [];
  const { texts } = useStudio();
  const story = useMemo(() => (book ? storyCallouts(project, texts) : []), [book, project, texts]);
  const words = useMemo(() => buildCallouts(stats, new Set(project.dismissedCallouts ?? [])), [stats, project.dismissedCallouts]);
  const callouts = [...story, ...words];
  return (
    <>
      <div className="tiles">
        <Tile label={t("Words")} value={totals.words.toLocaleString()} note={t("about {readingMinutes} min to read", { readingMinutes: totals.readingMinutes.toLocaleString() })} />
        <Tile label={t("Unique words")} value={totals.uniqueWords.toLocaleString()} note={t("variety score {fmt} / 100", { fmt: fmt(totals.lexicalDiversity, 0) })} />
        <Tile label={t("Average sentence")} value={t("{avgSentence} words", { avgSentence: fmt(totals.avgSentence) })} note={t("{sentences} sentences", { sentences: totals.sentences.toLocaleString() })} />
        <Tile label={t("Reading ease")} value={fmt(totals.readingEase, 0)} note={t("Flesch: {easeLabel} · grade {fmt}", { easeLabel: easeLabel(totals.readingEase), fmt: fmt(totals.grade) })} />
        <Tile label={t("Dialogue")} value={`${fmt(totals.dialoguePct, 0)}%`} note={t("of words are inside quotes")} />
        <Tile label={t("Paragraphs")} value={totals.paragraphs.toLocaleString()} note={t("{fmt} words on average", { fmt: fmt(totals.avgParagraph, 0) })} />
        {stats.chapters.length > 1 && (
          <Tile
            label={t("Average chapter")}
            value={t("{chapters} words", { chapters: fmt(totals.words / stats.chapters.length, 0) })}
            note={t("median {fmt} · {chapters} chapters", { fmt: fmt(quartiles(stats.chapters.map((chapter) => chapter.words))?.median ?? 0, 0), chapters: stats.chapters.length })}
          />
        )}
      </div>

      <Card title={t("Worth a look")} wide>
        {callouts.length === 0 ? (
          <p className="muted">{t("Nothing stands out.")}</p>
        ) : (
          <ul className="callouts">
            {callouts.map((callout) => (
              <li key={callout.key}>
                <div>
                  <p>{callout.text.split("**").map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part))}</p>
                  {callout.detail && <p className="muted small">{callout.detail}</p>}
                </div>
                <div className="row">
                  {callout.terms && <ShowButton terms={callout.terms} label={callout.label ?? callout.terms[0]} />}
                  {callout.tab && (
                    <button type="button" className="ghost small" onClick={() => onTab(callout.tab!)}>
                      {t("Details")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-button small callout-dismiss"
                    aria-label={t("Not useful for this book: hide it")}
                    title={t("Not useful for this book: hide it")}
                    onClick={() => actions.dismissCallout(callout.key)}
                  >
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {hidden.length > 0 && (
          <p className="muted small callout-hidden">
            {tn(hidden.length, "1 suggestion hidden for this book", "{hidden} suggestions hidden for this book", { hidden: hidden.length })} ·{" "}
            <button type="button" className="link-button" onClick={actions.restoreCallouts}>
              {t("Bring back")}
            </button>
          </p>
        )}
      </Card>

      <div className="grid-2">
        <Card title={t("Most used words")} subtitle={t("Common words like the and said left out.")}>
          <BarList
            rows={stats.topWords.slice(0, 10).map((row) => ({ key: row.word, label: row.word, value: row.count, note: t("{fmt} per 1,000 words", { fmt: fmt(row.per1k, 1) }) }))}
            unit={t("times")}
          />
        </Card>
        <Card title={t("Words by tag")}>
          <TagBreakdown stats={stats} project={project} compact />
        </Card>
      </div>
      <AboutNumbers />
    </>
  );
}

/** Where every comparison on these pages comes from. */
function AboutNumbers() {
  return (
    <Card title={t("About these numbers")} wide>
      <dl className="sources">
        {ABOUT_NUMBERS.map(({ term, text }) => (
          <Fragment key={term}>
            <dt>{term}</dt>
            <dd>
              {text.map((part, index) =>
                typeof part === "string" ? (
                  part
                ) : (
                  <a key={index} href={part.href} target="_blank" rel="noreferrer">
                    {part.label}
                  </a>
                ),
              )}
            </dd>
          </Fragment>
        ))}
      </dl>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Word choice                                                         */
/* ------------------------------------------------------------------ */

function WordChoice({ stats, titles }: { stats: BookStats; titles: string[] }) {
  const [includeCommon, setIncludeCommon] = useState(false);
  const top = includeCommon ? stats.topWordsAll : stats.topWords;
  return (
    <>
      <div className="grid-2">
        <Card
          title={t("Most frequent words")}
          subtitle={includeCommon ? t("Every word, including the and and.") : t("With common function words left out.")}
          action={
            <label className="toggle small">
              <input type="checkbox" checked={includeCommon} onChange={(event) => setIncludeCommon(event.target.checked)} />
              {t("Include common words")}
            </label>
          }
        >
          <BarList rows={top.slice(0, 20).map((row) => ({ key: row.word, label: row.word, value: row.count, note: t("{fmt} per 1,000 words", { fmt: fmt(row.per1k, 1) }) }))} unit={t("times")} />
        </Card>
        <Card
          title={t("Frequent unusual words")}
          subtitle={t("At least 4× as often as in {FICTIONNAME}.", { FICTIONNAME: FICTION_NAME })}
        >
          <WordTable
            rows={stats.distinctive}
            titles={titles}
            extra={(row) => {
              const item = row as DistinctiveRow;
              return `${item.listed ? "" : "≥ "}${fmt(item.lift, 0)}×`;
            }}
            extraLabel="vs. fiction"
          />
        </Card>
      </div>
      <UniqueWords stats={stats} />
      <Card
        title={t("Crutch words")}
        subtitle={t("Compared with {FICTIONNAME}.", { FICTIONNAME: FICTION_NAME })}
        wide
      >
        {stats.crutch.length === 0 ? (
          <p className="muted">{t("No crutch words turn up more than once.")}</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("Word")}</th>
                <th>{t("Kind")}</th>
                <th className="num">{t("Uses")}</th>
                <th className="num">{t("Per 1,000")}</th>
                <th>{t("Against fiction")}</th>
                {titles.length > 1 && <th>{t("Across chapters")}</th>}
                <th />
              </tr>
            </thead>
            <tbody>
              {stats.crutch.map((row) => (
                <tr key={row.word}>
                  <td><strong>{row.word}</strong></td>
                  <td className="muted">{stats.crutchByCategory.find((item) => item.category === row.category)?.label}</td>
                  <td className="num">{row.count}</td>
                  <td className="num">{fmt(row.per1k, 2)}</td>
                  <td>
                    <span className="meter-cell">
                      <Meter value={row.per1k} typical={row.norm} label={`${fmt(row.per1k, 2)} per 1,000; published fiction ${row.norm}`} />
                      <span className={row.ratio >= 1.5 ? "ratio over" : "ratio"}>{fmt(row.ratio)}×</span>
                    </span>
                  </td>
                  {titles.length > 1 && <td><Spark values={row.byChapter} labels={titles} /></td>}
                  <td><ShowButton terms={[row.word]} label={`“${row.word}”`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {stats.names.length > 0 && (
        <Card title={t("Names and places")} subtitle={t("Capitalized names and places.")} wide>
          <WordTable rows={stats.names} titles={titles} />
        </Card>
      )}
    </>
  );
}

/** How many unique words to show before asking: a long book has thousands. */
const UNIQUE_SHOWN = 300;

/** Words used exactly once: often typos, a spelling that varies, or a word worth a second look. */
function UniqueWords({ stats }: { stats: BookStats }) {
  const actions = useStudioActions();
  const [chapter, setChapter] = useState(-1);
  const [search, setSearch] = useState("");
  const [all, setAll] = useState(false);
  const { words, vocabulary } = stats.unique;
  const book = stats.chapters.length > 1;
  const needle = search.trim().toLowerCase();
  const shown = useMemo(
    () => words.filter((item) => (chapter < 0 || item.chapter === chapter) && (!needle || item.word.toLowerCase().includes(needle))),
    [words, chapter, needle],
  );
  const share = vocabulary ? Math.round((words.length / vocabulary) * 100) : 0;
  return (
    <Card
      title={t("Unique words")}
      subtitle={book ? t("Words used once in the book. Click one to find it.") : t("Words used once in this chapter. Click one to find it.")}
      wide
    >
      {words.length === 0 ? (
        <p className="muted">{t("Every word turns up at least twice.")}</p>
      ) : (
        <>
          <p className="unique-summary">
            <strong>{words.length.toLocaleString()}</strong> {tnx(words.length, "word shows up only once: {share}% of the {vocabulary} different words you use.", "words show up only once: {share}% of the {vocabulary} different words you use.", { share, vocabulary: vocabulary.toLocaleString() })}
          </p>
          <div className="unique-tools">
            <input type="search" placeholder={t("Find a word")} aria-label={t("Find a unique word")} value={search} onChange={(event) => setSearch(event.target.value)} />
            {book && (
              <select aria-label={t("Chapter")} value={chapter} onChange={(event) => setChapter(Number(event.target.value))}>
                <option value={-1}>{t("All chapters")}</option>
                {stats.chapters.map((item, index) => (
                  <option key={item.id} value={index}>
                    {item.title || t("Chapter {index}", { index: index + 1 })}
                  </option>
                ))}
              </select>
            )}
            {(needle || chapter >= 0) && <span className="muted small">{t("{shown} shown", { shown: shown.length.toLocaleString() })}</span>}
          </div>
          {shown.length === 0 ? (
            <p className="muted small">{t("No unique words match.")}</p>
          ) : (
            <div className="unique-words">
              {(all ? shown : shown.slice(0, UNIQUE_SHOWN)).map((item) => {
                const where = stats.chapters[item.chapter];
                return (
                  <button
                    key={item.word}
                    type="button"
                    className="chip"
                    title={where ? t("In “{title}”. Click to find it.", { title: where.title }) : t("Click to find it.")}
                    onClick={() => actions.setSpotlight({ label: `“${item.word}”`, terms: [item.word] }, { chapterId: where?.id })}
                  >
                    {item.word}
                  </button>
                );
              })}
              {!all && shown.length > UNIQUE_SHOWN && (
                <button type="button" className="link-button small" onClick={() => setAll(true)}>
                  {t("Show all {shown}", { shown: shown.length.toLocaleString() })}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function WordTable({
  rows,
  titles,
  extra,
  extraLabel,
}: {
  rows: WordRow[];
  titles: string[];
  extra?: (row: WordRow) => string;
  extraLabel?: string;
}) {
  if (rows.length === 0) return <p className="muted">{t("Nothing stands out yet.")}</p>;
  return (
    <table className="data-table">
      <thead>
        <tr>
          <th>{t("Word")}</th>
          <th className="num">{t("Uses")}</th>
          {extra && <th className="num">{extraLabel}</th>}
          {titles.length > 1 && <th>{t("Across chapters")}</th>}
          <th />
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.word}>
            <td><strong>{row.word}</strong></td>
            <td className="num">{row.count}</td>
            {extra && <td className="num">{extra(row)}</td>}
            {titles.length > 1 && <td><Spark values={row.byChapter} labels={titles} /></td>}
            <td><ShowButton terms={[row.word]} label={`“${row.word}”`} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ------------------------------------------------------------------ */
/* Filter words                                                        */
/* ------------------------------------------------------------------ */

const FILTER_PAGE = 40;

function Filters({ stats, titles }: { stats: BookStats; titles: string[] }) {
  const actions = useStudioActions();
  const { filters, emotions } = stats;
  const all = filters.count + emotions.count;
  const [kind, setKind] = useState<FilterKind | "all">("all");
  const [shown, setShown] = useState(FILTER_PAGE);
  const spread = novelSpread("filtersPer1k");
  const titleOf = new Map(stats.chapters.map((chapter) => [chapter.id, chapter.title]));
  const kinds = [...filters.kinds, { kind: "emotion" as const, count: emotions.count }];
  const place = new Map(stats.chapters.map((chapter, index) => [chapter.id, index]));
  const words = [...filters.words, ...emotions.words].filter((row) => kind === "all" || row.kind === kind).sort((left, right) => right.count - left.count);
  const examples = [...filters.examples, ...emotions.examples].filter((hit) => kind === "all" || hit.kind === kind).sort((left, right) => place.get(left.chapterId)! - place.get(right.chapterId)!);
  const counted = kind === "all" ? all : kinds.find((item) => item.kind === kind)?.count ?? 0;
  const busiest = [...stats.chapters].sort((left, right) => right.filtersPer1k - left.filtersPer1k)[0];
  const pick = (next: FilterKind | "all") => {
    setKind(next);
    setShown(FILTER_PAGE);
  };
  return (
    <>
      <Card
        title={t("What filter words are")}
        subtitle={t("Saw, heard, felt, and knew can distance the reader.")}
        wide
        action={filters.count > 0 ? <ShowButton terms={filters.words.flatMap((row) => row.phrases)} label={t("filter words")} /> : undefined}
      >
        <div className="tiles">
          <Tile label={t("Filter words")} value={filters.count.toLocaleString()} note="in narration; dialogue is left out" />
          <Tile label={t("Per 1,000 words of narration")} value={fmt(filters.per1k)} note={spread ? t("novels: {fmt} to {fmt2}", { fmt: fmt(spread.p25), fmt2: fmt(spread.p75) }) : undefined} />
          <Tile label={t("Used most")} value={filters.words[0] ? `“${filters.words[0].word}”` : "None"} note={filters.words[0] ? tn(filters.words[0].count, "once", "{count} times", { count: filters.words[0].count.toLocaleString() }) : undefined} />
          {titles.length > 1 && busiest && busiest.filtersPer1k > 0 && <Tile label={t("Most in")} value={busiest.title} note={t("{fmt} per 1,000 words of narration", { fmt: fmt(busiest.filtersPer1k) })} />}
          <Tile label={t("Telling emotions")} value={emotions.count.toLocaleString()} note={emotions.words[0] ? `${fmt(emotions.per1k)} per 1,000; most often “${emotions.words[0].word}”` : undefined} />
        </div>
        {spread && <p className="muted small">{spreadSentence(spread, t(" per 1,000 words of narration"))}</p>}
      </Card>
      {all > 0 && (
        <>
          <div className="chip-row" role="group" aria-label={t("Kind of filter word")}>
            <button type="button" className={kind === "all" ? "chip on" : "chip"} aria-pressed={kind === "all"} onClick={() => pick("all")}>
              {t("All")}{" "}<span className="count">{all.toLocaleString()}</span>
            </button>
            {kinds.map((item) => (
              <button key={item.kind} type="button" className={kind === item.kind ? "chip on" : "chip"} aria-pressed={kind === item.kind} disabled={item.count === 0} onClick={() => pick(item.kind)}>
                {FILTER_KINDS[item.kind].label} <span className="count">{item.count.toLocaleString()}</span>
              </button>
            ))}
          </div>
          {kind !== "all" && (
            <Card title={FILTER_KINDS[kind].label} subtitle={FILTER_KINDS[kind].tip} wide>
              <p className="rewrite"><span className="muted">{kind === "emotion" ? t("Told") : t("Filtered")}</span> {FILTER_KINDS[kind].before}</p>
              <p className="rewrite"><span className="muted">{kind === "emotion" ? t("Shown") : t("Direct")}</span> {FILTER_KINDS[kind].after}</p>
            </Card>
          )}
          <Card
            title={t("By word")}
            subtitle={kind === "emotion" ? undefined : t("Each verb with all its forms.")}
            wide
            action={kind === "emotion" ? <ShowButton terms={emotions.words.flatMap((row) => row.phrases)} label={t("telling emotions")} /> : undefined}
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t("Word")}</th>
                  <th>{t("Kind")}</th>
                  <th className="num">{t("Uses")}</th>
                  <th className="num">{t("Per 1,000")}</th>
                  {kind !== "emotion" && <th>{t("Against fiction")}</th>}
                  {titles.length > 1 && <th>{t("Across chapters")}</th>}
                  <th />
                </tr>
              </thead>
              <tbody>
                {words.map((row) => (
                  <tr key={row.word}>
                    <td><strong>{row.word}</strong></td>
                    <td className="muted">{FILTER_KINDS[row.kind].label}</td>
                    <td className="num">{row.count}</td>
                    <td className="num">{fmt(row.per1k, 2)}</td>
                    {/* How often fiction uses "angry" at all says nothing about how often it tells. */}
                    {kind !== "emotion" && (
                      <td>
                        {row.kind !== "emotion" && (
                          <span className="meter-cell">
                            <Meter value={row.per1k} typical={row.norm} label={`${fmt(row.per1k, 2)} per 1,000; published fiction ${row.norm}`} />
                            <span className={row.ratio >= 1.5 && row.count >= 3 ? "ratio over" : "ratio"}>{fmt(row.ratio)}×</span>
                          </span>
                        )}
                      </td>
                    )}
                    {titles.length > 1 && <td><Spark values={row.byChapter} labels={titles} /></td>}
                    <td><ShowButton terms={row.phrases} label={row.kind === "emotion" ? t("“{word}” told", { word: row.word }) : t("“{word}” as a filter", { word: row.word })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card title={t("Every one, in its sentence")} wide>
            <ul className="examples">
              {examples.slice(0, shown).map((hit, index) => (
                <li key={index}>
                  <button type="button" onClick={() => actions.setSpotlight({ label: `“${hit.text.slice(hit.from, hit.to)}”`, terms: [hit.text.replace(/^…|…$/g, "")] }, { chapterId: hit.chapterId })}>
                    <q>
                      {hit.text.slice(0, hit.from)}
                      <mark>{hit.text.slice(hit.from, hit.to)}</mark>
                      {hit.text.slice(hit.to)}
                    </q>
                    <span className="muted small">{titleOf.get(hit.chapterId)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {examples.length > shown && (
              <button type="button" className="ghost small" onClick={() => setShown(shown + 100)}>
                {t("Show more ({examples} left)", { examples: (examples.length - shown).toLocaleString() })}
              </button>
            )}
            {counted > examples.length && examples.length <= shown && (
              <p className="muted small">{tx("Long chapters list their first {MAXFILTEREXAMPLES}.", { MAXFILTEREXAMPLES: MAX_FILTER_EXAMPLES })}</p>
            )}
          </Card>
          {titles.length > 1 && <PacingTable stats={stats} columns={["filtersPer1k", "dialoguePct"]} title={t("Filter words by chapter")} />}
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Style                                                               */
/* ------------------------------------------------------------------ */

function Style({ stats, titles, onTab }: { stats: BookStats; titles: string[]; onTab: (tab: Tab) => void }) {
  return (
    <>
      <Card
        title={t("Habits by kind")}
        subtitle={t("Per 1,000 words, compared with {FICTIONNAME}.", { FICTIONNAME: FICTION_NAME })}
        wide
      >
        <div className="habit-list">
          {stats.crutchByCategory.map((item) => (
            <div key={item.category} className="habit">
              <div className="habit-name">
                <strong>{item.label}</strong>
                <span className="muted small">{item.tip}</span>
              </div>
              <span className="meter-cell">
                <Meter value={item.per1k} typical={item.norm} label={`${item.label}: ${fmt(item.per1k, 1)} per 1,000; published fiction ${item.norm}`} />
                <span className={item.per1k > item.norm * 1.5 ? "ratio over" : "ratio"}>{fmt(item.per1k, 1)}</span>
              </span>
              {item.words.length > 0 ? (
                <ShowButton terms={item.words} label={item.label.toLowerCase()} />
              ) : (
                <span className="muted small">{t("none")}</span>
              )}
            </div>
          ))}
        </div>
        <p className="muted small">
          {t("Saw, felt, heard, and knew are on ")}
          <button type="button" className="link-button" onClick={() => onTab("filters")}>
            {t("Filter words")}
          </button>
          .
        </p>
      </Card>
      <div className="grid-2">
        <Card title={t("Adverbs")} subtitle={t("{count} words ending in -ly, {fmt} per 1,000 words.", { count: stats.adverbs.count.toLocaleString(), fmt: fmt(stats.adverbs.per1k) })}>
          <BarList
            rows={stats.adverbs.top.slice(0, 12).map((row) => ({ key: row.word, label: row.word, value: row.count }))}
            unit={t("times")}
          />
          {stats.adverbs.top.length > 0 && (
            <ShowButton terms={stats.adverbs.top.map((row) => row.word)} label={t("-ly adverbs")} />
          )}
        </Card>
        <Card title={t("Possible passive voice")} subtitle={t("{count} found, {fmt} per 1,000 words. A form of “to be” followed by a past participle.", { count: stats.passive.count.toLocaleString(), fmt: fmt(stats.passive.per1k) })}>
          <ExampleList examples={stats.passive.examples} />
        </Card>
      </div>
      <div className="grid-2">
        <Card title={t("Repeated phrases")} subtitle={t("Runs of three or four words that recur.")}>
          {stats.phrases.length === 0 ? (
            <p className="muted">{t("No phrase repeats often enough to flag.")}</p>
          ) : (
            <table className="data-table">
              <tbody>
                {stats.phrases.map((row) => (
                  <tr key={row.phrase}>
                    <td>“{row.phrase}”</td>
                    <td className="num">{row.count}×</td>
                    <td><ShowButton terms={[row.phrase]} label={`“${row.phrase}”`} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title={t("Echoes")} subtitle={t("The same word again within about {ECHOWINDOW} words: {count} times in all. Names are listed separately.", { ECHOWINDOW: ECHO_WINDOW, count: stats.echoes.count.toLocaleString() })}>
          {stats.echoes.top.length === 0 ? <p className="muted">{t("No close repeats.")}</p> : <EchoTable rows={stats.echoes.top} />}
          {stats.echoes.names.top.length > 0 && (
            <details className="name-echoes">
              <summary>
                {t("Names close together")}{" "}<span className="muted small">{t("{count} times", { count: stats.echoes.names.count.toLocaleString() })}</span>
              </summary>
              <p className="muted small">{tx("Counted when a name returns within {NAMEECHOWINDOW} words.", { NAMEECHOWINDOW: NAME_ECHO_WINDOW })}</p>
              <EchoTable rows={stats.echoes.names.top} />
            </details>
          )}
        </Card>
      </div>
      {titles.length > 1 && <PacingTable stats={stats} columns={["adverbsPer1k", "passivePer1k", "filtersPer1k", "crutchPer1k"]} title={t("Style by chapter")} />}
    </>
  );
}

function EchoTable({ rows }: { rows: EchoRow[] }) {
  return (
    <table className="data-table">
      <tbody>
        {rows.map((row) => (
          <tr key={row.word}>
            <td><strong>{row.word}</strong></td>
            <td className="num">{row.count}×</td>
            <td className="muted small ellipsis">{row.examples[0]?.text}</td>
            <td><ShowButton terms={[row.word]} label={`“${row.word}”`} chapterId={row.examples[0]?.chapterId} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ------------------------------------------------------------------ */
/* Rhythm & dialogue                                                   */
/* ------------------------------------------------------------------ */

function Rhythm({ stats }: { stats: BookStats }) {
  const rhythm = stats.rhythm;
  const total = rhythm.histogram.reduce((sum, bucket) => sum + bucket.count, 0);
  return (
    <>
      <div className="tiles">
        <Tile label={t("Average sentence")} value={t("{avgSentence} words", { avgSentence: fmt(stats.totals.avgSentence) })} note={t("shortest {shortest}, longest {longest}", { shortest: rhythm.shortest, longest: rhythm.longest })} />
        <Tile
          label={t("Length variety")}
          value={fmt(rhythm.variety, 2)}
          note={rhythm.variety >= 0.6 ? t("Lively mix of lengths") : rhythm.variety >= 0.45 ? t("A healthy mix") : t("Fairly even, could vary more")}
        />
        <Tile label={t("Questions")} value={stats.totals.questions.toLocaleString()} note={t("{exclamations} exclamations", { exclamations: stats.totals.exclamations.toLocaleString() })} />
        <Tile label={t("Dialogue")} value={`${fmt(stats.totals.dialoguePct, 0)}%`} note={t("{tags} speech tags found", { tags: stats.dialogue.tags.toLocaleString() })} />
      </div>
      <div className="grid-2">
        <Card title={t("Sentence lengths")} subtitle={t("Sentences by length, in words.")}>
          <Columns
            caption={t("Sentences by length in words")}
            items={rhythm.histogram.map((bucket) => ({
              key: bucket.label,
              label: bucket.label,
              value: bucket.count,
              detail: total ? `${Math.round((bucket.count / total) * 100)}% of sentences` : undefined,
            }))}
            labelEvery={1}
          />
        </Card>
        <Card title={t("How sentences begin")} subtitle={t("The most common first words.")}>
          <BarList
            rows={stats.starters.slice(0, 8).map((row) => ({ key: row.word, label: row.word, value: row.share, note: t("{count} sentences", { count: row.count }) }))}
            format={(value) => `${fmt(value, 1)}%`}
          />
        </Card>
      </div>
      <div className="grid-2">
        <Card title={t("Same opening, back to back")} subtitle={t("Three or more in a row with the same first word.")}>
          {stats.starterRuns.length === 0 ? (
            <p className="muted">{t("None found.")}</p>
          ) : (
            <ExampleList
              examples={stats.starterRuns.map((run) => ({ chapterId: run.example.chapterId, text: `${run.length}× “${run.word}”: ${run.example.text}` }))}
            />
          )}
        </Card>
        <Card title={t("Long sentences")} subtitle={t("35 words or more.")}>
          <ExampleList examples={rhythm.longSentences} />
        </Card>
      </div>
      <div className="grid-2">
        <Card title={t("Speech tags")} subtitle={`${fmt(stats.dialogue.plainShare, 0)}% are plain said or asked.`}>
          {stats.dialogue.topTags.length === 0 ? (
            <p className="muted">{t("No speech tags found.")}</p>
          ) : (
            <BarList rows={stats.dialogue.topTags.map((row) => ({ key: row.word, label: row.word, value: row.count }))} unit={t("times")} />
          )}
        </Card>
        <Card title={t("Tags with adverbs")} subtitle={t("“She said quietly.”")}>
          <ExampleList examples={stats.dialogue.adverbTags} />
        </Card>
      </div>
      {rhythm.flatRuns.length > 0 && (
        <Card title={t("Flat stretches")} subtitle={t("Four or more in a row of nearly the same length.")} wide>
          <ExampleList examples={rhythm.flatRuns} />
        </Card>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Structure & tags                                                    */
/* ------------------------------------------------------------------ */

function TagBreakdown({ stats, project, compact }: { stats: BookStats; project: Project; compact?: boolean }) {
  const [asTable, setAsTable] = useState(false);
  const groups = useMemo(() => tagGroups(stats, project), [stats, project]);
  const total = groups.reduce((sum, group) => sum + group.words, 0);
  const tagged = groups.filter((group) => group.tag).length;
  if (tagged === 0) {
    return (
      <p className="muted">
        {t("Tag chapters in the Outline to see this.")}
      </p>
    );
  }
  const rows: BarRow[] = groups.map((group) => ({
    key: group.tag?.id ?? "none",
    label: (
      <span className="legend-label">
        <span className="legend-swatch" style={{ background: group.tag?.hex ?? NO_TAG_COLOR }} />
        {group.tag?.name ?? t("No tag")}
      </span>
    ),
    value: group.words,
    color: group.tag?.hex ?? NO_TAG_COLOR,
    note: `${many(group.chapters, "chapter")} · ${total ? Math.round((group.words / total) * 100) : 0}%`,
  }));
  // The pie keeps to six slices; the rest fold into Other so every slice stays readable.
  const top = groups.slice(0, groups.length > 7 ? 6 : 7);
  const rest = groups.slice(top.length);
  const slices: Slice[] = top.map((group) => ({
    key: group.tag?.id ?? "none",
    label: group.tag?.name ?? t("No tag"),
    value: group.words,
    color: group.tag?.hex ?? NO_TAG_COLOR,
  }));
  if (rest.length) slices.push({ key: "other", label: t("Other ({rest})", { rest: rest.length }), value: rest.reduce((sum, group) => sum + group.words, 0), color: "#5f646c" });

  const toggle = (
    <button type="button" className="ghost small" onClick={() => setAsTable((value) => !value)} aria-pressed={asTable}>
      <TableIcon size={14} /> {asTable ? t("Show charts") : t("Show table")}
    </button>
  );

  if (asTable) {
    return (
      <>
        <div className="card-tools">{toggle}</div>
        <table className="data-table">
          <thead>
            <tr>
              <th>{t("Tag")}</th>
              <th className="num">{t("Chapters")}</th>
              <th className="num">{t("Words")}</th>
              <th className="num">{t("Share")}</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <tr key={group.tag?.id ?? "none"}>
                <td>
                  <span className="legend-label">
                    <span className="legend-swatch" style={{ background: group.tag?.hex ?? NO_TAG_COLOR }} />
                    {group.tag?.name ?? t("No tag")}
                  </span>
                </td>
                <td className="num">{group.chapters}</td>
                <td className="num">{group.words.toLocaleString()}</td>
                <td className="num">{total ? `${fmt((group.words / total) * 100, 1)}%` : "0%"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </>
    );
  }

  return (
    <>
      <div className="card-tools">{toggle}</div>
      <div className={compact ? "tag-charts compact" : "tag-charts"}>
        <div className="tag-pie">
          <Donut slices={slices} centerValue={total.toLocaleString()} centerLabel="words" size={compact ? 160 : 200} />
          <ul className="legend">
            {slices.map((slice) => (
              <li key={slice.key}>
                <span className="legend-swatch" style={{ background: slice.color }} />
                <span>{slice.label}</span>
                <span className="muted">{total ? Math.round((slice.value / total) * 100) : 0}%</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="tag-bars">
          <BarList rows={rows} unit={t("words")} />
        </div>
      </div>
    </>
  );
}

/**
 * Words per chapter against two yardsticks: this manuscript's usual chapter
 * (see analysis/chapterLength) and, if picked, the chapter lengths of a genre
 * in the Gutenberg sample.
 */
function ChapterLengths({ stats, project, tagHex }: { stats: BookStats; project: Project; tagHex: (id: string | null) => string }) {
  const actions = useStudioActions();
  const { texts } = useStudio();
  const words = stats.chapters.map((chapter) => chapter.words);
  const own = quartiles(words.filter((value) => value >= STARTED_WORDS));
  const genreId = project.analysisGenre && genreSummary(project.analysisGenre) ? project.analysisGenre : "";
  const genre = genreSummary(genreId)?.chapterWords ?? null;
  const genreLabel = GENRES.find((item) => item.id === genreId)?.label ?? "";
  // Null while the book is too small to judge; then nothing is flagged.
  const norm = lengthNorm(words);

  const structure = pacingStructure(project);
  const turns = structure ? turningPoints(structure, project, stats.chapters, sceneStarts(texts)) : [];
  const rooms = turnRooms(turns, project, stats.chapters, sceneStarts(texts));
  const roomNote = (name: string) => {
    const room = rooms.get(name);
    return room ? t(". Its {of} is {fmt} words, and your usual one is {fmt2}", { of: room.of, fmt: fmt(room.words, 0), fmt2: fmt(room.usual, 0) }) : "";
  };
  const acts = actShares(project, new Map(stats.chapters.map((chapter) => [chapter.id, chapter.words])));
  const flags = lengthRows(stats.chapters, genre).filter((flag) => flag.book || flag.genre);

  const bands: ColumnBand[] = [];
  if (norm) bands.push({ from: norm.low, to: norm.high, label: t("Usual for this book"), tone: "book" });
  if (genre) bands.push({ from: genre.p25, to: genre.p75, label: t("Middle half of {genreLabel} chapters", { genreLabel: genreLabel.toLowerCase() }), tone: "genre" });

  return (
    <Card
      title={t("Chapter lengths")}
      subtitle={t("Words per chapter.")}
      wide
      action={
        <div className="row">
        <StructurePick project={project} />
        <label className="field-inline small">
          {t("Compare with")}
          <select
            value={genreId}
            onChange={(event) => {
              const value = event.target.value || undefined;
              actions.changeProject((current) => ({ ...current, analysisGenre: value }), { label: t("changing the comparison genre") });
            }}
          >
            <option value="">{t("This book only")}</option>
            {GENRES.map((item) => (
              <option key={item.id} value={item.id}>
                {tx("{label} novels", { label: item.label })}
              </option>
            ))}
          </select>
        </label>
        </div>
      }
    >
      <Columns
        caption={t("Words per chapter")}
        height={210}
        marks={turns.map((turn) => ({ key: turn.name, pinned: turn.own?.pinned, label: turn.name, at: (turn.own ?? turn).index + (turn.own ?? turn).into, title: turn.own ? `${turn.name}: ${fmt(turn.own.at, 0)}% of the way through, usually about ${turn.at}%${roomNote(turn.name)}` : `${turn.name}: usually about ${turn.at}% of the way through` })).sort((left, right) => left.at - right.at)}
        bands={bands}
        items={stats.chapters.map((chapter, index) => ({
          key: chapter.id,
          label: String(index + 1),
          value: chapter.words,
          color: tagHex(chapter.tagId),
          detail: chapter.title,
        }))}
        onSelect={(item) => actions.selectChapter(item.key, { scroll: true })}
      />
      <div className="length-summary">
        {own && (
          <p>
            <span className="legend-swatch book" aria-hidden="true" /> <strong>{t("Your typical chapter")}</strong>{" "}{tx("is {fmt} words (average {fmt2}).", { fmt: fmt(norm?.typical ?? own.median, 0), fmt2: fmt(own.mean, 0) })}
            {norm
              ? ` The shaded band is the usual range, ${fmt(norm.low, 0)}–${fmt(norm.high, 0)} words; chapters outside it are flagged${flags.some((flag) => flag.book) ? "." : "; none are right now."}`
              : t(" Chapters are not flagged until the book has {MINCHAPTERS} chapters of 300 words or more and {MINBOOKWORDS} words in all.", { MINCHAPTERS: MIN_CHAPTERS, MINBOOKWORDS: MIN_BOOK_WORDS.toLocaleString() })}
          </p>
        )}
        {genre && (
          <p>
            <span className="legend-swatch genre" aria-hidden="true" /> <strong>{tx("{genreLabel} novels", { genreLabel })}</strong>{" "}{tx("in the Gutenberg sample: median {fmt} words, middle half {fmt2}–{fmt3} ({n} chapters from {booksWithChapters} books).", { fmt: fmt(genre.median, 0), fmt2: fmt(genre.p25, 0), fmt3: fmt(genre.p75, 0), n: genre.n.toLocaleString(), booksWithChapters: genreSummary(genreId)?.booksWithChapters })}
          </p>
        )}
      </div>
      {structure && turns.length > 0 && (
        <>
          <h4>{structure.name}</h4>
          <p className="muted small">{t("Rules of thumb, not targets.")}</p>
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("Turning point")}</th>
                <th className="num">{t("Usually at")}</th>
                <th className="num">{t("Word")}</th>
                <th>{t("Falls in")}</th>
                <th className="num">{t("Yours")}</th>
                <th>{t("Where")}</th>
                {rooms.size > 0 && <th className="num">{t("Room")}</th>}
              </tr>
            </thead>
            <tbody>
              {turns.map((turn) => (
                <tr key={turn.name}>
                  <td>{turn.name}</td>
                  <td className="num">{turn.at}%</td>
                  <td className="num">{turn.word.toLocaleString()}</td>
                  <td>
                    <button type="button" className="link-button" onClick={() => actions.selectChapter(turn.chapterId, { scroll: true })}>
                      {turn.index + 1}. {stats.chapters[turn.index].title}
                    </button>{" "}
                    <span className="muted">{turn.into < 0.34 ? t("early on") : turn.into > 0.66 ? t("near the end") : t("in the middle")}</span>
                  </td>
                  <td className="num">
                    {turn.own && (
                      <button type="button" className="link-button" onClick={() => actions.selectChapter(turn.own!.chapterId, { scroll: true })}>
                        {fmt(turn.own.at, 0)}%
                      </button>
                    )}
                  </td>
                  <td>
                    <TurnPick project={project} structureId={structure.id} turn={turn} />
                  </td>
                  {rooms.size > 0 && (
                    <td className="num turn-room" title={roomNote(turn.name).slice(2) || undefined}>
                      {rooms.get(turn.name)?.short && <span className="length-tag short">{tx("Short {of}", { of: rooms.get(turn.name)!.of })}</span>} {rooms.has(turn.name) && t("{words} words", { words: rooms.get(turn.name)!.words.toLocaleString() })}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {acts.length > 1 && (
        <>
          <h4>{t("Acts")}</h4>
          <BarList rows={acts.map((act) => ({ key: act.id, label: act.title, value: act.share, note: t("{words} words, starting {from}% of the way through", { words: act.words.toLocaleString(), from: fmt(act.from, 0) }) }))} format={(share) => `${fmt(share * 100, 0)}%`} max={1} />
        </>
      )}
      {flags.length > 0 && (
        <table className="data-table length-flags">
          <thead>
            <tr>
              <th>{t("Chapter")}</th>
              <th className="num">{t("Words")}</th>
              <th>{t("For this book")}</th>
              {genre && <th>{tx("For {genreLabel}", { genreLabel: genreLabel.toLowerCase() })}</th>}
            </tr>
          </thead>
          <tbody>
            {flags.map((flag) => (
              <tr key={flag.id}>
                <td>
                  <button type="button" className="link-button" onClick={() => actions.selectChapter(flag.id, { scroll: true })}>
                    {flag.index + 1}. {flag.title}
                  </button>
                </td>
                <td className="num">{flag.words.toLocaleString()}</td>
                <td>{flag.book ? <span className={`length-tag ${flag.book}`}>{flag.far ? tx("Very {x} for this book", { x: flag.book === "short" ? (flag.far ? t("short") : t("Short")) : flag.far ? t("long") : t("Long") }) : tx("{x} for this book", { x: flag.book === "short" ? (flag.far ? t("short") : t("Short")) : flag.far ? t("long") : t("Long") })}</span> : <span className="muted">{t("Typical")}</span>}</td>
                {genre && (
                  <td>
                    {flag.genre ? (
                      <span className={`length-tag ${flag.genre}`}>{flag.genre === "short" ? tx("Shorter than 90% of {genreLabel} chapters", { genreLabel: genreLabel.toLowerCase() }) : tx("Longer than 90% of {genreLabel} chapters", { genreLabel: genreLabel.toLowerCase() })}</span>
                    ) : (
                      <span className="muted">{t("Within range")}</span>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function Structure({ stats, project, book }: { stats: BookStats; project: Project; book: boolean }) {
  const tagHex = (id: string | null) => project.colorTags.find((tag) => tag.id === id)?.hex ?? NO_TAG_COLOR;
  return (
    <>
      <Card title={t("Words by tag")} wide>
        <TagBreakdown stats={stats} project={project} />
      </Card>
      {book && <SystemBoxes project={project} />}
      {book && stats.chapters.length > 1 && (
        <>
          <ChapterLengths stats={stats} project={project} tagHex={tagHex} />
          <PacingTable stats={stats} columns={["words", "avgSentence", "dialoguePct", "grade"]} title={t("Pacing by chapter")} />
        </>
      )}
    </>
  );
}

/** For books with game windows in them: how much of each chapter they take. */
function SystemBoxes({ project }: { project: Project }) {
  const studio = useStudio();
  const shares = useMemo(
    () => manuscriptOrder(project).map((id, index) => ({ id, label: `${index + 1}. ${project.chapters.find((chapter) => chapter.id === id)?.title || t("Untitled chapter")}`, ...systemShare(studio.texts[id] ?? "", countWords) })),
    [project.chapters, project.acts, studio.texts], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const system = shares.reduce((sum, chapter) => sum + chapter.system, 0);
  if (!system) return null;
  const words = shares.reduce((sum, chapter) => sum + chapter.words, 0);
  const percent = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);
  const say = (value: number) => (value > 0 && value < 1 ? "under 1%" : `${Math.round(value)}%`);
  return (
    <Card title={t("System boxes and prose")} subtitle={t("{system} words in system boxes and {words} of prose: {say} of the book.", { system: system.toLocaleString(), words: (words - system).toLocaleString(), say: say(percent(system, words)) })} wide>
      <Columns
        items={shares.map((chapter) => ({ key: chapter.id, label: chapter.label, value: percent(chapter.system, chapter.words), detail: t("{system} of {words} words", { system: chapter.system.toLocaleString(), words: chapter.words.toLocaleString() }) }))}
        format={say}
        height={130}
        onSelect={(item) => studio.selectChapter(item.key, { scroll: true })}
        caption={t("Share of each chapter’s words in system boxes.")}
      />
    </Card>
  );
}

function PacingTable({ stats, columns, title }: { stats: BookStats; columns: SummaryKey[]; title: string }) {
  const actions = useStudioActions();
  const studio = useStudio();
  const [sort, setSort] = useState<{ key: SummaryKey | "order"; desc: boolean }>({ key: "order", desc: false });
  const tagById = new Map(studio.project?.colorTags.map((tag) => [tag.id, tag]) ?? []);
  const rows = stats.chapters.map((chapter, index) => ({ chapter, index }));
  if (sort.key !== "order") {
    const key = sort.key;
    rows.sort((left, right) => (sort.desc ? right.chapter[key] - left.chapter[key] : left.chapter[key] - right.chapter[key]));
  }
  const maxOf = (key: SummaryKey) => Math.max(1, ...stats.chapters.map((chapter) => chapter[key]));
  const header = (key: SummaryKey | "order", label: string, numeric = true) => (
    <th key={key} className={numeric ? "num" : undefined} aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}>
      <button type="button" className="sort" onClick={() => setSort({ key, desc: sort.key === key ? !sort.desc : key !== "order" })}>
        {label}
        {sort.key === key ? (sort.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );
  return (
    <Card title={title} wide>
      <div className="table-scroll">
        <table className="data-table pacing">
          <thead>
            <tr>
              {header("order", "Chapter", false)}
              {columns.map((key) => header(key, SUMMARY_LABELS[key]))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ chapter, index }) => {
              const tag = chapter.tagId ? tagById.get(chapter.tagId) : undefined;
              return (
                <tr key={chapter.id}>
                  <td>
                    <button type="button" className="row-link" onClick={() => actions.selectChapter(chapter.id, { scroll: true })}>
                      <span className="legend-swatch" style={{ background: tag?.hex ?? "transparent" }} />
                      {index + 1}. {chapter.title}
                    </button>
                  </td>
                  {columns.map((key) => (
                    <td key={key} className="num">
                      <span className="cell-bar" style={{ width: `${(chapter[key] / maxOf(key)) * 100}%` }} />
                      <span className="cell-value">{fmt(chapter[key], key === "words" ? 0 : 1)}</span>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Blue Pencil line notes                                              */
/* ------------------------------------------------------------------ */

const MOST_SHOWN = 400;

function LineNotes({ scope }: { scope: string }) {
  const studio = useStudio();
  const findings = studio.findings.filter((finding) => scope === "book" || finding.chapterId === scope);
  const visible = findings.filter((finding) => studio.groups[finding.group]);
  /** As many as the page can take, from a little before the note the writer came from when it is further on. */
  const from = Math.max(0, visible.findIndex((finding) => finding.id === studio.noteFocus?.id) - MOST_SHOWN + 20);
  const shown = visible.slice(from, from + MOST_SHOWN);
  const countFor = (group: FindingGroup) => findings.filter((finding) => finding.group === group).length;
  const focus = studio.noteFocus;
  const [flashId, setFlashId] = useState<string | null>(null);

  // Scroll to the note the writer came from, and flash it.
  useEffect(() => {
    if (!focus) return;
    const timer = window.setTimeout(() => {
      document.getElementById(`note-${focus.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      setFlashId(focus.id);
    }, 60);
    const clear = window.setTimeout(() => setFlashId(null), 2400);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clear);
    };
  }, [focus]);

  return (
    <div className="insights-body">
      <Card title={countFor("grammar") ? t("Line notes from Blue Pencil and LanguageTool") : t("Line notes from Blue Pencil")} wide>
        <div className="chip-row" role="group" aria-label={t("Note kinds")}>
          {GROUPS.filter((group) => group !== "grammar" || countFor(group) > 0).map((group) => (
            <button
              key={group}
              type="button"
              className={studio.groups[group] ? "chip on" : "chip"}
              aria-pressed={studio.groups[group]}
              title={studio.groups[group] ? t("Hide {x} notes", { x: GROUP_LABELS[group].toLowerCase() }) : t("Show {x} notes", { x: GROUP_LABELS[group].toLowerCase() })}
              onClick={() => studio.toggleGroup(group)}
            >
              <span className="note-dot" style={{ ["--note" as string]: GROUP_COLORS[group] }} aria-hidden="true" />
              {GROUP_LABELS[group]} <span className="count">{countFor(group)}</span>
            </button>
          ))}
          {studio.dismissedCount > 0 && (
            <button type="button" className="link-button restore" onClick={studio.restoreNotes}>
              {tx("{dismissedCount} dismissed · Bring back", { dismissedCount: studio.dismissedCount })}
            </button>
          )}
        </div>
        {studio.analysisError && <p className="banner">{studio.analysisError}</p>}
        {studio.analysisNote && <p className="muted small">{studio.analysisNote}</p>}
        {studio.analyzing && findings.length === 0 ? (
          <p className="muted">{t("Reading the book…")}</p>
        ) : visible.length === 0 ? (
          <p className="muted">{findings.length === 0 ? t("No notes left.") : t("No notes of the kinds shown.")}</p>
        ) : (
          <ul className="finding-list">
            {shown.map((finding) => (
              <li
                key={finding.id}
                id={`note-${finding.id}`}
                className={[
                  "finding-row",
                  finding.id === studio.selectedFindingId ? "active" : "",
                  finding.id === flashId ? "flash" : "",
                ].join(" ")}
                style={{ ["--note" as string]: GROUP_COLORS[finding.group] }}
              >
                <button type="button" className="finding" onClick={() => studio.selectFinding(finding)} title={t("Show this in the text")}>
                  <span className="pill">
                    <span className="note-dot" aria-hidden="true" /> {GROUP_LABELS[finding.group]}
                    {finding.label.toLowerCase() === "filter" && t(" · filter word")}
                  </span>
                  <strong>{finding.message}</strong>
                  {finding.excerpt && <q>{finding.excerpt}</q>}
                  {explainNote(finding) && <span className="note-why">{explainNote(finding)}</span>}
                  <span className="muted small">
                    {finding.chapterTitle}
                    {finding.line > 0 && t(" · line {line}", { line: finding.line })}
                  </span>
                </button>
                <button
                  type="button"
                  className="icon-button dismiss"
                  aria-label={t("Dismiss: {message}", { message: finding.message })}
                  title={t("Dismiss this note")}
                  onClick={() => studio.dismissNote(finding)}
                >
                  <CloseIcon size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {visible.length > MOST_SHOWN && <p className="muted small">{tx("Showing {MOSTSHOWN} of {visible} notes.", { MOSTSHOWN: MOST_SHOWN, visible: visible.length.toLocaleString() })}</p>}
      </Card>
    </div>
  );
}
