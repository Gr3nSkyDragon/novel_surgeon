import { t, tn } from "../i18n";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BACK_PAGES, backPages, bookPageLabel, glossaryTerms, isBackPage, stockHeading, updateBackPage, webLink } from "../model/backPages";
import { bibleAtTab } from "../state/bibleNav";
import { ALMANAC_PARTS, almanac, leaveOut, setAlmanac, setAlmanacPart } from "../model/almanac";
import { printedLexicon } from "../model/lexicon";
import { printedTree } from "../model/familyTree";
import { maps, pinName, printMap } from "../model/maps";
import { bookFromProject } from "../model/book";
import { bookLanguage } from "../model/bookLanguage";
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
          <span className="muted">{t("Included in exports.")}</span>
        </div>
        <button type="button" className="ghost small" onClick={() => studio.removeBookPage(kind)}>
          {t("Remove from Book")}
        </button>
        {backTo && (
          <button type="button" className="ghost small" onClick={() => studio.selectChapter(backTo, { scroll: true })}>
            {t("Back to the Manuscript")}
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
    studio.changeProject((current) => updateFrontPage(current, kind, patch), { label: t("editing the {bookPageLabel}", { bookPageLabel: bookPageLabel(kind) }), coalesce: `front:${kind}:${field}` });

  return (
    <>
      {kind === "copyright" && copyright && <CopyrightForm page={copyright} update={update} />}
      <article className={`paper front-paper ${kind}`}>
        {kind === "copyright" && copyright && (
          <PageText
            label={t("Copyright Page Text")}
            value={copyrightText(project.title, copyright)}
            placeholder={copyright.logo ? t("Only the logo will be on this page.") : t("The copyright page is empty and will be left out.")}
            onChange={(text) => update({ text }, "text")}
          />
        )}
        {kind === "copyright" && copyright?.logo && <LogoOnPage logo={copyright.logo} url={studio.assetUrls[copyright.logo.file]} />}
        {kind === "dedication" && dedication && (
          <PageText label={t("Dedication")} value={dedication.text} placeholder={t("For…")} autoFocus onChange={(text) => update({ text }, "text")} />
        )}
        {kind === "contents" && contents && <ContentsSheet projectTitle={contentsHeading(project)} onHeading={(heading) => update({ heading }, "heading")} />}
        {kind === "maps" && (
          <>
            {project.front?.maps?.tree && <TreeSheet heading={t("Family Tree")} />}
            {(!project.front?.maps?.tree || maps(project).length > 0) && <MapsSheet />}
          </>
        )}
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
        language: bookLanguage(project),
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
      <input className="back-heading" aria-label={t("Contents Heading")} value={project.front?.contents?.heading ?? projectTitle} placeholder={t("Contents")} onChange={(event) => onHeading(event.target.value)} />
      <div className="contents-numbering">
        <label className="contents-page-one">
          {t("Page 1 Starts On")}
          <select
            value={project.print?.pageOne ?? "chapter1"}
            onChange={(event) => {
              const pageOne = event.target.value === "prologue" ? "prologue" : "chapter1";
              studio.changeProject((current) => ({ ...current, print: { ...current.print, pageOne } }), { label: t("page numbering") });
            }}
          >
            <option value="prologue">{t("Prologue")}</option>
            <option value="chapter1">{t("Chapter 1")}</option>
          </select>
        </label>
        {plan.romanPrologue && plan.prologueIds.length > 1 && (
          // An omnibus: each book can bring a prologue of its own.
          <label className="contents-page-one">
            {t("Later Prologues")}
            <select
              value={plan.laterPrologues}
              onChange={(event) => {
                const laterPrologues = event.target.value === "pages" ? "pages" : "carry";
                studio.changeProject((current) => ({ ...current, print: { ...current.print, laterPrologues } }), { label: t("prologue numbering") });
              }}
            >
              <option value="carry">{t("Carry On the Roman Numerals")}</option>
              <option value="pages">{t("Use the Book's Page Numbers")}</option>
            </select>
            <span className="muted small">
              {plan.laterPrologues === "carry" ? t("If the first prologue ends on iv, the next starts on v.") : t("Each later prologue is numbered like the chapters around it.")}
            </span>
          </label>
        )}
      </div>
      {acts.length === 0 ? (
        <p className="muted">{t("Add chapters to the outline and they will appear here.")}</p>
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
    studio.changeProject((current) => updateBackPage(current, kind, patch), { label: t("editing the {bookPageLabel}", { bookPageLabel: bookPageLabel(kind) }), coalesce: `back:${kind}:${field}` });
  const url = page.url ?? "";
  const link = webLink(url);

  return (
    <>
      {kind === "website" && (
        <section className="front-form" aria-label={t("Website Details")}>
          <div className="front-fields">
            <label className="front-field">
              <span>{t("Web Address")}</span>
              <input type="url" inputMode="url" value={url} placeholder={t("www.yourname.com")} onChange={(event) => update({ url: event.target.value }, "url")} />
            </label>
          </div>
          {url.trim() !== "" && !link && <p className="danger-text small">{t("Not a web address yet. It will be left out.")}</p>}
        </section>
      )}
      <article className={`paper front-paper back ${kind}`}>
        <input className="back-heading" aria-label={t("Page Heading")} value={page.heading ?? stockHeading(project, kind)} placeholder={t("No heading")} onChange={(event) => update({ heading: event.target.value }, "heading")} />
        {kind === "family" ? <TreeSheet /> : <PageText label={t("{bookPageLabel} text", { bookPageLabel: bookPageLabel(kind) })} value={page.text} placeholder={BACK_PAGES.find((item) => item.id === kind)!.placeholder} autoFocus={!page.text} onChange={(text) => update({ text }, "text")} />}
        {kind === "website" && link && <p className="back-link-line">{link.label}</p>}
        {kind === "glossary" && <GlossaryTerms />}
        {kind === "almanac" && <AlmanacEntries />}
        {kind === "lexicon" && <LexiconEntries />}
      </article>
    </>
  );
}

/** The family tree as it will print. */
function TreeSheet({ heading }: { heading?: string }) {
  const studio = useStudio();
  const [tree] = printedTree(studio.project!, heading ?? "");
  return (
    <div className="maps-sheet">
      {tree && (
        <figure>
          {heading && <figcaption>{heading}</figcaption>}
          <div className="family-print" dangerouslySetInnerHTML={{ __html: tree.svg! }} />
        </figure>
      )}
      <p className="glossary-terms-note muted small">
        {!tree && t("Nobody is on the family tree yet, so it is left out. ")}
        <button
          type="button"
          className="link-button"
          onClick={() => {
            bibleAtTab("family");
            studio.setView("bible");
          }}
        >
          {t("Change It in the Story Bible")}
        </button>
      </p>
    </div>
  );
}

/** The maps in the book, as they will print, and those kept out of it. */
function MapsSheet() {
  const studio = useStudio();
  const project = studio.project;
  if (!project) return null;
  const all = maps(project);
  return (
    <div className="maps-sheet">
      {all.map((map) => (
        <figure key={map.id} className={map.leftOut ? "left-out" : undefined}>
          <label>
            <input type="checkbox" checked={!map.leftOut} onChange={(event) => studio.changeProject((draft) => printMap(draft, map.id, event.target.checked), { label: t("the printed maps") })} />
            {map.name.trim() || (map.chart ? t("Untitled Chart") : t("Untitled Map"))}
          </label>
          {!map.leftOut && (
            <div className="maps-sheet-map">
              {studio.assetUrls[map.image] ? <img src={studio.assetUrls[map.image]} alt="" /> : <span className="muted">{t("This map’s picture is missing.")}</span>}
              {!map.bare &&
                map.pins.map((pin) => (
                  <span key={pin.id} className={pin.x > 0.8 ? "map-mark left" : "map-mark"} style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }}>
                    <i />
                    <span>{pinName(project, pin)}</span>
                  </span>
                ))}
            </div>
          )}
        </figure>
      ))}
      <p className="glossary-terms-note muted small">
        {all.length ? t("Each one prints on a page of its own. ") : t("There are no maps or charts yet, so this page is left out. ")}
        <button
          type="button"
          className="link-button"
          onClick={() => {
            bibleAtTab(all.length && all.every((map) => map.chart) ? "charts" : "maps");
            studio.setView("bible");
          }}
        >
          {all.length ? t("Change Them in the Story Bible") : t("Add One in the Story Bible")}
        </button>
      </p>
    </div>
  );
}

/** The almanac as it will print, with what goes in it chosen here and the words coming from the Story Bible and the Timeline. */
function AlmanacEntries() {
  const studio = useStudio();
  const [choosing, setChoosing] = useState(false);
  const project = studio.project;
  if (!project) return null;
  const { off = [], leftOut = [], brief } = project.back?.almanac?.almanac ?? {};
  const sections = almanac(project, choosing);
  const change = (recipe: Parameters<typeof studio.changeProject>[0]) => studio.changeProject(recipe, { label: t("the almanac") });
  return (
    <div className="glossary-terms almanac-entries">
      <fieldset className="almanac-parts" aria-label={t("What Goes In")}>
        {ALMANAC_PARTS.map((part) => (
          <label key={part.id}>
            <input type="checkbox" checked={!off.includes(part.id)} onChange={(event) => change((draft) => setAlmanacPart(draft, part.id, event.target.checked))} />
            {part.label}
          </label>
        ))}
        <label>
          <input type="checkbox" checked={!brief} onChange={(event) => change((draft) => setAlmanac(draft, { brief: !event.target.checked }))} />
          {t("World Details")}
        </label>
        <label>
          <input type="checkbox" checked={!!project.back?.almanac?.say} onChange={(event) => change((draft) => updateBackPage(draft, "almanac", { say: event.target.checked || undefined }))} />
          {t("Pronunciations")}
        </label>
        <button type="button" className="link-button" aria-pressed={choosing} onClick={() => setChoosing(!choosing)}>
          {choosing ? t("Done Choosing") : t("Choose Entries")}
        </button>
      </fieldset>
      {sections.map((section) => (
        <section key={section.title}>
          <h3>{section.title}</h3>
          {section.entries.map(({ id, term, say, definition, details }) => {
            const out = leftOut.includes(id);
            return (
              <div key={id} className={out ? "almanac-entry out" : "almanac-entry"}>
                {choosing && <input type="checkbox" aria-label={t("Print {term}", { term: term || definition })} checked={!out} onChange={(event) => change((draft) => leaveOut(draft, id, !event.target.checked))} />}
                <p className="term">
                  {term && <b>{term} </b>}
                  {say && `(${say}) `}
                  {definition}
                  {details?.map(({ label, value }) => (
                    <span key={label} className="almanac-detail">
                      <i>{label}:</i> {value}
                    </span>
                  ))}
                </p>
              </div>
            );
          })}
        </section>
      ))}
      <p className="glossary-terms-note muted small">
        {sections.length ? t("Character sheets and notes are never printed.") : t("Nothing to print yet, so it’s left out.")}
      </p>
    </div>
  );
}

/** The dictionary as it will print: the words come from the Story Bible's languages. */
function LexiconEntries() {
  const studio = useStudio();
  const project = studio.project;
  if (!project) return null;
  const { say, brief } = project.back?.lexicon ?? {};
  const change = (patch: { say?: boolean; brief?: boolean }) => studio.changeProject((draft) => updateBackPage(draft, "lexicon", patch), { label: t("the dictionary") });
  const sections = printedLexicon(project);
  return (
    <div className="glossary-terms almanac-entries">
      {sections.length > 0 && (
        <fieldset className="almanac-parts" aria-label={t("What Goes In")}>
          <label>
            <input type="checkbox" checked={!!say} onChange={(event) => change({ say: event.target.checked || undefined })} />
            {t("Pronunciations")}
          </label>
          <label>
            <input type="checkbox" checked={!brief} onChange={(event) => change({ brief: !event.target.checked || undefined })} />
            {t("Forms and Origins")}
          </label>
        </fieldset>
      )}
      {sections.map((section, index) => (
        <section key={index}>
          <h3>{section.title}</h3>
          {section.entries.map(({ id, term, say: said, part, definition, details }) => (
            <p key={id} className="term">
              <b>{term}</b> {said && `(${said}) `}
              {part && <i>{part} </i>}
              {definition}
              {details?.map(({ label, value }) => (
                <span key={label} className="almanac-detail">
                  <i>{label}:</i> {value}
                </span>
              ))}
            </p>
          ))}
        </section>
      ))}
      <p className="glossary-terms-note muted small">
        {!sections.length && t("No words are marked for print, so this page is left out. ")}
        <button
          type="button"
          className="link-button"
          onClick={() => {
            bibleAtTab("languages");
            studio.setView("bible");
          }}
        >
          {t("Choose Them in the Story Bible")}
        </button>
      </p>
    </div>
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
      {terms.length > 0 && (
        <fieldset className="almanac-parts" aria-label={t("What Goes In")}>
          <label>
            <input type="checkbox" checked={!!project.back?.glossary?.say} onChange={(event) => studio.changeProject((draft) => updateBackPage(draft, "glossary", { say: event.target.checked || undefined }), { label: t("the glossary") })} />
            {t("Show Pronunciations")}
          </label>
        </fieldset>
      )}
      {terms.map(({ term, say, definition }) => (
        <p key={term} className="term">
          <b>{term}</b>
          {say && ` (${say})`}
          {definition && <span>{definition}</span>}
        </p>
      ))}
      <p className="glossary-terms-note muted small">
        {terms.length ? tn(terms.length, "{terms} entry from the Story Bible. ", "{terms} entries from the Story Bible. ", { terms: terms.length }) : t("No entries are marked for print, so this page is left out. ")}
        <button type="button" className="link-button" onClick={open}>
          {t("Choose Them in the Story Bible")}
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
    <section className="front-form" aria-label={t("Copyright Details")}>
      {custom ? (
        <div className="front-custom">
          <span>{t("Off, because you changed the wording.")}</span>
          <button type="button" className="ghost small" onClick={() => update({ text: undefined }, "stock")}>
            {t("Go Back to the Stock Page")}
          </button>
        </div>
      ) : (
        <>
          <div className="front-fields">
            {field("author", "Author", t("Your Name or Pen Name"))}
            {field("year", "Year")}
            {field("publisher", "Publisher", "Optional")}
            {field("edition", "Edition", t("Optional, e.g. First edition"))}
            {field("isbn", "ISBN", "Optional")}
            {field("credits", "Credits", t("Optional, e.g. Cover design by…"))}
          </div>
          <div className="front-checks">
            <label>
              <input type="checkbox" checked={page.fiction} onChange={(event) => update({ fiction: event.target.checked }, "fiction")} />{" "}{t("“Work of Fiction” Paragraph")}
            </label>
            <label>
              <input type="checkbox" checked={page.noAI} onChange={(event) => update({ noAI: event.target.checked }, "noAI")} />{" "}{t("“No AI Training” Paragraph")}
            </label>
          </div>
          <p className="muted small">{t("Not legal advice.")}</p>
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
  return url ? <img className="front-logo" src={url} alt={t("{name} logo", { name: logo.name })} style={style} /> : <p className="front-logo-missing muted small">{t("The logo’s file is missing. Choose it again above.")}</p>;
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
      if (!path) throw new Error(t("Open a book first."));
      update({ logo: { file: path, w: read.w, h: read.h, size: logo?.size ?? "medium", name: read.name } }, "logo");
      if (read.warning) studio.notify(read.warning);
    } catch (reason) {
      studio.notify(reason instanceof Error ? reason.message : t("“{name}” could not be used as a logo.", { name: file.name }));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="front-logo-row">
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg" hidden onChange={(event) => void choose(event.target.files?.[0])} />
      <span className="front-logo-label">{t("Publisher Logo")}</span>
      {logo ? (
        <>
          <span className="front-logo-name" title={logo.name}>
            {logo.name}
          </span>
          <div className="segmented" role="radiogroup" aria-label={t("Logo Size")}>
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
            {busy ? t("Reading…") : t("Change")}
          </button>
          <button type="button" className="ghost small" onClick={() => update({ logo: undefined }, "logo")}>
            {t("Remove")}
          </button>
        </>
      ) : (
        <>
          <button type="button" className="ghost small" disabled={busy} onClick={() => input.current?.click()}>
            <ImageIcon size={14} /> {busy ? t("Reading…") : t("Add a Logo")}
          </button>
          <span className="muted small">{t("Optional. Printed under the text, without its white background.")}</span>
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
