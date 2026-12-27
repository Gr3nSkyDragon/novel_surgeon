import { structuresByGroup } from "../model/structures";
import type { Project } from "../model/types";
import { useStudioActions } from "../state/studio";

/** Chooses the story structure whose turning points are drawn on this book's charts. */
export function StructurePick({ project }: { project: Project }) {
  const actions = useStudioActions();
  return (
    <label className="field-inline small">
      Turning points
      <select
        value={project.pacing ?? ""}
        onChange={(event) => {
          const pacing = event.target.value || undefined;
          actions.changeProject((current) => ({ ...current, pacing }), { label: "changing the story structure on the charts" });
        }}
      >
        <option value="">Don’t show</option>
        {structuresByGroup.map(({ group, structures }) => (
          <optgroup key={group} label={group}>
            {structures.map((structure) => (
              <option key={structure.id} value={structure.id}>
                {structure.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
