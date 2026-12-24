import { bible, byName, type Entry } from "../model/bible";
import { SCENE_STATUSES, sceneEntries, sceneLine, setScene } from "../model/scenes";
import type { Beat, Project, SceneDetails as Details, SceneStatus } from "../model/types";
import { useStudioActions } from "../state/studio";
import { CloseIcon } from "./Icons";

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
  const rest = people.filter((entry) => !cast.some((item) => item.id === entry.id));
  return (
    <div className="scene-panel">
      {pick("POV", pov?.id, people, "No characters yet", (id) => set({ pov: id }))}
      {pick("Place", place?.id, places, "No places yet", (id) => set({ place: id }))}
      <label className="scene-field">
        <span>When</span>
        <input value={beat.scene?.when ?? ""} maxLength={300} placeholder="Day 3, dawn" onChange={(event) => set({ when: event.target.value }, "scene-when")} />
      </label>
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
            <button key={entry.id} type="button" className="bible-chip" title="Take them out" onClick={() => set({ cast: cast.filter((item) => item.id !== entry.id).map((item) => item.id) })}>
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
    </div>
  );
}
