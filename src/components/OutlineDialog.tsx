import { many, t, tn, tnx, tx } from "../i18n";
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
  const action = !plan ? t("Lay out the manuscript") : !plan.hasWriting ? t("Create {count}", { count: many(plan.counts.chapters, "chapter") }) : plan.cut.length ? t("Update, and move {cut} to Cut Content", { cut: plan.cut.length }) : t("Update the manuscript");
  return (
    <Dialog title={from ? t("Outline from the phone") : t("Manuscript from an outline")} className="outline-dialog" onClose={onClose}>
      <p className="muted small">
        {tx("Acts and chapters as headings ({x} and {x2}), a nested list, or lines such as “Act One” and “Chapter 3: The Storm”. Bullet points under a chapter are its beats; other lines are its synopsis.", { x: <code>#</code>, x2: <code>##</code> })}
      </p>
      <div className="row outline-dialog-sources">
        <button type="button" onClick={() => picker.current?.click()}>
          {t("Open an outline file")}
        </button>
        <button type="button" className="ghost" onClick={() => {
            setStructure("");
            setSource(outlineMarkdown(project));
          }}>
          {t("Start from this book’s outline")}
        </button>
        <select
          aria-label={t("Start from a story structure")}
          value={structure}
          onChange={(event) => {
            const next = own.find((item) => item.id === event.target.value) ?? structureById(event.target.value);
            setStructure(next?.id ?? "");
            if (!next) return;
            // A book with writing in it keeps its chapters, and the structure goes after them.
            setSource(`${begun ? `${outlineMarkdown(project)}\n` : ""}${structureText(next)}`);
          }}
        >
          <option value="">{t("Start from a story structure")}</option>
          <StructureOptions own={own} beats />
        </select>
        <button type="button" className="ghost" onClick={() => structurePicker.current?.click()}>
          {t("Import a structure")}
        </button>
        <button
          type="button"
          className="ghost"
          title={t("Reuse this book’s acts, chapters and synopses in other books")}
          onClick={() => {
            const made = structureFromBook(project, words);
            if (made) studio.notify(t("Saved “{name}” with your structures", { name: keepStructure(made).name }));
          }}
        >
          {t("Save this book’s outline as a structure")}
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
              .then((read) => (read ? studio.notify(t("Added “{name}” to your structures", { name: keepStructure(read).name })) : setProblem(t("No structure was found in {name}.", { name: file.name }))));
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
              .catch(() => setProblem(t("{name} could not be read.", { name: file.name })));
          }}
        />
      </div>
      {text && <OutlineAsPick disabled={typed !== null && typed !== draft} />}
      <textarea
        className="outline-dialog-text"
        aria-label={t("Outline")}
        spellCheck
        placeholder={t("# Act One\n\n## Chapter 1: The Ferry\nMara crosses the river at night.\n- The ferryman warns her\n- The letter is gone\n\n## Chapter 2: The Bank")}
        value={source}
        onChange={(event) => setSource(event.target.value)}
      />
      {chosen && (
        <div className="row outline-structure">
          <span className="muted small">{t("{filter}. One chapter for each beat.", { filter: [chosen.name, chosen.by].filter(Boolean).join(": ") })}</span>
          {!from && order.length > 1 && chosen.turns.length > 0 && (
            <button
              type="button"
              className="small"
              title={t("Marks where each turning point falls, and adds no chapters. Move them in Insights > Chapter lengths.")}
              onClick={() => {
                studio.changeProject((current) => overlayStructure(current, chosen, words), { label: t("laying a structure over the book") });
                studio.notify(t("Marked {many} on your chapters", { many: many(chosen.turns.length, "turning point") }), { action: { label: t("Undo"), run: studio.undo } });
                onClose();
              }}
            >
              {t("Mark it on my chapters instead")}
            </button>
          )}
          {chosen.group === "Yours" && (
            <>
              <button type="button" className="ghost small" onClick={() => saveBlob(`${chosen.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || t("Structure")}${STRUCTURE_FILE}`, new Blob([structureFile(chosen)], { type: "application/json" }))}>
                {t("Export it")}
              </button>
              <button
                type="button"
                className="ghost small danger-text"
                onClick={() => {
                  forgetStructure(chosen.id);
                  setStructure("");
                  studio.notify(t("Removed “{name}”", { name: chosen.name }), { action: { label: t("Undo"), run: () => void keepStructure(chosen) } });
                }}
              >
                {t("Remove it")}
              </button>
            </>
          )}
        </div>
      )}
      {problem && <p className="danger-text small">{problem}</p>}
      {source.trim() && !plan && <p className="muted small">{t("No chapters found. Give each its own heading, list item, or line.")}</p>}
      {plan && (
        <div className="outline-preview" aria-live="polite">
          <p className="small">
            <strong>
              {many(plan.counts.acts, "act")} · {many(plan.counts.chapters, "chapter")}
            </strong>
            {plan.hasWriting
              ? t(" · {added} new, {kept} already in the manuscript{x}{x2}", { added: plan.counts.added, kept: plan.counts.kept, x: plan.counts.moved ? t(", {moved} moving", { moved: plan.counts.moved }) : "", x2: plan.counts.renamed ? t(", {renamed} renamed", { renamed: plan.counts.renamed }) : "" })
              : t(" · each one an empty chapter, ready to write")}
          </p>
          <ol className="outline-preview-acts">
            {plan.acts.map((act) => (
              <li key={act.id}>
                <span className="outline-preview-act">
                  {act.title}
                  {act.isNew && plan.hasWriting && <em>{t("new act")}</em>}
                </span>
                <ol>
                  {act.chapters.map((chapter) => (
                    <li key={chapter.id} className={chapter.status}>
                      <span>{chapter.title}</span>
                      <span className="muted">
                        {chapter.status === "new" ? (plan.hasWriting ? t("new") : "") : many(chapter.words, "word")}
                        {chapter.renamedFrom && t(" · was “{renamedFrom}”", { renamedFrom: chapter.renamedFrom })}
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
                {tnx(plan.cut.length, "{x} in the manuscript isn’t in this outline.", "{x} in the manuscript aren’t in this outline.", { x: tn(plan.cut.length, "One chapter", "{cut} chapters", { cut: plan.cut.length }) })}
              </strong>{" "}
              {cutWords > 0 ? tn(plan.cut.length, "{x} to Cut Content with its {many}, where you can drag it back.", "{x} to Cut Content with their {many}, where you can drag them back.", { x: plan.cut.length === 1 ? t("It moves") : t("They move"), many: many(cutWords, "word") }) : t("{x} to Cut Content, notes and all.", { x: plan.cut.length === 1 ? t("It moves") : t("They move") })}
              <ul>
                {plan.cut.map((item) => (
                  <li key={item.id}>
                    {item.title} <span className="muted">· {many(item.words, "word")}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {plan.dropped.length > 0 && (
            <p className="muted small">
              {tnx(plan.dropped.length, "{x} not in the outline goes: {map}.", "{x} not in the outline go: {map}.", { x: tn(plan.dropped.length, "An empty chapter", "{dropped} empty chapters", { dropped: plan.dropped.length }), map: plan.dropped.map((item) => `“${item.title}”`).join(", ") })}
            </p>
          )}
          {plan.hasWriting && <p className="muted small">{t("Your writing isn’t changed, and you can undo this.")}</p>}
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
          {t("Cancel")}
        </button>
      </div>
    </Dialog>
  );
}
