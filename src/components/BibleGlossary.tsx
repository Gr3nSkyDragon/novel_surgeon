import { useState } from "react";
import { hasBookPage } from "../model/backPages";
import { ENTRY_KINDS, glossary, setKindInGlossary, updateEntry, type EntryKind } from "../model/bible";
import type { Project } from "../model/types";
import { requestEntry } from "../state/bibleNav";
import { useStudio } from "../state/studio";
import { SearchIcon } from "./Icons";

/** The first letter a name files under: "Ælfric" under A, "9th Legion" under #. */
const LIGATURES: Record<string, string> = { Æ: "A", Œ: "O", Ø: "O", Ð: "D", Þ: "T", Ł: "L", ẞ: "S" };

function letterOf(name: string): string {
  const raw = name.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").charAt(0).toUpperCase();
  const first = LIGATURES[raw] ?? raw;
  return /[A-Z]/.test(first) ? first : "#";
}

/**
 * The Story Bible's Glossary tab: every named entry A to Z with its one line,
 * and which of them go in the glossary printed at the back of the book.
 */
export function BibleGlossary() {
  const studio = useStudio();
  const [kind, setKind] = useState<EntryKind | "all">("all");
  const [query, setQuery] = useState("");
  const [printedOnly, setPrintedOnly] = useState(false);
  const project = studio.project;
  if (!project) return null;
  const everything = glossary(project);
  const needle = query.trim().toLowerCase();
  const shown = everything.filter(
    (entry) =>
      (kind === "all" || entry.kind === kind) &&
      (!printedOnly || entry.inGlossary) &&
      (!needle || [entry.name, entry.summary, ...entry.aliases].some((text) => text.toLowerCase().includes(needle))),
  );
  const printed = everything.filter((entry) => entry.inGlossary).length;
  const change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => studio.changeProject(recipe, { label, coalesce });
  const letters: { letter: string; entries: typeof shown }[] = [];
  for (const entry of shown) {
    const letter = letterOf(entry.name);
    if (letters.at(-1)?.letter !== letter) letters.push({ letter, entries: [] });
    letters.at(-1)!.entries.push(entry);
  }
  const scope = kind === "all" ? "everything" : ENTRY_KINDS.find((item) => item.id === kind)!.plural.toLowerCase();

  return (
    <div className="bible-column bible-glossary">
      <div className="bible-glossary-tools">
        <label className="bible-search">
          <SearchIcon size={15} />
          <input value={query} placeholder="Find" aria-label="Find in the glossary" onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select value={kind} aria-label="Kind" onChange={(event) => setKind(event.target.value as EntryKind | "all")}>
          <option value="all">Every kind</option>
          {ENTRY_KINDS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.plural}
            </option>
          ))}
        </select>
        <label className="toggle-line small-toggle">
          <input type="checkbox" checked={printedOnly} onChange={(event) => setPrintedOnly(event.target.checked)} />
          <span className="switch" aria-hidden="true" />
          <span>Printed only</span>
        </label>
      </div>
      <div className="bible-glossary-sum">
        <span className="muted small">
          {everything.length} {everything.length === 1 ? "entry" : "entries"} · {printed} in the printed glossary
        </span>
        <span className="spacer" />
        <button type="button" className="ghost small" title="The glossary page at the back of the book, in every export" onClick={() => studio.openBookPage("glossary")}>
          {hasBookPage(project, "glossary") ? "Open the glossary page" : "Add a glossary page to the book"}
        </button>
        <button type="button" className="ghost small" disabled={!everything.length} onClick={() => change((draft) => setKindInGlossary(draft, kind, true), "the printed glossary")}>
          Print {scope}
        </button>
        <button type="button" className="ghost small" disabled={!printed} onClick={() => change((draft) => setKindInGlossary(draft, kind, false), "the printed glossary")}>
          Print none{kind === "all" ? "" : ` of the ${scope}`}
        </button>
      </div>

      {!everything.length ? (
        <p className="muted bible-hint">
          The glossary is every named character, place, race, thing, group and term, A to Z, with its one line. Add them under Characters and World; each one’s line is its definition here.
        </p>
      ) : !shown.length ? (
        <p className="muted bible-hint">Nothing matches.</p>
      ) : (
        letters.map(({ letter, entries }) => (
          <section key={letter} className="bible-letter">
            <h2>{letter}</h2>
            <dl>
              {entries.map((entry) => (
                <div key={entry.id} className={entry.inGlossary ? "bible-gloss printed" : "bible-gloss"}>
                  <dt>
                    <button type="button" className="bible-gloss-name" title="Open its page" onClick={() => requestEntry(entry.id)}>
                      {entry.name}
                    </button>
                    <span className="bible-gloss-kind">{ENTRY_KINDS.find((item) => item.id === entry.kind)!.label}</span>
                    {entry.aliases.length > 0 && <span className="muted small">also {entry.aliases.join(", ")}</span>}
                  </dt>
                  <dd>
                    <input
                      value={entry.summary}
                      placeholder="No line yet: what it is, in a line"
                      aria-label={`${entry.name}, in one line`}
                      onChange={(event) => change((draft) => updateEntry(draft, entry.id, { summary: event.target.value }), "the one line", `summary:${entry.id}`)}
                    />
                    <label className="bible-gloss-print" title="In the glossary printed at the back of the book">
                      <input type="checkbox" checked={!!entry.inGlossary} onChange={(event) => change((draft) => updateEntry(draft, entry.id, { inGlossary: event.target.checked || undefined }), "the printed glossary")} />
                      Print
                    </label>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))
      )}
    </div>
  );
}
