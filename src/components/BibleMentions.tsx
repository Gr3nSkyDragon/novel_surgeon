import { t, tn, tx } from "../i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { analyzeStats } from "../analysis/statsClient";
import { ignoreName, updateEntry, type Entry } from "../model/bible";
import { bibleSayings, bookText, entryMentions, entryNames, mentionContext, namesWithoutEntry, sayingFits, type BookText } from "../model/bibleMentions";
import { manuscriptOrder } from "../model/project";
import { parseFountain } from "../model/screenplay";
import { entryScenes, unlistedSpeakers } from "../model/scriptBible";
import type { Project } from "../model/types";
import { requestCaret } from "../state/caret";
import { useStudio } from "../state/studio";
import { CloseIcon, PlayIcon, PlusIcon } from "./Icons";
import { IpaKeys } from "./IpaKeys";
import { trySaying, useReadingTaste } from "../state/readAloud";
import { useVoice, voiceReady } from "../voice/voice";

type Change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => void;

/** The manuscript's words, read once per edit to the prose rather than on every change to the Story Bible. */
export function useBookText(): BookText {
  const studio = useStudio();
  const project = studio.project;
  const order = project ? manuscriptOrder(project).join("|") : "";
  return useMemo(
    () => (project ? bookText(project, studio.texts) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [order, studio.texts],
  );
}

/** An entry's place in the manuscript: how often and where it is named, its first appearance, and how it is found and said. */
export function EntryMentions({ entry, project, book, change }: { entry: Entry; project: Project; book: BookText; change: Change }) {
  const studio = useStudio();
  const mentions = useMemo(() => entryMentions(book, entry), [book, entry]);
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title]));
  const set = (patch: Parameters<typeof updateEntry>[2], label: string, coalesce?: string) => change((draft) => updateEntry(draft, entry.id, patch), label, coalesce && `${coalesce}:${entry.id}`);
  const sayField = useRef<HTMLInputElement>(null);
  const say = (value: string) => set({ say: value || undefined }, t("how it's said"), "say");
  const { voice } = useReadingTaste();
  // Once the voices are on this computer, a saying can be heard without starting a big download.
  useVoice();
  const canHear = voiceReady() && !!entry.say?.trim() && !!entry.name.trim() && sayingFits(entry);
  const script = project.kind === "screenplay" ? project.chapters[0].id : null;
  const names = entryNames(entry);
  const first = mentions.first ? mentionContext(mentions.first) : null;
  const longName = entry.name.trim().split(/\s+/).length > 1;
  /** Lights the names up in the manuscript, from a chapter if given, with a way back to this page. */
  const light = (chapterId?: string) => studio.setSpotlight({ label: entry.name.trim(), terms: names }, { chapterId, returnTo: { view: "bible", label: t("the Story Bible"), entryId: entry.id } });

  return (
    <section className="bible-entry-section bible-mentions">
      <h3>{script ? t("In the script") : t("In the manuscript")}</h3>
      {script ? <ScriptMentions entry={entry} chapterId={script} /> : !names.length ? (
        <p className="muted small">{t("Give it a name to find it in the manuscript.")}</p>
      ) : mentions.count === 0 ? (
        <p className="muted small">
          {tx("Not named in the manuscript yet.{longName}", { longName: longName && !entry.aliases.length && t(" Only the whole name is searched. Add short forms under Other names.") })}
        </p>
      ) : (
        <>
          <p className="bible-mentions-sum">
            {tx("Named {x} in {x2}.", { x: mentions.count === 1 ? t("once") : mentions.count === 2 ? t("twice") : t("{count} times", { count: mentions.count.toLocaleString() }), x2: tn(mentions.chapters.length, "one chapter", "{chapters} chapters", { chapters: mentions.chapters.length }) })}
            <button type="button" className="link-button" onClick={() => light()}>
              {t("Light them up in the manuscript")}
            </button>
          </p>
          {first && mentions.first && (
            <p className="bible-first">
              <span className="muted small">{t("First, in")}</span>
              <button type="button" className="link-button" onClick={() => light(mentions.first!.chapterId)}>
                {titles.get(mentions.first.chapterId) ?? t("a chapter")}
              </button>
              <span className="bible-first-text">
                {first.before}
                <mark>{first.name}</mark>
                {first.after}
              </span>
            </p>
          )}
          <div className="bible-chips">
            {mentions.chapters.map(({ id, count }) => (
              <button key={id} type="button" className="bible-chip" title={t("Open the chapter at this name")} onClick={() => light(id)}>
                {titles.get(id) ?? t("Chapter")} <span className="muted">{count}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="bible-entry-row bible-finding">
        <label className="bible-inline grow" title={t("For Read Aloud and audiobooks. As it sounds, “KEER-an”, or in IPA, “/ˈkɪərən/”. One part for each word.")}>
          <span>{t("How it’s said")}</span>
          <input ref={sayField} value={entry.say ?? ""} placeholder={longName ? t("KEER-an HOLT or /ˈkɪərən hoʊlt/") : t("KEER-an or /ˈkɪərən/")} onChange={(event) => say(event.target.value)} />
        </label>
        {canHear && (
          <button type="button" className="icon-button" aria-label={t("Hear {name}", { name: entry.name })} title={t("Hear it")} onClick={() => void trySaying(`${entry.name.trim()}.`, voice, bibleSayings({ ...project, bible: { ...project.bible!, entries: [entry] } })).catch(() => {})}>
            <PlayIcon size={13} />
          </button>
        )}
        <IpaKeys field={sayField} onChange={say} />
        <label className="toggle-line small-toggle" title={t("Only a capitalized word is the name: “Rose”, not “rose”")}>
          <input type="checkbox" checked={!!entry.matchCase} onChange={(event) => set({ matchCase: event.target.checked || undefined }, t("matching capitals"))} />
          <span className="switch" aria-hidden="true" />
          <span>{t("Only with a capital")}</span>
        </label>
      </div>
      {!sayingFits(entry) && <p className="danger-text small">{t("Give one part for each word, separated by spaces.")}</p>}
      <label className="bible-inline">
        <span>{t("Not in")}</span>
        <input
          key={(entry.exclude ?? []).join("|")}
          defaultValue={(entry.exclude ?? []).join(", ")}
          placeholder={t("Phrases to skip, separated by commas: Saint Street, the Saint’s Day")}
          onBlur={(event) => {
            const exclude = event.target.value
              .split(",")
              .map((phrase) => phrase.trim())
              .filter(Boolean);
            set({ exclude: exclude.length ? exclude : undefined }, t("phrases that aren't it"));
          }}
        />
      </label>
    </section>
  );
}

/** The scenes of a screenplay that name an entry. Each opens the script there. */
function ScriptMentions({ entry, chapterId }: { entry: Entry; chapterId: string }) {
  const { texts } = useStudio();
  const scenes = useMemo(() => entryScenes(entry, parseFountain(texts[chapterId] ?? "").lines), [entry, texts, chapterId]);
  if (!scenes.length) return <p className="muted small">{t("Not named in the script yet.")}</p>;
  return (
    <div className="bible-chips">
      {scenes.map(({ heading, count, ...match }) => (
        <button key={match.block} type="button" className="bible-chip" title={t("Go to this scene")} onClick={() => requestCaret(chapterId, { kind: "match", ...match })}>
          {heading} <span className="muted">{count}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Names the book uses (found the way Insights finds them) that have no entry:
 * each one can be added in a click, or set aside for good.
 */
export function UnlistedNames({ project, adds, onAdd }: { project: Project; adds: string; onAdd: (name: string) => void }) {
  const studio = useStudio();
  const [found, setFound] = useState<string[]>([]);
  const order = manuscriptOrder(project).join("|");
  useEffect(() => {
    if (project.kind === "screenplay") return setFound(adds === "a character" ? unlistedSpeakers(project, parseFountain(studio.texts[project.chapters[0].id] ?? "").lines) : []);
    let canceled = false;
    const timer = window.setTimeout(() => {
      const chapters = manuscriptOrder(project).map((id) => {
        const chapter = project.chapters.find((item) => item.id === id);
        return { id, title: chapter?.title ?? t("Chapter"), prose: studio.texts[id] ?? "", tagId: chapter?.colorTagId ?? null };
      });
      analyzeStats(chapters, "bible")
        .then((stats) => {
          if (!canceled) setFound(stats.names.map((row) => row.word));
        })
        .catch(() => undefined);
    }, 600);
    return () => {
      canceled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order, studio.texts]);

  const names = namesWithoutEntry(project, found);
  if (!names.length) return null;
  return (
    <div className="bible-unlisted">
      <h3>{project.kind === "screenplay" ? t("Speaks in the script, no entry yet") : t("Named in the book, no entry yet")}</h3>
      <div className="bible-chips">
        {names.map((name) => (
          <span key={name} className="bible-chip bible-unlisted-chip">
            <button type="button" title={t("Add {name} as {adds}", { name, adds })} onClick={() => onAdd(name)}>
              <PlusIcon size={12} /> {name}
            </button>
            <button
              type="button"
              className="bible-unlisted-skip"
              aria-label={t("Not needed: {name}", { name })}
              title={t("Not needed; stop offering it")}
              onClick={() => studio.changeProject((draft) => ignoreName(draft, name), { label: t("setting aside “{name}”", { name }) })}
            >
              <CloseIcon size={11} />
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
