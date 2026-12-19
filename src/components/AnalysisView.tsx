import { GROUP_LABELS, type FindingGroup } from "../analysis/types";
import { useStudio } from "../state/studio";

const GROUPS: FindingGroup[] = ["repetition", "style", "rhythm", "dialogue", "narrative"];

export function AnalysisView() {
  const studio = useStudio();
  const visible = studio.findings.filter((finding) => studio.groups[finding.group]);
  return (
    <div className="analysis">
      <div className="outline-tools">
        {GROUPS.map((group) => (
          <label key={group}>
            <input type="checkbox" checked={studio.groups[group]} onChange={() => studio.toggleGroup(group)} />
            {GROUP_LABELS[group]}
          </label>
        ))}
      </div>
      {studio.analysisError && <p className="banner">{studio.analysisError}</p>}
      {!studio.analysisError && visible.length === 0 && (
        <p className="empty-prose">No observations in the open chapter for the groups that are on.</p>
      )}
      <ul className="finding-list">
        {visible.map((finding) => (
          <li key={finding.id}>
            <button
              type="button"
              className={finding.id === studio.selectedFindingId ? "finding active" : "finding"}
              onClick={() => studio.selectFinding(finding)}
            >
              <span className={`pill ${finding.group}`}>{GROUP_LABELS[finding.group]}</span>
              <strong>{finding.message}</strong>
              {finding.excerpt && <q>{finding.excerpt}</q>}
              <span>
                Line {finding.line}, column {finding.column}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
