import { useMemo } from "react";
import { storyChecks } from "../model/continuity";
import { sceneName } from "../model/corkboard";
import { placedSetups } from "../model/setups";
import type { Project } from "../model/types";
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
      <Card title="Worth checking" subtitle="From your scene details, plotlines, relationships, and the Timeline." wide>
        {checks.length === 0 ? (
          <p className="muted">Nothing contradicts itself.</p>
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
                    <button key={id} type="button" className="ghost small" title="Open this chapter" onClick={() => studio.selectChapter(id, { scroll: true })}>
                      {project.chapters.find((chapter) => chapter.id === id)?.title || "Untitled chapter"}
                    </button>
                  ))}
                  <button type="button" className="icon-button small callout-dismiss" aria-label="It’s meant to be that way: hide it" title="It’s meant to be that way: hide it" onClick={() => studio.dismissCallout(check.key)}>
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {away > 0 && (
          <p className="muted small callout-hidden">
            {away} hidden ·{" "}
            <button type="button" className="link-button" onClick={studio.restoreCallouts}>
              Bring back
            </button>
          </p>
        )}
      </Card>
      <Card title="Setups and payoffs" wide>
        {setups.length === 0 ? (
          <p className="muted">Add one from a scene’s details.</p>
        ) : (
          <ul className="setup-list">
            {setups.map((item) => (
              <li key={item.setup.id}>
                <SetupRow project={project} item={item} />
                <span className="muted small">
                  {item.setup.kind === "twist" ? "In " : "Set up in "}
                  {sceneName(project, item.from)}
                  {item.state === "early" && " · paid off before it is set up"}
                  {item.state === "gone" && " · its payoff is no longer in the book"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
