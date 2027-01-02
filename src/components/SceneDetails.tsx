import { t, tx } from "../i18n";
import { bible, byName, type Entry } from "../model/bible";
import { bookBeats, sceneName, setSceneLines } from "../model/corkboard";
import { plotting } from "../model/plotting";
import { SCENE_LINKS, SCENE_MARKS, SCENE_STATUSES, sceneEntries, sceneLine, setScene } from "../model/scenes";
import { SETUP_KINDS, TWIST, addSetup, placedSetups, removeSetup, setupKind, setupName, twistsFor, updateSetup, type PlacedSetup, type SetupKind, type SetupPatch } from "../model/setups";
import { fromSeriesId, seriesId } from "../model/series";
import type { Beat, Project, SceneDetails as Details, SceneLink, SceneMark, SceneStatus } from "../model/types";
import { versionsOf } from "../model/versions";
import { openChapterTool } from "../state/chapterTools";
import { useSiblings } from "../state/series";
import { useStudio, useStudioActions } from "../state/studio";
import { CloseIcon, PlusIcon } from "./Icons";
import { TimeLabelPick } from "./TimeLabelPick";
import { WhenInput } from "./WhenInput";

const nameOf = (entry: Entry) => entry.name.trim() || t("Unnamed");

/** Under a beat: its scene in one line, which opens the panel. Nothing at all until something is filled in. */
export function SceneLine({ project, beat, open, onToggle }: { project: Project; beat: Beat; open: boolean; onToggle: () => void }) {
  const line = sceneLine(project, beat);
  if (!line || open) return null;
  return (
    <button type="button" className="scene-line" title={t("Scene Details")} onClick={onToggle}>
      {line}
    </button>
  );
}

/** Who sees the scene, who is in it, where, when, and how far along it is. */
export function ScenePanel({ project, chapterId, beat }: { project: Project; chapterId: string; beat: Beat }) {
  const actions = useStudioActions();
  const { entries } = bible(project);
  const people = entries.filter((entry) => entry.kind === "character").sort(byName);
  const places = entries.filter((entry) => entry.kind === "place").sort(byName);
  const { pov, place, cast } = sceneEntries(project, beat);
  const set = (patch: Partial<Details>, coalesce?: string) => actions.changeProject((current) => setScene(current, chapterId, beat.id, patch), { label: t("scene details"), coalesce: coalesce && `${coalesce}:${beat.id}` });
  const pick = (label: string, chosen: string | undefined, options: Entry[], none: string, onPick: (id: string | undefined) => void) => (
    <label className="scene-field">
      <span>{label}</span>
      <select value={chosen ?? ""} disabled={!options.length} onChange={(event) => onPick(event.target.value || undefined)}>
        <option value="">{options.length ? "" : none}</option>
        {options.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {nameOf(entry)}
          </option>
        ))}
      </select>
    </label>
  );
  const leaves = beat.scene?.leaves ?? [];
  const there = people.filter((entry) => entry.id === pov?.id || cast.some((item) => item.id === entry.id) || leaves.includes(entry.id));
  const { lines } = plotting(project);
  const own = beat.scene?.lines ?? [];
  const chips = (label: string, title: string, options: { id: string; name: string; hex?: string }[], chosen: string[], onChange: (ids: string[]) => void) => (
    <div className="scene-field scene-cast">
      <span title={title}>{label}</span>
      <div className="bible-chips">
        {options.map(({ id, name, hex }) => {
          const on = chosen.includes(id);
          return (
            <button key={id} type="button" className={on ? "bible-chip scene-toggle on" : "bible-chip scene-toggle"} aria-pressed={on} title={title} onClick={() => onChange(on ? chosen.filter((item) => item !== id) : [...chosen, id])}>
              {hex && <i className="scene-card-line" style={{ background: hex }} />} {name}
            </button>
          );
        })}
      </div>
    </div>
  );
  const marks = beat.scene?.marks ?? [];
  const first = bookBeats(project)[0]?.beat.id === beat.id;
  const versions = versionsOf(project, { chapterId, beatId: beat.id }).length;
  const rest = people.filter((entry) => !cast.some((item) => item.id === entry.id));
  return (
    <div className="scene-panel">
      {pick("POV", pov?.id, people, t("No characters yet"), (id) => set({ pov: id }))}
      {pick("Place", place?.id, places, t("No places yet"), (id) => set({ place: id }))}
      <label className="scene-field">
        <span>{t("When")}</span>
        <WhenInput calendar={project.calendar} data-tour="when" value={beat.scene?.when ?? ""} maxLength={300} placeholder={t("Day 3, dawn")} onChange={(when) => set({ when }, "scene-when")} />
      </label>
      <div className="scene-field">
        <span title={t("Shows on the Timeline")}>{t("Time")}</span>
        <TimeLabelPick project={project} value={beat.scene?.label} of={t("this scene")} onChange={(label) => set({ label })} />
      </div>
      <label className="scene-field">
        <span>{t("Status")}</span>
        <select value={beat.scene?.status ?? ""} onChange={(event) => set({ status: (event.target.value || undefined) as SceneStatus | undefined })}>
          <option value="" />
          {SCENE_STATUSES.map((status) => (
            <option key={status.id} value={status.id}>
              {status.label}
            </option>
          ))}
        </select>
      </label>
      {!first && (
        <label className="scene-field">
          <span>{t("Follows the Last Scene With")}</span>
          <select value={beat.scene?.link ?? ""} onChange={(event) => set({ link: (event.target.value || undefined) as SceneLink | undefined })}>
            <option value="" />
            {SCENE_LINKS.map((link) => (
              <option key={link.id} value={link.id}>
                {link.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="scene-field scene-cast">
        <span>{t("Present")}</span>
        <div className="bible-chips">
          {cast.map((entry) => (
            <button key={entry.id} type="button" className="bible-chip" title={t("Take Them Out")} onClick={() => set({ cast: cast.filter((item) => item.id !== entry.id).map((item) => item.id), leaves: leaves.filter((id) => id !== entry.id) })}>
              {nameOf(entry)} <CloseIcon size={11} />
            </button>
          ))}
          {rest.length > 0 && (
            <select className="bible-chip-add" value="" aria-label={t("Add Someone Who Is There")} onChange={(event) => event.target.value && set({ cast: [...cast.map((item) => item.id), event.target.value] })}>
              <option value="">{t("Add")}</option>
              {rest.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {nameOf(entry)}
                </option>
              ))}
            </select>
          )}
          {!people.length && <span className="muted small">{t("Characters come from the Story Bible.")}</span>}
        </div>
      </div>
      {there.length > 0 &&
        chips(t("Leaves the story here"), t("They die, or are never seen again"), there.map((entry) => ({ id: entry.id, name: nameOf(entry) })), leaves, (ids) => set({ leaves: ids }))}
      {lines.length > 0 &&
        chips("Plotlines", t("With none chosen, the scene is on its chapter’s plotlines"), lines.map((line) => ({ id: line.id, name: line.name || t("Untitled"), hex: line.hex })), own, (ids) =>
          actions.changeProject((current) => setSceneLines(current, chapterId, beat.id, ids), { label: t("scene details") }),
        )}
      <div className="scene-field scene-cast">
        <span>{t("Marks")}</span>
        <div className="bible-chips">
          {SCENE_MARKS.map(({ id, label, title }) => {
            const on = marks.includes(id);
            return (
              <button key={id} type="button" className={on ? "bible-chip scene-toggle on" : "bible-chip scene-toggle"} aria-pressed={on} title={title} onClick={() => set({ marks: (on ? marks.filter((item) => item !== id) : [...marks, id]) as SceneMark[] })}>
                {label}
              </button>
            );
          })}
        </div>
        {marks.includes("irony") && (
          <input value={beat.scene?.irony ?? ""} maxLength={500} aria-label={t("What the reader knows and a character doesn’t")} placeholder={t("The reader knows… but she doesn’t")} onChange={(event) => set({ irony: event.target.value }, "scene-irony")} />
        )}
      </div>
      <SceneSetups project={project} beat={beat} />
      <div className="scene-field">
        <span>{t("Versions")}</span>
        <button type="button" className="ghost small" onClick={() => openChapterTool({ kind: "versions", id: chapterId, beatId: beat.id })}>
          {versions > 1 ? t("{versions} versions", { versions }) : t("Write It Another Way")}
        </button>
      </div>
    </div>
  );
}

/** What a scene plants for later, and what it pays off. */
function SceneSetups({ project, beat }: { project: Project; beat: Beat }) {
  const actions = useStudioActions();
  const all = placedSetups(project);
  const { libraryId } = useStudio();
  /** What other books of the series set up and this scene pays off. */
  const promised = (useSiblings()?.books ?? []).flatMap((book) => (book.project.setups ?? []).filter((setup) => setup.toBook === libraryId && setup.to === beat.id).map((setup) => ({ setup, title: book.title })));
  const planted = all.filter((item) => item.setup.from === beat.id);
  const paid = all.filter((item) => item.to?.beat.id === beat.id && item.setup.from !== beat.id);
  const waiting = all.filter((item) => item.state === "open" && item.setup.from !== beat.id);
  return (
    <div className="scene-field scene-cast">
      <span>{t("Setups and Payoffs")}</span>
      {planted.map((item) => (
        <SetupRow key={item.setup.id} project={project} item={item} />
      ))}
      {paid.map(({ setup }) => (
        <div key={setup.id} className="setup">
          <div className="setup-row">
            <span className="setup-paid">
              {setupKind(setup).paid} “{setupName(setup)}”
            </span>
            <button type="button" className="icon-button small" aria-label={t("Not in This Scene")} title={t("Not in This Scene")} onClick={() => actions.changeProject((current) => updateSetup(current, setup.id, { to: null }), { label: "payoff" })}>
              <CloseIcon size={12} />
            </button>
          </div>
          {!setup.twist && <ChangesNote id={setup.id} value={setup.changes} />}
        </div>
      ))}
      {promised.map(({ setup, title }) => (
        <span key={setup.id} className="setup-paid">
          {tx("{paid} “{setupName}” from {title}", { paid: setupKind(setup).paid, setupName: setupName(setup), title })}
        </span>
      ))}
      <div className="setup-add">
        <button type="button" className="ghost small" onClick={() => actions.changeProject((current) => addSetup(current, beat.id).project, { label: t("new setup") })}>
          <PlusIcon size={13} />{" "}{t("Set Something Up")}
        </button>
        {waiting.length > 0 && (
          <select value="" aria-label={t("Pay Off a Setup Here")} onChange={(event) => event.target.value && actions.changeProject((current) => updateSetup(current, event.target.value, { to: beat.id }), { label: "payoff" })}>
            <option value="">{t("Pay Something Off")}</option>
            {waiting.map(({ setup }) => (
              <option key={setup.id} value={setup.id}>
                {setupName(setup)}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

/** What the payoff does to the story, once there is one. */
function ChangesNote({ id, value = "" }: { id: string; value?: string }) {
  const actions = useStudioActions();
  return (
    <input
      className="setup-changes"
      value={value}
      maxLength={2000}
      aria-label={t("What changes because of this?")}
      placeholder={t("What changes because of this?")}
      onChange={(event) => actions.changeProject((current) => updateSetup(current, id, { changes: event.target.value }), { label: "payoff", coalesce: `setup-changes:${id}` })}
    />
  );
}

/** A payoff as a list of scenes gives it: a scene of this book, a book and a scene of it, or one of the twists. */
export function payoffFrom(value: string): Pick<SetupPatch, "to" | "toBook" | "twist"> {
  if (value.startsWith(TWIST)) return { to: null, twist: value.slice(TWIST.length) };
  const { bookId, id } = fromSeriesId(value);
  return bookId ? { to: id, toBook: bookId } : { to: value || null };
}

/** One setup: what is planted, and the scene that answers it. */
export function SetupRow({ project, item: { setup, state } }: { project: Project; item: PlacedSetup }) {
  const actions = useStudioActions();
  const others = useSiblings()?.books ?? [];
  const away = setup.toBook ? others.find((book) => book.id === setup.toBook) : undefined;
  const scenes = bookBeats(project).filter((scene) => scene.beat.id !== setup.from);
  const kind = setupKind(setup);
  const twists = twistsFor(project, setup);
  return (
    <div className="setup">
      <div className="setup-row">
        <select className="setup-kind" aria-label={t("Type")} value={kind.id} onChange={(event) => actions.changeProject((current) => updateSetup(current, setup.id, { kind: event.target.value as SetupKind | "setup" }), { label: t("setup type") })}>
          {SETUP_KINDS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <input
          value={setup.text}
          maxLength={500}
          aria-label={t("What Is Set Up")}
          placeholder={kind.example}
          // A setup just added is there to be named.
          autoFocus={!setup.text}
          onChange={(event) => actions.changeProject((current) => updateSetup(current, setup.id, { text: event.target.value }), { label: "setup", coalesce: `setup:${setup.id}` })}
        />
        <select
          aria-label={t("Paid Off In")}
          className={state === "paid" || state === "elsewhere" ? undefined : "setup-open"}
          value={state === "gone" ? "" : setup.twist ? `${TWIST}${setup.twist}` : setup.toBook ? seriesId(setup.toBook, setup.to!) : (setup.to ?? "")}
          onChange={(event) => actions.changeProject((current) => updateSetup(current, setup.id, payoffFrom(event.target.value)), { label: "payoff" })}
        >
          <option value="">{kind.waiting}</option>
          {twists.length > 0 && (
            <optgroup label={t("Twists")}>
              {twists.map((twist) => (
                <option key={twist.id} value={`${TWIST}${twist.id}`}>
                  {setupName(twist)}
                </option>
              ))}
            </optgroup>
          )}
          {scenes.map((scene) => (
            <option key={scene.beat.id} value={scene.beat.id}>
              {sceneName(project, scene)}
            </option>
          ))}
          {others.map((book) => (
            <optgroup key={book.id} label={book.title}>
              {bookBeats(book.project).map((scene) => (
                <option key={scene.beat.id} value={seriesId(book.id, scene.beat.id)}>
                  {sceneName(book.project, scene)}
                </option>
              ))}
            </optgroup>
          ))}
          {setup.toBook && !(away && bookBeats(away.project).some((scene) => scene.beat.id === setup.to)) && <option value={seriesId(setup.toBook, setup.to!)}>{t("In Another Book")}</option>}
        </select>
        <button type="button" className="icon-button small" aria-label={t("Remove")} title={t("Remove")} onClick={() => actions.changeProject((current) => removeSetup(current, setup.id), { label: t("removing a setup") })}>
          <CloseIcon size={12} />
        </button>
      </div>
      {(state === "paid" || state === "elsewhere") && !setup.twist && <ChangesNote id={setup.id} value={setup.changes} />}
    </div>
  );
}
