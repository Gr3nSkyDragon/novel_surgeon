import { useEffect, useMemo, useState, type ReactNode } from "react";
import { GENRES, MODERN, NOVELS, genreSummary, novelSpread, quartiles, spreadSentence } from "../analysis/baselines";
import { MIN_BOOK_WORDS, MIN_CHAPTERS, STARTED_WORDS, lengthFlag, lengthNorm } from "../analysis/chapterLength";
import type { BookStats, ChapterSummary, DistinctiveRow, EchoRow, Example, WordRow } from "../analysis/stats";
import { analyzeStats } from "../analysis/statsClient";
import { ECHO_WINDOW, GROUP_COLORS, GROUP_LABELS, NAME_ECHO_WINDOW, explainNote, type FindingGroup } from "../analysis/types";
import { manuscriptOrder } from "../model/project";
import type { ColorTag, Project } from "../model/types";
import { useStudio, useStudioActions } from "../state/studio";
import { BarList, Columns, Donut, Meter, Spark, TooltipLayer, type BarRow, type ColumnBand, type Slice } from "./charts";
import { Card, Tile } from "./cards";
import { HistoryView } from "./HistoryView";
import { CloseIcon, EyeIcon, TableIcon } from "./Icons";

type Tab = "overview" | "words" | "style" | "rhythm" | "structure" | "notes" | "history";

const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "words", label: "Word choice" },
  { id: "style", label: "Style" },
  { id: "rhythm", label: "Rhythm & dialogue" },
  { id: "structure", label: "Structure & tags" },
  { id: "notes", label: "Line notes" },
  { id: "history", label: "History" },
];

const NO_TAG_COLOR = "#8b8f97";
const GROUPS: FindingGroup[] = ["repetition", "style", "rhythm", "dialogue", "narrative"];

let lastTab: Tab = "overview";

export function InsightsView() {
  const studio = useStudio();
  const [tab, setTabState] = useState<Tab>(lastTab);
  const setTab = (next: Tab) => {
    lastTab = next;
    setTabState(next);
  };
  const [scope, setScope] = useState<string>("book");
  // Arriving from a highlight's "See it in Line notes": open that tab.
  useEffect(() => {
    if (studio.noteFocus) {
      lastTab = "notes";
      setTabState("notes");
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
  const titles = order.map((id) => project.chapters.find((chapter) => chapter.id === id)?.title ?? "Chapter");
  const noteCount = studio.findings.filter((finding) => scope === "book" || finding.chapterId === scope).length;

  return (
    <TooltipLayer>
      <div className="insights">
        <div className="insights-head">
          <div className="tabs" role="tablist" aria-label="Insights sections">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={tab === item.id ? "tab active" : "tab"}
                onClick={() => setTab(item.id)}
              >
                {item.label}
                {item.id === "notes" && noteCount > 0 && <span className="count">{noteCount}</span>}
              </button>
            ))}
          </div>
          {tab !== "history" && (
          <label className="field-inline">
            Looking at
            <select value={scope} onChange={(event) => setScope(event.target.value)}>
              <option value="book">The whole book</option>
              {order.map((id, index) => (
                <option key={id} value={id}>
                  {index + 1}. {titles[index]}
                </option>
              ))}
            </select>
          </label>
          )}
          {(studio.statsBusy || studio.analyzing) && <span className="muted small busy-dot">Updating…</span>}
        </div>

        {tab === "history" ? (
          <HistoryView />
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
            <h2>Nothing to measure yet</h2>
            <p className="muted">Write a few paragraphs and come back. Insights update by themselves as you go.</p>
          </div>
        ) : (
          <div className="insights-body">
            {tab === "overview" && <Overview stats={stats} project={project} onTab={setTab} />}
            {tab === "words" && <WordChoice stats={stats} titles={scope === "book" ? titles : [stats.chapters[0]?.title ?? ""]} />}
            {tab === "style" && <Style stats={stats} titles={scope === "book" ? titles : [stats.chapters[0]?.title ?? ""]} />}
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
      title={`Highlight ${label} in the manuscript`}
      onClick={() => actions.setSpotlight({ label, terms }, { chapterId })}
    >
      <EyeIcon size={14} /> Show
    </button>
  );
}

function ExampleList({ examples, needle }: { examples: Example[]; needle?: (example: Example) => string[] }) {
  const studio = useStudio();
  const titleOf = (id: string) => studio.project?.chapters.find((chapter) => chapter.id === id)?.title ?? "";
  if (examples.length === 0) return <p className="muted small">Nothing to show.</p>;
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

function fmt(value: number, places = 1): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: places, minimumFractionDigits: 0 });
}

/** Flesch's own description bands for his Reading Ease score (Flesch, 1948). */
function easeLabel(ease: number): string {
  if (ease >= 90) return "Very easy";
  if (ease >= 80) return "Easy";
  if (ease >= 70) return "Fairly easy";
  if (ease >= 60) return "Standard";
  if (ease >= 50) return "Fairly difficult";
  if (ease >= 30) return "Difficult";
  return "Very difficult";
}

const FICTION_YEARS = `${MODERN.years[0]}–${MODERN.years[1]}`;
const FICTION_NAME = `published fiction (${FICTION_YEARS})`;

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

type Callout = { key: string; text: ReactNode; detail: string; terms?: string[]; label?: string; tab?: Tab };

function Overview({ stats, project, onTab }: { stats: BookStats; project: Project; onTab: (tab: Tab) => void }) {
  const totals = stats.totals;
  const actions = useStudioActions();
  const hidden = project.dismissedCallouts ?? [];
  const callouts = useMemo(() => buildCallouts(stats, new Set(project.dismissedCallouts ?? [])), [stats, project.dismissedCallouts]);
  return (
    <>
      <div className="tiles">
        <Tile label="Words" value={totals.words.toLocaleString()} note={`about ${totals.readingMinutes.toLocaleString()} min to read`} />
        <Tile label="Unique words" value={totals.uniqueWords.toLocaleString()} note={`variety score ${fmt(totals.lexicalDiversity, 0)} / 100`} />
        <Tile label="Average sentence" value={`${fmt(totals.avgSentence)} words`} note={`${totals.sentences.toLocaleString()} sentences`} />
        <Tile label="Reading ease" value={fmt(totals.readingEase, 0)} note={`Flesch: ${easeLabel(totals.readingEase)} · grade ${fmt(totals.grade)}`} />
        <Tile label="Dialogue" value={`${fmt(totals.dialoguePct, 0)}%`} note="of words are inside quotes" />
        <Tile label="Paragraphs" value={totals.paragraphs.toLocaleString()} note={`${fmt(totals.avgParagraph, 0)} words on average`} />
        {stats.chapters.length > 1 && (
          <Tile
            label="Average chapter"
            value={`${fmt(totals.words / stats.chapters.length, 0)} words`}
            note={`median ${fmt(quartiles(stats.chapters.map((chapter) => chapter.words))?.median ?? 0, 0)} · ${stats.chapters.length} chapters`}
          />
        )}
      </div>

      <Card title="Worth a look" subtitle="The patterns that stand out most in this text. Click Show to see every instance highlighted on the page." wide>
        {callouts.length === 0 ? (
          <p className="muted">{hidden.length ? "Nothing else jumps out." : "Nothing jumps out. Your word choice and rhythm look balanced."}</p>
        ) : (
          <ul className="callouts">
            {callouts.map((callout) => (
              <li key={callout.key}>
                <div>
                  <p>{callout.text}</p>
                  <p className="muted small">{callout.detail}</p>
                </div>
                <div className="row">
                  {callout.terms && <ShowButton terms={callout.terms} label={callout.label ?? callout.terms[0]} />}
                  {callout.tab && (
                    <button type="button" className="ghost small" onClick={() => onTab(callout.tab!)}>
                      Details
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-button small callout-dismiss"
                    aria-label="Not useful for this book: hide it"
                    title="Not useful for this book: hide it"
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
            {hidden.length === 1 ? "1 suggestion hidden for this book" : `${hidden.length} suggestions hidden for this book`} ·{" "}
            <button type="button" className="link-button" onClick={actions.restoreCallouts}>
              Bring back
            </button>
          </p>
        )}
      </Card>

      <div className="grid-2">
        <Card title="Most used words" subtitle="Common words like the and said left out.">
          <BarList
            rows={stats.topWords.slice(0, 10).map((row) => ({ key: row.word, label: row.word, value: row.count, note: `${fmt(row.per1k, 1)} per 1,000 words` }))}
            unit="times"
          />
        </Card>
        <Card title="Words by tag" subtitle="How your tagged chapters share the book.">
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
    <Card title="About these numbers" subtitle="What is counted in your book, and what it is compared with." wide>
      <dl className="sources">
        <dt>Your counts</dt>
        <dd>Words, sentences, dialogue, adverbs, passives and repeats are counted directly in your text. Passive voice and -ly adverbs are found by pattern, so treat them as likely, not certain.</dd>
        <dt>Word rates in published fiction</dt>
        <dd>
          Every “× its rate in published fiction” figure, crutch-word comparison and unusual-word score compares you with{" "}
          <a href={MODERN.url} target="_blank" rel="noreferrer">Google Books Ngram</a>, English Fiction corpus: {fmt(MODERN.wordTokens / 1e9, 0)} billion words from novels published {FICTION_YEARS} ({MODERN.license}). Google splits contractions (didn’t → did not), so its rates run about 2% low next to yours.
        </dd>
        <dt>Novel ranges</dt>
        <dd>
          Chapter lengths, sentence length, dialogue share and the adverb and passive ranges come from {NOVELS.books} public-domain novels from{" "}
          <a href={NOVELS.url} target="_blank" rel="noreferrer">Project Gutenberg</a>, chosen by genre and measured with this same code. {NOVELS.caveat}
        </dd>
        <dt>Reading ease and grade</dt>
        <dd>The Flesch Reading Ease and Flesch–Kincaid Grade formulas (Flesch, 1948; Kincaid et al., 1975), with the labels Flesch published. Syllables are counted by spelling rules, which are close for most words but not exact.</dd>
        <dt>Chapter length flags</dt>
        <dd>
          A chapter is “short” or “long for this book” when it is more than 40% away from your median chapter, and “very” when it is about a third of that length or over twice it. The cutoffs are a rule of thumb chosen for Novel Surgeon, not
          a publishing standard. Nothing is flagged until the book has {MIN_CHAPTERS} chapters of 300 words or more and {MIN_BOOK_WORDS.toLocaleString()} words in all, and a chapter under {STARTED_WORDS} words counts as not started.
        </dd>
      </dl>
    </Card>
  );
}

function buildCallouts(stats: BookStats, hidden: Set<string>): Callout[] {
  const list: Callout[] = [];
  for (const row of stats.crutch.filter((item) => item.ratio >= 2 && item.count >= 4).slice(0, 3)) {
    list.push({
      key: `crutch-${row.word}`,
      text: (
        <>
          <strong>“{row.word}”</strong> shows up {row.count} times, about {fmt(row.ratio)}× its rate in published fiction.
        </>
      ),
      detail: `${fmt(row.per1k, 2)} per 1,000 words here; novels published ${FICTION_YEARS} average ${fmt(row.norm, 2)} (Google Books Ngram).`,
      terms: [row.word],
      tab: "words",
    });
  }
  const unusual = stats.distinctive[0];
  if (unusual && unusual.count >= 5) {
    list.push({
      key: `unusual-${unusual.word}`,
      text: (
        <>
          You lean on <strong>“{unusual.word}”</strong>: {unusual.count} uses, {unusual.listed ? "about" : "at least"} {fmt(unusual.lift, 0)}× its rate in published fiction.
        </>
      ),
      detail: `${fmt((unusual.count / Math.max(1, stats.totals.words)) * 1e6, 0)} per million words here, against ${unusual.listed ? "" : "under "}${fmt(unusual.fictionPerMillion, 1)} in ${FICTION_NAME}. Fine if it is a motif or a setting word; worth a check if it is a habit.`,
      terms: [unusual.word],
      tab: "words",
    });
  }
  const starter = stats.starters[0];
  if (starter && starter.share >= 12 && stats.totals.sentences >= 20) {
    list.push({
      key: `starter-${starter.word.toLowerCase()}`,
      text: (
        <>
          {fmt(starter.share, 0)}% of sentences open with <strong>“{starter.word}”</strong>.
        </>
      ),
      detail: "Varying how sentences begin keeps paragraphs from sounding like a list.",
      tab: "rhythm",
    });
  }
  const passiveSpread = novelSpread("passivePer1k");
  if (passiveSpread && stats.passive.per1k > passiveSpread.p75 && stats.totals.words >= 1000) {
    list.push({
      key: "passive",
      text: <>Possible passive voice about {fmt(stats.passive.per1k)} times per 1,000 words, more than three in four sampled novels.</>,
      detail: `${spreadSentence(passiveSpread, " per 1,000")} Passive is sometimes right; when the doer matters, active usually reads stronger.`,
      tab: "style",
    });
  }
  const adverbSpread = novelSpread("adverbsPer1k");
  if (adverbSpread && stats.adverbs.per1k > adverbSpread.p75 && stats.totals.words >= 1000) {
    list.push({
      key: "adverbs",
      text: <>Adverbs ending in -ly appear {fmt(stats.adverbs.per1k)} times per 1,000 words, more than three in four sampled novels.</>,
      detail: `${spreadSentence(adverbSpread, " per 1,000")} A sharper verb often replaces verb + adverb.`,
      terms: stats.adverbs.top.slice(0, 8).map((row) => row.word),
      label: "-ly adverbs",
      tab: "style",
    });
  }
  const echo = stats.echoes.top[0];
  if (echo && echo.count >= 4) {
    list.push({
      key: `echo-${echo.word}`,
      text: (
        <>
          <strong>“{echo.word}”</strong> repeats within a few lines of itself {echo.count} times.
        </>
      ),
      detail: "Close repeats (echoes) are the ones readers notice.",
      terms: [echo.word],
      tab: "style",
    });
  }
  const varietySpread = novelSpread("sentenceVariety");
  if (varietySpread && stats.rhythm.variety < varietySpread.p10 && stats.totals.sentences >= 30) {
    list.push({
      key: "variety",
      text: <>Sentence lengths are more even than in nine in ten sampled novels (variety {fmt(stats.rhythm.variety, 2)}).</>,
      detail: `${spreadSentence(varietySpread, "", 2)} Variety is how much sentence lengths differ from their average; mixing short and long gives prose its music.`,
      tab: "rhythm",
    });
  }
  const phrase = stats.phrases[0];
  if (phrase && phrase.count >= 4) {
    list.push({
      key: `phrase-${phrase.phrase}`,
      text: (
        <>
          The phrase <strong>“{phrase.phrase}”</strong> appears {phrase.count} times.
        </>
      ),
      detail: "Repeated phrases can be a deliberate refrain or an accidental tic.",
      terms: [phrase.phrase],
      tab: "style",
    });
  }
  return list.filter((callout) => !hidden.has(callout.key)).slice(0, 6);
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
          title="Most frequent words"
          subtitle={includeCommon ? "Every word, including the and and." : "With common function words left out."}
          action={
            <label className="toggle small">
              <input type="checkbox" checked={includeCommon} onChange={(event) => setIncludeCommon(event.target.checked)} />
              Include common words
            </label>
          }
        >
          <BarList rows={top.slice(0, 20).map((row) => ({ key: row.word, label: row.word, value: row.count, note: `${fmt(row.per1k, 1)} per 1,000 words` }))} unit="times" />
        </Card>
        <Card
          title="Frequent unusual words"
          subtitle={`Words you use at least 4× as often as ${FICTION_NAME} does (Google Books Ngram). Often motifs and setting; sometimes habits. “≥” means the word is rarer than the 30,000 most common fiction words, so the true figure is higher.`}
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
      <Card
        title="Crutch words"
        subtitle={`Words writers lean on without noticing, compared with how often ${FICTION_NAME} uses each one (Google Books Ngram). The dashed tick is that rate; amber marks 1.5× or more.`}
        wide
      >
        {stats.crutch.length === 0 ? (
          <p className="muted">No crutch words turn up more than once.</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Word</th>
                <th>Kind</th>
                <th className="num">Uses</th>
                <th className="num">Per 1,000</th>
                <th>Against fiction</th>
                {titles.length > 1 && <th>Across chapters</th>}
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
        <Card title="Names and places" subtitle="Capitalized words that look like names, and where they appear. Handy for tracking who is on stage." wide>
          <WordTable rows={stats.names} titles={titles} />
        </Card>
      )}
    </>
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
  if (rows.length === 0) return <p className="muted">Nothing stands out yet. This fills in as the book grows.</p>;
  return (
    <table className="data-table">
      <thead>
        <tr>
          <th>Word</th>
          <th className="num">Uses</th>
          {extra && <th className="num">{extraLabel}</th>}
          {titles.length > 1 && <th>Across chapters</th>}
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
/* Style                                                               */
/* ------------------------------------------------------------------ */

function Style({ stats, titles }: { stats: BookStats; titles: string[] }) {
  return (
    <>
      <Card
        title="Habits by kind"
        subtitle={`Your rate per 1,000 words for each kind of habit word. The dashed tick is the combined rate of the same words in ${FICTION_NAME}, from Google Books Ngram; amber marks 1.5× or more.`}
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
                <span className="muted small">none</span>
              )}
            </div>
          ))}
        </div>
      </Card>
      <div className="grid-2">
        <Card title="Adverbs" subtitle={`${stats.adverbs.count.toLocaleString()} words ending in -ly, ${fmt(stats.adverbs.per1k)} per 1,000 words.`}>
          <BarList
            rows={stats.adverbs.top.slice(0, 12).map((row) => ({ key: row.word, label: row.word, value: row.count }))}
            unit="times"
          />
          {stats.adverbs.top.length > 0 && (
            <ShowButton terms={stats.adverbs.top.map((row) => row.word)} label="-ly adverbs" />
          )}
        </Card>
        <Card title="Possible passive voice" subtitle={`${stats.passive.count.toLocaleString()} found, ${fmt(stats.passive.per1k)} per 1,000 words. A form of “to be” followed by a past participle.`}>
          <ExampleList examples={stats.passive.examples} />
        </Card>
      </div>
      <div className="grid-2">
        <Card title="Repeated phrases" subtitle="Runs of three or four words that recur.">
          {stats.phrases.length === 0 ? (
            <p className="muted">No phrase repeats often enough to flag.</p>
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
        <Card title="Echoes" subtitle={`The same word again within about ${ECHO_WINDOW} words: ${stats.echoes.count.toLocaleString()} times in all. Names are listed separately.`}>
          {stats.echoes.top.length === 0 ? <p className="muted">No close repeats.</p> : <EchoTable rows={stats.echoes.top} />}
          {stats.echoes.names.top.length > 0 && (
            <details className="name-echoes">
              <summary>
                Names close together <span className="muted small">{stats.echoes.names.count.toLocaleString()} times</span>
              </summary>
              <p className="muted small">Scenes have to repeat names, so one is only counted when it comes back within {NAME_ECHO_WINDOW} words, about a sentence. A “he,” “she” or “they” may do.</p>
              <EchoTable rows={stats.echoes.names.top} />
            </details>
          )}
        </Card>
      </div>
      {titles.length > 1 && <PacingTable stats={stats} columns={["adverbsPer1k", "passivePer1k", "crutchPer1k"]} title="Style by chapter" />}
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
        <Tile label="Average sentence" value={`${fmt(stats.totals.avgSentence)} words`} note={`shortest ${rhythm.shortest}, longest ${rhythm.longest}`} />
        <Tile
          label="Length variety"
          value={fmt(rhythm.variety, 2)}
          note={rhythm.variety >= 0.6 ? "Lively mix of lengths" : rhythm.variety >= 0.45 ? "A healthy mix" : "Fairly even, could vary more"}
        />
        <Tile label="Questions" value={stats.totals.questions.toLocaleString()} note={`${stats.totals.exclamations.toLocaleString()} exclamations`} />
        <Tile label="Dialogue" value={`${fmt(stats.totals.dialoguePct, 0)}%`} note={`${stats.dialogue.tags.toLocaleString()} speech tags found`} />
      </div>
      <div className="grid-2">
        <Card title="Sentence lengths" subtitle="How many sentences fall in each length band, in words.">
          <Columns
            caption="Sentences by length in words"
            items={rhythm.histogram.map((bucket) => ({
              key: bucket.label,
              label: bucket.label,
              value: bucket.count,
              detail: total ? `${Math.round((bucket.count / total) * 100)}% of sentences` : undefined,
            }))}
            labelEvery={1}
          />
        </Card>
        <Card title="How sentences begin" subtitle="The most common first words. Above about 12% starts to feel repetitive.">
          <BarList
            rows={stats.starters.slice(0, 8).map((row) => ({ key: row.word, label: row.word, value: row.share, note: `${row.count} sentences` }))}
            format={(value) => `${fmt(value, 1)}%`}
          />
        </Card>
      </div>
      <div className="grid-2">
        <Card title="Same opening, back to back" subtitle="Three or more sentences in a row that start with the same word.">
          {stats.starterRuns.length === 0 ? (
            <p className="muted">None found.</p>
          ) : (
            <ExampleList
              examples={stats.starterRuns.map((run) => ({ chapterId: run.example.chapterId, text: `${run.length}× “${run.word}”: ${run.example.text}` }))}
            />
          )}
        </Card>
        <Card title="Long sentences" subtitle="35 words or more. Sometimes a breathless run is exactly right.">
          <ExampleList examples={rhythm.longSentences} />
        </Card>
      </div>
      <div className="grid-2">
        <Card title="Speech tags" subtitle={`${fmt(stats.dialogue.plainShare, 0)}% are plain said or asked, which readers barely notice. Fancy tags draw attention to themselves.`}>
          {stats.dialogue.topTags.length === 0 ? (
            <p className="muted">No speech tags found.</p>
          ) : (
            <BarList rows={stats.dialogue.topTags.map((row) => ({ key: row.word, label: row.word, value: row.count }))} unit="times" />
          )}
        </Card>
        <Card title="Tags with adverbs" subtitle="“She said quietly.” Often the line itself can carry the tone.">
          <ExampleList examples={stats.dialogue.adverbTags} />
        </Card>
      </div>
      {rhythm.flatRuns.length > 0 && (
        <Card title="Flat stretches" subtitle="Four or more sentences in a row of nearly the same length." wide>
          <ExampleList examples={rhythm.flatRuns} />
        </Card>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Structure & tags                                                    */
/* ------------------------------------------------------------------ */

function tagGroups(stats: BookStats, project: Project): { tag: ColorTag | null; words: number; chapters: number }[] {
  const byTag = new Map<string, { tag: ColorTag | null; words: number; chapters: number }>();
  for (const chapter of stats.chapters) {
    const tag = project.colorTags.find((item) => item.id === chapter.tagId) ?? null;
    const key = tag?.id ?? "none";
    const entry = byTag.get(key) ?? { tag, words: 0, chapters: 0 };
    entry.words += chapter.words;
    entry.chapters += 1;
    byTag.set(key, entry);
  }
  return [...byTag.values()].sort((left, right) => right.words - left.words);
}

function TagBreakdown({ stats, project, compact }: { stats: BookStats; project: Project; compact?: boolean }) {
  const [asTable, setAsTable] = useState(false);
  const groups = useMemo(() => tagGroups(stats, project), [stats, project]);
  const total = groups.reduce((sum, group) => sum + group.words, 0);
  const tagged = groups.filter((group) => group.tag).length;
  if (tagged === 0) {
    return (
      <p className="muted">
        No chapters are tagged yet. Give chapters a color tag in the Outline (for a point of view, a timeline or a subplot) and this shows how the words divide between them.
      </p>
    );
  }
  const rows: BarRow[] = groups.map((group) => ({
    key: group.tag?.id ?? "none",
    label: (
      <span className="legend-label">
        <span className="legend-swatch" style={{ background: group.tag?.hex ?? NO_TAG_COLOR }} />
        {group.tag?.name ?? "No tag"}
      </span>
    ),
    value: group.words,
    color: group.tag?.hex ?? NO_TAG_COLOR,
    note: `${group.chapters} chapter${group.chapters === 1 ? "" : "s"} · ${total ? Math.round((group.words / total) * 100) : 0}%`,
  }));
  // The pie keeps to six slices; the rest fold into Other so every slice stays readable.
  const top = groups.slice(0, groups.length > 7 ? 6 : 7);
  const rest = groups.slice(top.length);
  const slices: Slice[] = top.map((group) => ({
    key: group.tag?.id ?? "none",
    label: group.tag?.name ?? "No tag",
    value: group.words,
    color: group.tag?.hex ?? NO_TAG_COLOR,
  }));
  if (rest.length) slices.push({ key: "other", label: `Other (${rest.length})`, value: rest.reduce((sum, group) => sum + group.words, 0), color: "#5f646c" });

  const toggle = (
    <button type="button" className="ghost small" onClick={() => setAsTable((value) => !value)} aria-pressed={asTable}>
      <TableIcon size={14} /> {asTable ? "Show charts" : "Show table"}
    </button>
  );

  if (asTable) {
    return (
      <>
        <div className="card-tools">{toggle}</div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Tag</th>
              <th className="num">Chapters</th>
              <th className="num">Words</th>
              <th className="num">Share</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <tr key={group.tag?.id ?? "none"}>
                <td>
                  <span className="legend-label">
                    <span className="legend-swatch" style={{ background: group.tag?.hex ?? NO_TAG_COLOR }} />
                    {group.tag?.name ?? "No tag"}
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
          <BarList rows={rows} unit="words" />
        </div>
      </div>
    </>
  );
}

type LengthRow = { id: string; index: number; title: string; words: number; book?: "short" | "long"; far?: boolean; genre?: "short" | "long" };

/**
 * Words per chapter against two yardsticks: this manuscript's usual chapter
 * (see analysis/chapterLength) and, if picked, the chapter lengths of a genre
 * in the Gutenberg sample.
 */
function ChapterLengths({ stats, project, tagHex }: { stats: BookStats; project: Project; tagHex: (id: string | null) => string }) {
  const actions = useStudioActions();
  const words = stats.chapters.map((chapter) => chapter.words);
  const own = quartiles(words.filter((value) => value >= STARTED_WORDS));
  const genreId = project.analysisGenre && genreSummary(project.analysisGenre) ? project.analysisGenre : "";
  const genre = genreSummary(genreId)?.chapterWords ?? null;
  const genreLabel = GENRES.find((item) => item.id === genreId)?.label ?? "";
  // Null while the book is too small to judge; then nothing is flagged.
  const norm = lengthNorm(words);

  const flags: LengthRow[] = stats.chapters
    .map((chapter, index) => {
      const flag: LengthRow = { id: chapter.id, index, title: chapter.title, words: chapter.words };
      const strays = lengthFlag(chapter.words, norm);
      if (strays) {
        flag.book = strays.side;
        flag.far = strays.far;
      }
      if (genre && norm && chapter.words >= STARTED_WORDS) {
        if (chapter.words < genre.p10) flag.genre = "short";
        else if (chapter.words > genre.p90) flag.genre = "long";
      }
      return flag;
    })
    .filter((flag) => flag.book || flag.genre);

  const bands: ColumnBand[] = [];
  if (norm) bands.push({ from: norm.low, to: norm.high, label: "Usual for this book", tone: "book" });
  if (genre) bands.push({ from: genre.p25, to: genre.p75, label: `Middle half of ${genreLabel.toLowerCase()} chapters`, tone: "genre" });

  return (
    <Card
      title="Chapter lengths"
      subtitle="Each column is a chapter, colored by tag; click one to open it. Shaded bands show what is typical for this book and, if you pick one, for a genre."
      wide
      action={
        <label className="field-inline small">
          Compare with
          <select
            value={genreId}
            onChange={(event) => {
              const value = event.target.value || undefined;
              actions.changeProject((current) => ({ ...current, analysisGenre: value }), { label: "changing the comparison genre" });
            }}
          >
            <option value="">This book only</option>
            {GENRES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label} novels
              </option>
            ))}
          </select>
        </label>
      }
    >
      <Columns
        caption="Words per chapter"
        height={210}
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
            <span className="legend-swatch book" aria-hidden="true" /> <strong>Your typical chapter</strong> is {fmt(norm?.typical ?? own.median, 0)} words (average {fmt(own.mean, 0)}).
            {norm
              ? ` The shaded band is the usual range, ${fmt(norm.low, 0)}–${fmt(norm.high, 0)} words; chapters outside it are flagged${flags.some((flag) => flag.book) ? "." : "; none are right now."}`
              : ` Chapters are not flagged until the book has ${MIN_CHAPTERS} chapters of 300 words or more and ${MIN_BOOK_WORDS.toLocaleString()} words in all.`}
          </p>
        )}
        {genre && (
          <p>
            <span className="legend-swatch genre" aria-hidden="true" /> <strong>{genreLabel} novels</strong> in the Gutenberg sample: median {fmt(genre.median, 0)} words, middle half {fmt(genre.p25, 0)}–{fmt(genre.p75, 0)} (
            {genre.n.toLocaleString()} chapters from {genreSummary(genreId)?.booksWithChapters} books). Mostly older fiction, so treat it as a guide.
          </p>
        )}
      </div>
      {flags.length > 0 && (
        <table className="data-table length-flags">
          <thead>
            <tr>
              <th>Chapter</th>
              <th className="num">Words</th>
              <th>For this book</th>
              {genre && <th>For {genreLabel.toLowerCase()}</th>}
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
                <td>{flag.book ? <span className={`length-tag ${flag.book}`}>{flag.far ? "Very " : ""}{flag.book === "short" ? (flag.far ? "short" : "Short") : flag.far ? "long" : "Long"} for this book</span> : <span className="muted">Typical</span>}</td>
                {genre && (
                  <td>
                    {flag.genre ? (
                      <span className={`length-tag ${flag.genre}`}>{flag.genre === "short" ? "Shorter" : "Longer"} than 90% of {genreLabel.toLowerCase()} chapters</span>
                    ) : (
                      <span className="muted">Within range</span>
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
      <Card title="Words by tag" subtitle="Bar chart for exact comparison, pie for the overall split. Colors are your chapter tags." wide>
        <TagBreakdown stats={stats} project={project} />
      </Card>
      {book && stats.chapters.length > 1 && (
        <>
          <ChapterLengths stats={stats} project={project} tagHex={tagHex} />
          <PacingTable stats={stats} columns={["words", "avgSentence", "dialoguePct", "grade"]} title="Pacing by chapter" />
        </>
      )}
    </>
  );
}

type SummaryKey = keyof Pick<ChapterSummary, "words" | "avgSentence" | "dialoguePct" | "grade" | "adverbsPer1k" | "passivePer1k" | "crutchPer1k" | "readingEase">;

const SUMMARY_LABELS: Record<SummaryKey, string> = {
  words: "Words",
  avgSentence: "Avg sentence",
  dialoguePct: "Dialogue %",
  grade: "Grade level",
  adverbsPer1k: "Adverbs / 1k",
  passivePer1k: "Passive / 1k",
  crutchPer1k: "Crutch words / 1k",
  readingEase: "Reading ease",
};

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
    <Card title={title} subtitle="Click a heading to sort, or a chapter to open it." wide>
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

function LineNotes({ scope }: { scope: string }) {
  const studio = useStudio();
  const findings = studio.findings.filter((finding) => scope === "book" || finding.chapterId === scope);
  const visible = findings.filter((finding) => studio.groups[finding.group]);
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
      <Card
        title="Line notes from Blue Pencil"
        subtitle="Sentence-level suggestions. Click one to jump to the exact spot; dismiss the ones you have dealt with or disagree with."
        wide
      >
        <div className="chip-row" role="group" aria-label="Note kinds">
          {GROUPS.map((group) => (
            <button
              key={group}
              type="button"
              className={studio.groups[group] ? "chip on" : "chip"}
              aria-pressed={studio.groups[group]}
              title={studio.groups[group] ? `Hide ${GROUP_LABELS[group].toLowerCase()} notes` : `Show ${GROUP_LABELS[group].toLowerCase()} notes`}
              onClick={() => studio.toggleGroup(group)}
            >
              <span className="note-dot" style={{ ["--note" as string]: GROUP_COLORS[group] }} aria-hidden="true" />
              {GROUP_LABELS[group]} <span className="count">{countFor(group)}</span>
            </button>
          ))}
          {studio.dismissedCount > 0 && (
            <button type="button" className="link-button restore" onClick={studio.restoreNotes}>
              {studio.dismissedCount} dismissed · Bring back
            </button>
          )}
        </div>
        {studio.analysisError && <p className="banner">{studio.analysisError}</p>}
        {studio.analysisNote && <p className="muted small">{studio.analysisNote}</p>}
        {studio.analyzing && findings.length === 0 ? (
          <p className="muted">Reading the book…</p>
        ) : visible.length === 0 ? (
          <p className="muted">{findings.length === 0 ? "No notes left. Nice work." : "No notes for the kinds that are switched on."}</p>
        ) : (
          <ul className="finding-list">
            {visible.slice(0, 400).map((finding) => (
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
                <button type="button" className="finding" onClick={() => studio.selectFinding(finding)} title="Show this in the text">
                  <span className="pill">
                    <span className="note-dot" aria-hidden="true" /> {GROUP_LABELS[finding.group]}
                  </span>
                  <strong>{finding.message}</strong>
                  {finding.excerpt && <q>{finding.excerpt}</q>}
                  {explainNote(finding) && <span className="note-why">{explainNote(finding)}</span>}
                  <span className="muted small">
                    {finding.chapterTitle} · line {finding.line}
                  </span>
                </button>
                <button
                  type="button"
                  className="icon-button dismiss"
                  aria-label={`Dismiss: ${finding.message}`}
                  title="Dismiss this note"
                  onClick={() => studio.dismissNote(finding)}
                >
                  <CloseIcon size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {visible.length > 400 && <p className="muted small">Showing the first 400 of {visible.length.toLocaleString()} notes.</p>}
      </Card>
    </div>
  );
}
