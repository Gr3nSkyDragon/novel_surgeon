import { t } from "../../i18n";
import { useState } from "react";
import type { ScriptInfo, TitlePage } from "../../model/screenplay";
import { keepContact, savedContact } from "../../state/scriptContact";

/** The title page, filled in where the words will print. */
export function ScriptTitlePage({ title, info, onTitle, onChange }: { title: string; info: ScriptInfo; onTitle: (title: string) => void; onChange: (next: Partial<ScriptInfo>) => void }) {
  const { titlePage } = info;
  const [name, setName] = useState(title);
  const saved = savedContact();
  const set = (field: keyof TitlePage) => (event: { target: { value: string } }) => {
    const next = { ...titlePage, [field]: event.target.value };
    onChange({ titlePage: next });
    if (field === "author" || field === "contact") keepContact(next);
  };
  const reusable = (saved.author || saved.contact) && !titlePage.author && !titlePage.contact;
  return (
    <div className="script-title-page">
      <div className="script-title-tools">
        <label><input type="checkbox" checked={info.showTitlePage} onChange={(event) => onChange({ showTitlePage: event.target.checked })} />{" "}{t("Include the Title Page in Exports")}</label>
        <span className="muted small">{t("Kept for your next script.")}</span>
        {reusable && <button type="button" className="ghost small" onClick={() => onChange({ titlePage: { ...titlePage, ...saved } })}>{t("Use My Saved Details")}</button>}
      </div>
      <div className={info.showTitlePage ? "title-sheet" : "title-sheet off"}>
        <div className="title-middle">
          <input className="sheet-title" aria-label={t("Title")} value={name} placeholder={t("TITLE")} onChange={(event) => setName(event.target.value)} onBlur={() => (name.trim() ? name.trim() !== title && onTitle(name) : setName(title))} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
          <input aria-label={t("Credit")} value={titlePage.credit} placeholder={t("Written by")} onChange={set("credit")} />
          <input aria-label={t("Author")} value={titlePage.author} placeholder={t("Your name")} onChange={set("author")} />
          <textarea aria-label={t("Source")} rows={3} value={titlePage.source} placeholder={t("Based on…")} onChange={set("source")} />
        </div>
        <div className="title-foot">
          <textarea aria-label={t("Contact Details")} rows={6} value={titlePage.contact} placeholder={t("Contact details:\naddress, email, phone,\nor your agent’s")} onChange={set("contact")} />
          <textarea className="sheet-draft" aria-label={t("Draft")} rows={2} value={titlePage.draft} placeholder={t("Draft and date")} onChange={set("draft")} />
        </div>
      </div>
    </div>
  );
}
