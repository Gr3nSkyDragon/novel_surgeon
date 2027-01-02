import { t } from "../../src/i18n";
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Icon } from "./Icon";
import { addNote, clock, dropEmpty, keepRecording, moveNote, patchNote, speakIntoNote, type Note, type Recording } from "./model/notes";
import { NOTE_COLORS } from "../../src/model/scratch";
import { useReorder } from "./reorder";
import type { Doc, NotesDoc } from "./store";
import { typedAround, withLive } from "../../src/dictation/liveText";
import { usePartial } from "./voice/dictation";
import type { Voice } from "./VoiceBar";
import { readAudio } from "./voice/audioStore";
import { toBase64 } from "./voice/wav";

export function NotesScreen({ doc, change, voice }: { doc: NotesDoc; change: (doc: Doc, key?: string) => void; voice: Voice }) {
  const { notes } = doc;
  const [active, setActive] = useState<string | null>(null);
  /** The note being dictated into, once there is one. */
  const [spoken, setSpoken] = useState<string | null>(null);
  /** The note whose colors are open. */
  const [painting, setPainting] = useState<string | null>(null);
  const { list, dragging, handle } = useReorder(notes.map((note) => note.id), (id, above) => put(moveNote(notes, id, above)));
  const partial = usePartial();
  /** The first words of a new note, before there is one to put them in. */
  const coming = !!partial && !notes.some((note) => note.id === spoken);
  const put = (next: Note[], key = "") => change({ ...doc, notes: next }, key);

  useLayoutEffect(() => {
    voice.current = {
      start: () => setSpoken(active),
      hear: (text) => {
        const said = speakIntoNote(notes, spoken, text);
        put(said.notes);
        setSpoken(said.id);
      },
      keep: (recording) => put(keepRecording(notes, spoken, recording)),
      end: () => setSpoken(null),
    };
  });

  const write = () => {
    const added = addNote(notes);
    flushSync(() => put(added.notes, `text:${added.id}`));
    document.getElementById(added.id)?.focus();
  };

  return (
    <main className="notes">
      <button type="button" className="add" onClick={write}>
        <Icon name="plus" />{" "}{t("Write a Note")}
      </button>
      {notes.length === 0 && !coming && <p className="none">{t("Say a note, or write one.")}</p>}
      <ul ref={list}>
        {coming && (
          <li className="hearing">
            <NoteText note={{ id: "coming", text: "", createdAt: 0, recordings: [] }} live={partial} onFocus={() => {}} onBlur={() => {}} onWrite={() => {}} />
          </li>
        )}
        {notes.map((note) => (
          <li key={note.id} data-item={note.id} className={[note.id === spoken && "hearing", note.color && "colored", note.id === dragging && "dragged"].filter(Boolean).join(" ")} style={note.color ? ({ "--note": note.color } as React.CSSProperties) : undefined}>
            <NoteText
              note={note}
              live={note.id === spoken ? partial : ""}
              onFocus={() => setActive(note.id)}
              onBlur={() => {
                setActive(null);
                const kept = dropEmpty(notes, note.id);
                if (kept.length < notes.length && note.id !== spoken) put(kept, `text:${note.id}`);
              }}
              onWrite={(text) => put(patchNote(notes, note.id, () => ({ text })), `text:${note.id}`)}
            />
            {note.pin && <p className="pinned">“{note.pin.quote}”</p>}
            {note.recordings.map((recording) => (
              <Player key={recording.id} recording={recording} onRemove={() => put(patchNote(notes, note.id, (now) => ({ recordings: now.recordings.filter((item) => item !== recording) })))} />
            ))}
            {painting === note.id && (
              <div className="note-colors" role="group" aria-label={t("Note Color")} onMouseDown={(event) => event.preventDefault()}>
                {[{ name: t("No Color"), hex: undefined }, ...NOTE_COLORS].map(({ name, hex }) => (
                  <button key={name} type="button" aria-label={name} aria-pressed={note.color === hex} onClick={() => (put(patchNote(notes, note.id, () => ({ color: hex }))), setPainting(null))}>
                    <i style={{ background: hex }} />
                  </button>
                ))}
              </div>
            )}
            {/* A tap here must not take the cursor away, or a note still empty would go with it. */}
            <div className="foot" onMouseDown={(event) => event.preventDefault()}>
              <button type="button" className="icon grip" aria-label={t("Move Note")} title={t("Drag to move")} {...handle(note.id)}>
                <Icon name="grip" />
              </button>
              <time dateTime={new Date(note.createdAt).toISOString()}>{new Date(note.createdAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time>
              <button type="button" className="icon paint" aria-label={t("Note Color")} aria-expanded={painting === note.id} onClick={() => setPainting(painting === note.id ? null : note.id)}>
                <i />
              </button>
              <button type="button" className="icon" aria-label={t("Delete Note")} onClick={() => put(notes.filter((item) => item.id !== note.id))}>
                <Icon name="trash" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}

function NoteText({ note, live, onFocus, onBlur, onWrite }: { note: Note; live: string; onFocus: () => void; onBlur: () => void; onWrite: (text: string) => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  const shown = live ? withLive(note.text, live) : null;
  const value = shown?.value ?? note.text;
  const edit = (next: string) => {
    const text = shown ? typedAround(shown, next)?.text : next;
    if (text !== undefined) onWrite(text);
  };
  useLayoutEffect(() => {
    field.current!.style.height = "0";
    field.current!.style.height = `${field.current!.scrollHeight}px`;
  }, [value]);
  return <textarea ref={field} id={note.id} rows={1} aria-label={t("Note")} placeholder={note.recordings.length ? t("No words heard") : t("Write or dictate")} autoCapitalize="sentences" value={value} onFocus={onFocus} onBlur={onBlur} onChange={(event) => edit(event.target.value)} />;
}

/** Only one recording plays at a time. */
let playing: HTMLAudioElement | null = null;

function Player({ recording, onRemove }: { recording: Recording; onRemove: () => void }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [problem, setProblem] = useState("");
  useEffect(
    () => () => {
      audio.current?.pause();
      if (audio.current) URL.revokeObjectURL(audio.current.src);
    },
    [],
  );

  const toggle = async () => {
    if (on) return audio.current?.pause();
    try {
      if (!audio.current) {
        const sound = await readAudio(recording.id);
        if (!sound) return setProblem(t("This recording is missing."));
        const made = new Audio(URL.createObjectURL(sound));
        made.onplay = () => setOn(true);
        made.onpause = () => setOn(false);
        made.ontimeupdate = () => setAt(made.currentTime);
        made.onended = () => ((made.currentTime = 0), setAt(0));
        audio.current = made;
      }
      if (playing !== audio.current) playing?.pause();
      playing = audio.current;
      await audio.current.play();
    } catch {
      setProblem(t("Couldn't play this recording."));
    }
  };
  const share = async () => {
    try {
      const sound = await readAudio(recording.id);
      if (!sound) return setProblem(t("This recording is missing."));
      const stamp = new Date(recording.createdAt);
      const two = (value: number) => String(value).padStart(2, "0");
      const name = `Voice note ${stamp.getFullYear()}-${two(stamp.getMonth() + 1)}-${two(stamp.getDate())} ${two(stamp.getHours())}.${two(stamp.getMinutes())}.wav`;
      const file = await Filesystem.writeFile({ path: name, data: await toBase64(sound), directory: Directory.Cache });
      await Share.share({ title: name, files: [file.uri] });
    } catch (error) {
      if (!/cancel/i.test(String(error))) setProblem(t("Couldn't open sharing."));
    }
  };

  return (
    <div className="player">
      <button type="button" className="icon" aria-label={on ? t("Pause Recording") : t("Play Recording")} onClick={() => void toggle()}>
        <Icon name={on ? "pause" : "play"} />
      </button>
      <input type="range" aria-label={t("Place in the Recording")} min={0} max={recording.seconds} step={0.1} value={Math.min(at, recording.seconds)} disabled={!audio.current}
        onChange={(event) => {
          if (audio.current) audio.current.currentTime = Number(event.target.value);
          setAt(Number(event.target.value));
        }} />
      <span>{clock(on || at ? at : recording.seconds)}</span>
      {Capacitor.isNativePlatform() && <button type="button" className="icon" aria-label={t("Share Recording")} onClick={() => void share()}><Icon name="send" /></button>}
      <button type="button" className="icon" aria-label={t("Delete recording, keep the words")} onClick={onRemove}><Icon name="close" /></button>
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
}
