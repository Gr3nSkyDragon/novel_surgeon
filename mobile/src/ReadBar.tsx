import { t, tx } from "../../src/i18n";
import { useEffect, useState } from "react";
import { Sheet } from "./App";
import { Icon } from "./Icon";
import { pauseReading, readingVoices, resumeReading, setReadingTaste, stepReading, stopReading, useReading, useReadingTaste, type ReadingVoice } from "./voice/reading";

/** Takes the place of the writing tools while the book is read aloud. */
export function ReadBar() {
  const { phase, error } = useReading();
  const { speed } = useReadingTaste();
  const [choosing, setChoosing] = useState(false);
  const playing = phase === "playing";

  // The screen should not go dark while listening: that would stop it.
  useEffect(() => {
    if (!playing) return;
    const lock = navigator.wakeLock?.request("screen").catch(() => null);
    return () => void lock?.then((held) => held?.release());
  }, [playing]);

  return (
    <div className="writing-tools reading" role="toolbar" aria-label={t("Reading aloud")}>
      <button type="button" className="which" onClick={() => setChoosing(true)}>
        {tx("Voice · {speed}×", { speed })}
      </button>
      <button type="button" className="icon" aria-label={t("Previous line")} onClick={() => stepReading(-1)}><Icon name="back" /></button>
      <button type="button" className="icon play" aria-label={playing ? t("Pause reading") : t("Carry on reading")} onClick={playing ? pauseReading : resumeReading}><Icon name={playing ? "pause" : "play"} /></button>
      <button type="button" className="icon" aria-label={t("Next line")} onClick={() => stepReading(1)}><Icon name="next" /></button>
      <button type="button" className="icon last" aria-label={t("Stop reading")} onClick={stopReading}><Icon name="close" /></button>
      {error && <p role="alert">{error}</p>}
      {choosing && <VoiceSheet onClose={() => setChoosing(false)} />}
    </div>
  );
}

function VoiceSheet({ onClose }: { onClose: () => void }) {
  const { voice, speed } = useReadingTaste();
  const [voices, setVoices] = useState<ReadingVoice[] | null>(null);
  useEffect(() => {
    let live = true;
    void readingVoices().catch(() => []).then((found) => live && setVoices(found));
    return () => void (live = false);
  }, []);
  return (
    <Sheet title={t("Reading voice")} onClose={onClose}>
      <label className="setting">
        {t("Speed")}
        <input type="range" min={0.6} max={1.8} step={0.1} value={speed} onChange={(event) => setReadingTaste({ speed: Number(event.target.value) })} />
        <output>{speed}×</output>
      </label>
      <ul className="pages">
        {[{ id: "", name: t("Usual voice") }, ...named(voices ?? [])].map(({ id, name }) => (
          <li key={id} className={id === voice ? "current" : ""}>
            <button type="button" aria-pressed={id === voice} onClick={() => setReadingTaste({ voice: id })}>{name}</button>
          </li>
        ))}
      </ul>
      <p className="hint">{t("Add voices in the phone's text-to-speech settings.")}</p>
    </Sheet>
  );
}

/** Phone voices have names like "en-us-x-iol-local", so they are told apart by country and number. */
function named(voices: ReadingVoice[]): { id: string; name: string }[] {
  const names = new Intl.DisplayNames(undefined, { type: "language" });
  const seen = new Map<string, number>();
  return voices.map(({ id, lang }) => {
    let place = lang;
    try {
      place = names.of(lang.replace("_", "-")) ?? lang;
    } catch {
      // An odd language code is shown as it is.
    }
    const count = (seen.get(place) ?? 0) + 1;
    seen.set(place, count);
    return { id, name: `${place} ${count}` };
  });
}
