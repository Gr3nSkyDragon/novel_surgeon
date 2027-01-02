import { many, t } from "../i18n";
import { useMemo, useState } from "react";
import { saveBlob, useStudio, type StudioActions } from "../state/studio";
import type { Chapter, Project } from "../model/types";
import { quoteProse } from "../model/bookLanguage";
import { cachedWordCount } from "../model/wordcache";
import { COPY_FORMATS, SITE_IDEAS, addSite, chapterForPosting, dateOf, dayOf, daysBetween, fillDates, postStyle, removeSite, serial, serialCalendar, serialPlan, setPost, setPostStyle, setSerial, siteOf, type SerialRow } from "../model/serial";
import { Dialog } from "./Dialog";

const DAYS = [1, 2, 3, 4, 5, 6, 0];
const dayName = (day: number, style: "short" | "long") => new Date(2026, 1, 1 + day).toLocaleDateString(undefined, { weekday: style });
const shortDate = (day: string) => dateOf(day).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

/** One click: the chapter is on the clipboard the way the writer's site takes it, and can be marked as posted from the note that says so. */
export async function copyForPosting(project: Project, chapter: Chapter, prose: string, actions: Pick<StudioActions, "notify" | "changeProject">): Promise<void> {
  const plan = serial(project);
  const style = postStyle(plan);
  const { html, text } = chapterForPosting(chapter, quoteProse(prose, project.quotes), style);
  const name = chapter.title.trim() || t("Chapter");
  if (!text.trim()) return actions.notify(t("{name} has no words yet", { name }));
  try {
    if (style.format === "rich") await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
    else await navigator.clipboard.writeText(style.format === "html" ? html : text);
  } catch {
    return actions.notify(t("The chapter couldn’t be copied. Click on the page and try again."), { tone: "error" });
  }
  const kind = COPY_FORMATS.find((format) => format.id === style.format)!.label;
  actions.notify(t("Copied {name} for {name2} ({kind})", { name, name2: siteOf(plan)?.name ?? t("posting"), kind }), plan.posts[chapter.id]?.posted ? {} : { action: { label: t("Mark as posted"), run: () => markPosted(chapter.id, actions, true) } });
}

const markPosted = (id: string, actions: Pick<StudioActions, "changeProject">, on: boolean) => actions.changeProject((current) => setPost(current, id, { posted: on ? dayOf(new Date()) : undefined }), { label: on ? t("marking a chapter posted") : t("marking a chapter not posted") });

/** Posting the book online: what goes up when, what is waiting, and copying each chapter. */
export function SerialDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const { project, texts } = studio;
  const today = dayOf(new Date());
  const [from, setFrom] = useState(today);
  const [settings, setSettings] = useState(false);
  const plan = useMemo(() => (project ? serialPlan(project, (id) => cachedWordCount(texts[id] ?? ""), today) : null), [project, texts, today]);
  if (!project || !plan) return null;
  const serialNow = serial(project);
  const change = (recipe: (current: Project) => Project, label: string) => studio.changeProject(recipe, { label });
  const unposted = plan.rows.length - plan.posted;
  const target = serialNow.reserve ?? 0;
  const style = postStyle(serialNow);
  const site = siteOf(serialNow);
  const dated = plan.rows.some((row) => row.post.date && !row.post.posted);
  const saveCalendar = () => {
    const { text, count } = serialCalendar(project);
    saveBlob(`${project.title.replace(/[\\/:*?"<>|]+/g, " ").trim() || t("Serial")} schedule.ics`, new Blob([text], { type: "text/calendar" }));
    studio.notify(t("Saved {many} as a calendar file", { many: many(count, "posting day") }));
  };

  return (
    <Dialog title={t("Web serial")} className="serial" onClose={onClose}>
      <div className="stats-nums">
        <div><div className="big">{plan.posted}<span className="muted small">{t("of {rows}", { rows: plan.rows.length })}</span></div><div className="lbl">{t("posted")}</div></div>
        <div><div className="big">{plan.reserve}</div><div className="lbl">{t("finished, waiting")}</div></div>
        <div><div className="big">{runway(plan.short, plan.ready, today)}</div><div className="lbl">{t("covered")}</div></div>
      </div>
      <p className={target && plan.reserve < target ? "serial-say low" : "serial-say"}>{say(plan, target)}</p>

      <div className="serial-days">
        <span className="muted small">{t("Post on")}</span>
        <div className="serial-week" role="group" aria-label={t("Days to post on")}>
          {DAYS.map((day) => {
            const on = serialNow.days.includes(day);
            return <button key={day} type="button" className={on ? "on" : ""} aria-pressed={on} aria-label={dayName(day, "long")} onClick={() => change((current) => setSerial(current, { days: on ? serial(current).days.filter((other) => other !== day) : [...serial(current).days, day].sort() }), t("posting days"))}>{dayName(day, "short")}</button>;
          })}
        </div>
        <label className="field-inline">{t("from")}{" "}<input type="date" value={from} onChange={(event) => event.target.value && setFrom(event.target.value)} /></label>
        <button type="button" className="ghost" disabled={!serialNow.days.length || !unposted} title={t("Replaces the dates of unposted chapters")} onClick={() => change((current) => fillDates(current, from), t("posting dates"))}>{t("Fill in dates")}</button>
        <button type="button" className="ghost" disabled={!dated} title={dated ? t("The dates still to come, as an .ics file") : t("Fill in dates first")} onClick={saveCalendar}>{t("Export calendar")}</button>
        <button type="button" className="ghost" aria-expanded={settings} onClick={() => setSettings(!settings)}>{t("How chapters are copied")}</button>
      </div>

      {settings && (
        <div className="serial-settings">
          <SitePick key={site?.id ?? ""} />
          <div className="segmented" role="group" aria-label={t("Copied as")}>
            {COPY_FORMATS.map((format) => <button key={format.id} type="button" className={style.format === format.id ? "on" : ""} aria-pressed={style.format === format.id} onClick={() => change((current) => setPostStyle(current, { format: format.id }), t("how chapters are copied"))}>{format.label}</button>)}
          </div>
          <p className="muted small">{COPY_FORMATS.find((format) => format.id === style.format)!.about}.</p>
          <label className="toggle-line small-toggle">
            <input type="checkbox" checked={!!style.title} onChange={(event) => { const title = event.target.checked || undefined; change((current) => setPostStyle(current, { title }), t("how chapters are copied")); }} />
            <span className="switch" aria-hidden="true" />
            {t("Put the chapter’s title above it")}
          </label>
          <NoteField key={`before ${site?.id}`} label={t("Above every chapter")} value={style.before} placeholder={t("Nothing")} onSave={(before) => change((current) => setPostStyle(current, { before }), t("the note above chapters"))} />
          <NoteField key={`after ${site?.id}`} label={t("Below every chapter")} value={style.after} placeholder={t("Thanks for reading! New chapters on Mondays.")} onSave={(after) => change((current) => setPostStyle(current, { after }), t("the note below chapters"))} />
          <label className="field-inline">{t("Warn me below")}{" "}<input type="number" min={0} max={99} value={target || ""} placeholder="0" onChange={(event) => { const reserve = Math.max(0, Math.round(Number(event.target.value))) || undefined; change((current) => setSerial(current, { reserve }), t("the reserve")); }} />{" "}{t("finished chapters waiting")}</label>
        </div>
      )}

      <div className="serial-table">
        <table className="data-table">
          <thead><tr><th>{t("Chapter")}</th><th className="num">{t("Words")}</th><th>{t("Finished")}</th><th>{t("Date")}</th><th>{t("Posted")}</th><th aria-label={t("Copy")} /></tr></thead>
          <tbody>
            {plan.rows.map((row) => {
              const { chapter, post } = row;
              const name = chapter.title.trim() || t("Untitled chapter");
              return (
                <tr key={chapter.id} className={post.posted ? "posted" : row === plan.next ? "next" : ""}>
                  <td>{name}</td>
                  <td className="num">{row.words.toLocaleString()}</td>
                  <td><input type="checkbox" aria-label={t("{name} is finished", { name })} checked={row.finished} disabled={!!post.posted} onChange={(event) => { const finished = event.target.checked; change((current) => setPost(current, chapter.id, { finished }), t("whether a chapter is finished")); }} /></td>
                  <td>{post.posted ? <span className="muted">{shortDate(post.posted)}</span> : <><input type="date" aria-label={t("Date for {name}", { name })} value={post.date ?? ""} onChange={(event) => { const date = event.target.value || undefined; change((current) => setPost(current, chapter.id, { date }), t("a posting date")); }} />{row.late && <span className="serial-late">{t("late")}</span>}</>}</td>
                  <td><input type="checkbox" aria-label={t("{name} is posted", { name })} checked={!!post.posted} onChange={(event) => markPosted(chapter.id, studio, event.target.checked)} /></td>
                  <td><button type="button" className="ghost small" aria-label={t("Copy {name} for posting", { name })} onClick={() => void copyForPosting(project, chapter, texts[chapter.id] ?? "", studio)}>{t("Copy")}</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">{t("Finished ticks itself when every scene is marked done.")}</p>
    </Dialog>
  );
}

/** Which site chapters are copied for. Each keeps its own format and notes. */
function SitePick() {
  const studio = useStudio();
  const [adding, setAdding] = useState<string | null>(null);
  const plan = serial(studio.project!);
  const site = siteOf(plan);
  const change = (recipe: (current: Project) => Project) => studio.changeProject(recipe, { label: t("the site chapters are copied for") });
  if (adding !== null) {
    return (
      <form
        className="row"
        onSubmit={(event) => {
          event.preventDefault();
          change((current) => addSite(current, adding));
          setAdding(null);
        }}
      >
        <input autoFocus value={adding} maxLength={80} list="serial-sites" aria-label={t("Site")} placeholder={t("Site")} onChange={(event) => setAdding(event.target.value)} />
        <datalist id="serial-sites">{SITE_IDEAS.map((name) => <option key={name} value={name} />)}</datalist>
        <button type="submit" className="primary small" disabled={!adding.trim()}>{t("Add")}</button>
        <button type="button" className="ghost small" onClick={() => setAdding(null)}>{t("Cancel")}</button>
      </form>
    );
  }
  return (
    <div className="row">
      <label className="field-inline">
        {t("Copy for")}{" "}
        <select value={site?.id ?? ""} onChange={(event) => { const id = event.target.value || undefined; change((current) => setSerial(current, { site: id })); }}>
          <option value="">{t("Any site")}</option>
          {plan.sites?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <button type="button" className="ghost small" onClick={() => setAdding("")}>{t("Add a site")}</button>
      {site && <button type="button" className="ghost small" onClick={() => change((current) => removeSite(current, site.id))}>{t("Remove {name}", { name: site.name })}</button>}
    </div>
  );
}

/** How long the finished chapters last: until the first unfinished one is due. */
function runway(short: SerialRow | undefined, ready: number, today: string): string {
  if (!short) return ready ? t("All") : "—";
  if (!short.post.date) return ready ? many(ready, "post") : "—";
  const days = Math.max(0, daysBetween(today, short.post.date));
  return days >= 14 ? many(Math.floor(days / 7), "week") : many(days, "day");
}

function say(plan: NonNullable<ReturnType<typeof serialPlan>>, target: number): string {
  if (!plan.next) return t("Every chapter is posted.");
  const { next, short, reserve } = plan;
  const name = (row: SerialRow) => row.chapter.title.trim() || t("the next chapter");
  const parts = [t("Next: {name}{x}.", { name: name(next), x: next.late ? t(", late") : next.post.date ? `, ${shortDate(next.post.date)}` : "" })];
  if (!short) parts.push(t("Everything left is finished."));
  else if (short === next) parts.push(t("Not finished yet."));
  else parts.push(t("{name} isn’t finished{x}.", { name: name(short), x: short.post.date ? t(", due {shortDate}", { shortDate: shortDate(short.post.date) }) : "" }));
  if (target && reserve < target) parts.push(t("{target} short of your reserve.", { target: target - reserve }));
  return parts.join(" ");
}

function NoteField({ label, value = "", placeholder, onSave }: { label: string; value?: string; placeholder: string; onSave: (value: string | undefined) => void }) {
  const [words, setWords] = useState(value);
  return (
    <label className="front-field">
      <span>{label}</span>
      <textarea rows={2} value={words} placeholder={placeholder} onChange={(event) => setWords(event.target.value)} onBlur={() => words !== value && onSave(words.trim() || undefined)} />
    </label>
  );
}
