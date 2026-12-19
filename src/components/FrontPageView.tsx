import { useEffect, useLayoutEffect, useRef } from "react";
import { FRONT_PAGES, copyrightText, updateFrontPage } from "../model/frontPages";
import type { CopyrightPage, DedicationPage, FrontPageKind } from "../model/types";
import { useStudio } from "../state/studio";

/** The copyright or dedication page, open on a sheet of its own in the writing tab. */
export function FrontPageView({ kind, backTo }: { kind: FrontPageKind; backTo: string | null }) {
  const studio = useStudio();
  const project = studio.project;
  const info = FRONT_PAGES.find((page) => page.id === kind)!;
  const copyright = project?.front?.copyright;
  const dedication = project?.front?.dedication;
  if (!project) return null;

  const update = (patch: Partial<CopyrightPage> & Partial<DedicationPage>, field: string) =>
    studio.changeProject((current) => updateFrontPage(current, kind, patch), { label: `editing the ${kind} page`, coalesce: `front:${kind}:${field}` });

  return (
    <>
      <div className="cut-banner front-banner" role="note">
        <div>
          <strong>{info.label}</strong>
          <span className="muted">{info.where} Included in Print, Word and EPUB; not counted as words or in Insights.</span>
        </div>
        <button type="button" className="ghost small" onClick={() => studio.removeFrontPage(kind)}>
          Remove from book
        </button>
        {backTo && (
          <button type="button" className="ghost small" onClick={() => studio.selectChapter(backTo, { scroll: true })}>
            Back to the manuscript
          </button>
        )}
      </div>
      {kind === "copyright" && copyright && <CopyrightForm page={copyright} update={update} />}
      <article className={`paper front-paper ${kind}`}>
        {kind === "copyright" && copyright && (
          <PageText
            label="Copyright page text"
            value={copyrightText(project.title, copyright)}
            placeholder="The copyright page is empty, so it will be left out of the book."
            onChange={(text) => update({ text }, "text")}
          />
        )}
        {kind === "dedication" && dedication && (
          <PageText label="Dedication" value={dedication.text} placeholder="For…" autoFocus onChange={(text) => update({ text }, "text")} />
        )}
      </article>
    </>
  );
}

function CopyrightForm({ page, update }: { page: CopyrightPage; update: (patch: Partial<CopyrightPage>, field: string) => void }) {
  const custom = page.text !== undefined;
  const field = (key: "author" | "year" | "publisher" | "edition" | "isbn" | "credits", label: string, placeholder = "") => (
    <label className="front-field">
      <span>{label}</span>
      <input value={page[key]} placeholder={placeholder} onChange={(event) => update({ [key]: event.target.value }, key)} />
    </label>
  );
  return (
    <section className="front-form" aria-label="Copyright details">
      {custom ? (
        <div className="front-custom">
          <span>You changed the wording on the page, so the stock text is off.</span>
          <button type="button" className="ghost small" onClick={() => update({ text: undefined }, "stock")}>
            Go back to the stock page
          </button>
        </div>
      ) : (
        <>
          <div className="front-fields">
            {field("author", "Author", "Your name or pen name")}
            {field("year", "Year")}
            {field("publisher", "Publisher", "Optional")}
            {field("edition", "Edition", "Optional, e.g. First edition")}
            {field("isbn", "ISBN", "Optional")}
            {field("credits", "Credits", "Optional, e.g. Cover design by…")}
          </div>
          <div className="front-checks">
            <label>
              <input type="checkbox" checked={page.fiction} onChange={(event) => update({ fiction: event.target.checked }, "fiction")} /> “Work of fiction” paragraph
            </label>
            <label>
              <input type="checkbox" checked={page.noAI} onChange={(event) => update({ noAI: event.target.checked }, "noAI")} /> “No AI training” paragraph
            </label>
          </div>
          <p className="muted small">Fill in what you need, or type straight on the page to change the wording. This is common wording, not legal advice.</p>
        </>
      )}
    </section>
  );
}

/** A plain text box that looks like the page and grows with its text. */
function PageText({ label, value, placeholder, autoFocus, onChange }: { label: string; value: string; placeholder: string; autoFocus?: boolean; onChange: (text: string) => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${node.scrollHeight}px`;
  }, [value]);
  useEffect(() => {
    if (autoFocus) box.current?.focus();
  }, [autoFocus]);
  return <textarea ref={box} className="front-text" aria-label={label} value={value} placeholder={placeholder} rows={1} spellCheck onChange={(event) => onChange(event.target.value)} />;
}
