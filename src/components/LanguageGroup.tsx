import { t } from "../i18n";
import { useMemo } from "react";
import { QUOTE_STYLES, bookLanguage, bookQuotes, quoteSample, setBookLanguage, type QuoteStyle } from "../model/bookLanguage";
import { LANGUAGES } from "../model/ebook";
import { useStudio } from "../state/studio";
import { Group } from "./controls";

/** The languages a book can be written in, by name, with the book's own first when it isn't one of them. */
export function useLanguageNames(own?: string): { id: string; name: string }[] {
  return useMemo(() => {
    const names = new Intl.DisplayNames(undefined, { type: "language" });
    return (own && !LANGUAGES.includes(own) ? [own, ...LANGUAGES] : LANGUAGES).map((id) => ({ id, name: names.of(id) ?? id }));
  }, [own]);
}

/** Settings > This book: what it is written in, and its quotation marks. */
export function LanguageGroup() {
  const studio = useStudio();
  const language = bookLanguage(studio.project);
  const languages = useLanguageNames(language);
  return (
    <Group title={t("Language")} hint={studio.project?.quotes && t("Exports use these marks throughout. Your chapters keep what you typed.")}>
      <label className="setting-line">
        <span className="setting-label">{t("Written In")}</span>
        <select value={language} onChange={(event) => studio.changeProject((current) => setBookLanguage(current, event.target.value), { label: t("the book’s language") })}>
          {languages.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label className="setting-line">
        <span className="setting-label">{t("Quotation Marks")}</span>
        <select value={bookQuotes(studio.project)} onChange={(event) => studio.changeProject((current) => ({ ...current, quotes: event.target.value as QuoteStyle }), { label: t("the book’s quotation marks") })}>
          {QUOTE_STYLES.map((style) => <option key={style} value={style}>{quoteSample(style)}</option>)}
        </select>
      </label>
    </Group>
  );
}
