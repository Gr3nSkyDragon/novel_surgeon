import { t } from "../i18n";
import { useState } from "react";

const HEX = /^#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/;

/** "#abc" / "abc" / "#aabbcc" → "#aabbcc", anything else → null. */
export function parseHex(value: string): string | null {
  const match = HEX.exec(value.trim());
  if (!match) return null;
  const raw = match[1].length === 3 ? match[1].split("").map((part) => part + part).join("") : match[1];
  return `#${raw.toLowerCase()}`;
}

/**
 * A color picker plus a hex box. The box keeps whatever is typed and only
 * saves once it reads as a real color, so typing "#3d7" on the way to
 * "#3d7ea6" never jumps around.
 */
export function ColorField({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (hex: string) => void;
  label: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const safe = parseHex(value) ?? "#888888";
  const invalid = draft !== null && parseHex(draft) === null && draft.trim() !== "";
  return (
    <span className="color-field">
      <label className="color-swatch" style={{ background: safe }} title={t("Pick {label}", { label: label.toLowerCase() })}>
        <input type="color" aria-label={label} value={safe} onChange={(event) => onChange(event.target.value)} />
      </label>
      <input
        className={invalid ? "hex-input invalid" : "hex-input"}
        aria-label={t("{label} hex code", { label })}
        spellCheck={false}
        maxLength={7}
        value={draft ?? safe}
        onFocus={() => setDraft(safe)}
        onChange={(event) => {
          setDraft(event.target.value);
          const hex = parseHex(event.target.value);
          if (hex) onChange(hex);
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
    </span>
  );
}
