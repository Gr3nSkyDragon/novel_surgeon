import { t } from "../i18n";
import { pinTurn, type TurningPoint } from "../model/pacing";
import { manuscriptOrder } from "../model/project";
import type { Project } from "../model/types";
import { useStudioActions } from "../state/studio";

const short = (text: string) => (text.length > 60 ? `${text.slice(0, 60).trimEnd()}…` : text);

/** Where this book has a turning point: any chapter, or any scene with a beat. */
export function TurnPick({ project, structureId, turn }: { project: Project; structureId: string; turn: TurningPoint }) {
  const actions = useStudioActions();
  const byId = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  const named = turn.own && !turn.own.pinned ? byId.get(turn.own.chapterId)?.title : undefined;
  const value = turn.own?.pinned ? [turn.own.chapterId, turn.own.beatId].filter(Boolean).join(" ") : "";
  return (
    <select
      className="turn-pick"
      aria-label={t("Where {name} is", { name: turn.name })}
      value={value}
      onChange={(event) => {
        const [chapterId, beatId] = event.target.value.split(" ");
        actions.changeProject((current) => pinTurn(current, structureId, turn.name, chapterId ? { chapterId, ...(beatId ? { beatId } : {}) } : null), { label: t("moving a turning point") });
      }}
    >
      <option value="">{named ? t("By Name: {short}", { short: short(named) }) : t("Not Set")}</option>
      {manuscriptOrder(project).flatMap((id, index) => {
        const chapter = byId.get(id)!;
        const title = `${index + 1}. ${short(chapter.title.trim() || t("Untitled Chapter"))}`;
        return [
          <option key={id} value={id}>
            {title}
          </option>,
          ...chapter.beats.flatMap((beat, scene) => (beat.text.trim() || chapter.beats.length > 1 ? [<option key={beat.id} value={`${id} ${beat.id}`}>{`\u2003${short(beat.text.trim()) || t("Scene {scene}", { scene: scene + 1 })}`}</option>] : [])),
        ];
      })}
    </select>
  );
}
