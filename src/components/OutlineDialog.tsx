import { useMemo, useRef, useState } from "react";
import { outlineDraft } from "../model/keepAs";
import { manuscriptOrder } from "../model/project";
import { outlineMarkdown, outlineSourceFromHtml, outlineText, parseOutline, planFromOutline, withIds, type Outline } from "../model/outlinePlan";
import { structureById, structureText } from "../model/structures";
import { STRUCTURE_FILE, structureFile, structureFromBook } from "../model/ownStructures";
import { overlayStructure } from "../model/pacing";
import { cachedWordCount } from "../model/wordcache";
import { forgetStructure, keepStructure, readStructureFile, useOwnStructures } from "../state/ownStructures";
import { saveBlob, useStudio } from "../state/studio";
import { useOutlineAs } from "../state/outlineAs";
import { OutlineAsPick } from "./OutlineAsPick";
import { StructureOptions } from "./StructurePick";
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
/** @param from An outline that has come from the phone, to look over and lay out. @param text One to start from. */
export function OutlineDialog({ from, text = "", onClose }: { from?: Outline; text?: string; onClose: () => void }) {
  const studio = useStudio();
  const project = studio.project;
  const as = useOutlineAs();
  /** A missive's outline as it comes, until the writer changes it. */
  const draft = useMemo(() => (text && project ? outlineDraft(project, studio.texts, text, as) : ""), [text, project, studio.texts, as]);
  const [typed, setSource] = useState<string | null>(from ? outlineText(from) : null);
  const source = typed ?? draft;
  const [problem, setProblem] = useState<string | null>(null);
  /** The story structure put in, whose scenes start out as ideas. */
  const [structure, setStructure] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const structurePicker = useRef<HTMLInputElement>(null);
  const own = useOwnStructures();
  const chosen = own.find((item) => item.id === structure) ?? structureById(structure);
  const words = (id: string) => cachedWordCount(studio.texts[id] ?? "");
  const begun = Object.values(studio.texts).some((text) => text.trim());
  const plan = useMemo(() => {
    if (!project || !source.trim()) return null;
    const outline = !from ? parseOutline(source, project.title) : source === outlineText(from) ? from : withIds(parseOutline(source, project.title), from);
    if (!outline.some((act) => act.chapters.length)) return null;
    return planFromOutline(project, studio.texts, outline, structure ? "idea" : undefined);
  }, [project, studio.texts, source, from, structure]);
  if (!project) return null;
  const order = manuscriptOrder(project);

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
          Open an outline file
        </button>
        <button type="button" className="ghost" onClick={() => {
            setStructure("");
            setSource(outlineMarkdown(project));
          }}>
          Start from this book’s outline
        </button>
        <select
          aria-label="Start from a story structure"
          value={structure}
          onChange={(event) => {
            const next = own.find((item) => item.id === event.target.value) ?? structureById(event.target.value);
            setStructure(next?.id ?? "");
            if (!next) return;
            // A book with writing in it keeps its chapters, and the structure goes after them.
            setSource(`${begun ? `${outlineMarkdown(project)}\n` : ""}${structureText(next)}`);
          }}
        >
          <option value="">Start from a story structure</option>
          <StructureOptions own={own} beats />
        </select>
        <button type="button" className="ghost" onClick={() => structurePicker.current?.click()}>
          Import a structure
        </button>
        <button
          type="button"
          className="ghost"
          title="Reuse this book’s acts, chapters and synopses in other books"
          onClick={() => {
            const made = structureFromBook(project, words);
            if (made) studio.notify(`Saved “${keepStructure(made).name}” with your structures`);
          }}
        >
          Save this book’s outline as a structure
        </button>
        <input
          ref={structurePicker}
          type="file"
          accept=".json,.md,.markdown,.txt,.docx"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setProblem(null);
            readStructureFile(file)
              .catch(() => null)
              .then((read) => (read ? studio.notify(`Added “${keepStructure(read).name}” to your structures`) : setProblem(`No structure was found in ${file.name}.`)));
          }}
        />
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
              .then((text) => {
                setStructure("");
                setSource(text);
              })
              .catch(() => setProblem(`${file.name} could not be read.`));
          }}
        />
      </div>
      {text && <OutlineAsPick disabled={typed !== null && typed !== draft} />}
      <textarea
        className="outline-dialog-text"
        aria-label="Outline"
        spellCheck
        placeholder={"# Act One\n\n## Chapter 1: The Ferry\nMara crosses the river at night.\n- The ferryman warns her\n- The letter is gone\n\n## Chapter 2: The Bank"}
        value={source}
        onChange={(event) => setSource(event.target.value)}
      />
      {chosen && (
        <div className="row outline-structure">
          <span className="muted small">{[chosen.name, chosen.by].filter(Boolean).join(": ")}. One chapter for each beat.</span>
          {!from && order.length > 1 && chosen.turns.length > 0 && (
            <button
              type="button"
              className="small"
              title="Marks where each turning point falls, and adds no chapters. Move them in Insights > Chapter lengths."
              onClick={() => {
                studio.changeProject((current) => overlayStructure(current, chosen, words), { label: "laying a structure over the book" });
                studio.notify(`Marked ${count(chosen.turns.length, "turning point")} on your chapters`, { action: { label: "Undo", run: studio.undo } });
                onClose();
              }}
            >
              Mark it on my chapters instead
            </button>
          )}
          {chosen.group === "Yours" && (
            <>
              <button type="button" className="ghost small" onClick={() => saveBlob(`${chosen.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Structure"}${STRUCTURE_FILE}`, new Blob([structureFile(chosen)], { type: "application/json" }))}>
                Export it
              </button>
              <button
                type="button"
                className="ghost small danger-text"
                onClick={() => {
                  forgetStructure(chosen.id);
                  setStructure("");
                  studio.notify(`Removed “${chosen.name}”`, { action: { label: "Undo", run: () => void keepStructure(chosen) } });
                }}
              >
                Remove it
              </button>
            </>
          )}
        </div>
      )}
      {problem && <p className="danger-text small">{problem}</p>}
      {source.trim() && !plan && <p className="muted small">No chapters found. Give each its own heading, list item, or line.</p>}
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
          {plan.hasWriting && <p className="muted small">Your writing isn’t changed, and you can undo this.</p>}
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
