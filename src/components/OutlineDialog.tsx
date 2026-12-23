import { useMemo, useRef, useState } from "react";
import { outlineMarkdown, outlineSourceFromHtml, outlineText, parseOutline, planFromOutline, withIds, type Outline } from "../model/outlinePlan";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";

const count = (value: number, unit: string) => `${value.toLocaleString()} ${unit}${value === 1 ? "" : "s"}`;

/** Read an outline file the writer picked: Markdown or plain text as it is, a Word document by its headings and lists. */
async function readOutlineFile(file: File): Promise<string> {
  if (/\.docx$/i.test(file.name)) {
    const mammoth = await import("mammoth");
    const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    return outlineSourceFromHtml(result.value);
  }
  return file.text();
}

/**
 * Build the manuscript from an outline, or bring its layout in line with a
 * changed one. Shows everything that will happen first; the writing is never
 * changed, and chapters with words the outline leaves out go to Cut Content.
 */
/** @param from An outline that has come from the phone, to look over and lay out. */
export function OutlineDialog({ from, onClose }: { from?: Outline; onClose: () => void }) {
  const studio = useStudio();
  const project = studio.project;
  const [source, setSource] = useState(() => (from ? outlineText(from) : ""));
  const [problem, setProblem] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const plan = useMemo(() => {
    if (!project || !source.trim()) return null;
    const outline = !from ? parseOutline(source, project.title) : source === outlineText(from) ? from : withIds(parseOutline(source, project.title), from);
    if (!outline.some((act) => act.chapters.length)) return null;
    return planFromOutline(project, studio.texts, outline);
  }, [project, studio.texts, source, from]);
  if (!project) return null;

  const cutWords = plan?.cut.reduce((sum, item) => sum + item.words, 0) ?? 0;
  const action = !plan ? "Lay out the manuscript" : !plan.hasWriting ? `Create ${count(plan.counts.chapters, "chapter")}` : plan.cut.length ? `Update, and move ${plan.cut.length} to Cut Content` : "Update the manuscript";
  return (
    <Dialog title={from ? "Outline from the phone" : "Manuscript from an outline"} className="outline-dialog" onClose={onClose}>
      <p className="muted small">
        Acts and chapters as headings (<code>#</code> and <code>##</code>), a nested list, or lines such as “Act One” and “Chapter 3: The Storm”. Bullet points under a chapter
        are its beats; other lines are its synopsis.
      </p>
      <div className="row outline-dialog-sources">
        <button type="button" onClick={() => picker.current?.click()}>
          Open an outline file…
        </button>
        <button type="button" className="ghost" onClick={() => setSource(outlineMarkdown(project))}>
          Start from this book’s outline
        </button>
        <input
          ref={picker}
          type="file"
          accept=".md,.markdown,.txt,.docx"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setProblem(null);
            readOutlineFile(file)
              .then(setSource)
              .catch(() => setProblem(`${file.name} could not be read.`));
          }}
        />
      </div>
      <textarea
        className="outline-dialog-text"
        aria-label="Outline"
        spellCheck
        placeholder={"# Act One\n\n## Chapter 1: The Ferry\nMara crosses the river at night.\n- The ferryman warns her\n- The letter is gone\n\n## Chapter 2: The Bank"}
        value={source}
        onChange={(event) => setSource(event.target.value)}
      />
      {problem && <p className="danger-text small">{problem}</p>}
      {source.trim() && !plan && <p className="muted small">No chapters found yet. Give each chapter its own heading, list item or line.</p>}
      {plan && (
        <div className="outline-preview" aria-live="polite">
          <p className="small">
            <strong>
              {count(plan.counts.acts, "act")} · {count(plan.counts.chapters, "chapter")}
            </strong>
            {plan.hasWriting
              ? ` · ${plan.counts.added} new, ${plan.counts.kept} already in the manuscript${plan.counts.moved ? `, ${plan.counts.moved} moving` : ""}${plan.counts.renamed ? `, ${plan.counts.renamed} renamed` : ""}`
              : " · each one an empty chapter, ready to write"}
          </p>
          <ol className="outline-preview-acts">
            {plan.acts.map((act) => (
              <li key={act.id}>
                <span className="outline-preview-act">
                  {act.title}
                  {act.isNew && plan.hasWriting && <em> new act</em>}
                </span>
                <ol>
                  {act.chapters.map((chapter) => (
                    <li key={chapter.id} className={chapter.status}>
                      <span>{chapter.title}</span>
                      <span className="muted">
                        {chapter.status === "new" ? (plan.hasWriting ? "new" : "") : count(chapter.words, "word")}
                        {chapter.renamedFrom && ` · was “${chapter.renamedFrom}”`}
                      </span>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
          {plan.cut.length > 0 && (
            <div className="outline-warning" role="alert">
              <strong>
                {plan.cut.length === 1 ? "One chapter" : `${plan.cut.length} chapters`} in the manuscript {plan.cut.length === 1 ? "isn’t" : "aren’t"} in this outline.
              </strong>{" "}
              {cutWords > 0 ? `${plan.cut.length === 1 ? "It moves" : "They move"} to Cut Content with ${plan.cut.length === 1 ? "its" : "their"} ${count(cutWords, "word")}, where you can drag ${plan.cut.length === 1 ? "it" : "them"} back.` : `${plan.cut.length === 1 ? "It moves" : "They move"} to Cut Content, notes and all.`}
              <ul>
                {plan.cut.map((item) => (
                  <li key={item.id}>
                    {item.title} <span className="muted">· {count(item.words, "word")}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {plan.dropped.length > 0 && (
            <p className="muted small">
              {plan.dropped.length === 1 ? "An empty chapter" : `${plan.dropped.length} empty chapters`} not in the outline {plan.dropped.length === 1 ? "goes" : "go"}:{" "}
              {plan.dropped.map((item) => `“${item.title}”`).join(", ")}.
            </p>
          )}
          {plan.hasWriting && <p className="muted small">Your writing is not changed: chapters the outline still names keep their words wherever they move. You can undo this.</p>}
        </div>
      )}
      <div className="row">
        <button
          type="button"
          className="primary"
          disabled={!plan}
          onClick={() => {
            if (!plan) return;
            studio.applyOutline(plan);
            onClose();
          }}
        >
          {action}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Dialog>
  );
}
