import { useMemo, useState } from "react";
import { allSayings } from "../model/bibleMentions";
import { blockTexts } from "../model/notePins";
import { manuscriptOrder } from "../model/project";
import { fixSpeech, setVoice, tableRead, type Speech } from "../model/speakers";
import type { Project } from "../model/types";
import { SYSTEM, setReadingTaste, trySaying, useReadingTaste } from "../state/readAloud";
import { useStudio } from "../state/studio";
import { suggestVoices, useTableRead } from "../state/tableRead";
import { voiceReady } from "../voice/voice";
import { FIRST_VOICE, VOICE_GROUPS } from "../voice/voices";
import { Dialog } from "./Dialog";
import { PlayIcon } from "./Icons";

const lines = (count: number) => `${count.toLocaleString()} ${count === 1 ? "line" : "lines"}`;

/** A voice for the narrator and each character, and a look at who says what before it is read. */
export function TableReadDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const { project, texts } = studio;
  const taste = useReadingTaste();
  const table = useTableRead(project, texts, true)!;
  const order = useMemo(() => (project ? manuscriptOrder(project) : []), [project]);
  const [chapterId, setChapterId] = useState(() => (studio.activeChapterId && order.includes(studio.activeChapterId) ? studio.activeChapterId : (order[0] ?? "")));
  const [unsure, setUnsure] = useState(true);
  const narrator = taste.voice.startsWith(SYSTEM) ? FIRST_VOICE : taste.voice;
  const speakers = useMemo(() => {
    const found = new Map<string, { count: number; sample: string }>();
    for (const id of order) {
      const blocks = blockTexts(texts[id] ?? "");
      for (const { who, block, from, to } of table.speeches(id)) {
        if (!who) continue;
        const said = blocks[block].slice(from, to);
        const before = found.get(who);
        // One of their own lines, long enough to judge a voice by.
        found.set(who, { count: (before?.count ?? 0) + 1, sample: !before || (before.sample.length < 40 && said.length > before.sample.length) ? said : before.sample });
      }
    }
    return [...found].map(([id, rest]) => ({ id, ...rest, gender: table.cast.find((person) => person.id === id)?.gender })).sort((a, b) => b.count - a.count);
  }, [order, texts, table]);
  if (!project) return null;

  const change = (recipe: (current: Project) => Project, label: string) => studio.changeProject(recipe, { label });
  const own = allSayings(project) ?? [];
  const silent = table.cast.filter((person) => !speakers.some((speaker) => speaker.id === person.id));
  const speeches = chapterId ? table.speeches(chapterId) : [];
  const blocks = blockTexts(texts[chapterId] ?? "");
  const shown = speeches.map((speech, index) => ({ speech, index })).filter(({ speech }) => !unsure || !speech.sure);
  const titleOf = (id: string) => project.chapters.find((chapter) => chapter.id === id)?.title.trim() || "Untitled chapter";

  return (
    <Dialog title="Table read" className="table-read" onClose={onClose}>
      <label className="toggle-line small-toggle">
        <input type="checkbox" checked={table.on} onChange={(event) => { const on = event.target.checked; change((current) => ({ ...current, tableRead: { ...tableRead(current), on } }), "the table read"); }} />
        <span className="switch" aria-hidden="true" />
        Read with a voice for each character
      </label>
      <p className="muted small">Read Aloud and MP3s both use it. It needs the natural voices{voiceReady() ? "." : ", a 330 MB download the first time."}</p>

      <section>
        <header className="table-read-head">
          <h3>Voices</h3>
          {speakers.some((speaker) => !table.voices[speaker.id]) && (
            <button type="button" className="ghost small" title="A different voice for everyone without one, where there are enough" onClick={() => change((current) => ({ ...current, tableRead: { ...tableRead(current), on: true, voices: suggestVoices(speakers, tableRead(current).voices, narrator) } }), "casting voices")}>
              Cast everyone
            </button>
          )}
        </header>
        <div className="table-read-voices">
          <VoiceRow name="Narrator" note="and anyone without a voice" value={narrator} onChange={(voice) => voice && setReadingTaste({ voice })} onHear={() => void trySaying("The river kept the cold long after the sun had gone, and nobody on the bank said a word.", narrator, own).catch(() => {})} />
          {speakers.map((speaker) => (
            <VoiceRow
              key={speaker.id}
              name={table.name(speaker.id)}
              note={lines(speaker.count)}
              value={table.voices[speaker.id] ?? ""}
              narrator
              onChange={(voice) => change((current) => setVoice(current, speaker.id, voice || undefined), "a character's voice")}
              onHear={() => void trySaying(speaker.sample.slice(0, 220), table.voices[speaker.id] ?? narrator, own).catch(() => {})}
            />
          ))}
        </div>
        {!speakers.length && <p className="muted small">{table.cast.length ? "No speech found in quotation marks yet." : "Add your characters to the Story Bible first. Their names are how their lines are found."}</p>}
        {silent.length > 0 && speakers.length > 0 && <p className="muted small">No lines found for {silent.slice(0, 8).map((person) => table.name(person.id)).join(", ")}{silent.length > 8 ? ` and ${silent.length - 8} more` : ""}.</p>}
      </section>

      <section>
        <header className="table-read-head">
          <h3>Who says what</h3>
          <select aria-label="Chapter" value={chapterId} onChange={(event) => setChapterId(event.target.value)}>
            {order.map((id) => {
              const guesses = table.speeches(id).filter((speech) => !speech.sure).length;
              return <option key={id} value={id}>{titleOf(id)}{guesses ? ` (${guesses} to check)` : ""}</option>;
            })}
          </select>
          <div className="segmented" role="group" aria-label="Which lines">
            <button type="button" className={unsure ? "on" : ""} aria-pressed={unsure} onClick={() => setUnsure(true)}>To check</button>
            <button type="button" className={unsure ? "" : "on"} aria-pressed={!unsure} onClick={() => setUnsure(false)}>All</button>
          </div>
        </header>
        <p className="muted small">Lines without a “said Mara” are guesses from the lines around them. Change any that are wrong.</p>
        {shown.length === 0 ? (
          <p className="muted">{speeches.length ? "Every line here is tagged or checked." : "Nobody speaks in this chapter."}</p>
        ) : (
          <ul className="table-read-lines">
            {shown.map(({ speech, index }) => (
              <SpeechRow key={`${speech.block} ${speech.from}`} speech={speech} text={blocks[speech.block]} table={table} onPick={(who) => change((current) => fixSpeech(current, chapterId, texts[chapterId] ?? "", speeches, index, who), "who says a line")} />
            ))}
          </ul>
        )}
      </section>
    </Dialog>
  );
}

function VoiceRow({ name, note, value, narrator, onChange, onHear }: { name: string; note: string; value: string; /** Offers the narrator's voice too. */ narrator?: boolean; onChange: (voice: string) => void; onHear: () => void }) {
  return (
    <div className="table-read-voice">
      <span>{name} <span className="muted small">{note}</span></span>
      <select aria-label={`Voice for ${name}`} value={value} onChange={(event) => onChange(event.target.value)}>
        {narrator && <option value="">Narrator</option>}
        {VOICE_GROUPS.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.voices.map((voice) => <option key={voice.id} value={voice.id}>{voice.name} ({voice.about})</option>)}
          </optgroup>
        ))}
      </select>
      <button type="button" className="icon-button" aria-label={`Hear ${name}`} title={voiceReady() ? "Hear it" : "Hear it. The voices download first."} onClick={onHear}><PlayIcon size={14} /></button>
    </div>
  );
}

function SpeechRow({ speech, text, table, onPick }: { speech: Speech; text: string; table: NonNullable<ReturnType<typeof useTableRead>>; onPick: (who: string) => void }) {
  const said = text.slice(speech.from, speech.to);
  const after = text.slice(speech.to, speech.to + 60);
  return (
    <li>
      <select aria-label={`Who says ${said.slice(0, 60)}`} value={speech.who ?? ""} onChange={(event) => onPick(event.target.value)}>
        <option value="">Narrator</option>
        {table.cast.map((person) => <option key={person.id} value={person.id}>{table.name(person.id)}</option>)}
      </select>
      <span>{said.length > 160 ? `${said.slice(0, 160)}…` : said} <span className="muted">{after}{text.length > speech.to + 60 ? "…" : ""}</span></span>
      {!speech.sure && <button type="button" className="ghost small" onClick={() => onPick(speech.who ?? "")}>Right</button>}
    </li>
  );
}
