import { useState } from "react";
import { setCalendar, tidyCalendar, type CalendarEra, type CalendarMonth, type StoryCalendar } from "../model/calendar";
import type { Project } from "../model/types";
import { useSiblings } from "../state/series";
import { useStudioActions } from "../state/studio";
import { Dialog } from "./Dialog";
import { ChevronUpIcon, CloseIcon, PlusIcon } from "./Icons";

/** `was` is the name it had when the dialog opened, so a new name can be given to the dates that use it. */
type Row<T> = T & { was?: string };

/** The story's own calendar: its months, week and eras. */
export function CalendarDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const actions = useStudioActions();
  const siblings = useSiblings();
  const open = (calendar: StoryCalendar | undefined, named: boolean) => ({
    months: (calendar?.months ?? []).map((month): Row<CalendarMonth> => ({ ...month, ...(named ? { was: month.name } : {}) })),
    eras: (calendar?.eras ?? []).map((era): Row<CalendarEra> => ({ ...era, ...(named ? { was: era.name } : {}) })),
    week: (calendar?.week ?? []).join(", "),
  });
  const [draft, setDraft] = useState(() => {
    const now = open(project.calendar, true);
    return now.months.length ? now : { ...now, months: [{ name: "", days: 30 }] as Row<CalendarMonth>[] };
  });
  const sources = (siblings?.books ?? []).filter((book) => book.project.calendar);
  const patch = <K extends "months" | "eras">(list: K, index: number, change: Partial<(typeof draft)[K][number]>) => setDraft({ ...draft, [list]: draft[list].map((row, at) => (at === index ? { ...row, ...change } : row)) });
  const drop = (list: "months" | "eras", index: number) => setDraft({ ...draft, [list]: draft[list].filter((_, at) => at !== index) });
  const raise = (list: "months" | "eras", index: number) => {
    const next = [...draft[list]];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    setDraft({ ...draft, [list]: next });
  };
  const tools = (list: "months" | "eras", index: number, name: string) => (
    <>
      <button type="button" className="ghost icon-button" disabled={index === 0} aria-label={`Move ${name || "it"} up`} title="Move up" onClick={() => raise(list, index)}>
        <ChevronUpIcon size={13} />
      </button>
      <button type="button" className="ghost icon-button" aria-label={`Remove ${name || "it"}`} title="Remove" onClick={() => drop(list, index)}>
        <CloseIcon size={13} />
      </button>
    </>
  );
  const save = () => {
    const calendar = tidyCalendar({ months: draft.months, eras: draft.eras, week: draft.week.split(",") });
    const renames = [...draft.months, ...draft.eras].flatMap(({ was, name }): [string, string][] => (was && name.trim() && was !== name.trim() ? [[was, name]] : []));
    actions.changeProject((current) => setCalendar(current, calendar, renames), { label: "the calendar" });
    onClose();
  };
  return (
    <Dialog title="Calendar" className="calendar-dialog" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        {sources.length > 0 && (
          <select className="calendar-copy" value="" aria-label="Copy from another book" onChange={(event) => setDraft(open(sources.find((book) => book.id === event.target.value)?.project.calendar, false))}>
            <option value="">Copy from another book…</option>
            {sources.map((book) => (
              <option key={book.id} value={book.id}>
                {book.title}
              </option>
            ))}
          </select>
        )}
        <section>
          <h3>Months</h3>
          {draft.months.map((month, index) => (
            <div key={index} className="calendar-row">
              <input value={month.name} placeholder="Frostmoon" aria-label={`Name of month ${index + 1}`} onChange={(event) => patch("months", index, { name: event.target.value })} />
              <label>
                <input type="number" min={1} max={999} value={month.days || ""} aria-label={`Days in ${month.name || `month ${index + 1}`}`} onChange={(event) => patch("months", index, { days: Number(event.target.value) })} /> days
              </label>
              {tools("months", index, month.name)}
            </div>
          ))}
          <button type="button" className="ghost small" onClick={() => setDraft({ ...draft, months: [...draft.months, { name: "", days: draft.months.at(-1)?.days || 30 }] })}>
            <PlusIcon size={13} /> Add a month
          </button>
        </section>
        <section>
          <h3>Days of the week</h3>
          <input value={draft.week} placeholder="Moonday, Tideday, Restday" aria-label="Days of the week, separated by commas" onChange={(event) => setDraft({ ...draft, week: event.target.value })} />
        </section>
        <section>
          <h3>Eras, earliest first</h3>
          {draft.eras.map((era, index) => (
            <div key={index} className="calendar-row">
              <input value={era.name} placeholder="Third Age" aria-label={`Name of era ${index + 1}`} onChange={(event) => patch("eras", index, { name: event.target.value })} />
              <input className="calendar-short" value={era.short ?? ""} placeholder="TA" aria-label={`Short for ${era.name || `era ${index + 1}`}`} onChange={(event) => patch("eras", index, { short: event.target.value })} />
              <label title="Its years count down, as BC does">
                <input type="checkbox" checked={!!era.back} onChange={(event) => patch("eras", index, { back: event.target.checked })} /> Counts down
              </label>
              {tools("eras", index, era.name)}
            </div>
          ))}
          <button type="button" className="ghost small" onClick={() => setDraft({ ...draft, eras: [...draft.eras, { name: "" }] })}>
            <PlusIcon size={13} /> Add an era
          </button>
        </section>
        <div className="row">
          <button type="button" className="ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Save
          </button>
        </div>
      </form>
    </Dialog>
  );
}
