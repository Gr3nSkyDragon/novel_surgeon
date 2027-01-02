import { t } from "../i18n";
import { useMemo, useRef, useState } from "react";
import { hasBookPage } from "../model/backPages";
import { addLanguage, addWord, findWords, languages, lexiconSayings, PARTS_OF_SPEECH, removeLanguage, removeWord, updateLanguage, updateWord, type Language, type LexiconWord } from "../model/lexicon";
import type { Project } from "../model/types";
import { trySaying, useReadingTaste } from "../state/readAloud";
import { useStudio } from "../state/studio";
import { useVoice, voiceReady } from "../voice/voice";
import { focusSoon } from "./focusSoon";
import { IpaKeys } from "./IpaKeys";
import { PlayIcon, PlusIcon, SearchIcon } from "./Icons";

type Change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => void;

/** The Story Bible's Languages tab: a dictionary for each invented language. */
export function Lexicon() {
  const studio = useStudio();
  const [chosen, setChosen] = useState<string | null>(null);
  const project = studio.project;
  if (!project) return null;
  const all = languages(project);
  const language = all.find((item) => item.id === chosen) ?? all[0];
  const change: Change = (recipe, label, coalesce) => studio.changeProject(recipe, { label, coalesce });
  const add = () => {
    let id = "";
    change((draft) => {
      const added = addLanguage(draft);
      id = added.id;
      return added.project;
    }, t("a language"));
    setChosen(id);
    focusSoon(`[data-language="${id}"]`);
  };
  return (
    <div className="bible-column lexicon">
      <div className="entry-type-tabs" role="group" aria-label={t("Languages")}>
        {all.map((item) => (
          <button key={item.id} type="button" className={item === language ? "map-tab on" : "map-tab"} aria-pressed={item === language} onClick={() => setChosen(item.id)}>
            {item.name.trim() || t("Untitled")}
          </button>
        ))}
        <button type="button" className={all.length ? "ghost small" : "primary"} onClick={add}>
          <PlusIcon size={14} />{" "}{t("Add Language")}
        </button>
      </div>
      {language ? <Words key={language.id} project={project} language={language} change={change} /> : <p className="muted bible-hint">{t("For languages you invent. Spelling and Read Aloud learn their words.")}</p>}
    </div>
  );
}

function Words({ project, language, change }: { project: Project; language: Language; change: Change }) {
  const studio = useStudio();
  const script = project.kind === "screenplay";
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const shown = useMemo(() => findWords(language, query), [language, query]);
  // The open word stays where it is while it is being spelled, and shows even if the search no longer fits it.
  const order = useRef<string[]>([]);
  const held = open && order.current.includes(open) && language.words.some((word) => word.id === open);
  const ids = held ? [...order.current.filter((id) => language.words.some((word) => word.id === id)), ...shown.map((word) => word.id).filter((id) => !order.current.includes(id))] : shown.map((word) => word.id);
  order.current = ids;
  const byId = new Map(language.words.map((word) => [word.id, word]));
  const show = (id: string | null) => {
    order.current = [];
    setOpen(id);
  };
  const add = () => {
    let id = "";
    change((draft) => {
      const added = addWord(draft, language.id, query.trim() && !shown.length ? query.trim() : "");
      id = added.id;
      return added.project;
    }, t("a word"));
    setQuery("");
    show(id);
    focusSoon(`[data-word="${id}"]`);
  };
  const set = (patch: Parameters<typeof updateLanguage>[2], key: string) => change((draft) => updateLanguage(draft, language.id, patch), t("a language"), `language:${language.id}:${key}`);
  return (
    <>
      <div className="lexicon-head">
        <input className="bible-card-title" data-language={language.id} value={language.name} placeholder={t("Name of the Language")} aria-label={t("Name of the Language")} onChange={(event) => set({ name: event.target.value }, "name")} />
        {!script && <label className="bible-gloss-print" title={t("Goes on the dictionary page")}>
          <input type="checkbox" checked={!language.unprinted} onChange={(event) => set({ unprinted: event.target.checked ? undefined : true }, "print")} />
          {t("Print")}
        </label>}
        <button
          type="button"
          className="ghost small danger-text"
          onClick={() => {
            change((draft) => removeLanguage(draft, language.id), t("a language"));
            studio.notify(t("Removed “{name}”", { name: language.name.trim() || t("Untitled") }), { action: { label: t("Undo"), run: studio.undo } });
          }}
        >
          {t("Remove")}
        </button>
      </div>
      <label className="bible-field">
        <span>{t("Notes")}</span>
        <textarea rows={2} value={language.notes ?? ""} placeholder={t("Its sounds, its word order, who speaks it.")} onChange={(event) => set({ notes: event.target.value || undefined }, "notes")} />
      </label>
      <div className="bible-glossary-tools lexicon-tools">
        <label className="bible-search">
          <SearchIcon size={15} />
          <input value={query} placeholder={t("Find a Word or a Meaning")} aria-label={t("Find a Word or a Meaning")} onChange={(event) => { show(null); setQuery(event.target.value); }} />
        </label>
        <button type="button" className="primary" onClick={add}>
          <PlusIcon size={14} />{" "}{t("Add Word")}
        </button>
        <span className="spacer" />
        {!script && <button type="button" className="ghost small" onClick={() => studio.openBookPage("lexicon")}>
          {hasBookPage(project, "lexicon") ? t("Open the Dictionary Page") : t("Add a Dictionary Page to the Book")}
        </button>}
      </div>
      {query.trim() && !ids.length && <p className="muted bible-hint">{t("Nothing matches.")}</p>}
      <div className="lexicon-words">
        {ids.map((id) => {
          const word = byId.get(id)!;
          const isOpen = id === open;
          return (
            <div key={id} className={isOpen ? "lexicon-word open" : "lexicon-word"}>
              <button type="button" className="lexicon-row" aria-expanded={isOpen} onClick={() => show(isOpen ? null : id)}>
                <b>{word.word.trim() || t("New Word")}</b>
                {word.say?.trim() && <span className="muted">{word.say}</span>}
                {word.part?.trim() && <i className="muted">{word.part}</i>}
                <span>{word.meaning}</span>
              </button>
              {isOpen && <WordFields language={language} word={word} change={change} onRemoved={() => show(null)} />}
            </div>
          );
        })}
      </div>
    </>
  );
}

function WordFields({ language, word, change, onRemoved }: { language: Language; word: LexiconWord; change: Change; onRemoved: () => void }) {
  const studio = useStudio();
  const sayField = useRef<HTMLInputElement>(null);
  const { voice } = useReadingTaste();
  // Once the voices are on this computer, a saying can be heard without starting a big download.
  useVoice();
  const set = (patch: Partial<Omit<LexiconWord, "id">>, key: string) => change((draft) => updateWord(draft, language.id, word.id, patch), t("a word"), `word:${word.id}:${key}`);
  const said = lexiconSayings({ ...studio.project!, bible: { overview: {}, themes: [], entries: [], languages: [{ ...language, words: [word] }] } });
  const misfit = !!word.word.trim() && !!word.say?.trim() && !said.length;
  const line = (key: "etymology" | "morphology", label: string, placeholder: string) => (
    <label className="bible-field">
      <span>{label}</span>
      <textarea rows={1} value={word[key] ?? ""} placeholder={placeholder} onChange={(event) => set({ [key]: event.target.value || undefined }, key)} />
    </label>
  );
  return (
    <div className="lexicon-fields">
      <div className="bible-entry-row">
        <label className="bible-field">
          <span>{t("Word")}</span>
          <input data-word={word.id} value={word.word} spellCheck={false} onChange={(event) => set({ word: event.target.value }, "word")} />
        </label>
        <label className="bible-field">
          <span>{t("Part of Speech")}</span>
          <input list="parts-of-speech" value={word.part ?? ""} placeholder={t("noun")} onChange={(event) => set({ part: event.target.value || undefined }, "part")} />
          <datalist id="parts-of-speech">
            {PARTS_OF_SPEECH.map((part) => (
              <option key={part} value={part} />
            ))}
          </datalist>
        </label>
      </div>
      <div className="bible-entry-row bible-finding">
        <label className="bible-inline grow" title={t("As it sounds, “KEER-an”, or in IPA, “/ˈkɪərən/”. One part for each word.")}>
          <span>{t("How It’s Said")}</span>
          <input ref={sayField} spellCheck={false} value={word.say ?? ""} placeholder={t("KEER-an or /ˈkɪərən/")} onChange={(event) => set({ say: event.target.value || undefined }, "say")} />
        </label>
        {voiceReady() && said.length > 0 && (
          <button type="button" className="icon-button" aria-label={t("Hear {word}", { word: word.word })} title={t("Hear It")} onClick={() => void trySaying(`${word.word.trim()}.`, voice, said).catch(() => {})}>
            <PlayIcon size={13} />
          </button>
        )}
        <IpaKeys field={sayField} onChange={(value) => set({ say: value || undefined }, "say")} />
      </div>
      {misfit && <p className="danger-text small">{t("Give one part for each word, separated by spaces.")}</p>}
      <label className="bible-field">
        <span>{t("Meaning")}</span>
        <textarea rows={1} value={word.meaning} onChange={(event) => set({ meaning: event.target.value }, "meaning")} />
      </label>
      {line("etymology", "Etymology", t("The older word or the roots it comes from."))}
      <label className="bible-field" title={t("Spelling takes these as right too")}>
        <span>{t("Other Forms")}</span>
        <FormsInput word={word} onChange={(forms) => set({ forms: forms.length ? forms : undefined }, "forms")} />
      </label>
      {line("morphology", "Morphology", t("How it changes: plurals, tenses, cases."))}
      <div className="row">
        {studio.project!.kind !== "screenplay" && <label className="bible-gloss-print" title={t("Goes on the dictionary page")}>
          <input type="checkbox" checked={!word.unprinted} onChange={(event) => set({ unprinted: event.target.checked ? undefined : true }, "print")} />
          {t("Print")}
        </label>}
        <button
          type="button"
          className="ghost small danger-text"
          onClick={() => {
            change((draft) => removeWord(draft, language.id, word.id), t("a word"));
            studio.notify(t("Removed “{word}”", { word: word.word.trim() || t("New Word") }), { action: { label: t("Undo"), run: studio.undo } });
            onRemoved();
          }}
        >
          {t("Remove")}
        </button>
      </div>
    </div>
  );
}

/** Forms as typed, commas and all, so that a comma at the end isn't eaten while typing. */
function FormsInput({ word, onChange }: { word: LexiconWord; onChange: (forms: string[]) => void }) {
  const split = (text: string) => text.split(",").map((form) => form.trim()).filter(Boolean);
  const [typed, setTyped] = useState((word.forms ?? []).join(", "));
  const value = split(typed).join() === (word.forms ?? []).join() ? typed : (word.forms ?? []).join(", ");
  return (
    <input
      value={value}
      spellCheck={false}
      placeholder={t("Separated by commas")}
      onChange={(event) => {
        setTyped(event.target.value);
        onChange(split(event.target.value));
      }}
    />
  );
}
