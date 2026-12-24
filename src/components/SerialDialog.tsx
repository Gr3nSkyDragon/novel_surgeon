import { useMemo, useState } from "react";
import { useStudio, type StudioActions } from "../state/studio";
import type { Chapter, Project } from "../model/types";
import { cachedWordCount } from "../model/wordcache";
import { COPY_FORMATS, chapterForPosting, dateOf, dayOf, daysBetween, fillDates, serial, serialPlan, setPost, setSerial, type SerialRow } from "../model/serial";
import { Dialog } from "./Dialog";

const DAYS = [1, 2, 3, 4, 5, 6, 0];
const dayName = (day: number, style: "short" | "long") => new Date(2026, 1, 1 + day).toLocaleDateString(undefined, { weekday: style });
const shortDate = (day: string) => dateOf(day).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const many = (count: number, one: string, more = `${one}s`) => `${count.toLocaleString()} ${count === 1 ? one : more}`;

/** One click: the chapter is on the clipboard the way the writer's site takes it, and can be marked as posted from the note that says so. */
export async function copyForPosting(project: Project, chapter: Chapter, prose: string, actions: Pick<StudioActions, "notify" | "changeProject">): Promise<void> {
  const plan = serial(project);
  const { html, text } = chapterForPosting(chapter, prose, plan);
  const name = chapter.title.trim() || "Chapter";
  if (!text.trim()) return actions.notify(`${name} has no words yet`);
  try {
    if (plan.format === "rich") await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
    else await navigator.clipboard.writeText(plan.format === "html" ? html : text);
  } catch {
    return actions.notify("The chapter couldn’t be copied. Click on the page and try again.", { tone: "error" });
  }
  const kind = COPY_FORMATS.find((format) => format.id === plan.format)!.label;
  actions.notify(`Copied ${name} for posting (${kind})`, plan.posts[chapter.id]?.posted ? {} : { action: { label: "Mark as posted", run: () => markPosted(chapter.id, actions, true) } });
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
        <button type="button" className="ghost" disabled={!serialNow.days.length || !unposted} title="Gives every chapter not posted yet the next posting day, in order. Dates they have now are replaced." onClick={() => change((current) => fillDates(current, from), "posting dates")}>Fill in dates</button>
        <button type="button" className="ghost" aria-expanded={settings} onClick={() => setSettings(!settings)}>How chapters are copied</button>
      </div>

      {settings && (
        <div className="serial-settings">
          <div className="segmented" role="group" aria-label="Copied as">
            {COPY_FORMATS.map((format) => <button key={format.id} type="button" className={serialNow.format === format.id ? "on" : ""} aria-pressed={serialNow.format === format.id} onClick={() => change((current) => setSerial(current, { format: format.id }), "how chapters are copied")}>{format.label}</button>)}
          </div>
          <p className="muted small">{COPY_FORMATS.find((format) => format.id === serialNow.format)!.about}.</p>
          <label className="toggle-line small-toggle">
            <input type="checkbox" checked={!!serialNow.title} onChange={(event) => { const title = event.target.checked || undefined; change((current) => setSerial(current, { title }), "how chapters are copied"); }} />
            <span className="switch" aria-hidden="true" />
            Put the chapter’s title above it
          </label>
          <NoteField label="Above every chapter" value={serialNow.before} placeholder="Nothing" onSave={(before) => change((current) => setSerial(current, { before }), "the note above chapters")} />
          <NoteField label="Below every chapter" value={serialNow.after} placeholder="Thanks for reading! New chapters on Mondays." onSave={(after) => change((current) => setSerial(current, { after }), "the note below chapters")} />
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
      <p className="muted small">A chapter counts as finished when all its scenes are marked done, or when you tick it here.</p>
    </Dialog>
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
  const { next, short, ready, reserve } = plan;
  const name = (row: SerialRow) => row.chapter.title.trim() || "the next chapter";
  const parts = [next.post.date ? `Next up: ${name(next)}, ${next.late ? `was due ${shortDate(next.post.date)}` : shortDate(next.post.date)}.` : `Next up: ${name(next)}.`];
  if (!short) parts.push("Everything left is finished.");
  else if (short === next) parts.push("It isn’t finished yet.");
  else parts.push(`You are covered for ${many(ready, "post")}${short.post.date ? `, until ${name(short)} is due ${shortDate(short.post.date)}` : `, up to ${name(short)}`}.`);
  if (target && reserve < target) parts.push(`${reserve || "None"} waiting, ${target - reserve} fewer than you like to have.`);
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
