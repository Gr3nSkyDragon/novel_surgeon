import { t, tx } from "../i18n";
import { dictationReady, useDictation } from "../dictation/dictation";
import { useAppearance } from "../state/appearance";
import { MicIcon } from "./Icons";

export function DictateButton({ onToggle, what }: { onToggle: () => void; what: string }) {
  const { phase, level } = useDictation();
  const busy = phase === "starting" || phase === "listening";
  return (
    <button
      type="button"
      className={busy ? "dictate on" : "dictate"}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onToggle}
      disabled={phase === "finishing"}
      title={busy ? t("Stop dictating (Ctrl+Shift+D)") : t("Dictate {what} (Ctrl+Shift+D)", { what })}
    >
      <span className="dictate-level" style={{ transform: `scaleX(${phase === "listening" ? level : 0})` }} aria-hidden="true" />
      <MicIcon size={17} />
      <span>{busy ? t("Stop") : phase === "finishing" ? t("Writing…") : t("Dictate")}</span>
    </button>
  );
}

export function DictationStatus() {
  const dictation = useDictation();
  const { liveWords } = useAppearance();
  return (
    <div className="notes-status small" role="status" aria-live="polite">
      {dictation.error ? (
        <span className="danger-text">{dictation.error}</span>
      ) : dictation.phase === "starting" ? (
        dictation.download === null ? (
          <span className="muted">{t("Getting ready…")}</span>
        ) : (
          <>
            <span className="muted">{tx("Downloading the speech model, {round}%. This happens once.", { round: Math.round(dictation.download * 100) })}</span>
            <progress value={dictation.download} max={1} aria-label={t("Speech model download")} />
          </>
        )
      ) : dictation.phase === "listening" ? (
        <span className="muted">{tx("{x} Say “new paragraph” or “open quote”.", { x: liveWords ? t("Listening.") : dictation.waiting > 0 ? t("Writing it down…") : t("Listening. Pause to insert.") })}</span>
      ) : dictationReady() ? null : (
        <span className="muted">{t("English only. First use downloads 80 MB.")}</span>
      )}
    </div>
  );
}
