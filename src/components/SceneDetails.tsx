import { bible, byName, type Entry } from "../model/bible";
import { bookBeats, sceneName, setSceneLines } from "../model/corkboard";
import { plotting } from "../model/plotting";
import { SCENE_STATUSES, sceneEntries, sceneLine, setScene } from "../model/scenes";
import { addSetup, placedSetups, removeSetup, updateSetup, type PlacedSetup } from "../model/setups";
import type { Beat, Project, SceneDetails as Details, SceneStatus } from "../model/types";
import { versionsOf } from "../model/versions";
import { openChapterTool } from "../state/chapterTools";
import { useStudioActions } from "../state/studio";
import { CloseIcon, PlusIcon } from "./Icons";
import { TimeLabelPick } from "./TimeLabelPick";

const nameOf = (entry: Entry) => entry.name.trim() || "Unnamed";

/** Under a beat: its scene in one line, which opens the panel. Nothing at all until something is filled in. */
export function SceneLine({ project, beat, open, onToggle }: { project: Project; beat: Beat; open: boolean; onToggle: () => void }) {
  const line = sceneLine(project, beat);
  if (!line || open) return null;
  return (
    <button type="button" className="scene-line" title="Scene details" onClick={onToggle}>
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
  const set = (patch: Partial<Details>, coalesce?: string) => actions.changeProject((current) => setScene(current, chapterId, beat.id, patch), { label: "scene details", coalesce: coalesce && `${coalesce}:${beat.id}` });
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
  const versions = versionsOf(project, { chapterId, beatId: beat.id }).length;
  const rest = people.filter((entry) => !cast.some((item) => item.id === entry.id));
  return (
    <div className="scene-panel">
      {pick("POV", pov?.id, people, "No characters yet", (id) => set({ pov: id }))}
      {pick("Place", place?.id, places, "No places yet", (id) => set({ place: id }))}
      <label className="scene-field">
        <span>When</span>
        <input value={beat.scene?.when ?? ""} maxLength={300} placeholder="Day 3, dawn" onChange={(event) => set({ when: event.target.value }, "scene-when")} />
      </label>
      <div className="scene-field">
        <span title="Why it is out of the order things happen in. It shows on the Timeline.">Time</span>
        <TimeLabelPick project={project} value={beat.scene?.label} of="this scene" onChange={(label) => set({ label })} />
      </div>
      <label className="scene-field">
        <span>Status</span>
        <select value={beat.scene?.status ?? ""} onChange={(event) => set({ status: (event.target.value || undefined) as SceneStatus | undefined })}>
          <option value="" />
          {SCENE_STATUSES.map((status) => (
            <option key={status.id} value={status.id}>
              {status.label}
            </option>
          ))}
        </select>
      </label>
      <div className="scene-field scene-cast">
        <span>Present</span>
        <div className="bible-chips">
          {cast.map((entry) => (
            <button key={entry.id} type="button" className="bible-chip" title="Take them out" onClick={() => set({ cast: cast.filter((item) => item.id !== entry.id).map((item) => item.id), leaves: leaves.filter((id) => id !== entry.id) })}>
              {nameOf(entry)} <CloseIcon size={11} />
            </button>
          ))}
          {rest.length > 0 && (
            <select className="bible-chip-add" value="" aria-label="Add someone who is there" onChange={(event) => event.target.value && set({ cast: [...cast.map((item) => item.id), event.target.value] })}>
              <option value="">Add</option>
              {rest.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {nameOf(entry)}
                </option>
              ))}
            </select>
          )}
          {!people.length && <span className="muted small">Characters come from the Story Bible.</span>}
        </div>
      </div>
      {there.length > 0 &&
        chips("Leaves the story here", "They die, or are never seen again", there.map((entry) => ({ id: entry.id, name: nameOf(entry) })), leaves, (ids) => set({ leaves: ids }))}
      {lines.length > 0 &&
        chips("Plotlines", "With none chosen, the scene is on its chapter’s plotlines", lines.map((line) => ({ id: line.id, name: line.name || "Untitled", hex: line.hex })), own, (ids) =>
          actions.changeProject((current) => setSceneLines(current, chapterId, beat.id, ids), { label: "scene details" }),
        )}
      <SceneSetups project={project} beat={beat} />
      <div className="scene-field">
        <span>Versions</span>
        <button type="button" className="ghost small" onClick={() => openChapterTool({ kind: "versions", id: chapterId, beatId: beat.id })}>
          {versions > 1 ? `${versions} versions` : "Write it another way"}
        </button>
      </div>
    </div>
  );
}

/** What a scene plants for later, and what it pays off. */
function SceneSetups({ project, beat }: { project: Project; beat: Beat }) {
  const actions = useStudioActions();
  const all = placedSetups(project);
  const planted = all.filter((item) => item.setup.from === beat.id);
  const paid = all.filter((item) => item.setup.to === beat.id);
  const waiting = all.filter((item) => item.state === "open" && item.setup.from !== beat.id);
  return (
    <div className="scene-field scene-cast">
      <span>Setups and payoffs</span>
      {planted.map((item) => (
        <SetupRow key={item.setup.id} project={project} item={item} />
      ))}
      {paid.map(({ setup }) => (
        <div key={setup.id} className="setup-row">
          <span className="setup-paid">Pays off “{setup.text.trim() || "Untitled setup"}”</span>
          <button type="button" className="icon-button small" aria-label="It isn’t paid off here" title="It isn’t paid off here" onClick={() => actions.changeProject((current) => updateSetup(current, setup.id, { to: null }), { label: "payoff" })}>
            <CloseIcon size={12} />
          </button>
        </div>
      ))}
      <div className="setup-add">
        <button type="button" className="ghost small" onClick={() => actions.changeProject((current) => addSetup(current, beat.id).project, { label: "new setup" })}>
          <PlusIcon size={13} /> Set something up
        </button>
        {waiting.length > 0 && (
          <select value="" aria-label="Pay off a setup here" onChange={(event) => event.target.value && actions.changeProject((current) => updateSetup(current, event.target.value, { to: beat.id }), { label: "payoff" })}>
            <option value="">Pay something off</option>
            {waiting.map(({ setup }) => (
              <option key={setup.id} value={setup.id}>
                {setup.text.trim() || "Untitled setup"}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

/** One setup: what is planted, and the scene that answers it. */
export function SetupRow({ project, item: { setup, state } }: { project: Project; item: PlacedSetup }) {
  const actions = useStudioActions();
  const scenes = bookBeats(project).filter((scene) => scene.beat.id !== setup.from);
  return (
    <div className="setup-row">
      <input
        value={setup.text}
        maxLength={500}
        aria-label="What is set up"
        placeholder="The gun on the wall"
        // A setup just added is there to be named.
        autoFocus={!setup.text}
        onChange={(event) => actions.changeProject((current) => updateSetup(current, setup.id, { text: event.target.value }), { label: "setup", coalesce: `setup:${setup.id}` })}
      />
      <select
        aria-label="Paid off in"
        className={state === "paid" ? undefined : "setup-open"}
        value={state === "gone" ? "" : (setup.to ?? "")}
        onChange={(event) => actions.changeProject((current) => updateSetup(current, setup.id, { to: event.target.value || null }), { label: "payoff" })}
      >
        <option value="">Not paid off yet</option>
        {scenes.map((scene) => (
          <option key={scene.beat.id} value={scene.beat.id}>
            {sceneName(project, scene)}
          </option>
        ))}
      </select>
      <button type="button" className="icon-button small" aria-label="Remove this setup" title="Remove this setup" onClick={() => actions.changeProject((current) => removeSetup(current, setup.id), { label: "removing a setup" })}>
        <CloseIcon size={12} />
      </button>
    </div>
  );
}
