import { dictationReady, useDictation } from "../dictation/dictation";
import { useAppearance } from "../state/appearance";
import { setNotesPanel, useNotesPanel } from "../state/notesPanel";
import { CloseIcon, MicIcon } from "./Icons";

/** What the notes, the scratchpad and the reference share: they take turns in the same panel. */
export function PanelHead() {
  const { tab } = useNotesPanel();
  return (
    <header className="notes-head">
      <div className="segmented panel-tabs" role="group" aria-label="Panel">
        <button type="button" className={tab === "notes" ? "on" : ""} aria-pressed={tab === "notes"} onClick={() => setNotesPanel({ tab: "notes" })}>
          Notes
        </button>
        <button type="button" className={tab === "pad" ? "on" : ""} aria-pressed={tab === "pad"} title="Ctrl+Shift+K" onClick={() => setNotesPanel({ tab: "pad" })}>
          Scratchpad
        </button>
        <button type="button" className={tab === "reference" ? "on" : ""} aria-pressed={tab === "reference"} title="A chapter, Story Bible entry, outline, board or research to look at while you write" onClick={() => setNotesPanel({ tab: "reference" })}>
          Reference
        </button>
      </div>
      <button type="button" className="icon-button" aria-label="Close the panel" title="Close" onClick={() => setNotesPanel({ open: false })}>
        <CloseIcon />
      </button>
    </header>
  );
}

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
      title={busy ? "Stop dictating (Ctrl+Shift+D)" : `Dictate ${what} (Ctrl+Shift+D)`}
    >
      <span className="dictate-level" style={{ transform: `scaleX(${phase === "listening" ? level : 0})` }} aria-hidden="true" />
      <MicIcon size={17} />
      <span>{busy ? "Stop" : phase === "finishing" ? "Writing…" : "Dictate"}</span>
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
          <span className="muted">Getting ready…</span>
        ) : (
          <>
            <span className="muted">Downloading the speech model, {Math.round(dictation.download * 100)}%. This happens once.</span>
            <progress value={dictation.download} max={1} aria-label="Speech model download" />
          </>
        )
      ) : dictation.phase === "listening" ? (
        <span className="muted">{liveWords ? "Listening." : dictation.waiting > 0 ? "Writing it down…" : "Listening. Pause to insert."} Say “new paragraph” or “open quote”.</span>
      ) : dictationReady() ? null : (
        <span className="muted">English only. First use downloads 80 MB.</span>
      )}
    </div>
  );
}
