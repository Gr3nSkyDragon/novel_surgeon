import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  addEntry,
  addFields,
  bible,
  ENTRY_KINDS,
  entriesOf,
  folderPath,
  hiddenFields,
  moveExtra,
  newEntry,
  placeEntry,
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
  type Tier,
  unlink,
} from "../model/bible";
import { tierFor } from "../model/autofill";
import { entryTypes, folderPaths, inFolders, kindName, renameFolder, sizeOf, typeOf, type EntryType, type Folder } from "../model/entryTypes";
import type { Project } from "../model/types";
import { useStudio } from "../state/studio";
import { placeAt, useDragSlide } from "./dragSlide";
import { focusSoon } from "./focusSoon";
import { ChevronDownIcon, ChevronUpIcon, CloseIcon, MoreIcon, PenIcon, PlusIcon, SearchIcon } from "./Icons";
import { entryMentions, linkedWith, type BookText } from "../model/bibleMentions";
import { EntryMentions, UnlistedNames, useBookText } from "./BibleMentions";
import { EntryChanges } from "./EntryChanges";
import { EntryRelations } from "./BibleRelations";
import { bookKey } from "./ReferencePane";
import { RenameDialog } from "./RenameDialog";
import { AlsoIn, FromTheSeries } from "./SeriesEntries";
import { useDismiss } from "./useDismiss";
import { mapsWith } from "../model/maps";
import { requestEntry, requestMap } from "../state/bibleNav";
import { showBeside } from "../state/reference";
import { Portrait } from "./Portrait";
import { References } from "./References";
import { TemplateMenu } from "./BibleTemplates";
import { EntryTypesDialog } from "./EntryTypes";

type Group = "characters" | "world";
/** Which list (a tier, a kind of entry, or a type), which subgroup of it, and where in that. */
type EntrySpot = { section: string; folder: string; index: number };
type EntryList = { id: string; title: string; entries: Entry[] };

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
  const [typing, setTyping] = useState(false);
  const [shut, setShut] = useState<Set<string>>(new Set());
  const fold = (key: string, now: boolean) =>
    setShut((old) => {
      const next = new Set(old);
      if (now) next.add(key);
      else next.delete(key);
      return next;
    });
  const list = useRef<HTMLElement>(null);
  const slide = useDragSlide<EntrySpot>(list, (id, spot) => studio.changeProject((draft) => placeEntry(draft, id, spot.index, TIERS.find((tier) => tier.id === spot.section)?.id, spot.folder), { label: "the order" }));
  if (!project) return null;
  const kinds = kindsOf(group);
  const types = group === "world" ? entryTypes(project) : [];
  /** One list for each tier of character, kind of entry, and type of the writer's own. */
  const lists: EntryList[] = (
    group === "characters"
      ? TIERS.map((tier) => ({ id: tier.id as string, title: `${tier.label} characters`, entries: entriesOf(project, "character").filter((entry) => (entry.tier ?? "side") === tier.id) }))
      : [
          ...WORLD_KINDS.map((kind) => ({ id: kind.id as string, title: kind.plural, entries: entriesOf(project, kind.id).filter((entry) => !typeOf(project, entry)) })),
          ...types.map((type) => ({ id: type.id, title: type.plural || "Untitled", entries: entriesOf(project, type.kind).filter((entry) => entry.type === type.id) })),
        ]
  ).map((list) => ({ ...list, entries: list.entries.filter((entry) => matches(entry, query)) }));
  const all = kinds.flatMap((kind) => entriesOf(project, kind));
  const current = all.find((entry) => entry.id === chosen) ?? (chosen === null ? all[0] : undefined);
  /** Once one entry has a picture, the rest show their initial, so the names stay in line. */
  const pictured = all.some((entry) => entry.picture);
  const movedAway = chosen !== null && !current && bible(project).entries.find((entry) => entry.id === chosen);
  const change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => studio.changeProject(recipe, { label, coalesce });

  const add = (kind: EntryKind, name = "", tier?: Tier, type?: EntryType) => {
    let id = "";
    change((draft) => {
      const added = addEntry(draft, kind, name, tier);
      id = added.id;
      return type ? updateEntry(added.project, id, { type: type.id }) : added.project;
    }, `a new ${(type?.name ?? ENTRY_KINDS.find((item) => item.id === kind)!.label).toLowerCase()}`);
    setQuery("");
    setChosen(id);
    focusSoon(name ? `[data-entry-summary="${id}"]` : `[data-entry-name="${id}"]`);
  };

  /** A name the book already uses goes with the main, side, or minor ones by how often it is there. */
  const addNamed = (name: string) => {
    if (group !== "characters") return add("place", name);
    const count = entryMentions(book, newEntry("character", name)).count;
    add("character", name, tierFor(count, Math.max(1, count, ...all.map((entry) => counts.get(entry.id) ?? 0))));
  };

  /** What is in a subgroup, and the subgroups in it. */
  const folderRows = (section: string, folder: Folder): ReactNode => (
    <>
      <div
        className="bible-folder-entries"
        onDragOver={(event) => {
          const from = slide.drag?.home.section;
          if (!from || (group !== "characters" && from !== section)) return;
          slide.over(event, { section, folder: folder.path, index: placeAt(event.currentTarget, ".bible-list-item", event) });
        }}
      >
        {slide.fill(folder.entries, (entry) => entry.id, slide.drag?.spot.section === section && slide.drag.spot.folder === folder.path ? slide.drag.spot.index : null, (entry, index): ReactNode => (
          <button key={entry.id} type="button" data-slide draggable={!query} onDragStart={(event) => slide.start(event, entry.id, { section, folder: folder.path, index })} onDragEnd={slide.cancel} className={`bible-list-item${slide.away(entry.id)}${entry.id === current?.id ? " on" : ""}${pictured ? " faced" : ""}`} aria-current={entry.id === current?.id} onClick={() => setChosen(entry.id)}>
            {pictured && <Face entry={entry} url={entry.picture && studio.assetUrls[entry.picture]} />}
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
      {folder.folders.map((inner) => (
        <FolderRow key={inner.path} folder={inner} shut={!query && shut.has(`${section}|${inner.path}`)} onShut={(now) => fold(`${section}|${inner.path}`, now)} onRename={(name) => change((draft) => renameFolder(draft, (entry) => lists.find((list) => list.id === section)!.entries.some((item) => item.id === entry.id), inner.path, name), "a subgroup")}>
          {folderRows(section, inner)}
        </FolderRow>
      ))}
    </>
  );

  return (
    <div className="bible-entries">
      <aside ref={list} {...slide.area} className="bible-list" aria-label={group === "characters" ? "Characters" : "The world"}>
        <div className="bible-list-tools">
          <label className="bible-search">
            <SearchIcon size={15} />
            <input value={query} placeholder="Find" aria-label="Find by name" onChange={(event) => setQuery(event.target.value)} />
          </label>
          {group === "characters" ? (
            <AddMenu label="Character" tour="add-character" items={TIERS.map((tier) => ({ id: tier.id, label: `${tier.label} character` }))} onAdd={(tier) => add("character", "", tier)} />
          ) : (
            <AddMenu
              label="Add"
              tour="add-world"
              items={[...WORLD_KINDS, ...types.map((type) => ({ id: type.id, label: type.name || "Untitled" }))]}
              onAdd={(id) => {
                const type = types.find((item) => item.id === id);
                add(type?.kind ?? (id as EntryKind), "", undefined, type);
              }}
              more={{ label: types.length ? "Edit types" : "Your own types", run: () => setTyping(true) }}
            />
          )}
        </div>
        {group === "characters" && <BookSheet project={project} onChange={(sheet) => change((draft) => setBookSheet(draft, sheet), "the book's character sheet")} />}
        {!all.length && (
          <p className="muted bible-hint bible-list-empty">
            {group === "characters" ? "Everyone in the story: who they are, what they want, and how they change." : "The story’s places, races, things, groups, and terms."}
          </p>
        )}
        {lists
          // While a character is dragged, every tier is there to drop it in.
          .filter((list) => list.entries.length || (group === "characters" && slide.drag))
          .map((list) => (
            <div key={list.id} className="bible-list-group">
              <h3>{list.title}</h3>
              {folderRows(list.id, inFolders(list.entries))}
            </div>
          ))}
        {query && lists.every((list) => !list.entries.length) && <p className="muted bible-hint bible-list-empty">Nothing by that name.</p>}
        <FromTheSeries project={project} characters={group === "characters"} />
        <UnlistedNames project={project} adds={group === "characters" ? "a character" : "a place"} onAdd={addNamed} />
      </aside>
      {typing && <EntryTypesDialog onClose={() => setTyping(false)} />}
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

/** Entries its page names, or that name it, and what it was linked with in the notes it came from. */
function EntryLinks({ entry, project, change }: { entry: Entry; project: Project; change: (recipe: (draft: Project) => Project, label: string) => void }) {
  const { selectChapter } = useStudio();
  const { entries, chapterIds } = useMemo(() => linkedWith(project, entry), [project, entry]);
  if (!entries.length && !chapterIds.length) return null;
  const chip = (id: string, name: string, open: () => void, tied: boolean) => (
    <span key={id} className="bible-chip link-chip">
      <button type="button" onClick={open}>
        {name}
      </button>
      {tied && (
        <button type="button" aria-label={`Remove the link to ${name}`} title="Remove the link" onClick={() => change((draft) => unlink(draft, entry.id, id), "a link")}>
          <CloseIcon size={11} />
        </button>
      )}
    </span>
  );
  return (
    <section className="bible-entry-section">
      <h3>Linked</h3>
      <div className="bible-chips">
        {entries.map(({ entry: other, tied }) => chip(other.id, other.name.trim() || "Unnamed", () => requestEntry(other.id), tied))}
        {chapterIds.map((id) => chip(id, project.chapters.find((chapter) => chapter.id === id)?.title.trim() || "Untitled chapter", () => selectChapter(id, { scroll: true }), true))}
      </div>
    </section>
  );
}

function Face({ entry, url }: { entry: Entry; url?: string }) {
  return (
    <span className="bible-face" aria-hidden="true">
      {url ? <img src={url} alt="" loading="lazy" draggable={false} /> : [...entry.name.trim()][0]?.toUpperCase()}
    </span>
  );
}

/** A subgroup's name, which folds it, or can be typed over. */
function FolderRow({ folder, shut, onShut, onRename, children }: { folder: Folder; shut: boolean; onShut: (shut: boolean) => void; onRename: (name: string) => void; children: ReactNode }) {
  const [naming, setNaming] = useState(false);
  return (
    <div className="bible-folder" role="group" aria-label={folder.name}>
      <div className="bible-folder-head">
        {naming ? (
          <input
            autoFocus
            defaultValue={folder.name}
            aria-label="Subgroup name"
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") setNaming(false);
            }}
            onBlur={(event) => {
              setNaming(false);
              if (event.target.value.trim() !== folder.name) onRename(event.target.value);
            }}
          />
        ) : (
          <>
            <button type="button" className={shut ? "bible-folder-name shut" : "bible-folder-name"} aria-expanded={!shut} onClick={() => onShut(!shut)}>
              <ChevronDownIcon size={13} /> {folder.name}
              <span className="bible-list-count">{sizeOf(folder)}</span>
            </button>
            <button type="button" className="ghost icon-button" aria-label={`Rename ${folder.name}`} title="Rename" onClick={() => setNaming(true)}>
              <PenIcon size={13} />
            </button>
          </>
        )}
      </div>
      {!shut && <div className="bible-folder-in">{children}</div>}
    </div>
  );
}

function AddMenu<Id extends string>({ label, tour, items, onAdd, more }: { label: string; tour?: string; items: { id: Id; label: string }[]; onAdd: (id: Id) => void; more?: { label: string; run: () => void } }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="popover-wrap">
      <button type="button" className="primary small" data-tour={tour} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <PlusIcon size={14} /> {label} <ChevronDownIcon size={13} />
      </button>
      {open && (
        <div className="popover-menu bible-add-menu" role="menu" onMouseLeave={() => setOpen(false)}>
          {items.map((kind) => (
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
          {more && (
            <>
              <div className="menu-rule" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  more.run();
                }}
              >
                {more.label}
              </button>
            </>
          )}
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

type Change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => void;

function EntryPage({ entry, project, book, change, onRemoved }: { entry: Entry; project: Project; book: BookText; change: Change; onRemoved: () => void }) {
  const pinnedOn = mapsWith(project, entry.id);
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
  const remove = () => {
    change((draft) => removeEntry(draft, entry.id), `“${entry.name.trim() || "Unnamed"}”`);
    studio.notify(`Removed “${entry.name.trim() || "Unnamed"}”`, { action: { label: "Undo", run: studio.undo } });
    onRemoved();
  };

  return (
    <article className="bible-entry">
      <header className="bible-entry-head">
        <Portrait entry={entry} onSet={(picture) => set({ picture }, "the picture")} />
        <input
          className="bible-entry-name"
          data-entry-name={entry.id}
          value={entry.name}
          placeholder={isCharacter ? "Name" : `Name of the ${kindName(project, entry, ENTRY_KINDS).toLowerCase()}`}
          aria-label="Name"
          onChange={(event) => set({ name: event.target.value }, "the name", "name")}
        />
        <select
          value={typeOf(project, entry)?.id ?? entry.kind}
          aria-label="Kind"
          onChange={(event) => {
            const type = entryTypes(project).find((item) => item.id === event.target.value);
            set(type ? { kind: type.kind, type: type.id } : { kind: event.target.value as EntryKind }, "the kind");
          }}
        >
          {ENTRY_KINDS.map((kind) => (
            <option key={kind.id} value={kind.id}>
              {kind.label}
            </option>
          ))}
          {entryTypes(project).map((type) => (
            <option key={type.id} value={type.id}>
              {type.name || "Untitled"}
            </option>
          ))}
        </select>
        <span className="popover-wrap" ref={menuRef}>
          <button type="button" className="ghost icon-button" aria-label="More" title="More" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <MoreIcon size={16} />
          </button>
          {menu && (
            <div className="popover-menu right" role="menu" onClick={() => setMenu(false)}>
              <button type="button" role="menuitem" data-tour="rename-everywhere" disabled={!entry.name.trim()} onClick={() => setRenaming(true)}>
                Rename everywhere
              </button>
              <button type="button" role="menuitem" onClick={() => showBeside(bookKey(studio.libraryId, project), { kind: "entry", id: entry.id })}>
                Open beside the page
              </button>
              <button type="button" role="menuitem" className="danger-text" onClick={remove}>
                Remove
              </button>
            </div>
          )}
        </span>
      </header>
      <AlsoIn entry={entry} />
      {renaming && <RenameDialog entry={entry} onClose={() => setRenaming(false)} />}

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
              <button key={tier.id} type="button" className={(entry.tier ?? "side") === tier.id ? "on" : ""} aria-pressed={(entry.tier ?? "side") === tier.id} onClick={() => entry.tier !== tier.id && set({ tier: tier.id, place: undefined }, "main, side or minor")}>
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
        <label className="bible-inline">
          <span>Subgroup</span>
          <input
            key={entry.folder ?? ""}
            list="bible-folders"
            defaultValue={entry.folder?.split("/").join(" / ") ?? ""}
            placeholder="House Vey / Servants"
            onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
            onBlur={(event) => folderPath(event.target.value) !== (entry.folder ?? "") && set({ folder: folderPath(event.target.value) || undefined, place: undefined }, "the subgroup")}
          />
          <datalist id="bible-folders">
            {folderPaths(bible(project).entries.filter((item) => (item.kind === "character") === isCharacter)).map((path) => (
              <option key={path} value={path.split("/").join(" / ")} />
            ))}
          </datalist>
        </label>
        {project.kind !== "screenplay" && <label className="toggle-line small-toggle" title="Print it in the book's glossary">
          <input type="checkbox" checked={!!entry.inGlossary} onChange={(event) => set({ inGlossary: event.target.checked || undefined }, "the printed glossary")} />
          <span className="switch" aria-hidden="true" />
          <span>In the printed glossary</span>
        </label>}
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
          {hidden.length === 1 ? "One more field has" : `${hidden.length} more fields have`} words in {!isCharacter ? "another kind’s sheet" : sheet === "short" ? "the comprehensive sheet" : "the short sheet"}; switch to see {hidden.length === 1 ? "it" : "them"}.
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

      {project.kind !== "screenplay" && <EntryChanges entry={entry} project={project} change={change} />}

      <EntryRelations entry={entry} project={project} />

      {pinnedOn.length > 0 && (
        <section className="bible-entry-section">
          <h3>{pinnedOn.every((map) => map.chart) ? "On the chart" : "On the map"}</h3>
          <div className="bible-chips">
            {pinnedOn.map((map) => (
              <button key={map.id} type="button" className="bible-chip" onClick={() => requestMap(map.id, map.chart ? "charts" : "maps")}>
                {map.name.trim() || (map.chart ? "Untitled chart" : "Untitled map")}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="bible-entry-section">
        <h3>Page</h3>
        <textarea className="bible-entry-page" rows={6} value={entry.page} placeholder="Anything else: history, notes, scraps of dialogue." onChange={(event) => set({ page: event.target.value }, "the page", "page")} />
      </section>

      <EntryLinks entry={entry} project={project} change={change} />
      <EntryMentions entry={entry} project={project} book={book} change={change} />
      <References entryId={entry.id} images={entry.images} of={entry.name.trim() || "this entry"} change={change} />
    </article>
  );
}
