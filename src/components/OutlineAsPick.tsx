import { t } from "../i18n";
import type { OutlineAs } from "../model/keepAs";
import { setOutlineAs, useOutlineAs } from "../state/outlineAs";

/** Whether the lines of a missive name chapters or are their beats, and how the chapters are numbered. */
export function OutlineAsPick({ disabled }: { disabled?: boolean }) {
  const { lines, numbers } = useOutlineAs();
  return (
    <span className="outline-as">
      <select aria-label={t("Lines Become")} value={lines} disabled={disabled} onChange={(event) => setOutlineAs({ lines: event.target.value as OutlineAs["lines"] })}>
        <option value="titles">{t("Lines as Chapter Titles")}</option>
        <option value="beats">{t("Lines as Beats")}</option>
      </select>
      <select aria-label={t("Chapter Numbers")} value={lines === "beats" && numbers === "none" ? "word" : numbers} disabled={disabled} onChange={(event) => setOutlineAs({ numbers: event.target.value as OutlineAs["numbers"] })}>
        {lines === "titles" && <option value="none">{t("No Numbers")}</option>}
        <option value="word">{t("Chapter One")}</option>
        <option value="digit">{t("Chapter 1")}</option>
      </select>
    </span>
  );
}
