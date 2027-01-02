import { t, tn, tx } from "../i18n";
import { useEffect, useMemo, useState } from "react";
import { proposeNames, type NamePick } from "../model/autofill";
import { allSayings, bookText } from "../model/bibleMentions";
import { createId } from "../model/ids";
import { paperTexts } from "../model/paper";
import { unlistedSpeakers } from "../model/scriptBible";
import { parseFountain } from "../model/screenplay";
import { manuscriptOrder } from "../model/project";
import { fixSpeech, setVoice, tableRead, type Speech } from "../model/speakers";
import type { Project } from "../model/types";
import { SYSTEM, setReadingTaste, trySaying, useReadingTaste } from "../state/readAloud";
import { useStudio } from "../state/studio";
import { castNames, castNew, suggestVoices, useTableRead } from "../state/tableRead";
import { voiceReady } from "../voice/voice";
import { missingVoices } from "../voice/voiceDownload";
import { FIRST_VOICE, VOICE_GROUPS } from "../voice/voices";
import { Dialog } from "./Dialog";
import { PlayIcon, PlusIcon } from "./Icons";
import { MissingVoices } from "./ReadAloud";

const lines = (count: number) => tn(count, "{count} line", "{count} lines", { count: count.toLocaleString() });

/** A voice for the narrator and each character, and a look at who says what before it is read. */
export function TableReadDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const { project, texts } = studio;
  const taste = useReadingTaste();
  const table = useTableRead(project, texts, true)!;
  const order = useMemo(() => (project ? manuscriptOrder(project) : []), [project]);
  const [chapterId, setChapterId] = useState(() => (studio.activeChapterId && order.includes(studio.activeChapterId) ? studio.activeChapterId : (order[0] ?? "")));
  const script = project?.kind === "screenplay";
  const [unsure, setUnsure] = useState(true);
  const narrator = taste.voice.startsWith(SYSTEM) ? FIRST_VOICE : taste.voice;
  const speakers = useMemo(() => {
    const found = new Map<string, { count: number; sample: string }>();
    for (const id of order) {
      const blocks = paperTexts(project!, texts[id] ?? "");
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
  // People the book names who have no Story Bible entry. Looked for once the window shows, since a long book takes a moment.
  const entries = project?.bible?.entries;
  const [unlisted, setUnlisted] = useState<NamePick[] | null>(null);
  useEffect(() => {
    if (!project) return;
    const timer = window.setTimeout(() => setUnlisted(script ? scriptPicks(project, texts[order[0]] ?? "") : proposeNames(project, bookText(project, texts)).filter((pick) => !pick.entry && (pick.found.kind === "character" || !pick.found.sure)).slice(0, 24)), 30);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, texts]);
  const [newName, setNewName] = useState("");
  useEffect(() => {
    if (voiceReady()) void missingVoices();
  }, []);
  if (!project) return null;

  const change = (recipe: (current: Project) => Project, label: string) => studio.changeProject(recipe, { label });
  const addPeople = (picks: NamePick[]) => change((current) => castNames(current, texts, picks, narrator), tn(picks.length, "adding {name}", "adding characters", { name: picks[0].found.name }));
  const sure = (unlisted ?? []).filter((pick) => pick.found.sure);
  const own = allSayings(project) ?? [];
  const silent = table.cast.filter((person) => !speakers.some((speaker) => speaker.id === person.id));
  const speeches = chapterId ? table.speeches(chapterId) : [];
  const blocks = paperTexts(project, texts[chapterId] ?? "");
  const shown = speeches.map((speech, index) => ({ speech, index })).filter(({ speech }) => !unsure || !speech.sure);
  const titleOf = (id: string) => project.chapters.find((chapter) => chapter.id === id)?.title.trim() || t("Untitled Chapter");

  return (
    <Dialog title={t("Table Read")} className="table-read" onClose={onClose}>
      <label className="toggle-line small-toggle">
        <input type="checkbox" checked={table.on} onChange={(event) => { const on = event.target.checked; change((current) => ({ ...current, tableRead: { ...tableRead(current), on } }), t("the table read")); }} />
        <span className="switch" aria-hidden="true" />
        {t("Read with a Voice for Each Character")}
      </label>
      {!voiceReady() && <p className="muted small">{t("Needs a 340 MB download.")}</p>}
      {voiceReady() && <MissingVoices />}

      <section>
        <header className="table-read-head">
          <h3>{t("Voices")}</h3>
          {speakers.some((speaker) => !table.voices[speaker.id]) && (
            <button type="button" className="ghost small" title={t("For Everyone Without One")} onClick={() => change((current) => ({ ...current, tableRead: { ...tableRead(current), on: true, voices: suggestVoices(speakers, tableRead(current).voices, narrator) } }), t("casting voices"))}>
              {t("Cast Everyone")}
            </button>
          )}
        </header>
        <div className="table-read-voices">
          <VoiceRow name="Narrator" note={t("and anyone without a voice")} value={narrator} onChange={(voice) => voice && setReadingTaste({ voice })} onHear={() => void trySaying("The river kept the cold long after the sun had gone, and nobody on the bank said a word.", narrator, own).catch(() => {})} />
          {speakers.map((speaker) => (
            <VoiceRow
              key={speaker.id}
              name={table.name(speaker.id)}
              note={lines(speaker.count)}
              value={table.voices[speaker.id] ?? ""}
              narrator
              onChange={(voice) => change((current) => setVoice(current, speaker.id, voice || undefined), t("a character's voice"))}
              onHear={() => void trySaying(speaker.sample.slice(0, 220), table.voices[speaker.id] ?? narrator, own).catch(() => {})}
            />
          ))}
        </div>
        {!speakers.length && table.cast.length > 0 && <p className="muted small">{script ? t("Nobody speaks yet.") : t("No speech found in quotation marks.")}</p>}
        {!!unlisted?.length && (
          <div className="table-read-found">
            <div className="table-read-head">
              <span>{script ? t("Not in the Story Bible") : t("Found in Your Book")}</span>
              {sure.length > 1 && (
                <button type="button" className={speakers.length ? "ghost small" : "primary small"} onClick={() => addPeople(sure)}>
                  {tx("Add {x}", { x: sure.length === unlisted.length ? t("everyone") : t("the {sure} likeliest", { sure: sure.length }) })}
                </button>
              )}
            </div>
            <div className="bible-chips">
              {unlisted.map((pick) => (
                <button key={pick.id} type="button" className="bible-chip" onClick={() => addPeople([pick])}>
                  <PlusIcon size={12} /> {pick.found.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <form
          className="table-read-add"
          onSubmit={(event) => {
            event.preventDefault();
            const name = newName.trim();
            if (name) change((current) => castNew(current, texts, name, narrator), t("adding {name}", { name }));
            setNewName("");
          }}
        >
          <input aria-label={t("Character's Name")} placeholder={t("Add a Character")} value={newName} onChange={(event) => setNewName(event.target.value)} />
          <button type="submit" className="ghost small" disabled={!newName.trim()}>{t("Add")}</button>
        </form>
        {silent.length > 0 && speakers.length > 0 && <p className="muted small">{tx("No lines found for {map}{x}.", { map: silent.slice(0, 8).map((person) => table.name(person.id)).join(", "), x: silent.length > 8 ? t(" and {silent} more", { silent: silent.length - 8 }) : "" })}</p>}
      </section>

      {!script && <section>
        <header className="table-read-head">
          <h3>{t("Who Says What")}</h3>
          <select aria-label={t("Chapter")} value={chapterId} onChange={(event) => setChapterId(event.target.value)}>
            {order.map((id) => {
              const guesses = table.speeches(id).filter((speech) => !speech.sure).length;
              return <option key={id} value={id}>{titleOf(id)}{guesses ? t(" ({guesses} to check)", { guesses }) : ""}</option>;
            })}
          </select>
          <div className="segmented" role="group" aria-label={t("Which Lines")}>
            <button type="button" className={unsure ? "on" : ""} aria-pressed={unsure} onClick={() => setUnsure(true)}>{t("To Check")}</button>
            <button type="button" className={unsure ? "" : "on"} aria-pressed={!unsure} onClick={() => setUnsure(false)}>{t("All")}</button>
          </div>
        </header>
        {shown.length === 0 ? (
          <p className="muted">{speeches.length ? t("Every line here is tagged or checked.") : t("Nobody speaks in this chapter.")}</p>
        ) : (
          <ul className="table-read-lines">
            {shown.map(({ speech, index }) => (
              <SpeechRow key={`${speech.block} ${speech.from}`} speech={speech} text={blocks[speech.block]} table={table} onPick={(who) => change((current) => fixSpeech(current, chapterId, texts[chapterId] ?? "", speeches, index, who), t("who says a line"))} />
            ))}
          </ul>
        )}
      </section>}
    </Dialog>
  );
}

/** A screenplay's speakers with no Story Bible entry, as names to add. */
const scriptPicks = (project: Project, script: string): NamePick[] => {
  const { lines } = parseFountain(script);
  return unlistedSpeakers(project, lines).map((name, index) => ({ id: createId("entry"), newAliases: [], found: { name, aliases: [], kind: "character", count: lines.length - index, chapters: 1, sure: true, matchCase: false, first: { chapterId: "", text: "", at: 0, length: 0 } } }));
};

function VoiceRow({ name, note, value, narrator, onChange, onHear }: { name: string; note: string; value: string; /** Offers the narrator's voice too. */ narrator?: boolean; onChange: (voice: string) => void; onHear: () => void }) {
  return (
    <div className="table-read-voice">
      <span>{name} <span className="muted small">{note}</span></span>
      <select aria-label={t("Voice for {name}", { name })} value={value} onChange={(event) => onChange(event.target.value)}>
        {narrator && <option value="">{t("Narrator")}</option>}
        {VOICE_GROUPS.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.voices.map((voice) => <option key={voice.id} value={voice.id}>{voice.name} ({voice.about})</option>)}
          </optgroup>
        ))}
      </select>
      <button type="button" className="icon-button" aria-label={t("Hear {name}", { name })} title={voiceReady() ? t("Hear It") : t("Hear it. The voices download first.")} onClick={onHear}><PlayIcon size={14} /></button>
    </div>
  );
}

function SpeechRow({ speech, text, table, onPick }: { speech: Speech; text: string; table: NonNullable<ReturnType<typeof useTableRead>>; onPick: (who: string) => void }) {
  const said = text.slice(speech.from, speech.to);
  const after = text.slice(speech.to, speech.to + 60);
  return (
    <li>
      <select aria-label={t("Who says {said}", { said: said.slice(0, 60) })} value={speech.who ?? ""} onChange={(event) => onPick(event.target.value)}>
        <option value="">{t("Narrator")}</option>
        {table.cast.map((person) => <option key={person.id} value={person.id}>{table.name(person.id)}</option>)}
      </select>
      <span>{said.length > 160 ? `${said.slice(0, 160)}…` : said} <span className="muted">{after}{text.length > speech.to + 60 ? "…" : ""}</span></span>
      {!speech.sure && <button type="button" className="ghost small" onClick={() => onPick(speech.who ?? "")}>{t("Right")}</button>}
    </li>
  );
}
