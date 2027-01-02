import { useState } from "react";
import { DEFAULT_ACCESSIBILITY, isSeriesNumber, setEbook, type EbookInfo } from "../model/ebook";
import { setBookLanguage } from "../model/bookLanguage";
import { useSiblings } from "../state/series";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { useLanguageNames } from "./LanguageGroup";

/** Tools > Export > EPUB E-Book: what stores and readers are told about the book. */
export function EpubExport({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const project = studio.project!;
  const shelf = useSiblings()?.shelf;
  const [busy, setBusy] = useState(false);
  const info = project.ebook ?? {};
  const languages = useLanguageNames(info.language);
  const set = (key: keyof EbookInfo) => (event: { target: { value: string } }) => {
    const { value } = event.target;
    studio.changeProject((current) => setEbook(current, { [key]: value }), { label: "the ebook’s details", coalesce: `ebook:${key}` });
  };
  const odd = !!info.number && !isSeriesNumber(info.number);
  return (
    <Dialog title="EPUB E-Book" className="audio-modal" onClose={onClose}>
      <div className="submission-fields">
        <label className="front-field">
          <span>Language</span>
          <select value={info.language ?? "en"} onChange={(event) => studio.changeProject((current) => setBookLanguage(current, event.target.value), { label: "the book’s language" })}>
            {languages.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="front-field">
          <span>Description</span>
          <textarea rows={4} value={info.description ?? ""} onChange={set("description")} />
        </label>
        <div className="submission-pair">
          <label className="front-field">
            <span>Series</span>
            <input value={info.series ?? ""} list="ebook-series" onChange={set("series")} />
            <datalist id="ebook-series">{shelf && <option value={shelf.name} />}</datalist>
          </label>
          <label className="front-field">
            <span>Number in the series</span>
            <input value={info.number ?? ""} inputMode="decimal" aria-invalid={odd} onChange={set("number")} />
          </label>
        </div>
        {odd && <p className="danger-text small">Use a number such as 2 or 2.5.</p>}
        <label className="front-field">
          <span>Accessibility</span>
          <textarea rows={2} value={info.accessibility ?? ""} placeholder={DEFAULT_ACCESSIBILITY} onChange={set("accessibility")} />
        </label>
      </div>
      <div className="row">
        <button type="button" className="ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="primary"
          disabled={busy || odd}
          onClick={() => {
            setBusy(true);
            void studio.exportEpub().then(onClose);
          }}
        >
          Export
        </button>
      </div>
    </Dialog>
  );
}
