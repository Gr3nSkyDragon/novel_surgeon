import { t } from "../../src/i18n";
import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { createId } from "../../src/model/ids";
import { Icon } from "./Icon";
import { clock, type Recording } from "./model/notes";
import type { Mode } from "./store";
import { saveAudio } from "./voice/audioStore";
import { startDictation, stopDictation, useDictation } from "./voice/dictation";

/** How the page on screen takes dictation. Each screen fills this in. */
export type Voice = RefObject<{ hear: (text: string) => void; /** A nested list, for an outline. */ points?: (text: string) => void; start?: () => void; keep?: (recording: Recording) => void; end?: () => void } | null>;

const KEEP = "novel-surgeon-mobile.keepRecordings";

export function VoiceBar({ mode, voice, onPage }: { mode: Mode; voice: Voice; /** Opens the handwritten pages. */ onPage?: () => void }) {
  const { source, phase, level, seconds, error } = useDictation();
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
      onText: (text) => voice.current?.hear(text),
      onEnd: (sound) => {
        const { current } = voice;
        if (!sound || !keeping.current || !current?.keep) return current?.end?.();
        const recording = { id: createId("recording"), seconds: sound.seconds, createdAt: Date.now() };
        flushSync(() => current.keep!(recording));
        voice.current?.end?.();
        saveAudio(recording.id, sound.audio).catch(() => setProblem(t("Words saved. The recording wasn't.")));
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
            {t("Keep recording")}
          </label>
        ) : onPage ? (
          <button type="button" className="icon" aria-label={t("Missives")} disabled={busy} onClick={onPage}>
            <Icon name="camera" />
          </button>
        ) : (
          mode === "board" && source !== "none" && <span className="hint">{t("Pause for a new idea")}</span>
        )}
      </div>
      {source === "none" ? (
        <p className="hint">{t("No dictation here. Use the phone app or your keyboard's microphone.")}</p>
      ) : (
        <button type="button" className="mic" aria-label={busy ? t("Stop dictating") : t("Dictate")} aria-pressed={busy} disabled={source === null || phase === "finishing"} style={{ "--level": level } as React.CSSProperties} onClick={busy ? () => void stopDictation() : start}>
          <Icon name={busy ? "stop" : "mic"} />
        </button>
      )}
      <div className="side now" role="status">
        {phase === "starting" && t("Starting…")}
        {phase === "listening" && (source === "page" && !seconds ? t("Listening") : <span aria-hidden="true">{clock(seconds)}</span>)}
        {phase === "finishing" && t("Writing it down…")}
      </div>
      {(problem || error) && <p className="problem">{problem || error}</p>}
    </footer>
  );
}
