import { t, tn } from "../i18n";
import { useState } from "react";
import { setGrammar, useGrammar } from "../state/grammar";
import { canTeachSpelling } from "../state/pdfSave";
import { useStudio } from "../state/studio";
import { Group, Toggle } from "./controls";

/** Settings > Grammar: the grammar check, and the words the spelling check should let by. */
export function GrammarGroup() {
  const grammar = useGrammar();
  return (
    <Group title={t("Grammar")}>
      <Toggle checked={grammar.on} onChange={(on) => setGrammar({ on })} label={t("Check grammar")} hint={t("For books in English. Nothing you write leaves this computer.")} />
      <div className="grammar-settings">
        {grammar.on && grammar.trouble && (
          <p className="danger-text small" role="status">
            {grammar.trouble}
          </p>
        )}
        {grammar.ignored.length > 0 && (
          <details>
            <summary className="small">{tn(grammar.ignored.length, "{ignored} ignored rule", "{ignored} ignored rules", { ignored: grammar.ignored.length })}</summary>
            <ul className="grammar-ignored">
              {grammar.ignored.map((rule) => (
                <li key={rule.id}>
                  <span>{rule.label || rule.id}</span>
                  <button type="button" className="ghost small" onClick={() => setGrammar({ ignored: grammar.ignored.filter((item) => item !== rule) })}>
                    {t("Bring back")}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
        <BookWords />
      </div>
    </Group>
  );
}

/** Words the spelling check takes as right in the open book. */
function BookWords() {
  const studio = useStudio();
  const [typed, setTyped] = useState("");
  const words = studio.project?.dictionary ?? [];
  if (!studio.project || (!canTeachSpelling() && !words.length)) return null;
  const word = typed.trim();
  const keep = (next: (words: string[]) => string[]) =>
    studio.changeProject((draft) => {
      const dictionary = next(draft.dictionary ?? []);
      return { ...draft, dictionary: dictionary.length ? dictionary : undefined };
    }, { label: t("the dictionary") });
  return (
    <details>
      <summary className="small">{words.length ? tn(words.length, "{words} word in this book’s dictionary", "{words} words in this book’s dictionary", { words: words.length }) : t("This book’s dictionary")}</summary>
      <form
        className="row grammar-add"
        onSubmit={(event) => {
          event.preventDefault();
          if (word) keep((held) => [...held.filter((item) => item !== word), word]);
          setTyped("");
        }}
      >
        <input value={typed} spellCheck={false} placeholder={t("A word to count as spelled right")} aria-label={t("A word to count as spelled right")} onChange={(event) => setTyped(event.target.value)} />
        <button type="submit" className="small" disabled={!word}>
          {t("Add")}
        </button>
      </form>
      <ul className="grammar-ignored">
        {words.map((item) => (
          <li key={item}>
            <span>{item}</span>
            <button type="button" className="ghost small" onClick={() => keep((held) => held.filter((other) => other !== item))}>
              {t("Remove")}
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
