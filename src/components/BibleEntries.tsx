import { useMemo, useRef, useState } from "react";
import {
  addEntry,
  addFields,
  bible,
  ENTRY_KINDS,
  entriesOf,
  entryById,
  hiddenFields,
  moveExtra,
  removeEntry,
  removeExtra,
  ROLES,
  setBookSheet,
  setExtra,
  setValue,
  sheetOf,
  sheetSections,
  TIERS,
  updateEntry,
  type Entry,
  type EntryKind,
  type Sheet,
} from "../model/bible";
import type { Project } from "../model/types";
import { useStudio } from "../state/studio";
import { focusSoon } from "./focusSoon";
import { ChevronDownIcon, ChevronUpIcon, CloseIcon, MoreIcon, PlusIcon, SearchIcon } from "./Icons";
import { entryMentions, type BookText } from "../model/bibleMentions";
import { EntryMentions, UnlistedNames, useBookText } from "./BibleMentions";
import { EntryRelations } from "./BibleRelations";
import { bookKey } from "./ReferencePane";
import { RenameDialog } from "./RenameDialog";
import { useDismiss } from "./useDismiss";
import { showBeside } from "../state/reference";
import { TemplateMenu } from "./BibleTemplates";

type Group = "characters" | "world";

const WORLD_KINDS = ENTRY_KINDS.filter((kind) => kind.id !== "character");

function kindsOf(group: Group): EntryKind[] {
  return group === "characters" ? ["character"] : WORLD_KINDS.map((kind) => kind.id);
}

function matches(entry: Entry, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [entry.name, entry.summary, entry.role ?? "", ...entry.aliases].some((text) => text.toLowerCase().includes(needle));
}

/**
 * The Story Bible's Characters and World tabs: a list on the left, and the
 * page of the entry chosen on the right.
 */
export function BibleEntries({ group, initial }: { group: Group; initial?: string }) {
  const studio = useStudio();
  const [chosen, setChosen] = useState<string | null>(initial ?? null);
  const [query, setQuery] = useState("");
  const project = studio.project;
  const book = useBookText();
  const entries = project?.bible?.entries;
  const counts = useMemo(() => new Map((entries ?? []).map((entry) => [entry.id, entryMentions(book, entry).count])), [book, entries]);
  if (!project) return null;
  const kinds = kindsOf(group);
  const lists = kinds.map((kind) => ({ kind, entries: entriesOf(project, kind).filter((entry) => matches(entry, query)) }));
  const all = kinds.flatMap((kind) => entriesOf(project, kind));
  const current = all.find((entry) => entry.id === chosen) ?? (chosen === null ? all[0] : undefined);
  const movedAway = chosen !== null && !current && bible(project).entries.find((entry) => entry.id === chosen);
  const change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => studio.changeProject(recipe, { label, coalesce });

  const add = (kind: EntryKind, name = "") => {
    let id = "";
    change((draft) => {
      const added = addEntry(draft, kind, name);
      id = added.id;
      return added.project;
    }, `a new ${ENTRY_KINDS.find((item) => item.id === kind)!.label.toLowerCase()}`);
    setQuery("");
    setChosen(id);
    focusSoon(name ? `[data-entry-summary="${id}"]` : `[data-entry-name="${id}"]`);
  };

  return (
    <div className="bible-entries">
      <aside className="bible-list" aria-label={group === "characters" ? "Characters" : "The world"}>
        <div className="bible-list-tools">
          <label className="bible-search">
            <SearchIcon size={15} />
            <input value={query} placeholder="Find" aria-label="Find by name" onChange={(event) => setQuery(event.target.value)} />
          </label>
          {group === "characters" ? (
            <button type="button" className="primary small" onClick={() => add("character")}>
              <PlusIcon size={14} /> Character
            </button>
          ) : (
            <AddWorldMenu onAdd={add} />
          )}
        </div>
        {group === "characters" && <BookSheet project={project} onChange={(sheet) => change((draft) => setBookSheet(draft, sheet), "the book's character sheet")} />}
        {!all.length && (
          <p className="muted bible-hint bible-list-empty">
            {group === "characters" ? "Everyone in the story: who they are, what they want, and how they change." : "The story’s places, races, things, groups, and terms."}
          </p>
        )}
        {lists.map(({ kind, entries }) => {
          const sections =
            kind === "character"
              ? TIERS.map((tier) => ({ title: `${tier.label} characters`, entries: entries.filter((entry) => (entry.tier ?? "side") === tier.id) }))
              : [{ title: ENTRY_KINDS.find((item) => item.id === kind)!.plural, entries }];
          return sections
            .filter((section) => section.entries.length)
            .map((section) => (
              <div key={section.title} className="bible-list-group">
                <h3>{section.title}</h3>
                {section.entries.map((entry) => (
                  <button key={entry.id} type="button" className={entry.id === current?.id ? "bible-list-item on" : "bible-list-item"} aria-current={entry.id === current?.id} onClick={() => setChosen(entry.id)}>
                    <span className="bible-list-name">
                      {entry.name.trim() || "Unnamed"}
                      {counts.get(entry.id) ? (
                        <span className="bible-list-count" title="Times named in the manuscript">
                          {counts.get(entry.id)}
                        </span>
                      ) : null}
                    </span>
                    {(entry.role || entry.summary) && <span className="bible-list-line">{[entry.role, entry.summary].filter(Boolean).join(" · ")}</span>}
                  </button>
                ))}
              </div>
            ));
        })}
        {query && lists.every((list) => !list.entries.length) && <p className="muted bible-hint bible-list-empty">Nothing by that name.</p>}
        <UnlistedNames project={project} adds={group === "characters" ? "a character" : "a place"} onAdd={(name) => add(group === "characters" ? "character" : "place", name)} />
      </aside>
      <div className="bible-entry-pane">
        {current ? (
          <EntryPage key={current.id} entry={current} project={project} book={book} change={change} onRemoved={() => setChosen(null)} />
        ) : movedAway ? (
          <p className="muted bible-hint bible-entry-empty">{movedAway.name.trim() || "It"} is now in {movedAway.kind === "character" ? "Characters" : "World"}.</p>
        ) : (
          <p className="muted bible-hint bible-entry-empty">{all.length ? "Choose one on the left." : group === "characters" ? "Add a character to start." : "Add a place, race, thing, group, or term."}</p>
        )}
      </div>
    </div>
  );
}

function AddWorldMenu({ onAdd }: { onAdd: (kind: EntryKind) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="popover-wrap">
      <button type="button" className="primary small" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <PlusIcon size={14} /> Add <ChevronDownIcon size={13} />
      </button>
      {open && (
        <div className="popover-menu bible-add-menu" role="menu" onMouseLeave={() => setOpen(false)}>
          {WORLD_KINDS.map((kind) => (
            <button
              key={kind.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onAdd(kind.id);
              }}
            >
              {kind.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function BookSheet({ project, onChange }: { project: Project; onChange: (sheet: Sheet) => void }) {
  const sheet = bible(project).sheet ?? "short";
  return (
    <div className="bible-book-sheet" title="The default character sheet">
      <span className="muted small">Sheet</span>
      <div className="segmented" role="group" aria-label="The book's character sheet">
        <button type="button" className={sheet === "short" ? "on" : ""} aria-pressed={sheet === "short"} onClick={() => onChange("short")}>
          Short
        </button>
        <button type="button" className={sheet === "full" ? "on" : ""} aria-pressed={sheet === "full"} onClick={() => onChange("full")}>
          Comprehensive
        </button>
      </div>
    </div>
  );
}

const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
/** Without this one; none at all is left unset. */
const left = (pictures: string[], path: string) => {
  const rest = pictures.filter((item) => item !== path);
  return rest.length ? rest : undefined;
};

type Change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => void;

function EntryPage({ entry, project, book, change, onRemoved }: { entry: Entry; project: Project; book: BookText; change: Change; onRemoved: () => void }) {
  const studio = useStudio();
  const isCharacter = entry.kind === "character";
  const sheet = sheetOf(project, entry);
  const hidden = hiddenFields(project, entry);
  const set = (patch: Parameters<typeof updateEntry>[2], label: string, coalesce?: string) => change((draft) => updateEntry(draft, entry.id, patch), label, coalesce && `${coalesce}:${entry.id}`);
  const addField = () => {
    const before = new Set(entry.extra.map((field) => field.id));
    let fresh = "";
    change((draft) => {
      let label = "New field";
      for (let n = 2; entry.extra.some((field) => field.label === label); n += 1) label = `New field ${n}`;
      const next = addFields(draft, entry.id, [label]);
      fresh = next.bible?.entries.find((item) => item.id === entry.id)?.extra.find((field) => !before.has(field.id))?.id ?? "";
      return next;
    }, "a field");
    if (fresh) focusSoon(`[data-field-label="${fresh}"]`, { select: true });
  };
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLSpanElement>(null);
  useDismiss(menu, () => setMenu(false), menuRef);
  const [renaming, setRenaming] = useState(false);
  const pictureInput = useRef<HTMLInputElement>(null);
  const addPictures = async (files: File[]) => {
    try {
      const paths: string[] = [];
      for (const file of files) {
        const path = PICTURE_TYPES.includes(file.type) ? await studio.storeImage(new Uint8Array(await file.arrayBuffer()), file.type) : null;
        if (path) paths.push(path);
      }
      if (paths.length) change((draft) => updateEntry(draft, entry.id, { pictures: [...new Set([...(entryById(draft, entry.id)?.pictures ?? []), ...paths])] }), "a picture");
    } catch {
      studio.notify("The picture could not be saved.");
    }
  };
  const remove = () => {
    change((draft) => removeEntry(draft, entry.id), `“${entry.name.trim() || "Unnamed"}”`);
    studio.notify(`Removed “${entry.name.trim() || "Unnamed"}”`, { action: { label: "Undo", run: studio.undo } });
    onRemoved();
  };

  return (
    <article
      className="bible-entry"
      onDragOver={(event) => [...event.dataTransfer.items].some((item) => item.kind === "file") && event.preventDefault()}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        void addPictures([...event.dataTransfer.files]);
      }}
    >
      <header className="bible-entry-head">
        <input
          className="bible-entry-name"
          data-entry-name={entry.id}
          value={entry.name}
          placeholder={isCharacter ? "Name" : `Name of the ${ENTRY_KINDS.find((kind) => kind.id === entry.kind)!.label.toLowerCase()}`}
          aria-label="Name"
          onChange={(event) => set({ name: event.target.value }, "the name", "name")}
        />
        <select value={entry.kind} aria-label="Kind" onChange={(event) => set({ kind: event.target.value as EntryKind }, "the kind")}>
          {ENTRY_KINDS.map((kind) => (
            <option key={kind.id} value={kind.id}>
              {kind.label}
            </option>
          ))}
        </select>
        <span className="popover-wrap" ref={menuRef}>
          <button type="button" className="ghost icon-button" aria-label="More" title="More" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <MoreIcon size={16} />
          </button>
          {menu && (
            <div className="popover-menu right" role="menu" onClick={() => setMenu(false)}>
              <button type="button" role="menuitem" disabled={!entry.name.trim()} onClick={() => setRenaming(true)}>
                Rename everywhere
              </button>
              <button type="button" role="menuitem" onClick={() => showBeside(bookKey(studio.libraryId, project), { kind: "entry", id: entry.id })}>
                Open beside the page
              </button>
              <button type="button" role="menuitem" onClick={() => pictureInput.current?.click()}>
                Add pictures
              </button>
              <button type="button" role="menuitem" className="danger-text" onClick={remove}>
                Remove
              </button>
            </div>
          )}
        </span>
        <input ref={pictureInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(event) => {
          void addPictures([...(event.target.files ?? [])]);
          event.target.value = "";
        }} />
      </header>
      {renaming && <RenameDialog entry={entry} onClose={() => setRenaming(false)} />}

      {!!entry.pictures?.length && (
        <div className="bible-pictures">
          {entry.pictures.map((path) => (
            <figure key={path}>
              {studio.assetUrls[path] ? <img src={studio.assetUrls[path]} alt={entry.name.trim() || "Picture"} /> : <span className="muted small">Picture missing</span>}
              <button type="button" className="icon-button" aria-label="Remove the picture" title="Remove" onClick={() => set({ pictures: left(entry.pictures!, path) }, "a picture")}>
                <CloseIcon size={12} />
              </button>
            </figure>
          ))}
        </div>
      )}

      {isCharacter && (
        <div className="bible-entry-row">
          <label className="bible-inline">
            <span>Role</span>
            <input list="bible-roles" value={entry.role ?? ""} placeholder="Protagonist, mentor…" onChange={(event) => set({ role: event.target.value || undefined }, "the role", "role")} />
            <datalist id="bible-roles">
              {ROLES.map((role) => (
                <option key={role} value={role} />
              ))}
            </datalist>
          </label>
          <div className="segmented" role="group" aria-label="Main, side or minor">
            {TIERS.map((tier) => (
              <button key={tier.id} type="button" className={(entry.tier ?? "side") === tier.id ? "on" : ""} aria-pressed={(entry.tier ?? "side") === tier.id} onClick={() => set({ tier: tier.id }, "main, side or minor")}>
                {tier.label}
              </button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Sheet" title={entry.sheet ? "This character's own sheet" : "The book's sheet. Choose another for this character"}>
            {(["short", "full"] as const).map((item) => (
              <button key={item} type="button" className={sheet === item ? "on" : ""} aria-pressed={sheet === item} onClick={() => set({ sheet: item }, "the sheet")}>
                {item === "short" ? "Short" : "Comprehensive"}
              </button>
            ))}
          </div>
          {entry.sheet && (
            <button type="button" className="link-button small" onClick={() => set({ sheet: undefined }, "the sheet")}>
              Use the book’s
            </button>
          )}
        </div>
      )}

      <label className="bible-field">
        <span>In one line</span>
        <input data-entry-summary={entry.id} value={entry.summary} placeholder={isCharacter ? "Who they are, in a line." : "What it is, in a line. Used in the glossary."} onChange={(event) => set({ summary: event.target.value }, "the one line", "summary")} />
      </label>
      <div className="bible-entry-row">
        <label className="bible-inline grow">
          <span>Other names</span>
          <input
            key={entry.aliases.join("|")}
            defaultValue={entry.aliases.join(", ")}
            placeholder="Nicknames, titles, and spellings, separated by commas"
            onBlur={(event) =>
              set(
                {
                  aliases: event.target.value
                    .split(",")
                    .map((name) => name.trim())
                    .filter(Boolean),
                },
                "other names",
              )
            }
          />
        </label>
        <label className="toggle-line small-toggle" title="Print it in the book's glossary">
          <input type="checkbox" checked={!!entry.inGlossary} onChange={(event) => set({ inGlossary: event.target.checked || undefined }, "the printed glossary")} />
          <span className="switch" aria-hidden="true" />
          <span>In the printed glossary</span>
        </label>
      </div>

      {sheetSections(project, entry).map((section) => (
        <section key={section.title || "fields"} className="bible-entry-section">
          {section.title && <h3>{section.title}</h3>}
          {section.fields.map((field) => (
            <label key={field.key} className="bible-field">
              <span>{field.label}</span>
              <textarea
                rows={1}
                value={entry.values[field.key] ?? ""}
                placeholder={field.placeholder}
                onChange={(event) => change((draft) => setValue(draft, entry.id, field.key, event.target.value), field.label.toLowerCase(), `value:${entry.id}:${field.key}`)}
              />
            </label>
          ))}
        </section>
      ))}
      {hidden.length > 0 && (
        <p className="muted small bible-hidden">
          {hidden.length === 1 ? "One more field has" : `${hidden.length} more fields have`} words in {sheet === "short" ? "the comprehensive sheet" : "the short sheet"}; switch to see {hidden.length === 1 ? "it" : "them"}.
        </p>
      )}

      {entry.extra.length > 0 && (
        <section className="bible-entry-section">
          <h3>More</h3>
          {entry.extra.map((field, index) => (
            <div key={field.id} className="bible-field bible-extra">
              <div className="bible-extra-head">
                <input
                  className="bible-extra-label"
                  data-field-label={field.id}
                  value={field.label}
                  aria-label="Field name"
                  onChange={(event) => change((draft) => setExtra(draft, entry.id, field.id, { label: event.target.value }), "the field's name", `extra-label:${field.id}`)}
                />
                <span className="bible-extra-actions">
                  <button type="button" className="ghost icon-button" disabled={index === 0} aria-label="Move up" title="Move up" onClick={() => change((draft) => moveExtra(draft, entry.id, field.id, -1), "the field order")}>
                    <ChevronUpIcon size={13} />
                  </button>
                  <button type="button" className="ghost icon-button" disabled={index === entry.extra.length - 1} aria-label="Move down" title="Move down" onClick={() => change((draft) => moveExtra(draft, entry.id, field.id, 1), "the field order")}>
                    <ChevronDownIcon size={13} />
                  </button>
                  <button type="button" className="ghost icon-button" aria-label={`Remove ${field.label}`} title="Remove the field" onClick={() => change((draft) => removeExtra(draft, entry.id, field.id), "a field")}>
                    <CloseIcon size={13} />
                  </button>
                </span>
              </div>
              <textarea rows={1} value={field.value} aria-label={field.label} onChange={(event) => change((draft) => setExtra(draft, entry.id, field.id, { value: event.target.value }), field.label.toLowerCase(), `extra:${field.id}`)} />
            </div>
          ))}
        </section>
      )}
      <div className="bible-entry-row">
        <button type="button" className="ghost small" onClick={addField}>
          <PlusIcon size={14} /> Add a field
        </button>
        <TemplateMenu entry={entry} project={project} change={change} />
      </div>

      <EntryRelations entry={entry} project={project} />

      <section className="bible-entry-section">
        <h3>Page</h3>
        <textarea className="bible-entry-page" rows={6} value={entry.page} placeholder="Anything else: history, notes, scraps of dialogue." onChange={(event) => set({ page: event.target.value }, "the page", "page")} />
      </section>

      <EntryMentions entry={entry} project={project} book={book} change={change} />
    </article>
  );
}
