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
const many = (count: number, one: string, more = `${one}s`) => `${count.toLocaleString()} ${count === 1 ? one : more}`;

/** One click: the chapter is on the clipboard the way the writer's site takes it, and can be marked as posted from the note that says so. */
export async function copyForPosting(project: Project, chapter: Chapter, prose: string, actions: Pick<StudioActions, "notify" | "changeProject">): Promise<void> {
  const plan = serial(project);
  const style = postStyle(plan);
  const { html, text } = chapterForPosting(chapter, quoteProse(prose, project.quotes), style);
  const name = chapter.title.trim() || "Chapter";
  if (!text.trim()) return actions.notify(`${name} has no words yet`);
  try {
    if (style.format === "rich") await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
    else await navigator.clipboard.writeText(style.format === "html" ? html : text);
  } catch {
    return actions.notify("The chapter couldn’t be copied. Click on the page and try again.", { tone: "error" });
  }
  const kind = COPY_FORMATS.find((format) => format.id === style.format)!.label;
  actions.notify(`Copied ${name} for ${siteOf(plan)?.name ?? "posting"} (${kind})`, plan.posts[chapter.id]?.posted ? {} : { action: { label: "Mark as posted", run: () => markPosted(chapter.id, actions, true) } });
}

const markPosted = (id: string, actions: Pick<StudioActions, "changeProject">, on: boolean) => actions.changeProject((current) => setPost(current, id, { posted: on ? dayOf(new Date()) : undefined }), { label: on ? "marking a chapter posted" : "marking a chapter not posted" });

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
    saveBlob(`${project.title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Serial"} schedule.ics`, new Blob([text], { type: "text/calendar" }));
    studio.notify(`Saved ${many(count, "posting day")} as a calendar file`);
  };

  return (
    <Dialog title="Web serial" className="serial" onClose={onClose}>
      <div className="stats-nums">
        <div><div className="big">{plan.posted}<span className="muted small"> of {plan.rows.length}</span></div><div className="lbl">posted</div></div>
        <div><div className="big">{plan.reserve}</div><div className="lbl">finished, waiting</div></div>
        <div><div className="big">{runway(plan.short, plan.ready, today)}</div><div className="lbl">covered</div></div>
      </div>
      <p className={target && plan.reserve < target ? "serial-say low" : "serial-say"}>{say(plan, target)}</p>

      <div className="serial-days">
        <span className="muted small">Post on</span>
        <div className="serial-week" role="group" aria-label="Days to post on">
          {DAYS.map((day) => {
            const on = serialNow.days.includes(day);
            return <button key={day} type="button" className={on ? "on" : ""} aria-pressed={on} aria-label={dayName(day, "long")} onClick={() => change((current) => setSerial(current, { days: on ? serial(current).days.filter((other) => other !== day) : [...serial(current).days, day].sort() }), "posting days")}>{dayName(day, "short")}</button>;
          })}
        </div>
        <label className="field-inline">from <input type="date" value={from} onChange={(event) => event.target.value && setFrom(event.target.value)} /></label>
        <button type="button" className="ghost" disabled={!serialNow.days.length || !unposted} title="Replaces the dates of unposted chapters" onClick={() => change((current) => fillDates(current, from), "posting dates")}>Fill in dates</button>
        <button type="button" className="ghost" disabled={!dated} title={dated ? "The dates still to come, as an .ics file" : "Fill in dates first"} onClick={saveCalendar}>Export calendar</button>
        <button type="button" className="ghost" aria-expanded={settings} onClick={() => setSettings(!settings)}>How chapters are copied</button>
      </div>

      {settings && (
        <div className="serial-settings">
          <SitePick key={site?.id ?? ""} />
          <div className="segmented" role="group" aria-label="Copied as">
            {COPY_FORMATS.map((format) => <button key={format.id} type="button" className={style.format === format.id ? "on" : ""} aria-pressed={style.format === format.id} onClick={() => change((current) => setPostStyle(current, { format: format.id }), "how chapters are copied")}>{format.label}</button>)}
          </div>
          <p className="muted small">{COPY_FORMATS.find((format) => format.id === style.format)!.about}.</p>
          <label className="toggle-line small-toggle">
            <input type="checkbox" checked={!!style.title} onChange={(event) => { const title = event.target.checked || undefined; change((current) => setPostStyle(current, { title }), "how chapters are copied"); }} />
            <span className="switch" aria-hidden="true" />
            Put the chapter’s title above it
          </label>
          <NoteField key={`before ${site?.id}`} label="Above every chapter" value={style.before} placeholder="Nothing" onSave={(before) => change((current) => setPostStyle(current, { before }), "the note above chapters")} />
          <NoteField key={`after ${site?.id}`} label="Below every chapter" value={style.after} placeholder="Thanks for reading! New chapters on Mondays." onSave={(after) => change((current) => setPostStyle(current, { after }), "the note below chapters")} />
          <label className="field-inline">Warn me below <input type="number" min={0} max={99} value={target || ""} placeholder="0" onChange={(event) => { const reserve = Math.max(0, Math.round(Number(event.target.value))) || undefined; change((current) => setSerial(current, { reserve }), "the reserve"); }} /> finished chapters waiting</label>
        </div>
      )}

      <div className="serial-table">
        <table className="data-table">
          <thead><tr><th>Chapter</th><th className="num">Words</th><th>Finished</th><th>Date</th><th>Posted</th><th aria-label="Copy" /></tr></thead>
          <tbody>
            {plan.rows.map((row) => {
              const { chapter, post } = row;
              const name = chapter.title.trim() || "Untitled chapter";
              return (
                <tr key={chapter.id} className={post.posted ? "posted" : row === plan.next ? "next" : ""}>
                  <td>{name}</td>
                  <td className="num">{row.words.toLocaleString()}</td>
                  <td><input type="checkbox" aria-label={`${name} is finished`} checked={row.finished} disabled={!!post.posted} onChange={(event) => { const finished = event.target.checked; change((current) => setPost(current, chapter.id, { finished }), "whether a chapter is finished"); }} /></td>
                  <td>{post.posted ? <span className="muted">{shortDate(post.posted)}</span> : <><input type="date" aria-label={`Date for ${name}`} value={post.date ?? ""} onChange={(event) => { const date = event.target.value || undefined; change((current) => setPost(current, chapter.id, { date }), "a posting date"); }} />{row.late && <span className="serial-late"> late</span>}</>}</td>
                  <td><input type="checkbox" aria-label={`${name} is posted`} checked={!!post.posted} onChange={(event) => markPosted(chapter.id, studio, event.target.checked)} /></td>
                  <td><button type="button" className="ghost small" aria-label={`Copy ${name} for posting`} onClick={() => void copyForPosting(project, chapter, texts[chapter.id] ?? "", studio)}>Copy</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">Finished ticks itself when every scene is marked done.</p>
    </Dialog>
  );
}

/** Which site chapters are copied for. Each keeps its own format and notes. */
function SitePick() {
  const studio = useStudio();
  const [adding, setAdding] = useState<string | null>(null);
  const plan = serial(studio.project!);
  const site = siteOf(plan);
  const change = (recipe: (current: Project) => Project) => studio.changeProject(recipe, { label: "the site chapters are copied for" });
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
        <input autoFocus value={adding} maxLength={80} list="serial-sites" aria-label="Site" placeholder="Site" onChange={(event) => setAdding(event.target.value)} />
        <datalist id="serial-sites">{SITE_IDEAS.map((name) => <option key={name} value={name} />)}</datalist>
        <button type="submit" className="primary small" disabled={!adding.trim()}>Add</button>
        <button type="button" className="ghost small" onClick={() => setAdding(null)}>Cancel</button>
      </form>
    );
  }
  return (
    <div className="row">
      <label className="field-inline">
        Copy for{" "}
        <select value={site?.id ?? ""} onChange={(event) => { const id = event.target.value || undefined; change((current) => setSerial(current, { site: id })); }}>
          <option value="">Any site</option>
          {plan.sites?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <button type="button" className="ghost small" onClick={() => setAdding("")}>Add a site</button>
      {site && <button type="button" className="ghost small" onClick={() => change((current) => removeSite(current, site.id))}>Remove {site.name}</button>}
    </div>
  );
}

/** How long the finished chapters last: until the first unfinished one is due. */
function runway(short: SerialRow | undefined, ready: number, today: string): string {
  if (!short) return ready ? "All" : "—";
  if (!short.post.date) return ready ? many(ready, "post") : "—";
  const days = Math.max(0, daysBetween(today, short.post.date));
  return days >= 14 ? many(Math.floor(days / 7), "week") : many(days, "day");
}

function say(plan: NonNullable<ReturnType<typeof serialPlan>>, target: number): string {
  if (!plan.next) return "Every chapter is posted.";
  const { next, short, reserve } = plan;
  const name = (row: SerialRow) => row.chapter.title.trim() || "the next chapter";
  const parts = [`Next: ${name(next)}${next.late ? ", late" : next.post.date ? `, ${shortDate(next.post.date)}` : ""}.`];
  if (!short) parts.push("Everything left is finished.");
  else if (short === next) parts.push("Not finished yet.");
  else parts.push(`${name(short)} isn’t finished${short.post.date ? `, due ${shortDate(short.post.date)}` : ""}.`);
  if (target && reserve < target) parts.push(`${target - reserve} short of your reserve.`);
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
