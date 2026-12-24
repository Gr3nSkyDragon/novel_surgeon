import { useMemo, useState } from "react";
import { fmt } from "../analysis/summary";
import { balanceScenes, castReport, pairOf, povReport, type BalanceScene } from "../model/balance";
import { entryById } from "../model/bible";
import type { Project } from "../model/types";
import { useStudio } from "../state/studio";
import { BarList } from "./charts";
import { Card, Tile } from "./cards";

/** Six colors that stay apart for color-blind readers, in this order. Everyone after that shares a gray. */
const COLORS = 6;
/** As many people as the table of who meets whom has room for. */
const MOST = 14;
const percent = (share: number) => `${share > 0 && share < 0.01 ? "<1" : fmt(share * 100, 0)}%`;

/** Insights > POV & cast: who carries the book, where it changes hands, and who meets whom. */
export function BalanceView({ project }: { project: Project }) {
  const studio = useStudio();
  const [pair, setPair] = useState<[string, string] | null>(null);
  const [all, setAll] = useState(false);
  const scenes = useMemo(() => balanceScenes(project, studio.texts), [project, studio.texts]);
  const pov = useMemo(() => povReport(scenes), [scenes]);
  const cast = useMemo(() => castReport(scenes), [scenes]);
  const name = (id: string) => entryById(project, id)?.name.trim() || "Unnamed";
  // By when each was added to the Story Bible, so a color stays with its person as the balance shifts.
  const colors = useMemo(() => {
    const seen = new Set(pov.shares.slice(0, COLORS).map((item) => item.id));
    return new Map((project.bible?.entries ?? []).filter((entry) => seen.has(entry.id)).map((entry, index) => [entry.id, `var(--cat-${index + 1})`]));
  }, [pov.shares, project.bible]);
  const color = (id?: string) => (id ? (colors.get(id) ?? "var(--muted)") : "transparent");
  const chapterName = (id: string) => project.chapters.find((chapter) => chapter.id === id)?.title.trim() || "Untitled chapter";
  const place = (scene: BalanceScene) => `${chapterName(scene.chapterId)}${scene.index ? `, scene ${scene.index + 1}` : ""}`;
  const go = (scene: BalanceScene) => studio.selectChapter(scene.chapterId, { scroll: true });

  if (!pov.shares.length && !cast.people.length)
    return (
      <div className="empty-state">
        <h2>No scenes to weigh yet</h2>
        <p className="muted">Set the POV and cast in a scene’s details, in the Outline. The balance shows here.</p>
        <button type="button" className="primary" onClick={() => studio.setView("outline")}>Open the Outline</button>
      </div>
    );

  const total = pov.words + pov.unset.words;
  const within = pov.switches.filter((item) => item.within).length;
  const shown = all ? pov.switches : pov.switches.slice(0, 12);
  const people = cast.people.slice(0, MOST);
  const most = Math.max(1, ...cast.pairs.map((item) => item.scenes.length));
  const open = pair && pairOf(cast, pair[0], pair[1]);
  return (
    <div className="insights-body">
      {pov.shares.length > 0 && (
        <>
          <div className="tiles">
            <Tile label="Points of view" value={String(pov.shares.length)} note={`${name(pov.shares[0].id)} carries ${percent(pov.shares[0].share)}`} />
            <Tile label="Switches" value={String(pov.switches.length)} note={within ? `${within} in the middle of a chapter` : pov.switches.length ? "all between chapters" : "one voice throughout"} />
            <Tile label="Scenes with a POV" value={`${pov.shares.reduce((sum, item) => sum + item.scenes, 0)}`} note={pov.unset.scenes ? `${pov.unset.scenes} written without one, ${percent(pov.unset.words / Math.max(1, total))} of the words` : "every written scene"} />
          </div>
          <Card title="Share of the book" subtitle="Of the words in scenes that have a POV." wide>
            <BarList rows={pov.shares.map((item) => ({ key: item.id, label: name(item.id), value: item.share, color: color(item.id), note: `${item.words.toLocaleString()} words in ${item.scenes} ${item.scenes === 1 ? "scene" : "scenes"}, ${item.chapters} ${item.chapters === 1 ? "chapter" : "chapters"}${item.away ? `. Longest stretch away: ${item.away.toLocaleString()} words` : ""}` }))} format={percent} max={1} />
          </Card>
          <Card title="Where the POV switches" subtitle="The whole book from left to right, by words. Click a stretch to go there." wide>
            <div className="pov-strip" role="group" aria-label="Points of view through the book">
              {pov.runs.map((run) => (
                <button
                  key={`${run.from.chapterId} ${run.from.index}`}
                  type="button"
                  className={run.pov ? "" : "unset"}
                  style={{ flexGrow: run.words, background: color(run.pov) }}
                  aria-label={`${run.pov ? name(run.pov) : "No POV set"}: ${run.words.toLocaleString()} words from ${place(run.from)}`}
                  title={`${run.pov ? name(run.pov) : "No POV set"}\n${run.words.toLocaleString()} words from ${place(run.from)}`}
                  onClick={() => go(run.from)}
                />
              ))}
            </div>
            <ul className="pov-key">
              {pov.shares.filter((item) => colors.has(item.id)).map((item) => (
                <li key={item.id}><span className="legend-swatch" style={{ background: color(item.id) }} /> {name(item.id)}</li>
              ))}
              {pov.shares.length > COLORS && <li><span className="legend-swatch" style={{ background: "var(--muted)" }} /> Everyone else</li>}
              {pov.unset.scenes > 0 && <li><span className="legend-swatch unset" /> No POV set</li>}
            </ul>
            {pov.switches.length > 0 && (
              <table className="data-table">
                <thead><tr><th>Where</th><th>From</th><th>To</th><th /></tr></thead>
                <tbody>
                  {shown.map((item) => (
                    <tr key={`${item.at.chapterId} ${item.at.index}`}>
                      <td><button type="button" className="link-button" onClick={() => go(item.at)}>{place(item.at)}</button></td>
                      <td>{name(item.from)}</td>
                      <td>{name(item.to)}</td>
                      <td className="muted">{item.within ? "Mid-chapter" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {pov.switches.length > shown.length && <button type="button" className="ghost small" onClick={() => setAll(true)}>Show all {pov.switches.length}</button>}
          </Card>
        </>
      )}
      {cast.people.length > 0 && (
        <Card title="Who shares scenes" subtitle="How many scenes each two are in together. Click a number to see which. An empty square means they never meet." wide>
          <div className="table-scroll">
            <table className="cast-grid">
              <thead>
                <tr>
                  <th scope="col">Scenes</th>
                  {people.map((person) => <th key={person.id} scope="col" title={name(person.id)}><span>{name(person.id)}</span></th>)}
                </tr>
              </thead>
              <tbody>
                {people.map((person, row) => (
                  <tr key={person.id}>
                    <th scope="row">{name(person.id)} <span className="muted small">{person.scenes}</span></th>
                    {people.map((other, column) => {
                      if (row === column) return <td key={other.id} className="self" />;
                      const count = pairOf(cast, person.id, other.id)?.scenes.length ?? 0;
                      const on = !!pair && pair.includes(person.id) && pair.includes(other.id);
                      return (
                        <td key={other.id}>
                          {count > 0 && (
                            <button type="button" className={on ? "on" : ""} style={{ background: `color-mix(in srgb, var(--accent) ${Math.round(18 + (52 * count) / most)}%, transparent)` }} aria-pressed={on} aria-label={`${name(person.id)} and ${name(other.id)}: ${count} ${count === 1 ? "scene" : "scenes"}`} onClick={() => setPair(on ? null : [person.id, other.id])}>
                              {count}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {cast.people.length > MOST && <p className="muted small">The {MOST} in the most scenes. {cast.people.length - MOST} more are in fewer.</p>}
          {open && (
            <div className="cast-pair">
              <strong>{name(pair[0])} and {name(pair[1])}</strong>
              <ul>
                {open.scenes.map((scene) => {
                  const beat = project.chapters.find((chapter) => chapter.id === scene.chapterId)?.beats[scene.index];
                  return <li key={`${scene.chapterId} ${scene.index}`}><button type="button" className="link-button" onClick={() => go(scene)}>{place(scene)}</button>{beat?.text.trim() ? `: ${beat.text.trim()}` : ""}</li>;
                })}
              </ul>
            </div>
          )}
          {cast.people.some((person) => !person.meets) && cast.people.length > 1 && <p className="small">Never in a scene with anyone: {cast.people.filter((person) => !person.meets).map((person) => name(person.id)).join(", ")}.</p>}
        </Card>
      )}
    </div>
  );
}
