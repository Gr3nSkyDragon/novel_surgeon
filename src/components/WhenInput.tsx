import { t } from "../i18n";
import { useRef, useState, type InputHTMLAttributes } from "react";
import { hasCalendar, pickedDate, replaceDate, type CalendarDate, type StoryCalendar } from "../model/calendar";
import { FloatingMenu } from "./FloatingMenu";
import { CalendarIcon } from "./Icons";
import { useDismiss } from "./useDismiss";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & { calendar?: StoryCalendar; value: string; onChange: (value: string) => void };

/** When something happens, in the writer's words, with a picker beside them once the book has a calendar of its own. */
export function WhenInput({ calendar, value, onChange, ...input }: Props) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useDismiss(!!at, () => setAt(null), box);
  const field = <input {...input} value={value} onChange={(event) => onChange(event.target.value)} />;
  if (!hasCalendar(calendar)) return field;
  const date = pickedDate(calendar, value);
  const set = (patch: Partial<CalendarDate>) => {
    const next = { ...date, ...patch };
    const days = next.month ? calendar.months[next.month - 1].days : 0;
    if (!next.month) next.date = undefined;
    else if (next.date && next.date > days) next.date = days;
    onChange(replaceDate(calendar, value, next));
  };
  const number = (text: string) => (/^\d+$/.test(text) ? Number(text) : undefined);
  return (
    <span className="when-input">
      {field}
      <button
        type="button"
        className="ghost icon-button"
        aria-label={t("Pick a Date")}
        title={t("Pick a Date")}
        aria-expanded={!!at}
        onClick={(event) => {
          const { left, bottom } = event.currentTarget.getBoundingClientRect();
          setAt({ x: left, y: bottom + 4 });
        }}
      >
        <CalendarIcon size={14} />
      </button>
      {at && (
        <FloatingMenu at={at} box={box}>
          <div className="date-pick" role="group" aria-label={t("Date")}>
            {calendar.week.length > 0 && (
              <select aria-label={t("Day of the Week")} value={date.weekday ?? ""} onChange={(event) => set({ weekday: number(event.target.value) })}>
                <option value="">{t("Weekday")}</option>
                {calendar.week.map((name, index) => (
                  <option key={index} value={index}>
                    {name}
                  </option>
                ))}
              </select>
            )}
            {calendar.months.length > 0 && (
              <span className="date-pick-row">
                <select aria-label={t("Day")} value={date.date ?? ""} disabled={!date.month} onChange={(event) => set({ date: number(event.target.value) })}>
                  <option value="">{t("Day")}</option>
                  {Array.from({ length: date.month ? calendar.months[date.month - 1].days : 0 }, (_, index) => (
                    <option key={index} value={index + 1}>
                      {index + 1}
                    </option>
                  ))}
                </select>
                <select aria-label={t("Month")} value={date.month ?? ""} onChange={(event) => set({ month: number(event.target.value) })}>
                  <option value="">{t("Month")}</option>
                  {calendar.months.map((month, index) => (
                    <option key={index} value={index + 1}>
                      {month.name}
                    </option>
                  ))}
                </select>
              </span>
            )}
            <span className="date-pick-row">
              <input inputMode="numeric" aria-label={t("Year")} placeholder={t("Year")} value={date.year ?? ""} onChange={(event) => set({ year: number(event.target.value.replace(/\D/g, "").slice(0, 7)) })} />
              {calendar.eras.length > 0 && (
                <select aria-label={t("Era")} value={date.era ?? ""} onChange={(event) => set({ era: number(event.target.value) })}>
                  <option value="">{t("Era")}</option>
                  {calendar.eras.map((era, index) => (
                    <option key={index} value={index}>
                      {era.name}
                    </option>
                  ))}
                </select>
              )}
            </span>
          </div>
        </FloatingMenu>
      )}
    </span>
  );
}
