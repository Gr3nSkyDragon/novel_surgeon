import { t, tx } from "../i18n";
import { useEffect, useMemo, useState } from "react";
import { allSayings } from "../model/bibleMentions";
import { COVER_FILE, coverInExports } from "../model/cover";
import { bookAuthor } from "../model/frontPages";
import { manuscriptOrder } from "../model/project";
import { LETTERS_PER_SECOND, closeAudiobook, keptChapters, makeAudiobook, stopAudiobook, useAudiobook, type AudioOrder } from "../state/audiobook";
import { SYSTEM, setReadingTaste, stopReading, useReadingTaste } from "../state/readAloud";
import { useHasCover } from "../state/coverPicture";
import { tableRead } from "../model/speakers";
import { useTableRead } from "../state/tableRead";
import { saveBlob, useStudio } from "../state/studio";
import type { Respelling } from "../voice/pronounce";
import { useVoice, voiceReady } from "../voice/voice";
import { missingVoices } from "../voice/voiceDownload";
import { FIRST_VOICE } from "../voice/voices";
import { CloseIcon } from "./Icons";
import { MissingVoices, Sayings, SpeedSlider, VoicePicker } from "./ReadAloud";

const NONE: Respelling[] = [];

/** The manuscript as MP3s: pick chapters and a voice, then carry on writing while it is made. */
export function AudiobookDialog({ onClose, onTableRead }: { onClose: () => void; onTableRead: () => void }) {
  const studio = useStudio();
  const { project, texts, store, notify } = studio;
  const job = useAudiobook();
  const hasCover = useHasCover(store);
  const voice = useVoice();
  const taste = useReadingTaste();
  const own = project?.sayings ?? NONE;
  // What is read: the Story Bible's sayings for its names, with the writer's own on top.
  const heard = useMemo(() => allSayings(project) ?? NONE, [project]);
  const order = useMemo(() => (project ? manuscriptOrder(project).filter((id) => /[\p{L}\p{N}]/u.test(texts[id] ?? "")) : []), [project, texts]);
  const titles = useMemo(() => new Map(project?.chapters.map((chapter) => [chapter.id, chapter.title]) ?? []), [project?.chapters]);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(order));
  const [split, setSplit] = useState<AudioOrder["split"]>("chapters");
  const [announce, setAnnounce] = useState(true);
  const [author, setAuthor] = useState(() => (project ? bookAuthor(project) : ""));
  const [kept, setKept] = useState<Set<string>>(new Set());
  const reader = taste.voice.startsWith(SYSTEM) ? FIRST_VOICE : taste.voice;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const table = useTableRead(project, texts, false);
  const ids = order.filter((id) => chosen.has(id));
  const audio: AudioOrder | null = project && {
    bookKey: String(project.createdAt ?? project.title),
    title: project.title,
    author: author.trim(),
    cover: null,
    chapters: ids.map((id) => ({ id, title: titles.get(id) || t("Untitled chapter"), prose: texts[id] ?? "" })),
    voice: reader,
    speed: taste.speed,
    own: heard,
    ...(table?.on ? { cast: { voices: table.voices, speeches: Object.fromEntries(ids.map((id) => [id, table.speeches(id)])) } } : {}),
    split,
    whole: ids.length === order.length,
    announce: announce && ids[0] === order[0],
  };
  const same = audio && JSON.stringify([ids, reader, taste.speed, heard, audio.cast, audio.announce, audio.author]);
  useEffect(() => {
    if (!audio || job.phase === "working") return;
    let live = true;
    const timer = window.setTimeout(() => {
      void keptChapters(audio).then((list) => live && setKept(new Set(audio.chapters.filter((_, at) => list[at]).map((chapter) => chapter.id))));
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [same, job.phase]);

  useEffect(() => {
    if (voiceReady()) void missingVoices();
  }, []);

  if (!project || !audio) return null;
  const letters = ids.reduce((sum, id) => sum + (texts[id]?.length ?? 0), 0);
  const seconds = letters / LETTERS_PER_SECOND / taste.speed;
  const already = ids.filter((id) => kept.has(id)).length;

  const start = async () => {
    // Both would want the voice at once.
    stopReading();
    const cover = coverInExports(project) ? await store?.readBytes(COVER_FILE).catch(() => null) : null;
    const file = await makeAudiobook({ ...audio, cover: cover ? { bytes: cover, mime: "image/jpeg" } : null });
    if (file) {
      saveBlob(file.name, file.blob);
      notify(t("Your MP3 of {title} is ready", { title: project.title }));
    }
  };

  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="audio-title" onClick={onClose}>
      <div className="modal audio-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2 id="audio-title">{job.phase === "working" ? t("Making your MP3") : job.phase === "done" ? t("Your MP3 is ready") : t("MP3 audiobook")}</h2>
          <button type="button" className="icon-button" aria-label={t("Close")} onClick={onClose}>
            <CloseIcon />
          </button>
        </div>

        {job.phase === "working" ? (
          <>
            <progress value={job.done} max={1} aria-label={t("How much is done")} />
            <p role="status" aria-live="off">
              {voice.phase === "starting" && voice.download !== null && voice.download < 1
                ? t("Downloading the voices, {download}%. This happens once.", { download: Math.floor(voice.download * 100) })
                : voice.phase === "starting"
                  ? t("Setting up the voice…")
                  : `${Math.floor(job.done * 100)}% · ${job.chapter}${job.left === null ? "" : ` · about ${duration(job.left)} to go`}`}
            </p>
            <p className="muted small">
              {t("Keep writing, but leave the app open. Finished chapters are kept.")}
            </p>
            <div className="row">
              <button type="button" className="ghost" onClick={stopAudiobook}>
                {t("Stop")}
              </button>
              <button type="button" className="primary" onClick={onClose}>
                {t("Keep writing")}
              </button>
            </div>
          </>
        ) : job.phase === "done" && job.file ? (
          <>
            <p>
              {tx("{name}, {duration} long ({max} MB).", { name: job.file.name, duration: duration(job.file.seconds), max: Math.max(1, Math.round(job.file.blob.size / 1e6)).toLocaleString() })}
            </p>
            <div className="row">
              <button type="button" className="ghost" onClick={closeAudiobook}>
                {t("Make another")}
              </button>
              <button type="button" className="primary" onClick={() => job.file && saveBlob(job.file.name, job.file.blob)}>
                {t("Save it again")}
              </button>
            </div>
          </>
        ) : (
          <>
            {job.phase === "failed" && (
              <p className="danger-text" role="alert">
                {tx("{error} Finished chapters were kept.", { error: job.error })}
              </p>
            )}
            <fieldset className="audio-chapters">
              <legend>
                {t("Chapters")}
                <button type="button" className="ghost" onClick={() => setChosen(new Set(ids.length === order.length ? [] : order))}>
                  {ids.length === order.length ? t("None") : t("All")}
                </button>
                {studio.activeChapterId && order.includes(studio.activeChapterId) && (
                  <button type="button" className="ghost" onClick={() => setChosen(new Set([studio.activeChapterId!]))}>
                    {t("Only the open one")}
                  </button>
                )}
              </legend>
              <div className="audio-list">
                {order.map((id) => (
                  <label key={id}>
                    <input
                      type="checkbox"
                      checked={chosen.has(id)}
                      onChange={(event) => {
                        const next = new Set(chosen);
                        if (event.target.checked) next.add(id);
                        else next.delete(id);
                        setChosen(next);
                      }}
                    />
                    <span>{titles.get(id) || t("Untitled chapter")}</span>
                    <span className="muted small">{kept.has(id) && chosen.has(id) ? t("already read") : duration((texts[id]?.length ?? 0) / LETTERS_PER_SECOND / taste.speed)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <VoicePicker value={reader} onChange={(next) => setReadingTaste({ voice: next })} own={heard} />
            <div className="table-read-line">
              <label className="toggle-line small-toggle">
                <input
                  type="checkbox"
                  checked={!!table?.on}
                  onChange={(event) => {
                    const on = event.target.checked;
                    studio.changeProject((current) => ({ ...current, tableRead: { ...tableRead(current), on } }), { label: t("the table read") });
                    if (on && !Object.keys(tableRead(project).voices).length) onTableRead();
                  }}
                />
                <span className="switch" aria-hidden="true" />
                {t("Table read: a voice for each character")}
              </label>
              <button type="button" className="ghost small" onClick={onTableRead}>{t("Choose voices")}</button>
            </div>
            {table?.on && voiceReady() && <MissingVoices />}
            <SpeedSlider value={taste.speed} onChange={(speed) => setReadingTaste({ speed })} />
            <Sayings own={own} voice={reader} actions={studio} texts={texts} order={order} />
            {ids.length > 1 && (
              <div className="field-inline">
                {t("Files")}
                <div className="segmented" role="group" aria-label={t("Files")}>
                  <button type="button" className={split === "chapters" ? "on" : ""} aria-pressed={split === "chapters"} title={t("In one zip file, numbered in order")} onClick={() => setSplit("chapters")}>
                    {t("One for each chapter")}
                  </button>
                  <button type="button" className={split === "book" ? "on" : ""} aria-pressed={split === "book"} title={t("With chapter marks")} onClick={() => setSplit("book")}>
                    {t("One for the whole book")}
                  </button>
                </div>
              </div>
            )}
            <div className="audio-opening">
              <label className="toggle-line small-toggle">
                <input type="checkbox" checked={announce} onChange={(event) => setAnnounce(event.target.checked)} />
                <span className="switch" aria-hidden="true" />
                {t("Begin with the title and author")}
              </label>
              <input aria-label={t("Author")} placeholder={t("Author")} value={author} onChange={(event) => setAuthor(event.target.value)} />
            </div>
            {hasCover && (
              <label className="toggle-line small-toggle">
                <input
                  type="checkbox"
                  checked={coverInExports(project)}
                  onChange={(event) => {
                    const on = event.target.checked;
                    studio.changeProject((current) => ({ ...current, coverInExports: on ? undefined : false }), { label: t("the cover in exports") });
                  }}
                />
                <span className="switch" aria-hidden="true" />
                {t("Include the cover")}
              </label>
            )}
            <p className="muted small">
              {ids.length === 0
                ? t("Pick at least one chapter.")
                : t("{x} of listening, {max} MB.{x2}", { x: seconds < 50 ? t("Under a minute") : t("About {duration}", { duration: duration(seconds) }), max: Math.max(1, Math.round((seconds * 8) / 1000)), x2: already === ids.length ? t(" Already read.") : already ? t(" {already} of {ids} chapters are already read.", { already, ids: ids.length }) : t(" Making it takes a while.") })}
              {!voiceReady() && t(" Downloads the voices first (340 MB, once).")}
            </p>
            <div className="row">
              <button type="button" className="ghost" onClick={onClose}>
                {t("Cancel")}
              </button>
              <button type="button" className="primary" disabled={ids.length === 0} onClick={() => void start()}>
                {t("Make the MP3")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function duration(seconds: number): string {
  if (seconds < 50) return t("under a minute");
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t("{minutes} min", { minutes });
  return t("{floor} h {minutes} min", { floor: Math.floor(minutes / 60), minutes: minutes % 60 });
}
