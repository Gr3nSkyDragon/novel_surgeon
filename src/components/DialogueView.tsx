import { useMemo } from "react";
import { fmt } from "../analysis/summary";
import { entryById } from "../model/bible";
import { dialogueReport, type Fingerprint, type WordUse } from "../model/dialogue";
import type { Project } from "../model/types";
import { useStudio } from "../state/studio";
import { Card, Tile } from "./cards";

/** With fewer lines than this, a character's numbers say little. */
const FEW = 10;
const percent = (share: number | null) => (share === null ? "–" : `${fmt(share * 100, 0)}%`);

/** Insights > Dialogue: how each character talks, side by side. */
export function DialogueView({ project, scope }: { project: Project; scope: string }) {
  const studio = useStudio();
  const report = useMemo(() => dialogueReport(project, studio.texts, scope === "book" ? undefined : [scope]), [project, studio.texts, scope]);
  const name = (id: string) => entryById(project, id)?.name.trim() || "Unnamed";
  const { speakers } = report;
  if (!speakers.length)
    return (
      <div className="empty-state">
        <h2>Nobody has been heard yet</h2>
        <p className="muted">Lines in quotation marks are matched to the characters in your Story Bible. Add the people who speak, and how they talk shows here.</p>
        <button type="button" className="primary" onClick={() => studio.setView("bible")}>Open the Story Bible</button>
      </div>
    );
  const guessed = speakers.reduce((sum, one) => sum + one.guessed, 0);
  const longest = Math.max(...speakers.map((one) => one.length));
  /** A bar behind the number, so a column can be compared at a glance. */
  const cell = (share: number, text: string) => (
    <td className="num voice-cell">
      <span className="voice-bar" style={{ width: `${Math.max(0, Math.min(1, share)) * 100}%` }} />
      <span>{text}</span>
    </td>
  );
  const top = (of: (one: Fingerprint) => number) => Math.max(0.01, ...speakers.map(of));
  const [mostQuestions, mostExclaims] = [top((one) => one.questions), top((one) => one.exclamations)];
  const list = (uses: WordUse[]) => (uses.length ? uses.map((use) => <span key={use.word} className="voice-word">{use.word} <small className="muted">{use.count}</small></span>) : <span className="muted">Nothing stands out</span>);
  return (
    <div className="insights-body">
      <div className="tiles">
        <Tile label="Lines" value={report.lines.toLocaleString()} note={report.unknown ? `${report.unknown.toLocaleString()} with no speaker found` : "every one has a speaker"} />
        <Tile label="Characters heard" value={String(speakers.length)} note={`${name(speakers[0].id)} says the most`} />
        <Tile label="Speakers guessed" value={guessed.toLocaleString()} note="lines without a tag such as “said Mara”" />
      </div>
      <Card title="How they talk" subtitle="Contractions are counted where one would fit: “don’t” against “do not”. Questions and exclamations are out of each character’s sentences." wide>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Character</th>
                {["Lines", "Words a line", "Contractions", "Questions", "Exclamations"].map((label) => <th key={label} scope="col" className="num">{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {speakers.map((one) => (
                <tr key={one.id} className={one.lines < FEW ? "voice-few" : undefined}>
                  <th scope="row">{name(one.id)}</th>
                  <td className="num">{one.lines.toLocaleString()}</td>
                  {cell(one.length / longest, fmt(one.length, 1))}
                  {cell(one.contractions ?? 0, percent(one.contractions))}
                  {cell(one.questions / mostQuestions, percent(one.questions))}
                  {cell(one.exclamations / mostExclaims, percent(one.exclamations))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {speakers.some((one) => one.lines < FEW) && <p className="muted small">Paler rows have fewer than {FEW} lines, too few to go by.</p>}
      </Card>
      <Card title="Their words" subtitle="What each says far more than the others do, and what they say most. Names and everyday words are left out." wide>
        <div className="table-scroll">
          <table className="data-table voice-words">
            <thead><tr><th scope="col">Character</th><th scope="col">Theirs alone, or nearly</th><th scope="col">Said most</th></tr></thead>
            <tbody>
              {speakers.map((one) => (
                <tr key={one.id}>
                  <th scope="row">{name(one.id)}</th>
                  <td>{list(one.distinctive)}</td>
                  <td>{list(one.favorites)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {(guessed > 0 || report.unknown > 0) && <p className="muted small">If a line is given to the wrong person, put it right in Read Aloud, with a voice for each character. It counts here too.</p>}
    </div>
  );
}
