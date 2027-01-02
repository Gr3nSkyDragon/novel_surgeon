import { t } from "../i18n";
import { beatCount, structureById, structuresByGroup, type Structure } from "../model/structures";
import { chooseStructure } from "../model/pacing";
import type { Project } from "../model/types";
import { useOwnStructures } from "../state/ownStructures";
import { useStudioActions } from "../state/studio";

/** Every structure under its heading, the writer's own first. */
export function StructureOptions({ own, beats }: { own: Structure[]; beats?: boolean }) {
  const groups = own.length ? [{ group: "Yours", structures: own }, ...structuresByGroup] : structuresByGroup;
  return groups.map(({ group, structures }) => (
    <optgroup key={group} label={t(group)}>
      {structures.map((structure) => (
        <option key={structure.id} value={structure.id}>
          {beats ? t("{name} ({beatCount} beats)", { name: structure.name, beatCount: beatCount(structure) }) : structure.name}
        </option>
      ))}
    </optgroup>
  ));
}

/** Chooses the story structure whose turning points are drawn on this book's charts. */
export function StructurePick({ project }: { project: Project }) {
  const actions = useStudioActions();
  const kept = useOwnStructures();
  // The one this book brought with it may never have been on this computer.
  const brought = project.ownStructure && !kept.some((item) => item.id === project.ownStructure!.id) ? [project.ownStructure] : [];
  const own = [...kept, ...brought];
  return (
    <label className="field-inline small">
      {t("Turning points")}
      <select
        value={project.pacing ?? ""}
        onChange={(event) => {
          const chosen = own.find((item) => item.id === event.target.value) ?? structureById(event.target.value);
          actions.changeProject((current) => chooseStructure(current, chosen), { label: t("changing the story structure on the charts") });
        }}
      >
        <option value="">{t("Don’t show")}</option>
        <StructureOptions own={own} />
      </select>
    </label>
  );
}
