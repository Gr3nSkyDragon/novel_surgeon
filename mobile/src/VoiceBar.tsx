import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { createId } from "../../src/model/ids";
import { Icon } from "./Icon";
import { clock, type Recording } from "./model/notes";
import type { Mode } from "./store";
import { saveAudio } from "./voice/audioStore";
import { startDictation, stopDictation, useDictation } from "./voice/dictation";

/** How the page on screen takes dictation. Each screen fills this in. */
export type Voice = RefObject<{ hear: (text: string) => void; start?: () => void; keep?: (recording: Recording) => void; end?: () => void } | null>;

const KEEP = "novel-surgeon-mobile.keepRecordings";
const HINTS: Record<Mode, string> = {
  scratch: "Goes in at the cursor",
  notes: "",
  write: "Goes in at the cursor",
  outline: "Say “next point”, “go deeper” or “go back up”",
  board: "Each pause starts a new idea",
};

export function VoiceBar({ mode, voice }: { mode: Mode; voice: Voice }) {
  const { source, phase, level, seconds, partial, error } = useDictation();
  const [keep, setKeep] = useState(() => {
    try {
      return localStorage.getItem(KEEP) === "on";
    } catch {
      return false;
    }
  });
  const keeping = useRef(keep);
  keeping.current = keep;
  const [problem, setProblem] = useState("");
  const busy = phase !== "idle";

  // The screen should not go dark in the middle of a thought.
  useEffect(() => {
    if (!busy) return;
    const lock = navigator.wakeLock?.request("screen").catch(() => null);
    return () => void lock?.then((held) => held?.release());
  }, [busy]);

  const start = () => {
    setProblem("");
    voice.current?.start?.();
    void startDictation({
      // On the phone the choice can still change while talking, so the sound is held until the end.
      sound: mode === "notes" && (source === "phone" || keep),
      onText: (text) => flushSync(() => voice.current?.hear(text)),
      onEnd: (sound) => {
        const { current } = voice;
        if (!sound || !keeping.current || !current?.keep) return current?.end?.();
        const recording = { id: createId("recording"), seconds: sound.seconds, createdAt: Date.now() };
        flushSync(() => current.keep!(recording));
        voice.current?.end?.();
        saveAudio(recording.id, sound.audio).catch(() => setProblem("The words are saved, but the recording could not be."));
      },
    });
  };

  return (
    <footer className={busy ? "voice live" : "voice"} onMouseDown={(event) => event.preventDefault()}>
      <div className="side">
        {mode === "notes" && source !== "none" ? (
          <label>
            <input id="keep-recording" type="checkbox" role="switch" checked={keep} disabled={busy && source === "page"}
              onChange={(event) => {
                setKeep(event.target.checked);
                try {
                  localStorage.setItem(KEEP, event.target.checked ? "on" : "off");
                } catch {
                  // The choice still holds until the app closes.
                }
              }} />
            Keep recording
          </label>
        ) : (
          source !== "none" && <span className="hint">{HINTS[mode]}</span>
        )}
      </div>
      {source === "none" ? (
        <p className="hint">This browser can't dictate. Use the Android app, or your keyboard's microphone.</p>
      ) : (
        <button type="button" className="mic" aria-label={busy ? "Stop dictating" : "Dictate"} aria-pressed={busy} disabled={source === null || phase === "finishing"} style={{ "--level": level } as React.CSSProperties} onClick={busy ? () => void stopDictation() : start}>
          <Icon name={busy ? "stop" : "mic"} />
        </button>
      )}
      <div className="side now" role="status">
        {phase === "starting" && "Starting…"}
        {phase === "listening" && (source === "page" && !seconds ? "Listening" : <span aria-hidden="true">{clock(seconds)}</span>)}
        {phase === "finishing" && "Writing it down…"}
      </div>
      {(partial || problem || error) && <p className={partial ? "partial" : "partial bad"}>{partial || problem || error}</p>}
    </footer>
  );
}
