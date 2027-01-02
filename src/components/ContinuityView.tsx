import { t, tx } from "../i18n";
import { useMemo } from "react";
import { storyChecks } from "../model/continuity";
import { sceneName } from "../model/corkboard";
import { placedSetups } from "../model/setups";
import type { Project } from "../model/types";
import { answerStructure, chaptersToCheck, STRUCTURE_QUESTIONS } from "../model/structuralPass";
import { useStudio } from "../state/studio";
import { Card } from "./cards";
import { SetupRow } from "./SceneDetails";

/** Insights > Continuity: where the plan contradicts itself, and every setup with its payoff. */
export function ContinuityView({ project }: { project: Project }) {
  const studio = useStudio();
  const found = useMemo(() => storyChecks(project, studio.texts), [project, studio.texts]);
  const hidden = new Set(project.dismissedCallouts ?? []);
  const checks = found.filter((check) => !hidden.has(check.key));
  const away = found.length - checks.length;
  const setups = placedSetups(project);
  return (
    <div className="insights-body">
      <Card title={t("Worth checking")} subtitle={t("From your scene details, plotlines, relationships, and the Timeline.")} wide>
        {checks.length === 0 ? (
          <p className="muted">{t("Nothing contradicts itself.")}</p>
        ) : (
          <ul className="callouts">
            {checks.map((check) => (
              <li key={check.key}>
                <div>
                  <p>{check.text.split("**").map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part))}</p>
                  <p className="muted small">{check.detail}</p>
                </div>
                <div className="row">
                  {check.chapterIds.slice(0, 3).map((id) => (
                    <button key={id} type="button" className="ghost small" title={t("Open This Chapter")} onClick={() => studio.selectChapter(id, { scroll: true })}>
                      {project.chapters.find((chapter) => chapter.id === id)?.title || t("Untitled Chapter")}
                    </button>
                  ))}
                  <button type="button" className="icon-button small callout-dismiss" aria-label={t("It’s meant to be that way: hide it")} title={t("It’s meant to be that way: hide it")} onClick={() => studio.dismissCallout(check.key)}>
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {away > 0 && (
          <p className="muted small callout-hidden">
            {tx("{away} hidden ·", { away })}{" "}
            <button type="button" className="link-button" onClick={studio.restoreCallouts}>
              {t("Bring Back")}
            </button>
          </p>
        )}
      </Card>
      <Card title={t("Setups and Payoffs")} wide>
        {setups.length === 0 ? (
          <p className="muted">{t("Add one from a scene’s details.")}</p>
        ) : (
          <ul className="setup-list">
            {setups.map((item) => (
              <li key={item.setup.id}>
                <SetupRow project={project} item={item} />
                <span className="muted small">
                  {item.setup.kind === "twist" ? t("In ") : t("Set up in ")}
                  {sceneName(project, item.from)}
                  {item.state === "early" && t(" · paid off before it is set up")}
                  {item.state === "gone" && t(" · its payoff is no longer in the book")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <StructuralPass project={project} />
    </div>
  );
}

/** How many of a question's chapters to name before counting the rest. */
const NAMED = 4;

/** Four questions to ask of a finished draft, each with the chapters worth starting with. */
function StructuralPass({ project }: { project: Project }) {
  const studio = useStudio();
  return (
    <Card title={t("Structural Revision")} subtitle={t("Questions for a finished draft.")} wide>
      <ul className="structural-pass">
        {STRUCTURE_QUESTIONS.map(({ key, name, ask }) => {
          const answer = project.structure?.[key];
          const look = chaptersToCheck(project, key);
          return (
            <li key={key}>
              <label className="toggle">
                <input type="checkbox" checked={!!answer?.done} onChange={(event) => studio.changeProject((current) => answerStructure(current, key, { done: event.target.checked }), { label: t("the revision checklist") })} />
                <span>
                  <strong>{name}</strong> <span className="muted">{ask}</span>
                </span>
              </label>
              {look.length > 0 && !answer?.done && (
                <div className="row">
                  <span className="muted small">{key === "links" ? t("“And then” in") : t("No theme is strongest in")}</span>
                  {look.slice(0, NAMED).map((id) => (
                    <button key={id} type="button" className="ghost small" title={t("Open This Chapter")} onClick={() => studio.selectChapter(id, { scroll: true })}>
                      {project.chapters.find((chapter) => chapter.id === id)?.title || t("Untitled Chapter")}
                    </button>
                  ))}
                  {look.length > NAMED && <span className="muted small">{tx("and {look} more", { look: look.length - NAMED })}</span>}
                </div>
              )}
              <textarea rows={1} value={answer?.note ?? ""} placeholder={t("What to fix")} aria-label={t("{name}: what to fix", { name })} onChange={(event) => studio.changeProject((current) => answerStructure(current, key, { note: event.target.value }), { label: t("the revision checklist"), coalesce: `structure:${key}` })} />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
