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
        placeholder="Name it"
        aria-label={`Your own time label for ${of}`}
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
      aria-label={`Time label for ${of}`}
      title={value ? timeLabelName(value) : "Say why it is out of order: a flashback, a dream, a frame"}
      onChange={(event) => (event.target.value === CUSTOM ? setTyping(true) : onChange(event.target.value || undefined))}
    >
      <option value="">{value ? "No label" : "Label"}</option>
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
      <option value={CUSTOM}>Custom…</option>
    </select>
  );
}
