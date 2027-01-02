import { t, tn, tx } from "../i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDictation } from "../dictation/dictation";
import { allSayings } from "../model/bibleMentions";
import { manuscriptOrder } from "../model/project";
import { pageScroller, pinRange, rangeTop, readingPlace, usePageMoves } from "../state/notePlaces";
import {
  SYSTEM,
  chooseVoices,
  pauseReading,
  readFrom,
  readWaiting,
  resumeReading,
  setReadingSource,
  setReadingTaste,
  stepReading,
  stopReading,
  trySaying,
  useReading,
  useReadingTaste,
  type Reading,
} from "../state/readAloud";
import { useTableRead } from "../state/tableRead";
import { PAD } from "../model/phone";
import { useStudio, useStudioActions, type StudioActions } from "../state/studio";
import { useAudiobook } from "../state/audiobook";
import type { Line } from "../voice/lines";
import { scriptLines } from "../voice/scriptLines";
import type { Respelling } from "../voice/pronounce";
import { unsureWords, useVoice, voiceReady } from "../voice/voice";
import { downloadVoices, useVoiceFiles } from "../voice/voiceDownload";
import { megabytes } from "../voice/voiceFiles";
import { FIRST_VOICE, VOICE_GROUPS, voiceById } from "../voice/voices";
import { CloseIcon, LineBackIcon, LineNextIcon, PauseIcon, PlayIcon, PlusIcon, SpeakerIcon } from "./Icons";
import { useDismiss } from "./useDismiss";

const NONE: Respelling[] = [];
/** How far down the page the line being read is kept. */
const EYE = 0.3;

/** Start reading where the writer is, or pause and carry on. Also what Ctrl+Shift+Space does. */
export function toggleReading(reading: Reading, fallback: string | null): void {
  if (reading.phase === "playing" || reading.phase === "waiting") pauseReading();
  else if (reading.phase === "paused") resumeReading();
  else {
    const spot = readingPlace() ?? (fallback ? { chapterId: fallback, block: -1, at: 0 } : null);
    if (spot) void readFrom(spot);
  }
}

/** Lights a line on the screenplay's page. `follow` goes to it even if the writer has scrolled away. */
export type ShowLine = (line: Line | null, follow?: boolean) => void;

/** The player: a small bar over the page while the book is read aloud. `onLine` is for a screenplay, whose page is its own. */
export function ReadAloud({ onTableRead, onLine }: { onTableRead: () => void; onLine?: ShowLine }) {
  const studio = useStudio();
  const reading = useReading();
  const taste = useReadingTaste();
  const voice = useVoice();
  const dictation = useDictation();
  const { project, texts } = studio;
  const { chapterId, line, phase } = reading;
  const own = project?.sayings ?? NONE;
  // What is read: the Story Bible's sayings for its names, with the writer's own here on top.
  const heard = useMemo(() => allSayings(project) ?? NONE, [project]);
  const [menu, setMenu] = useState(false);
  const dock = useRef<HTMLDivElement>(null);
  useDismiss(menu, () => setMenu(false), dock);

  const titles = useMemo(() => new Map(project?.chapters.map((chapter) => [chapter.id, chapter.title]) ?? []), [project?.chapters]);
  const table = useTableRead(project, texts, false);
  const script = project?.kind === "screenplay" ? project.chapters[0].id : null;
  const cast = table?.on && !taste.voice.startsWith(SYSTEM) ? table : null;
  const cues = useMemo(() => (script ? scriptLines(texts[script] ?? "", cast?.speeches(script), cast?.voices) : null), [script, script && texts[script], cast]);
  useEffect(() => onLine?.(script ? line : null), [script, line]);
  useEffect(() => () => onLine?.(null), []);
  useEffect(() => {
    setReadingSource({ ...(cues ? { lines: () => cues } : {}), order: project ? manuscriptOrder(project) : [], title: (id) => titles.get(id) ?? "", text: (id) => texts[id] ?? "", own: heard, cast: table?.on ? table : undefined });
  }, [project, titles, texts, heard, table, cues]);
  // Closing the book ends it, and the microphone should not hear it.
  useEffect(() => stopReading, []);
  const dictating = dictation.phase !== "idle";
  useEffect(() => {
    if (dictating) pauseReading();
  }, [dictating]);

  const onPage = !script && studio.view === "manuscript" && !studio.bookPage;
  const pin = useMemo(() => (chapterId && line && line.block >= 0 && onPage ? { chapterId, block: line.block, at: line.at, length: line.length, quote: line.text.slice(0, 120) } : null), [chapterId, line, onPage]);
  /** Whether the line being read is on screen. If the writer scrolls away from it, the page is left alone. */
  const seen = useRef(true);

  usePageMoves(() => {
    const range = pin && pinRange(pin);
    lightUp(range);
    const page = pageScroller()?.getBoundingClientRect();
    const spot = range ? rangeTop(range) : chapterId && line?.block === -1 ? document.getElementById(`chapter-${chapterId}`)?.getBoundingClientRect().top : undefined;
    if (line) seen.current = !!page && spot !== undefined && spot > page.top - 80 && spot < page.bottom;
  });
  useEffect(() => () => lightUp(null), []);

  const goTo = () => {
    if (!chapterId || !line) return;
    const move = (tries: number) => {
      const page = pageScroller();
      const box = page?.getBoundingClientRect();
      const section = document.getElementById(`chapter-${chapterId}`);
      if (!page || !box || !section) return;
      const range = pin && pinRange(pin);
      const top = range ? rangeTop(range) : line.block === -1 ? section.getBoundingClientRect().top : null;
      if (top === null) {
        // Far away: chapters there are not laid out yet, so go to the chapter first.
        section.scrollIntoView({ block: "start" });
        if (tries > 0) requestAnimationFrame(() => requestAnimationFrame(() => move(tries - 1)));
        return;
      }
      page.scrollBy({ top: top - box.top - box.height * EYE, behavior: tries === 3 ? "smooth" : "auto" });
    };
    move(3);
    seen.current = true;
  };
  const follow = useRef(goTo);
  follow.current = goTo;
  useEffect(() => {
    if (!line || !onPage || !seen.current) return;
    const page = pageScroller()?.getBoundingClientRect();
    const range = pin && pinRange(pin);
    const top = range ? rangeTop(range) : null;
    if (page && top !== null && top > page.top + 50 && range!.getBoundingClientRect().bottom < page.bottom - 130) return;
    follow.current();
  }, [line, onPage, pin]);

  if (!reading.open) return null;
  const busy = phase === "playing" || phase === "waiting";
  const natural = !taste.voice.startsWith(SYSTEM);
  const name = table?.on && natural ? t("Table read") : taste.voice.startsWith(SYSTEM) ? t("Computer voice") : (voiceById(taste.voice)?.name ?? t("Voice"));

  return (
    <div ref={dock} className="reader" role="region" aria-label={t("Read aloud")}>
      {phase === "choosing" ? (
        <FirstTime />
      ) : phase === "missing" ? (
        <VoicesMissing />
      ) : (
        <>
          <div className="reader-keys">
            <button type="button" className="icon-button" aria-label={t("Back one line")} title={t("Back one line")} disabled={!line} onClick={() => stepReading(-1)}>
              <LineBackIcon size={17} />
            </button>
            <button
              type="button"
              className="reader-play"
              aria-label={busy ? t("Pause") : t("Read aloud")}
              title={t("{x} (Ctrl+Shift+Space)", { x: busy ? t("Pause") : t("Read aloud") })}
              onClick={() => toggleReading(reading, studio.view === "scratchpad" && studio.padPageId !== PAD ? studio.padPageId : studio.activeChapterId)}
            >
              {busy ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
            </button>
            <button type="button" className="icon-button" aria-label={t("Next line")} title={t("Next line")} disabled={!line} onClick={() => stepReading(1)}>
              <LineNextIcon size={17} />
            </button>
          </div>
          <div className="reader-words">
            {reading.error ? (
              <span className="danger-text" role="alert">{reading.error}</span>
            ) : phase === "waiting" && voice.phase === "starting" ? (
              voice.download === null || voice.download >= 1 ? (
                <span className="muted">{voice.download ? t("Setting up the voice…") : t("Warming up the voice…")}</span>
              ) : (
                <>
                  <span className="muted">{tx("Downloading the voices, {floor}%. This happens once.", { floor: Math.floor(voice.download * 100) })}</span>
                  <progress value={voice.download} max={1} aria-label={t("Voice download")} />
                </>
              )
            ) : line && chapterId ? (
              <button
                type="button"
                className="reader-line"
                title={t("Show this line on the page")}
                onClick={() => {
                  if (onLine) return onLine(line, true);
                  studio.openPage(chapterId);
                  requestAnimationFrame(goTo);
                }}
              >
                <span className="muted">{line.who && table ? table.name(line.who) : script ? "" : titles.get(chapterId)}</span>
                <span>{line.text}</span>
              </button>
            ) : (
              <span className="muted">{t("Press play to read from here.")}</span>
            )}
          </div>
          <button type="button" className="ghost reader-voice" aria-expanded={menu} title={t("Voice, speed, and names")} onClick={() => setMenu(!menu)}>
            <SpeakerIcon size={16} /> {name}
          </button>
        </>
      )}
      <button type="button" className="icon-button" aria-label={t("Stop reading")} title={t("Stop reading")} onClick={stopReading}>
        <CloseIcon size={16} />
      </button>
      {menu && phase !== "choosing" && phase !== "missing" && (
        <div className="reader-menu" role="dialog" aria-label={t("Reading settings")}>
          <VoicePicker value={taste.voice} onChange={(next) => setReadingTaste({ voice: next })} own={heard} system />
          <SpeedSlider value={taste.speed} onChange={(speed) => setReadingTaste({ speed })} />
          <Sayings own={own} voice={taste.voice} actions={studio} texts={texts} order={project ? manuscriptOrder(project) : []} />
          <button
            type="button"
            className="ghost"
            onClick={() => {
              setMenu(false);
              onTableRead();
            }}
          >
            {table?.on ? t("Table read: change the voices") : t("Table read: a voice for each character")}
          </button>
          {table?.on && !natural && <p className="muted small">{t("The table read needs a natural voice.")}</p>}
        </div>
      )}
    </div>
  );
}

/** Nothing is downloaded until the writer says so. */
function FirstTime() {
  const system = useSystemVoices();
  return (
    <div className="reader-first">
      <strong>{t("Which voice should read to you?")}</strong>
      <p className="muted small">
        {t("Natural voices need a 340 MB download. The system voice is ready now.")}
      </p>
      <div className="row">
        <button type="button" className="primary" onClick={() => chooseVoices(FIRST_VOICE)}>
          {t("Download the natural voices")}
        </button>
        {system.length > 0 && (
          <button type="button" className="ghost" onClick={() => chooseVoices(SYSTEM + (system.find((voice) => voice.default) ?? system[0]).voiceURI)}>
            {t("Use the computer’s voice")}
          </button>
        )}
      </div>
    </div>
  );
}

/** The voices still to download, with the button that fetches them all. */
export function MissingVoices({ onDone }: { onDone?: () => void }) {
  const { missing, done, error } = useVoiceFiles();
  if (done !== null) {
    return (
      <div className="voices-missing">
        <span className="muted">{tx("Downloading the voices, {floor}%", { floor: Math.floor(done * 100) })}</span>
        <progress value={done} max={1} aria-label={t("Voice download")} />
      </div>
    );
  }
  if (!missing?.length) return null;
  return (
    <div className="voices-missing">
      {error && <span className="danger-text" role="alert">{error}</span>}
      <button type="button" className="primary small" onClick={() => void downloadVoices().then(onDone)}>
        {error ? t("Try again") : tn(missing.length, "Download {missing} voice ({megabytes} MB)", "Download {missing} voices ({megabytes} MB)", { missing: missing.length, megabytes: megabytes(missing.length) })}
      </button>
    </div>
  );
}

function VoicesMissing() {
  return (
    <div className="reader-first">
      <MissingVoices onDone={readWaiting} />
    </div>
  );
}

/** English voices that came with this computer. Ones that send the text to a web service are left out. */
function useSystemVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const look = () => setVoices(speechSynthesis.getVoices().filter((voice) => voice.localService && /^en\b/i.test(voice.lang)));
    look();
    speechSynthesis.addEventListener("voiceschanged", look);
    return () => speechSynthesis.removeEventListener("voiceschanged", look);
  }, []);
  return voices;
}

export function VoicePicker({ value, onChange, own, system = false }: { value: string; onChange: (voice: string) => void; own: Respelling[]; system?: boolean }) {
  const computer = useSystemVoices();
  const hear = () => {
    const name = voiceById(value)?.name;
    void trySaying(`${name ? t("Hello, I’m {name}. ", { name }) : ""}The river kept the cold long after the sun had gone, and nobody on the bank said a word.`, value, own).catch(() => {});
  };
  return (
    <div className="reader-row">
      <label className="field-inline">
        {t("Voice")}
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          {VOICE_GROUPS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.voices.map((voice) => (
                <option key={voice.id} value={voice.id}>
                  {voice.name} ({voice.about})
                </option>
              ))}
            </optgroup>
          ))}
          {system && computer.length > 0 && (
            <optgroup label={t("This computer’s own")}>
              {computer.map((voice) => (
                <option key={voice.voiceURI} value={SYSTEM + voice.voiceURI}>
                  {voice.name.replace(/^Microsoft /, "").replace(/ - English.*$/, "")}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      {(value.startsWith(SYSTEM) || voiceReady()) && (
        <button type="button" className="ghost" onClick={hear}>
          <PlayIcon size={13} />{" "}{t("Hear it")}
        </button>
      )}
    </div>
  );
}

export function SpeedSlider({ value, onChange }: { value: number; onChange: (speed: number) => void }) {
  return (
    <label className="field-inline reader-speed">
      {t("Speed")}
      <input type="range" min={0.7} max={1.5} step={0.05} value={value} onChange={(event) => onChange(Number(event.target.value))} />
      <span>{value.toFixed(2).replace(/0$/, "")}×</span>
    </label>
  );
}

/** How invented names are said. Words the voice would only be guessing at are offered. */
export function Sayings({ own, voice, actions, texts, order }: { own: Respelling[]; voice: string; actions: StudioActions; texts: Record<string, string>; order: string[] }) {
  const natural = !voice.startsWith(SYSTEM);
  const [unsure, setUnsure] = useState<string[]>([]);
  const [draft, setDraft] = useState<Respelling | null>(null);
  useEffect(() => {
    if (!natural) return;
    let live = true;
    void unsureWords(order.map((id) => texts[id] ?? "").join("\n\n"), voice).then((words) => live && setUnsure(words));
    return () => {
      live = false;
    };
    // Looked up once, when this opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [natural]);
  if (!natural) return null;
  const known = new Set(own.map((item) => item.word.toLowerCase()));
  const offers = unsure.filter((word) => !known.has(word.toLowerCase())).slice(0, 12);
  const change = (list: Respelling[], label: string) => actions.changeProject((current) => ({ ...current, sayings: list.length ? list : undefined }), { label });
  const keep = () => {
    const word = draft?.word.trim();
    const as = draft?.as.trim();
    if (word && as) change([...own.filter((item) => item.word.toLowerCase() !== word.toLowerCase()), { word, as }], t("how a name is said"));
    setDraft(null);
  };
  const hear = (item: Respelling) => void trySaying(`${item.word}.`, voice, item.as.trim() ? [item] : []).catch(() => {});
  return (
    <div className="sayings">
      <strong>{t("How names are said")}</strong>
      {own.map((item) => (
        <div key={item.word} className="saying">
          <button type="button" className="icon-button" aria-label={t("Hear {word}", { word: item.word })} title={t("Hear it")} onClick={() => hear(item)}>
            <PlayIcon size={13} />
          </button>
          <button type="button" className="saying-words" title={t("Change it")} onClick={() => setDraft(item)}>
            {item.word} <span className="muted">{tx("as {as}", { as: item.as })}</span>
          </button>
          <button type="button" className="icon-button" aria-label={t("Forget how {word} is said", { word: item.word })} title={t("Forget this")} onClick={() => change(own.filter((other) => other !== item), t("how a name is said"))}>
            <CloseIcon size={13} />
          </button>
        </div>
      ))}
      {draft ? (
        <form
          className="saying-form"
          onSubmit={(event) => {
            event.preventDefault();
            keep();
          }}
        >
          <input aria-label={t("Name")} placeholder={t("Caoimhe")} value={draft.word} autoFocus={!draft.word} onChange={(event) => setDraft({ ...draft, word: event.target.value })} />
          <input aria-label={t("Sounds like")} placeholder={t("KEE-va")} value={draft.as} autoFocus={!!draft.word} onChange={(event) => setDraft({ ...draft, as: event.target.value })} />
          <button type="button" className="icon-button" aria-label={t("Hear it")} title={t("Hear it")} disabled={!draft.word.trim()} onClick={() => hear(draft)}>
            <PlayIcon size={13} />
          </button>
          <button type="submit" className="primary" disabled={!draft.word.trim() || !draft.as.trim()}>
            {t("Keep")}
          </button>
        </form>
      ) : (
        <button type="button" className="ghost saying-add" onClick={() => setDraft({ word: "", as: "" })}>
          <PlusIcon size={14} />{" "}{t("Add a name")}
        </button>
      )}
      {draft ? (
        <p className="muted small">{t("As it sounds, KEE-va, or in IPA, /ˈkiːvə/.")}</p>
      ) : (
        offers.length > 0 && (
          <div className="saying-offers">
            <span className="muted small">{t("Not in the dictionary:")}</span>
            {offers.map((word) => (
              <button
                key={word}
                type="button"
                onClick={() => {
                  setDraft({ word, as: "" });
                  hear({ word, as: "" });
                }}
              >
                {word}
              </button>
            ))}
          </div>
        )
      )}
    </div>
  );
}

/** In the sidebar while an MP3 is being made, so the writer can get back to it. */
export function AudiobookButton({ className, compact = false, onOpen }: { className: string; compact?: boolean; onOpen: () => void }) {
  const job = useAudiobook();
  if (job.phase === "idle") return null;
  const text = job.phase === "working" ? t("Making MP3, {done}%", { done: Math.floor(job.done * 100) }) : job.phase === "done" ? t("MP3 Ready") : t("MP3 Stopped");
  return (
    <button type="button" className={className} title={text} aria-label={text} onClick={onOpen}>
      <SpeakerIcon size={compact ? 18 : 16} />
      {!compact && ` ${text}`}
    </button>
  );
}

/** Marks the line on the page without touching the text itself. */
function lightUp(range: Range | null): void {
  if (typeof Highlight === "undefined" || !CSS.highlights) return;
  if (range && !range.collapsed) CSS.highlights.set("reading", new Highlight(range));
  else CSS.highlights.delete("reading");
}

/** `onPad` is the loose page open on the scratchpad, if that is what is on screen: it is read where it is. */
export function useReadingShortcut(activeChapterId: string | null, onPad: string | null = null): void {
  const reading = useReading();
  const actions = useStudioActions();
  const latest = useRef({ reading, activeChapterId, onPad });
  latest.current = { reading, activeChapterId, onPad };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey || event.code !== "Space") return;
      event.preventDefault();
      if (event.repeat || !document.querySelector(".app")) return;
      const now = latest.current;
      if (now.reading.phase === "idle" && !now.onPad) actions.setView("manuscript");
      toggleReading(now.reading, now.onPad ?? now.activeChapterId);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actions]);
}
