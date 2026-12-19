import { GROUP_LABELS, type FindingGroup } from "../analysis/types";
import { useStudio } from "../state/studio";

const GROUPS: FindingGroup[] = ["repetition", "style", "rhythm", "dialogue", "narrative"];

export function AnalysisView() {
  const studio = useStudio();
  const filtered = studio.analysisChapterId
    ? studio.findings.filter((finding) => finding.chapterId === studio.analysisChapterId)
    : studio.findings;
  const visible = filtered.filter((finding) => studio.groups[finding.group]);
  const chapter = studio.project?.chapters.find((item) => item.id === studio.analysisChapterId);
  return (
    <div className="analysis">
      <div className="outline-tools">
        <button
          type="button"
          disabled={!studio.activeChapterId || studio.analyzing}
          onClick={() => studio.activeChapterId && studio.selectAnalysisChapter(studio.activeChapterId)}
        >
          Analyze active chapter
        </button>
        {studio.analysisChapterId && (
          <button type="button" onClick={() => studio.selectAnalysisChapter(null)}>
            Show whole book
          </button>
        )}
        {GROUPS.map((group) => (
          <label key={group}>
            <input type="checkbox" checked={studio.groups[group]} onChange={() => studio.toggleGroup(group)} />
            {GROUP_LABELS[group]}
          </label>
        ))}
      </div>
      {studio.analyzing && <p className="empty-prose">Reading the book…</p>}
      {studio.analysisError && <p className="banner">{studio.analysisError}</p>}
      {studio.analysisNote && <p className="empty-prose">{studio.analysisNote}</p>}
      {studio.analysisChapterId && (
        <p className="empty-prose">Showing notes for {chapter?.title ?? "the active chapter"} only.</p>
      )}
      {!studio.analyzing && !studio.analysisError && visible.length === 0 && (
        <p className="empty-prose">
          {studio.analysisChapterId
            ? "No observations in this chapter for the groups that are on."
            : "No observations in the book for the groups that are on."}
        </p>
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
              {finding.chapterTitle && <span>{finding.chapterTitle}</span>}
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
