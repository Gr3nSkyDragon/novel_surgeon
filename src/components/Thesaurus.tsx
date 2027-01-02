import { t } from "../i18n";
import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { PART_NAMES, readThesaurus, synonymsOf, type Synonyms, type Thesaurus } from "../model/thesaurus";
import { useDismiss } from "./useDismiss";

let loading: Promise<Thesaurus> | null = null;
/** Read the first time a word is looked up, and kept from then on. */
function thesaurus(): Promise<Thesaurus> {
  loading ??= (async () => {
    const file = await fetch(`${import.meta.env.BASE_URL}thesaurus/words.bin`);
    if (!file.ok || !file.body) throw new Error("missing");
    return readThesaurus(await new Response(file.body.pipeThrough(new DecompressionStream("gzip"))).text());
  })();
  loading.catch(() => (loading = null));
  return loading;
}

export type LookedUp = { from: number; to: number; word: string; before: string };

/** The word to look up: the selected one, or the one the cursor is in. */
export function wordAt(editor: Editor): LookedUp | null {
  const { doc, selection } = editor.state;
  const { $from, $to } = selection;
  if (!$from.parent.isTextblock || !$from.sameParent($to)) return null;
  const text = doc.textBetween($from.start(), $from.end(), "\n", "\uFFFC");
  let [from, to] = [$from.parentOffset, $to.parentOffset];
  const letter = /[\p{L}\p{M}'’-]/u;
  if (from === to) {
    while (from > 0 && letter.test(text[from - 1])) from -= 1;
    while (to < text.length && letter.test(text[to])) to += 1;
  }
  while (from < to && !/[\p{L}\p{M}]/u.test(text[from])) from += 1;
  while (to > from && !/[\p{L}\p{M}]/u.test(text[to - 1])) to -= 1;
  const word = text.slice(from, to);
  if (!word || word.length > 40 || word.split(/\s+/).length > 3) return null;
  return { from: $from.start() + from, to: $from.start() + to, word, before: text.slice(Math.max(0, from - 60), from) };
}

/** The card that opens at a word with others to put in its place. */
export function ThesaurusCard({ editor, at, onClose }: { editor: Editor; at: LookedUp | null; onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const [asked, setAsked] = useState(at?.word ?? "");
  const [book, setBook] = useState<Thesaurus | null>(null);
  const [failed, setFailed] = useState(false);
  const close = (back: boolean) => {
    if (back && !editor.isDestroyed) editor.commands.focus();
    onClose();
  };
  useDismiss(true, () => close(!!card.current?.contains(document.activeElement)), card);
  useEffect(() => {
    let gone = false;
    thesaurus().then((found) => !gone && setBook(found), () => !gone && setFailed(true));
    return () => void (gone = true);
  }, []);
  // Fitted to the sentence only while it is still the word that stands there.
  const own = !!at && asked.trim() === at.word;
  const found: Synonyms | null = book ? synonymsOf(book, asked, own ? at.before : "") : null;
  const put = (word: string) => {
    const { doc, schema } = editor.state;
    // The page may have changed under an open card. Then the word is left alone.
    if (at && doc.textBetween(at.from, Math.min(at.to, doc.content.size), "\n", "\uFFFC") === at.word) {
      const marks = doc.resolve(at.from + 1).marks();
      const cased = /^\p{Lu}/u.test(at.word) ? word.charAt(0).toUpperCase() + word.slice(1) : word;
      const text = cased.replace(/'/g, "’");
      editor.view.dispatch(editor.state.tr.replaceWith(at.from, at.to, schema.text(text, marks)).setMeta("inputType", "insertReplacementText"));
      editor.chain().focus().setTextSelection(at.from + text.length).run();
    }
    onClose();
  };
  const rect = editor.view.coordsAtPos(at?.from ?? editor.state.selection.from);
  const below = rect.bottom + 330 < window.innerHeight || rect.top < window.innerHeight / 2;
  const chips = (words: string[]) =>
    words.map((word) => (
      <button key={word} type="button" className="synonym" disabled={!at} title={at ? t("Put “{word}” in place of “{word2}”", { word, word2: at.word }) : undefined} onClick={() => put(word)}>
        {word}
      </button>
    ));
  return (
    <div
      ref={card}
      className="note-card thesaurus-card"
      role="dialog"
      aria-label={t("Thesaurus")}
      style={{ left: Math.min(Math.max(12, rect.left - 20), window.innerWidth - 392), maxHeight: Math.min(380, (below ? window.innerHeight - rect.bottom : rect.top) - 18), ...(below ? { top: rect.bottom + 6 } : { bottom: window.innerHeight - rect.top + 6 }) }}
    >
      <input autoFocus type="search" aria-label={t("Look Up a Word")} value={asked} onFocus={(event) => event.target.select()} onChange={(event) => setAsked(event.target.value)} />
      <div className="synonyms" aria-live="polite">
        {failed ? (
          <p className="muted small">{t("The thesaurus could not be opened.")}</p>
        ) : !book ? (
          <p className="muted small">{t("Opening…")}</p>
        ) : !found ? (
          <p className="muted small">{asked.trim() ? t("Nothing for “{asked}”.", { asked: asked.trim() }) : t("Type a word to look up.")}</p>
        ) : (
          found.groups.map((group) => (
            <section key={`${group.part} ${group.meaning}`}>
              <p className="muted small">
                <em>{PART_NAMES[group.part]}</em> {group.meaning}
              </p>
              {group.same.length > 0 && <div className="same">{chips(group.same)}</div>}
              {group.near.length > 0 && <div>{chips(group.near)}</div>}
            </section>
          ))
        )}
      </div>
    </div>
  );
}
