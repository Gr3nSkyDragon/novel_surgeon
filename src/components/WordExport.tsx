import { t } from "../i18n";
import { useState } from "react";
import { bookAuthor } from "../model/frontPages";
import { SUBMISSION_FONTS, submissionOf, surnameOf, type Submission } from "../model/submission";
import { savedContact } from "../state/scriptContact";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";

export type WordLayout = "docx" | "manuscript" | "review";

/** Which kind of Word file, and what the standard manuscript has at its top. */
export function WordLayoutFields({ layout, onLayout }: { layout: WordLayout; onLayout: (layout: WordLayout) => void }) {
  const studio = useStudio();
  const project = studio.project!;
  const details = submissionOf(project, bookAuthor(project), savedContact().contact);
  const set = (patch: Partial<Submission>) =>
    studio.changeProject((current) => ({ ...current, submission: { ...current.submission, ...patch } }), { label: t("the manuscript’s details"), coalesce: `submission:${Object.keys(patch)[0]}` });
  return (
    <>
      <div className="choices word-layouts" role="radiogroup" aria-label={t("Layout")}>
        <button type="button" role="radio" aria-checked={layout === "docx"} onClick={() => onLayout("docx")}>
          <strong>{t("Finished book")}</strong>
          <span className="muted">{t("As designed.")}</span>
        </button>
        <button type="button" role="radio" aria-checked={layout === "manuscript"} onClick={() => onLayout("manuscript")}>
          <strong>{t("Standard Manuscript Format")}</strong>
          <span className="muted">{t("For agents and editors.")}</span>
        </button>
        <button type="button" role="radio" aria-checked={layout === "review"} onClick={() => onLayout("review")}>
          <strong>{t("Review copy")}</strong>
          <span className="muted">{t("Tracks changes. Bring it back from Tools › Revisions.")}</span>
        </button>
      </div>
      {layout === "manuscript" && (
        <div className="submission-fields">
          <label className="front-field">
            <span>{t("Author")}</span>
            <input value={details.author} onChange={(event) => set({ author: event.target.value })} />
          </label>
          <label className="front-field">
            <span>{t("Contact details")}</span>
            <textarea rows={4} value={details.contact} placeholder={t("Your name\nAddress\nEmail\nPhone")} onChange={(event) => set({ contact: event.target.value })} />
          </label>
          <div className="submission-pair">
            <label className="front-field">
              <span>{t("Last name in the header")}</span>
              <input value={details.surname} placeholder={surnameOf(details.author)} onChange={(event) => set({ surname: event.target.value })} />
            </label>
            <label className="front-field">
              <span>{t("Title in the header")}</span>
              <input value={details.title} onChange={(event) => set({ title: event.target.value })} />
            </label>
          </div>
          <label className="front-field">
            <span>{t("Font")}</span>
            <select value={details.font} onChange={(event) => set({ font: event.target.value })}>
              {SUBMISSION_FONTS.map((font) => (
                <option key={font}>{font}</option>
              ))}
            </select>
          </label>
          <p className="submission-header" aria-label={t("Header")}>
            {[details.surname, details.title.toUpperCase(), "1"].filter(Boolean).join(" / ")}
          </p>
        </div>
      )}
    </>
  );
}

let lastLayout: WordLayout = "docx";
export const lastWordLayout = () => lastLayout;
export const keepWordLayout = (layout: WordLayout) => void (lastLayout = layout);

/** Tools > Export > Word Document. */
export function WordExport({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const [layout, setLayout] = useState(lastLayout);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    lastLayout = layout;
    await (layout === "docx" ? studio.exportDocx() : layout === "manuscript" ? studio.exportManuscript() : studio.exportReview());
    onClose();
  };
  return (
    <Dialog title={t("Word Document")} className="audio-modal" onClose={onClose}>
      <WordLayoutFields layout={layout} onLayout={setLayout} />
      <div className="row">
        <button type="button" className="ghost" onClick={onClose}>
          {t("Cancel")}
        </button>
        <button type="button" className="primary" disabled={busy} onClick={() => void run()}>
          {t("Export")}
        </button>
      </div>
    </Dialog>
  );
}
