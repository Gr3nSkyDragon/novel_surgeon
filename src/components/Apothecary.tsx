import { t } from "../i18n";
import { useState } from "react";
import { DISCLOSURE, DRAWERS, hasAffiliates } from "../model/apothecary";
import { BooksIcon, ChevronLeftIcon } from "./Icons";

/** Things to read, watch, and look up, in place of the projects. Links open in the writer's browser. */
export function Apothecary({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(DRAWERS[0]);
  return (
    <div className="apothecary-page">
      <header className="series-head">
        <button type="button" className="back-link" autoFocus onClick={onClose}>
          <ChevronLeftIcon size={16} /> <BooksIcon size={16} />{" "}{t("Library")}
        </button>
      </header>
      <main className="apothecary">
        <h1>{t("Apothecary")}</h1>
        <div className="cabinet">
          {DRAWERS.map((drawer) => (
            <button key={drawer.name} type="button" aria-pressed={drawer === open} onClick={() => setOpen(drawer)}>
              <span>{drawer.name}</span>
            </button>
          ))}
        </div>
        {hasAffiliates(open) && <p className="apothecary-note">{DISCLOSURE}</p>}
        {open.shelves.map(({ title, sources }) => (
          <section key={`${open.name} ${title ?? ""}`} aria-label={title ?? open.name}>
            {title && <h2>{title}</h2>}
            <ul>
              {sources.map((source) => (
                <li key={source.title}>
                  <a href={source.url} target="_blank" rel="noreferrer">
                    <strong>{source.title}</strong> {source.by && <span>{source.by}</span>} {(source.isbn || source.kind) && <small>{source.isbn ? t("Buy on Bookshop (Affiliate)") : source.kind}</small>}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </div>
  );
}
