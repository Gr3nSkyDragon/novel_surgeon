import { Fragment, lazy, Suspense, useEffect, useState, type CSSProperties } from "react";
import { addTheme, bible, CONFLICT_LAYERS, OVERVIEW_FIELDS, removeTheme, setOverview, toggleThemeChapter, updateTheme, type OverviewKey } from "../model/bible";
import { addLine, plotting, updateLine } from "../model/plotting";
import { manuscriptOrder } from "../model/project";
import type { Project } from "../model/types";
import { mapWaiting, onEntryRequest, onMapRequest, onTabRequest, takeEntry } from "../state/bibleNav";
import { keepSettings } from "../state/keptSettings";
import { useStudio } from "../state/studio";
import { AutofillButton } from "./AutofillDialog";
import { GroupedTabs, type TabGroup } from "./GroupedTabs";
import { References } from "./References";
import { focusSoon } from "./focusSoon";
import { BooksIcon, CloseIcon, PlusIcon } from "./Icons";
import { toSeries } from "./SeriesEntries";
import { useSiblings } from "../state/series";

const BibleEntries = lazy(() => import("./BibleEntries").then((module) => ({ default: module.BibleEntries })));
const RelationshipMap = lazy(() => import("./BibleRelations").then((module) => ({ default: module.RelationshipMap })));
const FamilyTreeView = lazy(() => import("./FamilyTree").then((module) => ({ default: module.FamilyTreeView })));
const BibleMaps = lazy(() => import("./BibleMaps").then((module) => ({ default: module.BibleMaps })));
const BibleAppearances = lazy(() => import("./BibleAppearances").then((module) => ({ default: module.BibleAppearances })));
const BibleGlossary = lazy(() => import("./BibleGlossary").then((module) => ({ default: module.BibleGlossary })));

const StatsView = lazy(() => import("./StatsView").then((module) => ({ default: module.StatsView })));
const Lexicon = lazy(() => import("./Lexicon").then((module) => ({ default: module.Lexicon })));

export type BibleTab = "overview" | "characters" | "world" | "relationships" | "family" | "maps" | "charts" | "appearances" | "glossary" | "languages" | "stats";

const TAB_GROUPS: TabGroup<BibleTab>[] = [
  { label: "Overview", tabs: [{ id: "overview", label: "Overview" }] },
  {
    label: "Characters",
    tabs: [
      { id: "characters", label: "Profiles" },
      { id: "relationships", label: "Relationships" },
      { id: "family", label: "Family tree" },
      { id: "stats", label: "Stats" },
    ],
  },
  {
    label: "World",
    tabs: [
      { id: "world", label: "Places and things" },
      { id: "maps", label: "Maps" },
      { id: "charts", label: "Charts" },
      { id: "languages", label: "Languages" },
      { id: "glossary", label: "Glossary" },
    ],
  },
  { label: "Appearances", tabs: [{ id: "appearances", label: "Appearances" }] },
];

/** A screenplay has no chapters to follow a name or a stat through, and prints no glossary. */
const SCRIPT_GROUPS = TAB_GROUPS.map((group) => ({ ...group, tabs: group.tabs.filter((tab) => tab.id !== "stats" && tab.id !== "appearances" && tab.id !== "glossary") })).filter((group) => group.tabs.length);

export const BIBLE_TAB_KEY = "novel-surgeon.bibleTab";

function rememberedTab(): BibleTab {
  try {
    const saved = localStorage.getItem(BIBLE_TAB_KEY);
    return TAB_GROUPS.some((group) => group.tabs.some((tab) => tab.id === saved)) ? (saved as BibleTab) : "overview";
  } catch {
    return "overview";
  }
}

/**
 * The Story Bible: what the book is. Its overview (logline, premise, main plot,
 * themes, subplots), its characters, its world, and the glossary they make.
 */
export function StoryBibleView() {
  const studio = useStudio();
  const script = studio.project?.kind === "screenplay";
  const groups = script ? SCRIPT_GROUPS : TAB_GROUPS;
  const [remembered, setTabState] = useState<BibleTab>(rememberedTab);
  const tab = script && (remembered === "stats" || remembered === "appearances" || remembered === "glossary") ? "overview" : remembered;
  const siblings = useSiblings();
  const [opened, setOpened] = useState<{ id: string; at: number } | null>(null);
  const setTab = (next: BibleTab) => {
    setTabState(next);
    try {
      localStorage.setItem(BIBLE_TAB_KEY, next);
    } catch {
      // Storage refused: the choice still holds until the app closes.
    }
    keepSettings();
  };
  const open = (id: string) => {
    const entry = studio.project?.bible?.entries.find((item) => item.id === id);
    if (!entry) return;
    setTab(entry.kind === "character" ? "characters" : "world");
    setOpened({ id, at: Date.now() });
  };
  // An entry asked for from elsewhere (the glossary, a name in the manuscript), now or before the page opened.
  useEffect(() => {
    const id = takeEntry();
    if (id) open(id);
    return onEntryRequest(() => {
      const next = takeEntry();
      if (next) open(next);
    });
  });
  useEffect(() => onTabRequest(() => setTabState(rememberedTab())), []);
  // A map asked for from a place's page.
  useEffect(() => onMapRequest(() => mapWaiting() && setTab(mapWaiting()!)), []);
  return (
    <div className="bible-page">
      <div className="outline-top">
        <GroupedTabs label="Story Bible" groups={groups} value={tab} onChange={setTab} />
        {siblings && (
          <button type="button" className="ghost small bible-series" title="Every book on this shelf together" onClick={() => void toSeries(studio, siblings.shelf.id)}>
            <BooksIcon size={15} /> {siblings.shelf.name}
          </button>
        )}
        {!script && <AutofillButton className="ghost small bible-autofill" label="Fill in from the manuscript" />}
      </div>
      <div className="bible-scroll">
        <Suspense fallback={<div className="view-loading">Opening…</div>}>
          {tab === "overview" && <BibleOverview />}
          {tab === "characters" && <BibleEntries key={`characters:${opened?.at ?? 0}`} group="characters" initial={opened?.id} />}
          {tab === "world" && <BibleEntries key={`world:${opened?.at ?? 0}`} group="world" initial={opened?.id} />}
          {tab === "relationships" && <RelationshipMap onOpen={open} />}
          {tab === "family" && <FamilyTreeView onOpen={open} />}
          {tab === "maps" && <BibleMaps key="maps" onOpen={open} />}
          {tab === "charts" && <BibleMaps key="charts" charts onOpen={open} />}
          {tab === "appearances" && <BibleAppearances onOpen={open} />}
          {tab === "stats" && <StatsView />}
          {tab === "languages" && <Lexicon />}
          {tab === "glossary" && <BibleGlossary />}
        </Suspense>
      </div>
    </div>
  );
}

function Field({ label, value, placeholder, onChange, rows = 2 }: { label: string; value: string; placeholder: string; onChange: (value: string) => void; rows?: number }) {
  return (
    <label className="bible-field">
      <span>{label}</span>
      <textarea value={value} rows={rows} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

const GROUPS: { title: string; keys: OverviewKey[] }[] = [
  { title: "The story", keys: ["logline", "premise", "pitch", "shape"] },
  { title: "Main plot", keys: ["conflict", "stakes", "ending"] },
  { title: "Style", keys: ["tone", "pov", "comps"] },
];

function BibleOverview() {
  const studio = useStudio();
  const project = studio.project;
  // As the page opened, so emptying a layer doesn't fold them away.
  const [layered] = useState(() => !!project && CONFLICT_LAYERS.some((layer) => bible(project).overview[layer]));
  if (!project) return null;
  const { overview, themes } = bible(project);
  const { lines } = plotting(project);
  const reading = manuscriptOrder(project);
  const script = project.kind === "screenplay";
  const chapters = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  const change = (recipe: (current: Project) => Project, label: string, coalesce?: string) => studio.changeProject(recipe, { label, coalesce });
  const field = (key: OverviewKey) => {
    const def = OVERVIEW_FIELDS.find((item) => item.key === key)!;
    return (
      <Field
        key={key}
        label={def.label}
        value={overview[key] ?? ""}
        placeholder={def.placeholder}
        rows={key === "logline" || key === "shape" ? 1 : key === "pitch" ? 3 : 2}
        onChange={(value) => change((current) => setOverview(current, key, value), def.label.toLowerCase(), `overview:${key}`)}
      />
    );
  };
  const newTheme = () => {
    let id = "";
    change((current) => {
      const added = addTheme(current);
      id = added.id;
      return added.project;
    }, "a theme");
    focusSoon(`[data-theme="${id}"]`);
  };
  const newSubplot = () => {
    let id = "";
    change((current) => {
      const added = addLine(current);
      id = added.id;
      return added.project;
    }, "a plotline");
    focusSoon(`[data-subplot="${id}"]`, { select: true });
  };

  return (
    <div className="bible-column">
      {GROUPS.slice(0, 2).map((group) => (
        <section key={group.title} className="bible-section">
          <h2>{group.title}</h2>
          {group.keys.map((key) => (
            <Fragment key={key}>
              {field(key)}
              {key === "conflict" && (
                <details className="conflict-layers" open={layered}>
                  <summary>Layers of conflict</summary>
                  {CONFLICT_LAYERS.map(field)}
                </details>
              )}
            </Fragment>
          ))}
        </section>
      ))}

      <section className="bible-section">
        <div className="bible-section-head">
          <h2>Themes</h2>
          <button type="button" className="ghost small" onClick={newTheme}>
            <PlusIcon size={14} /> Add theme
          </button>
        </div>
        {!themes.length && <p className="muted bible-hint">What the book is really about, as a statement: “Grief can’t be outrun.”</p>}
        {themes.map((theme) => (
          <div key={theme.id} className="bible-card">
            <div className="bible-card-head">
              <textarea
                className="bible-card-title"
                data-theme={theme.id}
                rows={1}
                value={theme.statement}
                placeholder="The theme, as a statement"
                aria-label="Theme"
                onChange={(event) => change((current) => updateTheme(current, theme.id, { statement: event.target.value }), "the theme", `theme:${theme.id}`)}
              />
              <button type="button" className="ghost icon-button" aria-label="Remove theme" title="Remove theme" onClick={() => change((current) => removeTheme(current, theme.id), "a theme")}>
                <CloseIcon size={14} />
              </button>
            </div>
            <Field
              label="How it shows"
              value={theme.shows}
              placeholder="Images, choices and turns that carry it."
              onChange={(value) => change((current) => updateTheme(current, theme.id, { shows: value }), "how the theme shows", `theme-shows:${theme.id}`)}
            />
            {!script && <div className="bible-chips" aria-label="Chapters where it is strongest">
              <span className="muted small">Strongest in</span>
              {theme.chapterIds
                .filter((id) => chapters.has(id))
                .sort((a, b) => reading.indexOf(a) - reading.indexOf(b))
                .map((id) => (
                  <button key={id} type="button" className="bible-chip" title="Take it out" onClick={() => change((current) => toggleThemeChapter(current, theme.id, id), "the theme's chapters")}>
                    {chapters.get(id)!.title || "Untitled"} <CloseIcon size={11} />
                  </button>
                ))}
              <select
                className="bible-chip-add"
                value=""
                aria-label="Add a chapter"
                onChange={(event) => event.target.value && change((current) => toggleThemeChapter(current, theme.id, event.target.value), "the theme's chapters")}
              >
                <option value="">Add a chapter</option>
                {reading
                  .filter((id) => !theme.chapterIds.includes(id))
                  .map((id) => (
                    <option key={id} value={id}>
                      {chapters.get(id)?.title || "Untitled"}
                    </option>
                  ))}
              </select>
            </div>}
          </div>
        ))}
      </section>

      {!script && <section className="bible-section">
        <div className="bible-section-head">
          <h2>Subplots</h2>
          <button type="button" className="ghost small" onClick={newSubplot}>
            <PlusIcon size={14} /> Add subplot
          </button>
        </div>
        <p className="muted bible-hint">
          These are the Plot Grid’s plotlines.{" "}
          <button type="button" className="link-button" onClick={() => studio.setView("plotgrid")}>
            Open the Plot Grid
          </button>{" "}
          to follow each one through the chapters.
        </p>
        {lines.map((line) => (
          <div key={line.id} className="bible-card" style={{ "--plot": line.hex } as CSSProperties}>
            <div className="bible-card-head">
              <span className="bible-dot" aria-hidden="true" />
              <input
                className="bible-card-title"
                data-subplot={line.id}
                value={line.name}
                placeholder="Untitled"
                aria-label="Subplot name"
                onChange={(event) => change((current) => updateLine(current, line.id, { name: event.target.value }), "the plotline name", `line-name:${line.id}`)}
              />
            </div>
            <textarea
              rows={2}
              value={line.note ?? ""}
              placeholder="What this thread is about, and where it goes."
              aria-label={`What ${line.name || "this subplot"} is about`}
              onChange={(event) => change((current) => updateLine(current, line.id, { note: event.target.value || undefined }), "the plotline's description", `line-note:${line.id}`)}
            />
          </div>
        ))}
      </section>}

      <section className="bible-section">
        <h2>{GROUPS[2].title}</h2>
        {GROUPS[2].keys.map(field)}
      </section>
      <References entryId={null} images={bible(project).images} of="the Overview" change={change} />
    </div>
  );
}
