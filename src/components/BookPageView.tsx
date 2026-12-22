import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BACK_PAGES, backPages, bookPageLabel, glossaryTerms, isBackPage, stockHeading, updateBackPage, webLink } from "../model/backPages";
import { bibleAtTab } from "../state/bibleNav";
import { bookFromProject } from "../model/book";
import { buildPrintHtml, trimSize } from "../model/exportPrint";
import { chapterPageNumbers } from "../model/fastPages";
import { FRONT_PAGES, contentsActs, LOGO_SIZES, contentsHeading, copyrightText, frontPages, logoInches, updateFrontPage } from "../model/frontPages";
import { readLogo } from "../model/ownPieces";
import { pagePlan } from "../model/pageNumbers";
import { resolvePage } from "../model/pageStyle";
import type { BackPage, BackPageKind, BookPageKind, ContentsPage, CopyrightPage, DedicationPage, FrontPageKind, LogoSize, PublisherLogo } from "../model/types";
import { useStudio, useStudioActions } from "../state/studio";
import { ImageIcon } from "./Icons";

/** A front or back page, open on a sheet of its own in the writing tab. */
export function BookPageView({ kind, backTo }: { kind: BookPageKind; backTo: string | null }) {
  const studio = useStudio();
  const info = [...FRONT_PAGES, ...BACK_PAGES].find((page) => page.id === kind)!;
  return (
    <>
      <div className="cut-banner front-banner" role="note">
        <div>
          <strong>{info.label}</strong>
          <span className="muted">Included in exports.</span>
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
  const contents = project?.front?.contents;
  if (!project) return null;

  const update = (patch: Partial<CopyrightPage> & Partial<DedicationPage> & Partial<ContentsPage>, field: string) =>
    studio.changeProject((current) => updateFrontPage(current, kind, patch), { label: `editing the ${bookPageLabel(kind)}`, coalesce: `front:${kind}:${field}` });

  return (
    <>
      {kind === "copyright" && copyright && <CopyrightForm page={copyright} update={update} />}
      <article className={`paper front-paper ${kind}`}>
        {kind === "copyright" && copyright && (
          <PageText
            label="Copyright page text"
            value={copyrightText(project.title, copyright)}
            placeholder={copyright.logo ? "Only the logo will be on this page." : "The copyright page is empty, so it will be left out of the book."}
            onChange={(text) => update({ text }, "text")}
          />
        )}
        {kind === "copyright" && copyright?.logo && <LogoOnPage logo={copyright.logo} url={studio.assetUrls[copyright.logo.file]} />}
        {kind === "dedication" && dedication && (
          <PageText label="Dedication" value={dedication.text} placeholder="For…" autoFocus onChange={(text) => update({ text }, "text")} />
        )}
        {kind === "contents" && contents && <ContentsSheet projectTitle={contentsHeading(project)} onHeading={(heading) => update({ heading }, "heading")} />}
      </article>
    </>
  );
}

function ContentsSheet({ projectTitle, onHeading }: { projectTitle: string; onHeading: (heading: string) => void }) {
  const studio = useStudio();
  const project = studio.project;
  const [pages, setPages] = useState<Record<string, string>>({});
  const acts = project ? contentsActs(project) : [];
  const plan = project ? pagePlan(project) : null;

  useEffect(() => {
    if (!project || !plan) return;
    // Counted from one layout of the book, not by building every page: a short pause after typing, then well under a second.
    const timer = window.setTimeout(() => {
      const html = buildPrintHtml(project.title, bookFromProject(project, studio.texts), "trade", {
        front: frontPages(project),
        back: backPages(project),
        page: resolvePage(project.theme.page),
        pages: plan,
      });
      const numbers = chapterPageNumbers(html, trimSize("trade"), plan);
      setPages(Object.fromEntries(Object.entries(numbers).map(([id, label]) => [id, label.text])));
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, studio.texts, plan?.pageOneId, plan?.romanPrologue, plan?.laterPrologues]);

  if (!project || !plan) return null;

  return (
    <div className="contents-sheet">
      <input className="back-heading" aria-label="Contents heading" value={project.front?.contents?.heading ?? projectTitle} placeholder="Contents" onChange={(event) => onHeading(event.target.value)} />
      <div className="contents-numbering">
        <label className="contents-page-one">
          Page 1 starts on
          <select
            value={project.print?.pageOne ?? "chapter1"}
            onChange={(event) => {
              const pageOne = event.target.value === "prologue" ? "prologue" : "chapter1";
              studio.changeProject((current) => ({ ...current, print: { ...current.print, pageOne } }), { label: "page numbering" });
            }}
          >
            <option value="prologue">Prologue</option>
            <option value="chapter1">Chapter 1</option>
          </select>
        </label>
        {plan.romanPrologue && plan.prologueIds.length > 1 && (
          // An omnibus: each book can bring a prologue of its own.
          <label className="contents-page-one">
            Later prologues
            <select
              value={plan.laterPrologues}
              onChange={(event) => {
                const laterPrologues = event.target.value === "pages" ? "pages" : "carry";
                studio.changeProject((current) => ({ ...current, print: { ...current.print, laterPrologues } }), { label: "prologue numbering" });
              }}
            >
              <option value="carry">Carry on the roman numerals</option>
              <option value="pages">Use the book's page numbers</option>
            </select>
            <span className="muted small">
              {plan.laterPrologues === "carry" ? "If the first prologue ends on iv, the next starts on v." : "Each later prologue is numbered like the chapters around it."}
            </span>
          </label>
        )}
      </div>
      {acts.length === 0 ? (
        <p className="muted">Add chapters to the outline and they will appear here.</p>
      ) : (
        acts.map((act) => (
          <section key={act.title} className="contents-act-block">
            {(acts.length > 1 || project.acts.length > 1) && <h3>{act.title}</h3>}
            <ol>
              {act.chapters.map((chapter) => (
                <li key={chapter.id}>
                  <button type="button" className="contents-link" onClick={() => studio.selectChapter(chapter.id, { scroll: true })}>
                    <span>{chapter.title}</span>
                    <span className={plan.romanIds.includes(chapter.id) ? "toc-pg roman" : "toc-pg"}>{pages[chapter.id] ?? ""}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ))
      )}
    </div>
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
        {kind === "glossary" && <GlossaryTerms />}
      </article>
    </>
  );
}

/** The glossary page's entries, as they will print: chosen in the Story Bible, not typed here. */
function GlossaryTerms() {
  const studio = useStudio();
  const project = studio.project;
  if (!project) return null;
  const terms = glossaryTerms(project);
  const open = () => {
    bibleAtTab("glossary");
    studio.setView("bible");
  };
  return (
    <div className="glossary-terms">
      {terms.map(({ term, definition }) => (
        <p key={term} className="term">
          <b>{term}</b>
          {definition && <span>{definition}</span>}
        </p>
      ))}
      <p className="glossary-terms-note muted small">
        {terms.length ? `${terms.length} ${terms.length === 1 ? "entry" : "entries"} from the Story Bible. ` : "No entries are marked for print yet, so this page is left out of the book. "}
        <button type="button" className="link-button" onClick={open}>
          Choose them in the Story Bible
        </button>
      </p>
    </div>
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
          <p className="muted small">Not legal advice.</p>
        </>
      )}
      <LogoPicker logo={page.logo} update={update} />
    </section>
  );
}

/** The logo where it prints, under the text, at about its printed size. */
function LogoOnPage({ logo, url }: { logo: PublisherLogo; url?: string }) {
  const { width, height } = logoInches(logo);
  // The sheet on screen is drawn a little larger than the printed page.
  const style = { width: `${width * 120}px`, height: `${height * 120}px` };
  return url ? <img className="front-logo" src={url} alt={`${logo.name} logo`} style={style} /> : <p className="front-logo-missing muted small">The logo’s picture is missing from the book’s folder. Choose it again above.</p>;
}

/** Choose, resize or take away the publisher's logo. */
function LogoPicker({ logo, update }: { logo?: PublisherLogo; update: (patch: Partial<CopyrightPage>, field: string) => void }) {
  const studio = useStudio();
  const actions = useStudioActions();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const read = await readLogo(file);
      const path = await actions.storeImage(read.bytes, "image/png");
      if (!path) throw new Error("Open a book first, so the logo has somewhere to be kept.");
      update({ logo: { file: path, w: read.w, h: read.h, size: logo?.size ?? "medium", name: read.name } }, "logo");
      if (read.warning) studio.notify(read.warning);
    } catch (reason) {
      studio.notify(reason instanceof Error ? reason.message : `“${file.name}” could not be used as a logo.`);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="front-logo-row">
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg" hidden onChange={(event) => void choose(event.target.files?.[0])} />
      <span className="front-logo-label">Publisher logo</span>
      {logo ? (
        <>
          <span className="front-logo-name" title={logo.name}>
            {logo.name}
          </span>
          <div className="segmented" role="radiogroup" aria-label="Logo size">
            {LOGO_SIZES.map((size) => (
              <button
                key={size.id}
                type="button"
                role="radio"
                aria-checked={logo.size === size.id}
                className={logo.size === size.id ? "on" : ""}
                onClick={() => update({ logo: { ...logo, size: size.id as LogoSize } }, "logoSize")}
              >
                {size.label}
              </button>
            ))}
          </div>
          <button type="button" className="ghost small" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Reading…" : "Change…"}
          </button>
          <button type="button" className="ghost small" onClick={() => update({ logo: undefined }, "logo")}>
            Remove
          </button>
        </>
      ) : (
        <>
          <button type="button" className="ghost small" disabled={busy} onClick={() => input.current?.click()}>
            <ImageIcon size={14} /> {busy ? "Reading…" : "Add a logo…"}
          </button>
          <span className="muted small">Optional. Printed under the text; a white background is taken away.</span>
        </>
      )}
    </div>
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
  return <textarea ref={box} className="front-text" aria-label={label} value={value} placeholder={placeholder} rows={1} onChange={(event) => onChange(event.target.value)} />;
}
