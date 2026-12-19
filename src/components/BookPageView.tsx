import { useEffect, useLayoutEffect, useRef } from "react";
import { BACK_PAGES, bookPageLabel, isBackPage, stockHeading, updateBackPage, webLink } from "../model/backPages";
import { FRONT_PAGES, copyrightText, updateFrontPage } from "../model/frontPages";
import type { BackPage, BackPageKind, BookPageKind, CopyrightPage, DedicationPage, FrontPageKind } from "../model/types";
import { useStudio } from "../state/studio";

/** A front or back page, open on a sheet of its own in the writing tab. */
export function BookPageView({ kind, backTo }: { kind: BookPageKind; backTo: string | null }) {
  const studio = useStudio();
  const info = [...FRONT_PAGES, ...BACK_PAGES].find((page) => page.id === kind)!;
  return (
    <>
      <div className="cut-banner front-banner" role="note">
        <div>
          <strong>{info.label}</strong>
          <span className="muted">{info.where} Included in Print, Word and EPUB; not counted as words or in Insights.</span>
        </div>
        <button type="button" className="ghost small" onClick={() => studio.removeBookPage(kind)}>
          Remove from book
        </button>
        {backTo && (
          <button type="button" className="ghost small" onClick={() => studio.selectChapter(backTo, { scroll: true })}>
            Back to the manuscript
          </button>
        )}
      </div>
      {isBackPage(kind) ? <BackSheet kind={kind} /> : <FrontSheet kind={kind} />}
    </>
  );
}

function FrontSheet({ kind }: { kind: FrontPageKind }) {
  const studio = useStudio();
  const project = studio.project;
  const copyright = project?.front?.copyright;
  const dedication = project?.front?.dedication;
  if (!project) return null;

  const update = (patch: Partial<CopyrightPage> & Partial<DedicationPage>, field: string) =>
    studio.changeProject((current) => updateFrontPage(current, kind, patch), { label: `editing the ${bookPageLabel(kind)}`, coalesce: `front:${kind}:${field}` });

  return (
    <>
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

/** The heading and text as they will be printed, with a box for the web address on the website page. */
function BackSheet({ kind }: { kind: BackPageKind }) {
  const studio = useStudio();
  const project = studio.project;
  const page = project?.back?.[kind];
  if (!project || !page) return null;

  const update = (patch: Partial<BackPage>, field: string) =>
    studio.changeProject((current) => updateBackPage(current, kind, patch), { label: `editing the ${bookPageLabel(kind)}`, coalesce: `back:${kind}:${field}` });
  const url = page.url ?? "";
  const link = webLink(url);

  return (
    <>
      {kind === "website" && (
        <section className="front-form" aria-label="Website details">
          <div className="front-fields">
            <label className="front-field">
              <span>Web address</span>
              <input type="url" inputMode="url" value={url} placeholder="www.yourname.com" onChange={(event) => update({ url: event.target.value }, "url")} />
            </label>
          </div>
          {url.trim() !== "" && !link && <p className="danger-text small">This does not look like a web address yet, so it will be left out of the book.</p>}
        </section>
      )}
      <article className={`paper front-paper back ${kind}`}>
        <input className="back-heading" aria-label="Page heading" value={page.heading ?? stockHeading(project, kind)} placeholder="No heading" onChange={(event) => update({ heading: event.target.value }, "heading")} />
        <PageText label={`${bookPageLabel(kind)} text`} value={page.text} placeholder={BACK_PAGES.find((item) => item.id === kind)!.placeholder} autoFocus={!page.text} onChange={(text) => update({ text }, "text")} />
        {kind === "website" && link && <p className="back-link-line">{link.label}</p>}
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
