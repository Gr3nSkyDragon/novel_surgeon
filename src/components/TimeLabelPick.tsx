import { t } from "../i18n";
import { useState, type CSSProperties } from "react";
import { TIME_LABELS, customLabels, isCustomLabel, readTimeLabel, timeLabelColor, timeLabelName, type TimeLabel } from "../model/timeLabels";
import type { Project } from "../model/types";

const CUSTOM = "custom:";

/** What a chapter or a scene is to the story's time: a flashback, a dream, or a word of the writer's own. */
export function TimeLabelPick({ project, value, of, onChange }: { project: Project; value: TimeLabel | undefined; of: string; onChange: (label: TimeLabel | undefined) => void }) {
  const [typing, setTyping] = useState(false);
  if (typing) {
    return (
      <input
        className="time-label-input"
        autoFocus
        maxLength={40}
        defaultValue={value && isCustomLabel(value) ? value : ""}
        placeholder={t("Name it")}
        aria-label={t("Your Own Time Label for {of}", { of })}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key !== "Escape") return;
          event.stopPropagation();
          event.currentTarget.value = "";
          event.currentTarget.blur();
        }}
        onBlur={(event) => {
          setTyping(false);
          const label = readTimeLabel(event.target.value);
          if (label && label !== value) onChange(label);
        }}
      />
    );
  }
  return (
    <select
      className={value ? "time-label on" : "time-label"}
      style={value ? ({ "--label": timeLabelColor(value) } as CSSProperties) : undefined}
      value={value ?? ""}
      aria-label={t("Time Label for {of}", { of })}
      title={value ? timeLabelName(value) : t("Say why it is out of order: a flashback, a dream, a frame")}
      onChange={(event) => (event.target.value === CUSTOM ? setTyping(true) : onChange(event.target.value || undefined))}
    >
      <option value="">{value ? t("No Label") : t("Label")}</option>
      {TIME_LABELS.map((label) => (
        <option key={label.id} value={label.id}>
          {label.name}
        </option>
      ))}
      {customLabels(project).map((label) => (
        <option key={label} value={label}>
          {label}
        </option>
      ))}
      <option value={CUSTOM}>{t("Custom…")}</option>
    </select>
  );
}
