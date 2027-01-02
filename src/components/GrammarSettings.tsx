import { useState } from "react";
import { openGrammar, setGrammar, useGrammar } from "../state/grammar";
import { folderChooser } from "../state/pdfSave";
import { useStudio } from "../state/studio";
import { Group, Toggle } from "./controls";

const SAYS = { off: "", looking: "Looking for LanguageTool…", starting: "Starting LanguageTool. This can take a minute.", up: "LanguageTool is running.", down: "LanguageTool isn’t running." };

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
    const folder = await choose("Choose the LanguageTool folder");
    if (folder) use(folder);
  };
  const busy = grammar.status === "looking" || grammar.status === "starting";
  const languages = grammar.languages.length ? grammar.languages : [{ code: grammar.language, name: grammar.language }, ...(grammar.motherTongue ? [{ code: grammar.motherTongue, name: grammar.motherTongue }] : [])];
  /** "English (US)" and the like, without the plain "English", which has no spelling check. */
  const written = languages.filter(({ code }) => code === grammar.language || code.includes("-") || !languages.some((other) => other.code.startsWith(`${code}-`)));
  const spoken = [...new Map(languages.map(({ code, name }) => [code.split("-")[0], { code: code.split("-")[0], name: name.replace(/\s*\(.*\)$/, "") }])).values()];
  return (
    <Group title="Grammar">
      <Toggle checked={grammar.on} onChange={(on) => setGrammar({ on })} label="Check grammar with LanguageTool" hint="It runs on this computer. Nothing you write is sent anywhere." />
      {grammar.on && (
        <div className="grammar-settings">
          <p className={grammar.trouble ? "danger-text small" : "muted small"} role="status">
            {grammar.trouble || SAYS[grammar.status]}
          </p>
          {grammar.status === "down" && !grammar.folder && (
            <p className="muted small">
              It’s free. Download it from{" "}
              <a href="https://dev.languagetool.org/http-server" target="_blank" rel="noreferrer">
                languagetool.org
              </a>
              , unzip it, and choose its folder here. It needs Java.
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
              <input autoFocus value={typed} spellCheck={false} aria-label="Where LanguageTool is" placeholder="/home/you/LanguageTool-6.6" onChange={(event) => setTyped(event.target.value)} />
              <button type="submit" className="small">
                Use
              </button>
            </form>
          ) : (
            <div className="row">
              <button type="button" className="small" title={grammar.folder || undefined} disabled={busy} onClick={() => void pick()}>
                {grammar.folder ? "Change folder" : "Choose folder"}
              </button>
              {grammar.status === "down" && (
                <button type="button" className="small" onClick={() => void openGrammar()}>
                  {grammar.folder ? "Start it" : "Look again"}
                </button>
              )}
            </div>
          )}
          <label className="setting-line">
            <span className="setting-label">You write in</span>
            <select value={grammar.language} onChange={(event) => setGrammar({ language: event.target.value })}>
              {written.map(({ code, name }) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="setting-line" title="Finds words that look alike in both but mean different things">
            <span className="setting-label">Your first language</span>
            <select value={grammar.motherTongue} onChange={(event) => setGrammar({ motherTongue: event.target.value })}>
              <option value="">The same</option>
              {spoken.filter(({ code }) => code !== grammar.language.split("-")[0]).map(({ code, name }) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <Toggle checked={grammar.picky} onChange={(picky) => setGrammar({ picky })} label="Stricter" hint="More about style and formality." />
          <label className="setting-line">
            <span className="setting-label">Port</span>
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
                {words.length} {words.length === 1 ? "word" : "words"} in this book’s dictionary
              </summary>
              <ul className="grammar-ignored">
                {words.map((word) => (
                  <li key={word}>
                    <span>{word}</span>
                    <button type="button" className="ghost small" onClick={() => studio.changeProject((draft) => ({ ...draft, dictionary: draft.dictionary?.filter((item) => item !== word) }), { label: "the dictionary" })}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {grammar.ignored.length > 0 && (
            <details>
              <summary className="small">
                {grammar.ignored.length} ignored {grammar.ignored.length === 1 ? "rule" : "rules"}
              </summary>
              <ul className="grammar-ignored">
                {grammar.ignored.map((rule) => (
                  <li key={rule.id}>
                    <span>{rule.label || rule.id}</span>
                    <button type="button" className="ghost small" onClick={() => setGrammar({ ignored: grammar.ignored.filter((item) => item !== rule) })}>
                      Bring back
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
