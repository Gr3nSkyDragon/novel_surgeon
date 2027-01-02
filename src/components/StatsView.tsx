import { t, tx } from "../i18n";
import { useMemo, useState } from "react";
import { bible, byName, entryById } from "../model/bible";
import { manuscriptOrder } from "../model/project";
import { addStats, addStep, addTrack, curve, removeStat, removeStep, removeTrack, renameInFormulas, setStart, sheetAt, showAmount, START, statTracker, stepsInOrder, updateStat, updateStep, USUAL_STATS, type Stat, type StatStep, type StepKind } from "../model/statTracker";
import type { Project } from "../model/types";
import { useStudio } from "../state/studio";
import { StepLines, TooltipLayer } from "./charts";
import { ChapterOptions } from "./EntryChanges";
import { focusSoon } from "./focusSoon";
import { CloseIcon, PlusIcon } from "./Icons";

type Change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => void;

const SERIES = 6;

/** The Story Bible's Stats tab, for LitRPG and progression stories. Nothing is kept until the writer adds some. */
export function StatsView() {
  const studio = useStudio();
  const project = studio.project!;
  const { stats, tracks } = statTracker(project);
  const people = tracks.filter((track) => entryById(project, track.entryId));
  const [chosen, setChosen] = useState<string | null>(null);
  const [chapterId, setChapterId] = useState(() => studio.activeChapterId ?? START);
  const who = people.find((track) => track.entryId === chosen) ?? people[0];
  const change: Change = (recipe, label, coalesce) => studio.changeProject(recipe, { label, coalesce });
  const nameOf = (id: string) => entryById(project, id)?.name.trim() || t("Unnamed");
  const others = bible(project).entries.filter((entry) => entry.kind === "character" && !people.some((track) => track.entryId === entry.id)).sort(byName);

  if (!stats.length && !people.length) {
    return (
      <div className="bible-column stats-page">
        <p className="muted bible-hint">{t("Levels, skills, and inventory, chapter by chapter.")}</p>
        <div className="row">
          <button type="button" className="primary" title={USUAL_STATS.map(({ name }) => name).join(", ")} onClick={() => change((draft) => addStats(draft, USUAL_STATS).project, t("the stats"))}>
            {t("Start with the Usual Stats")}
          </button>
          <button type="button" className="ghost" onClick={() => change((draft) => addStats(draft, [{ name: t("Level") }]).project, t("the stats"))}>
            {t("Start with Only a Level")}
          </button>
        </div>
      </div>
    );
  }
  return (
    <TooltipLayer>
      <div className="bible-column stats-page">
        <div className="entry-type-tabs" role="group" aria-label={t("Characters with Stats")}>
          {people.map((track) => (
            <button key={track.entryId} type="button" className={track === who ? "map-tab on" : "map-tab"} aria-pressed={track === who} onClick={() => setChosen(track.entryId)}>
              {nameOf(track.entryId)}
            </button>
          ))}
          {others.length > 0 ? (
            <select
              className="bible-chip-add"
              value=""
              aria-label={t("Add a Character")}
              onChange={(event) => {
                const id = event.target.value;
                change((draft) => addTrack(draft, id), t("a character’s stats"));
                setChosen(id);
              }}
            >
              <option value="">{t("Add a Character")}</option>
              {others.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {nameOf(entry.id)}
                </option>
              ))}
            </select>
          ) : (
            !people.length && <span className="muted">{t("Add someone under Profiles to give them stats.")}</span>
          )}
        </div>
        <StatRows key={who?.entryId} project={project} entryId={who?.entryId} chapterId={chapterId} setChapterId={setChapterId} change={change} />
        {who && (
          <>
            <Steps project={project} entryId={who.entryId} stats={stats} change={change} />
            <Curve project={project} who={who.entryId} people={people.map((track) => track.entryId)} nameOf={nameOf} stats={stats} />
            <div className="row">
              <button
                type="button"
                className="ghost small danger-text"
                onClick={() => {
                  change((draft) => removeTrack(draft, who.entryId), t("a character’s stats"));
                  studio.notify(t("Removed {nameOf}’s stats", { nameOf: nameOf(who.entryId) }), { action: { label: t("Undo"), run: studio.undo } });
                }}
              >
                {tx("Remove {nameOf}’s Stats", { nameOf: nameOf(who.entryId) })}
              </button>
            </div>
          </>
        )}
      </div>
    </TooltipLayer>
  );
}

/** The stats themselves, with what the chosen character starts with and has by a chapter. */
function StatRows({ project, entryId, chapterId, setChapterId, change }: { project: Project; entryId?: string; chapterId: string; setChapterId: (id: string) => void; change: Change }) {
  const studio = useStudio();
  const inBook = manuscriptOrder(project).includes(chapterId);
  const sheet = useMemo(() => sheetAt(project, entryId ?? "", inBook ? chapterId : START), [project, entryId, chapterId, inBook]);
  const steps = statTracker(project).tracks.find((track) => track.entryId === entryId)?.steps ?? [];
  /** The name as the field was entered, to put a new one into the formulas once it is typed. */
  const [before, setBefore] = useState("");
  const add = () => {
    let id = "";
    change((draft) => {
      const added = addStats(draft, [{ name: "" }]);
      id = added.ids[0];
      return added.project;
    }, t("a stat"));
    focusSoon(`[data-stat="${id}"]`);
  };
  return (
    <section>
      <div className="stats-head">
        <h3>{t("Stats")}</h3>
        <span className="spacer" />
        {entryId && (
          <label className="bible-inline">
            <span>{t("By the End Of")}</span>
            <select value={inBook ? chapterId : START} onChange={(event) => setChapterId(event.target.value)}>
              <option value={START}>{t("The Start")}</option>
              <ChapterOptions project={project} />
            </select>
          </label>
        )}
      </div>
      <div className="stat-rows">
        <div className="stat-row head" aria-hidden="true">
          <span>{t("Name")}</span>
          <span>{entryId && t("Starts At")}</span>
          <span>{t("Formula")}</span>
          <span style={{ textAlign: "end" }}>{entryId && t("Now")}</span>
          <span />
        </div>
        {sheet.stats.map(({ stat, value, error }) => {
          const name = stat.name.trim() || t("this stat");
          const start = steps.find((step) => step.chapterId === START && step.kind === "stat" && step.name === stat.id);
          return (
            <div key={stat.id} className="stat-row">
              <input
                data-stat={stat.id}
                value={stat.name}
                maxLength={60}
                spellCheck={false}
                aria-label={t("Name of the Stat")}
                onFocus={() => setBefore(stat.name)}
                onChange={(event) => change((draft) => updateStat(draft, stat.id, { name: event.target.value }), t("a stat"), `stat:${stat.id}:name`)}
                onBlur={() => before.trim() && stat.name.trim() && before !== stat.name && change((draft) => renameInFormulas(draft, before, stat.name), t("a stat"), `stat:${stat.id}:name`)}
              />
              {entryId ? <input value={start?.value ?? ""} spellCheck={false} placeholder={stat.formula ? "" : "0"} aria-label={t("{name} at the start", { name })} onChange={(event) => change((draft) => setStart(draft, entryId, "stat", stat.id, event.target.value), t("a stat"), `start:${entryId}:${stat.id}`)} /> : <span />}
              <input value={stat.formula ?? ""} spellCheck={false} placeholder={sheet.stats.some((other) => other.stat.formula) ? "" : t("CON * 10")} aria-label={t("Formula for {name}", { name })} onChange={(event) => change((draft) => updateStat(draft, stat.id, { formula: event.target.value || undefined }), t("a formula"), `stat:${stat.id}:formula`)} />
              <output aria-label={t("{name} now", { name })}>{entryId ? showAmount(value) : ""}</output>
              <button
                type="button"
                className="ghost icon-button"
                aria-label={t("Remove {name}", { name })}
                title={t("Remove It for Everyone")}
                onClick={() => {
                  change((draft) => removeStat(draft, stat.id), t("a stat"));
                  studio.notify(t("Removed {name}", { name }), { action: { label: t("Undo"), run: studio.undo } });
                }}
              >
                <CloseIcon size={13} />
              </button>
              {error && <p className="danger-text small">{error}</p>}
            </div>
          );
        })}
      </div>
      <button type="button" className="ghost small" onClick={add}>
        <PlusIcon size={14} />{" "}{t("Add Stat")}
      </button>
      {(sheet.skills.length > 0 || sheet.items.length > 0) && (
        <div className="stat-holds">
          {([["Skills", sheet.skills], ["Inventory", sheet.items]] as const).map(([title, list]) =>
            list.length ? (
              <div key={title}>
                <h3>{title}</h3>
                <dl>
                  {list.map(({ name, value }) => [<dt key={name}>{name}</dt>, <dd key={`${name}:value`}>{showAmount(value)}</dd>])}
                </dl>
              </div>
            ) : null,
          )}
        </div>
      )}
    </section>
  );
}

const KINDS: { id: StepKind; label: string }[] = [
  { id: "stat", label: t("Stat") },
  { id: "skill", label: t("Skill") },
  { id: "item", label: t("Item") },
];

/** What changes, chapter by chapter. */
function Steps({ project, entryId, stats, change }: { project: Project; entryId: string; stats: Stat[]; change: Change }) {
  const studio = useStudio();
  const track = statTracker(project).tracks.find((item) => item.entryId === entryId)!;
  const inBook = new Set(manuscriptOrder(project));
  const ordered = stepsInOrder(project, track).filter((step) => step.chapterId !== START || step.kind !== "stat");
  const lost = track.steps.filter((step) => step.chapterId !== START && !ordered.includes(step));
  const names = (kind: StepKind) => [...new Set(statTracker(project).tracks.flatMap((item) => item.steps.filter((step) => step.kind === kind && step.name.trim()).map((step) => step.name.trim())))].sort();
  const set = (step: StatStep, patch: Partial<Omit<StatStep, "id">>, key: string) => change((draft) => updateStep(draft, entryId, step.id, patch), t("what changes"), `step:${step.id}:${key}`);
  const add = (chapterId: string) => {
    let id = "";
    change((draft) => {
      const added = addStep(draft, entryId, { chapterId, kind: stats.length ? "stat" : "skill", name: stats[0]?.id ?? "", op: "add", value: "" });
      id = added.id;
      return added.project;
    }, t("what changes"));
    focusSoon(`[data-step="${id}"]`);
  };
  return (
    <section>
      <h3>{t("As the Story Goes On")}</h3>
      {[...ordered, ...lost].map((step) => (
        <div key={step.id} className="stat-step">
          <select value={step.chapterId === START || inBook.has(step.chapterId) ? step.chapterId : "gone"} aria-label={t("From Which Chapter")} onChange={(event) => set(step, { chapterId: event.target.value }, "chapter")}>
            {step.chapterId !== START && !inBook.has(step.chapterId) && <option value="gone">{t("Chapter no longer in the book")}</option>}
            <option value={START}>{t("The Start")}</option>
            <ChapterOptions project={project} />
          </select>
          <select value={step.kind} aria-label={t("What Sort of Thing")} onChange={(event) => set(step, { kind: event.target.value as StepKind, name: event.target.value === "stat" ? (stats[0]?.id ?? "") : "" }, "kind")}>
            {KINDS.filter((kind) => kind.id !== "stat" || stats.length).map((kind) => (
              <option key={kind.id} value={kind.id}>
                {kind.label}
              </option>
            ))}
          </select>
          {step.kind === "stat" ? (
            <select value={step.name} data-step={step.id} aria-label={t("Which Stat")} onChange={(event) => set(step, { name: event.target.value }, "name")}>
              {stats.map((stat) => (
                <option key={stat.id} value={stat.id}>
                  {stat.name.trim() || t("Untitled")}
                </option>
              ))}
            </select>
          ) : (
            <input value={step.name} data-step={step.id} list={`known-${step.kind}`} maxLength={200} aria-label={step.kind === "skill" ? t("Which Skill") : t("Which Item")} onChange={(event) => set(step, { name: event.target.value }, "name")} />
          )}
          <select value={step.op} aria-label={t("How It Changes")} onChange={(event) => set(step, { op: event.target.value as StatStep["op"] }, "op")}>
            <option value="add">{t("goes up by")}</option>
            <option value="set">{t("becomes")}</option>
          </select>
          <input value={step.value} spellCheck={false} maxLength={200} placeholder={step.op === "add" ? t("2, or -2") : t("3, or Adept")} aria-label={t("By How Much")} onChange={(event) => set(step, { value: event.target.value }, "value")} />
          <button type="button" className="ghost icon-button" aria-label={t("Remove This Change")} title={t("Remove")} onClick={() => change((draft) => removeStep(draft, entryId, step.id), t("what changes"))}>
            <CloseIcon size={13} />
          </button>
        </div>
      ))}
      {(["skill", "item"] as const).map((kind) => (
        <datalist key={kind} id={`known-${kind}`}>
          {names(kind).map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      ))}
      <select className="bible-chip-add" value="" aria-label={t("Add a Change, from a Chapter On")} onChange={(event) => event.target.value && add(event.target.value === "start" ? START : event.target.value)}>
        <option value="">{t("Changes in…")}</option>
        <option value="start">{t("The Start")}</option>
        <ChapterOptions project={project} />
      </select>
      {ordered.length > 0 && project.kind !== "screenplay" && (
        <p className="muted small">
          {t("To put their stats on the page, use Bubbles and Boxes in the toolbar.")}{" "}
          <button type="button" className="link-button" onClick={() => studio.setView("manuscript")}>
            {t("Go to the Page")}
          </button>
        </p>
      )}
    </section>
  );
}

/** How strong everyone gets, chapter by chapter. */
function Curve({ project, who, people, nameOf, stats }: { project: Project; who: string; people: string[]; nameOf: (id: string) => string; stats: Stat[] }) {
  const [pick, setPick] = useState(`stat:${stats[0]?.id ?? ""}`);
  const skills = [...new Map(statTracker(project).tracks.flatMap((track) => track.steps.filter((step) => step.kind === "skill" && step.name.trim()).map((step) => [step.name.trim().toLowerCase(), step.name.trim()] as const))).values()].sort();
  const options = [...stats.map((stat) => ({ value: `stat:${stat.id}`, label: stat.name.trim() || t("Untitled") })), ...skills.map((name) => ({ value: `skill:${name}`, label: name }))];
  const now = options.find((option) => option.value === pick) ?? options[0];
  const order = manuscriptOrder(project);
  const titles = order.map((id, index) => `${index + 1}. ${project.chapters.find((chapter) => chapter.id === id)?.title.trim() || t("Untitled Chapter")}`);
  const lines = useMemo(() => {
    if (!now) return [];
    const cut = now.value.indexOf(":");
    const what = { kind: now.value.slice(0, cut) as "stat" | "skill", name: now.value.slice(cut + 1) };
    // Each keeps their color whoever else is shown. With more people than colors, the one being looked at is always there.
    const shown = people.length <= SERIES || people.indexOf(who) < SERIES ? people.slice(0, SERIES) : [...people.slice(0, SERIES - 1), who];
    return shown.map((id, index) => ({ key: id, label: nameOf(id), color: `var(--series-${index + 1})`, values: curve(project, id, what) })).filter((line) => line.values.some((value) => value !== null));
  }, [project, now?.value, people.join(), who]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!now || !order.length) return null;
  return (
    <section>
      <div className="stats-head">
        <h3>{t("Power Curve")}</h3>
        <span className="spacer" />
        <select value={now.value} aria-label={t("What the Curve Shows")} onChange={(event) => setPick(event.target.value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {lines.length ? (
        <>
          <StepLines lines={lines} labels={titles} caption={t("{label} by the end of each chapter", { label: now.label })} />
          <details>
            <summary className="small">{t("As a Table")}</summary>
            <div className="stat-curve-table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("Chapter")}</th>
                    {lines.map((line) => (
                      <th key={line.key} className="num">{line.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {titles.map((title, index) => (
                    <tr key={order[index]}>
                      <td>{title}</td>
                      {lines.map((line) => (
                        <td key={line.key} className="num">{line.values[index]?.toLocaleString() ?? "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <p className="muted">{tx("No numbers for {label} yet.", { label: now.label })}</p>
      )}
    </section>
  );
}
