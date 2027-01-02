import { t } from "../i18n";
import { useEffect, useState } from "react";
import { MOODS, WEATHER, parseTemp, type MoodEntry, type TempUnit } from "../model/mood";
import { setAppearance, useAppearance } from "../state/appearance";
import { doneAsking, readMoods, setMood, today, useMood } from "../state/mood";
import { Dialog } from "./Dialog";

/** The first question of the writing day. */
export function MoodPrompt() {
  const { asking } = useMood();
  if (!asking) return null;
  return (
    <Dialog title={t("How are you today?")} className="stack-dialog mood-dialog" onClose={doneAsking}>
      <MoodForm day={asking} onDone={doneAsking} cancel={t("Skip today")} />
    </Dialog>
  );
}

function MoodForm({ day, entry, onDone, cancel = "Cancel" }: { day: string; entry?: MoodEntry; onDone: () => void; cancel?: string }) {
  const { tempUnit } = useAppearance();
  const { error } = useMood();
  const [mood, setMoodValue] = useState(entry?.mood ?? 0);
  const [weather, setWeather] = useState(entry?.weather ?? "");
  const [temp, setTemp] = useState(entry?.temp === undefined ? "" : String(entry.temp));
  const [unit, setUnit] = useState<TempUnit>(entry?.unit ?? tempUnit);
  const [note, setNote] = useState(entry?.note ?? "");
  const badTemp = temp.trim() !== "" && parseTemp(temp) === undefined;
  return (
    <form
      className="mood-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!mood || badTemp) return;
        const degrees = parseTemp(temp);
        const next: MoodEntry = { mood, at: entry?.at || Date.now() };
        if (weather.trim()) next.weather = weather.trim();
        if (degrees !== undefined) Object.assign(next, { temp: degrees, unit });
        if (note.trim()) next.note = note.trim();
        void setMood(day, next).then((saved) => saved && onDone());
      }}
    >
      <div className="mood-faces" role="radiogroup" aria-label={t("Mood")}>
        {MOODS.map((item) => (
          <button key={item.value} type="button" role="radio" aria-checked={mood === item.value} className={mood === item.value ? "on" : ""} onClick={() => setMoodValue(item.value)}>
            <span aria-hidden="true">{item.face}</span>
            {item.label}
          </button>
        ))}
      </div>
      <div className="mood-extras">
        <label className="front-field">
          <span>{t("Weather")}</span>
          <input list="mood-weather" value={weather} placeholder={t("Optional")} maxLength={40} onChange={(event) => setWeather(event.target.value)} />
          <datalist id="mood-weather">
            {WEATHER.map((name) => (
              <option key={name} value={t(name)} />
            ))}
          </datalist>
        </label>
        <div className="front-field">
          <label htmlFor="mood-temp">{t("Temperature")}</label>
          <span className="temp-field">
            <input id="mood-temp" inputMode="decimal" className={badTemp ? "invalid" : ""} aria-invalid={badTemp} value={temp} placeholder={t("Optional")} onChange={(event) => setTemp(event.target.value)} />
            <span className="segmented" role="group" aria-label={t("Unit")}>
              {(["F", "C"] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  className={unit === item ? "on" : ""}
                  aria-pressed={unit === item}
                  onClick={() => {
                    setUnit(item);
                    setAppearance({ tempUnit: item });
                  }}
                >
                  °{item}
                </button>
              ))}
            </span>
          </span>
        </div>
      </div>
      <label className="front-field">
        <span>{t("Note")}</span>
        <textarea rows={2} value={note} placeholder={t("Optional")} maxLength={2000} onChange={(event) => setNote(event.target.value)} />
      </label>
      {error && <p className="danger-text small">{error}</p>}
      <div className="row">
        <button type="submit" className="primary" disabled={!mood || badTemp}>
          {t("Save")}
        </button>
        <button type="button" className="ghost" onClick={onDone}>
          {cancel}
        </button>
      </div>
    </form>
  );
}

const dayLabel = (day: string) => new Date(`${day}T12:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

/** Every day written down, newest first. */
export function MoodLogDialog({ onClose }: { onClose: () => void }) {
  const { log, error } = useMood();
  const { moodLog } = useAppearance();
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => void readMoods(), []);
  const days = Object.keys(log ?? {}).sort().reverse();
  const now = today();
  return (
    <Dialog title={t("Mood Log")} className="stack-dialog mood-dialog" onClose={onClose}>
      {editing ? (
        <>
          <p className="muted">{dayLabel(editing)}</p>
          <MoodForm key={editing} day={editing} entry={log?.[editing]} onDone={() => setEditing(null)} />
        </>
      ) : (
        <>
          {error && <p className="danger-text small">{error}</p>}
          {log && !log[now] && (
            <button type="button" onClick={() => setEditing(now)}>
              {t("Add today")}
            </button>
          )}
          {log && days.length === 0 && <p className="muted">{t("Nothing written down yet.")}</p>}
          {days.length > 0 && (
            <ul className="mood-days">
              {days.map((day) => {
                const entry = log![day];
                const mood = MOODS.find((item) => item.value === entry.mood)!;
                const extras = [entry.weather, entry.temp === undefined ? "" : `${entry.temp}°${entry.unit}`].filter(Boolean).join(", ");
                return (
                  <li key={day}>
                    <span className="mood-face" role="img" aria-label={mood.label} title={mood.label}>
                      {mood.face}
                    </span>
                    <span className="mood-day">
                      <strong>{dayLabel(day)}</strong>
                      <span className="muted small">{[mood.label, extras].filter(Boolean).join(" · ")}</span>
                      {entry.note && <span className="mood-note">{entry.note}</span>}
                    </span>
                    <button type="button" className="ghost small" onClick={() => setEditing(day)}>
                      {t("Edit")}
                    </button>
                    <button type="button" className="ghost small danger-text" onClick={() => void setMood(day, null)}>
                      {t("Remove")}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <label className="toggle-line">
            <input type="checkbox" checked={moodLog} onChange={(event) => setAppearance({ moodLog: event.target.checked })} />
            <span className="switch" aria-hidden="true" />
            {t("Ask me the first time I open a book each day")}
          </label>
        </>
      )}
    </Dialog>
  );
}
