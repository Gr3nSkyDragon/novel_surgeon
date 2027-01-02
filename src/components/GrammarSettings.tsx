import { t, tn, tx } from "../i18n";
import { useState } from "react";
import { openGrammar, setGrammar, useGrammar } from "../state/grammar";
import { folderChooser } from "../state/pdfSave";
import { useStudio } from "../state/studio";
import { Group, Toggle } from "./controls";

const SAYS = { off: "", looking: t("Looking for LanguageTool…"), starting: t("Starting LanguageTool. This can take a minute."), up: t("LanguageTool is running."), down: t("LanguageTool isn’t running.") };

/** Settings > Grammar: LanguageTool, on this computer. */
export function GrammarGroup() {
  const grammar = useGrammar();
  const studio = useStudio();
  const words = studio.project?.dictionary ?? [];
  const [typed, setTyped] = useState<string | null>(null);
  const [port, setPort] = useState(String(grammar.port));
  const choose = folderChooser();
  const use = (folder: string) => {
    setTyped(null);
    setGrammar({ folder });
    void openGrammar();
  };
  const pick = async () => {
    // A browser never says where a folder is, so there it has to be typed.
    if (!choose) return setTyped(grammar.folder);
    const folder = await choose(t("Choose the LanguageTool folder"));
    if (folder) use(folder);
  };
  const busy = grammar.status === "looking" || grammar.status === "starting";
  const languages = grammar.languages.length ? grammar.languages : [{ code: grammar.language, name: grammar.language }, ...(grammar.motherTongue ? [{ code: grammar.motherTongue, name: grammar.motherTongue }] : [])];
  /** "English (US)" and the like, without the plain "English", which has no spelling check. */
  const written = languages.filter(({ code }) => code === grammar.language || code.includes("-") || !languages.some((other) => other.code.startsWith(`${code}-`)));
  const spoken = [...new Map(languages.map(({ code, name }) => [code.split("-")[0], { code: code.split("-")[0], name: name.replace(/\s*\(.*\)$/, "") }])).values()];
  return (
    <Group title={t("Grammar")}>
      <Toggle checked={grammar.on} onChange={(on) => setGrammar({ on })} label={t("Check grammar with LanguageTool")} hint={t("It runs on this computer. Nothing you write is sent anywhere.")} />
      {grammar.on && (
        <div className="grammar-settings">
          <p className={grammar.trouble ? "danger-text small" : "muted small"} role="status">
            {grammar.trouble || SAYS[grammar.status]}
          </p>
          {grammar.status === "down" && !grammar.folder && (
            <p className="muted small">
              {tx("It’s free. Download it from {x}, unzip it, and choose its folder here. It needs Java.", { x: <a href="https://dev.languagetool.org/http-server" target="_blank" rel="noreferrer">
                languagetool.org
              </a> })}
            </p>
          )}
          {typed !== null ? (
            <form
              className="row"
              onSubmit={(event) => {
                event.preventDefault();
                use(typed.trim());
              }}
            >
              <input autoFocus value={typed} spellCheck={false} aria-label={t("Where LanguageTool is")} placeholder="/home/you/LanguageTool-6.6" onChange={(event) => setTyped(event.target.value)} />
              <button type="submit" className="small">
                {t("Use")}
              </button>
            </form>
          ) : (
            <div className="row">
              <button type="button" className="small" title={grammar.folder || undefined} disabled={busy} onClick={() => void pick()}>
                {grammar.folder ? t("Change folder") : t("Choose folder")}
              </button>
              {grammar.status === "down" && (
                <button type="button" className="small" onClick={() => void openGrammar()}>
                  {grammar.folder ? t("Start it") : t("Look again")}
                </button>
              )}
            </div>
          )}
          <label className="setting-line">
            <span className="setting-label">{t("You write in")}</span>
            <select value={grammar.language} onChange={(event) => setGrammar({ language: event.target.value })}>
              {written.map(({ code, name }) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="setting-line" title={t("Finds words that look alike in both but mean different things")}>
            <span className="setting-label">{t("Your first language")}</span>
            <select value={grammar.motherTongue} onChange={(event) => setGrammar({ motherTongue: event.target.value })}>
              <option value="">{t("The same")}</option>
              {spoken.filter(({ code }) => code !== grammar.language.split("-")[0]).map(({ code, name }) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <Toggle checked={grammar.picky} onChange={(picky) => setGrammar({ picky })} label={t("Stricter")} hint={t("More about style and formality.")} />
          <label className="setting-line">
            <span className="setting-label">{t("Port")}</span>
            <input
              className="grammar-port"
              inputMode="numeric"
              value={port}
              onChange={(event) => setPort(event.target.value)}
              onBlur={() => {
                const next = Number(port);
                if (Number.isInteger(next) && next > 0 && next < 65536) setGrammar({ port: next });
                else setPort(String(grammar.port));
              }}
            />
          </label>
          {words.length > 0 && (
            <details>
              <summary className="small">
                {tn(words.length, "{words} word in this book’s dictionary", "{words} words in this book’s dictionary", { words: words.length })}
              </summary>
              <ul className="grammar-ignored">
                {words.map((word) => (
                  <li key={word}>
                    <span>{word}</span>
                    <button type="button" className="ghost small" onClick={() => studio.changeProject((draft) => ({ ...draft, dictionary: draft.dictionary?.filter((item) => item !== word) }), { label: t("the dictionary") })}>
                      {t("Remove")}
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {grammar.ignored.length > 0 && (
            <details>
              <summary className="small">
                {tn(grammar.ignored.length, "{ignored} ignored rule", "{ignored} ignored rules", { ignored: grammar.ignored.length })}
              </summary>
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
        </div>
      )}
    </Group>
  );
}
