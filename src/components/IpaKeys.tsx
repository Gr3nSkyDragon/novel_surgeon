import { t } from "../i18n";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";

/** The sounds of English, each with a word that has it. */
const SOUNDS: { label: string; keys: [string, string][] }[] = [
  { label: t("Marks"), keys: [["ˈ", t("before the stressed syllable")], ["ˌ", t("before a lighter stress")], ["ː", t("after a long vowel")], [".", t("between syllables")]] },
  { label: t("Vowels"), keys: [["iː", "see"], ["ɪ", "sit"], ["ɛ", "bed"], ["æ", "cat"], ["ɑː", "father"], ["ɒ", t("hot, in Britain")], ["ɔː", "thought"], ["ʊ", "book"], ["uː", "moon"], ["ʌ", "cup"], ["ə", "about"], ["ɜː", "bird"], ["eɪ", "day"], ["aɪ", "my"], ["ɔɪ", "boy"], ["aʊ", "cow"], ["oʊ", "go"]] },
  { label: t("Consonants"), keys: [["ʃ", "she"], ["ʒ", "vision"], ["tʃ", "church"], ["dʒ", "judge"], ["θ", "thin"], ["ð", "this"], ["ŋ", "sing"], ["j", "yes"], ["ɹ", "red"], ["ɡ", "go"], ["x", "loch"]] },
];

/** A button that opens the IPA letters a keyboard doesn't have. Each goes in at the field's cursor. */
export function IpaKeys({ field, onChange }: { field: RefObject<HTMLInputElement | null>; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  /** Where the cursor goes once the new letter is in the field. */
  const next = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (next.current === null) return;
    field.current?.focus();
    field.current?.setSelectionRange(next.current, next.current);
    next.current = null;
  });
  const put = (sound: string) => {
    const input = field.current;
    if (!input) return;
    const empty = !input.value.trim();
    // Between slashes, so plain letters around it are read as IPA too.
    const value = empty ? "//" : input.value;
    const from = empty ? 1 : (input.selectionStart ?? value.length);
    const to = empty ? 1 : (input.selectionEnd ?? from);
    next.current = from + sound.length;
    onChange(value.slice(0, from) + sound + value.slice(to));
  };
  return (
    <>
      <button type="button" className={open ? "small ipa-toggle on" : "small ipa-toggle"} aria-expanded={open} title={t("Letters of the International Phonetic Alphabet")} onClick={() => setOpen(!open)}>
        {t("IPA")}
      </button>
      {open && (
        <div className="ipa-keys" role="group" aria-label={t("IPA letters")}>
          {SOUNDS.map(({ label, keys }) => (
            <div key={label} className="ipa-row">
              <span className="muted small">{label}</span>
              {keys.map(([sound, word]) => (
                <button key={sound} type="button" title={label === t("Marks") ? t("Goes {word}", { word }) : t("As in {word}", { word })} aria-label={`${sound}, ${label === t("Marks") ? word : t("as in {word}", { word })}`} onMouseDown={(event) => event.preventDefault()} onClick={() => put(sound)}>
                  {sound}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
