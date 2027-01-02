import { t } from "../../src/i18n";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  ENTRY_KINDS,
  CONFLICT_LAYERS,
  OVERVIEW_FIELDS,
  TIERS,
  addEntry,
  addFields,
  addTheme,
  bookPictures,
  byName,
  entriesOf,
  removeEntry,
  removeTheme,
  setExtra,
  setOverview,
  setValue,
  sheetOf,
  sheetSections,
  updateEntry,
  updateTheme,
  type Entry,
  type EntryKind,
} from "../../src/model/bible";
import { entryTypes, typeOf } from "../../src/model/entryTypes";
import { RELATION_CHOICES, addRelation, choiceOf, chooseRelation, otherEnd, relationsOf, removeRelation, updateRelation, type RelationChoice } from "../../src/model/relations";
import { joinSpoken } from "../../src/model/scratch";
import type { Project } from "../../src/model/types";
import { useLiveText } from "../../src/dictation/liveText";
import { Icon } from "./Icon";
import { asBook, edited } from "./model/bible";
import { References } from "./References";
import { PictureSheet, usePictures, type Shown } from "./PictureSheet";
import { keepPicture } from "./pictures";
import type { BibleDoc, Doc } from "./store";
import type { Voice } from "./VoiceBar";
import { usePartial } from "./voice/dictation";

type Part = "overview" | "characters" | "world";
const PARTS: { id: Part; name: string }[] = [
  { id: "overview", name: t("Overview") },
  { id: "characters", name: t("Characters") },
  { id: "world", name: t("World") },
];
const WORLD = ENTRY_KINDS.filter((kind) => kind.id !== "character");
type Edit = (recipe: (book: Project) => Project, key?: string) => void;
/** Where spoken words go: the field last tapped, or the page's first one. */
export type Ear = { voice: Voice; at: string; tap: (id: string) => void };

/** The book's Story Bible, to fill in away from the desk. The desktop's own code does the changing, so the two always agree. */
export function BibleScreen({ doc, bookId, change, voice }: { doc: BibleDoc; /** The desktop book this came with, if it did. */ bookId?: string; change: (doc: Doc, key?: string) => void; voice: Voice }) {
  const [part, setPart] = useState<Part>("overview");
  const [open, setOpen] = useState<string | null>(null);
  const [tapped, setTapped] = useState("");
  const page = useRef<HTMLElement>(null);
  const partial = usePartial();
  const book = asBook(doc.bible);
  const edit: Edit = (recipe, key = "") => change({ ...doc, bible: edited(doc.bible, recipe) }, key);
  const entry = doc.bible.entries.find((item) => item.id === open);
  const shown = usePictures(bookPictures({ boards: [], bible: doc.bible }), bookId);
  const { pictures } = shown;
  const listing = part !== "overview" && !entry;

  const show = (id: string | null) => {
    setOpen(id);
    setTapped("");
    page.current?.scrollTo(0, 0);
  };
  const add = (kind: EntryKind, name = "") => {
    const made = addEntry(book, kind, name);
    change({ ...doc, bible: made.project.bible! });
    return made.id;
  };
  const begin = (kind: EntryKind) => {
    flushSync(() => show(add(kind)));
    document.getElementById("entry-name")?.focus();
  };

  useLayoutEffect(() => {
    // On a list there is no field to write in, so a name said there is a new entry.
    if (listing) voice.current = { hear: (text) => {
      const name = text.replace(/\s+/g, " ").trim().replace(/[.,]$/, "");
      if (name) add(part === "characters" ? "character" : "place", name);
    } };
  });

  // The field last tapped can go: its theme deleted, or its sheet switched. Words said then go to the first one.
  useLayoutEffect(() => {
    if (tapped && !document.getElementById(tapped)) setTapped("");
  });

  // The phone's Back button, which arrives as Escape, goes back to the list.
  useEffect(() => {
    if (!entry) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("[role=dialog]")) return;
      event.preventDefault();
      show(null);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [!entry]);

  const ear = (first: string): Ear => ({ voice, at: tapped || first, tap: setTapped });
  return (
    <main className="bible" ref={page}>
      {entry ? (
        <EntryPage key={entry.id} entry={entry} shown={shown} book={book} edit={edit} ear={ear("entry-page")} onBack={() => show(null)} onRemove={() => (edit((draft) => removeEntry(draft, entry.id)), show(null))} />
      ) : (
        <>
          <div className="choice" role="group" aria-label={t("Part of the Story Bible")}>
            {PARTS.map(({ id, name }) => (
              <button key={id} type="button" aria-pressed={part === id} onClick={() => (setPart(id), show(null))}>{name}</button>
            ))}
          </div>
          {part === "overview" ? (
            <Overview shown={shown} doc={doc} edit={edit} ear={ear("over-logline")} />
          ) : (
            <Entries book={book} pictures={pictures} part={part} coming={partial} onOpen={show} onAdd={begin} />
          )}
        </>
      )}
    </main>
  );
}

function Overview({ shown, doc: { bible }, edit, ear }: { shown: Shown; doc: BibleDoc; edit: Edit; ear: Ear }) {
  const [layers, setLayers] = useState(() => CONFLICT_LAYERS.some((key) => bible.overview[key]));
  return (
    <>
      {OVERVIEW_FIELDS.map(({ key, label, placeholder }) => CONFLICT_LAYERS.includes(key) && !layers ? key === CONFLICT_LAYERS[0] && (
        <button key={key} type="button" className="add" onClick={() => setLayers(true)}><Icon name="plus" />{" "}{t("Layers of Conflict")}</button>
      ) : (
        <Fill key={key} id={`over-${key}`} label={label} placeholder={placeholder} value={bible.overview[key] ?? ""} ear={ear} onWrite={(text) => edit((draft) => setOverview(draft, key, text), key)} />
      ))}
      <h3>{t("Themes")}</h3>
      {bible.themes.map((theme) => (
        <div key={theme.id}>
          <div className="theme">
            <Fill id={`theme-${theme.id}`} label={t("Theme")} placeholder={t("“Grief can’t be outrun.”")} value={theme.statement} ear={ear} onWrite={(statement) => edit((draft) => updateTheme(draft, theme.id, { statement }), `theme:${theme.id}`)} />
            <button type="button" className="icon" aria-label={t("Delete Theme {statement}", { statement: theme.statement })} onClick={() => edit((draft) => removeTheme(draft, theme.id))}><Icon name="trash" /></button>
          </div>
          <Fill id={`shows-${theme.id}`} label={t("How It Shows")} placeholder={t("Images, choices, and turns that carry it.")} value={theme.shows} ear={ear} onWrite={(shows) => edit((draft) => updateTheme(draft, theme.id, { shows }), `shows:${theme.id}`)} />
        </div>
      ))}
      <button type="button" className="add" onClick={() => edit((draft) => addTheme(draft).project)}><Icon name="plus" />{" "}{t("Add a Theme")}</button>
      <References entryId={null} images={bible.images} shown={shown} edit={edit} />
    </>
  );
}

function Entries({ book, pictures, part, coming, onOpen, onAdd }: { book: Project; pictures: Record<string, string>; part: "characters" | "world"; /** A name being said. */ coming: string; onOpen: (id: string) => void; onAdd: (kind: EntryKind) => void }) {
  const groups =
    part === "characters"
      ? TIERS.map((tier) => ({ title: tier.label, entries: entriesOf(book, "character").filter((entry) => (entry.tier ?? "side") === tier.id) }))
      : [
          ...WORLD.map((kind) => ({ title: kind.plural, entries: entriesOf(book, kind.id).filter((entry) => !typeOf(book, entry)) })),
          ...entryTypes(book).map((type) => ({ title: type.plural, entries: entriesOf(book, type.kind).filter((entry) => entry.type === type.id) })),
        ];
  /** Once one entry has a picture, the rest show their initial, so the names stay in line. */
  const faced = groups.some((group) => group.entries.some((entry) => entry.picture));
  return (
    <>
      {part === "characters" ? (
        <button type="button" className="add" onClick={() => onAdd("character")}><Icon name="plus" />{" "}{t("Add a Character")}</button>
      ) : (
        <div className="adds" role="group" aria-label={t("Add")}>
          {WORLD.map((kind) => <button key={kind.id} type="button" onClick={() => onAdd(kind.id)}>+ {kind.label}</button>)}
        </div>
      )}
      <ul className="entries">{coming && <li className="hearing">{coming}</li>}</ul>
      {groups.filter((group) => group.entries.length).map((group) => (
        <section key={group.title}>
          <h3>{group.title}</h3>
          <ul className="entries">
            {group.entries.map((entry) => (
              <li key={entry.id}>
                <button type="button" className={faced ? "faced" : undefined} onClick={() => onOpen(entry.id)}>
                  {faced && <span className="face" aria-hidden="true">{entry.picture && pictures[entry.picture] ? <img src={pictures[entry.picture]} alt="" /> : [...entry.name.trim()][0]?.toUpperCase()}</span>}
                  <span>
                    {entry.name.trim() || t("Unnamed")}
                    {(entry.folder || entry.role || entry.summary) && <small>{[entry.folder?.split("/").join(" / "), entry.role, entry.summary].filter(Boolean).join(" · ")}</small>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function EntryPage({ entry, shown, book, edit, ear, onBack, onRemove }: { entry: Entry; shown: Shown; book: Project; edit: Edit; ear: Ear; onBack: () => void; onRemove: () => void }) {
  const [field, setField] = useState("");
  const face = entry.picture && shown.pictures[entry.picture];
  const [picking, setPicking] = useState(false);
  const [trouble, setTrouble] = useState("");
  const { id } = entry;
  const person = entry.kind === "character";
  const patch = (part: Parameters<typeof updateEntry>[2], key = "") => edit((draft) => updateEntry(draft, id, part), key && `${key}:${id}`);
  const sheet = sheetOf(book, entry);
  // A photo takes a moment to read, and the page may have changed by then.
  const latest = useRef(patch);
  latest.current = patch;
  const take = async (file: File | undefined) => {
    if (!file) return;
    setTrouble("");
    try {
      const { picture } = await keepPicture(file);
      latest.current({ picture });
      setPicking(false);
    } catch (reason) {
      setTrouble((reason as Error).message);
    }
  };
  return (
    <>
      <div className="entry-head">
        <button type="button" className="back" onClick={onBack}><Icon name="back" /> {person ? t("Characters") : t("World")}</button>
        <button type="button" className="icon" aria-label={t("Delete {name}", { name: entry.name || t("this entry") })} onClick={onRemove}><Icon name="trash" /></button>
      </div>
      <div className="who">
        <button type="button" className={face ? "portrait filled" : "portrait"} aria-label={entry.picture ? t("Change Picture") : t("Add a Picture")} onClick={() => (setTrouble(""), setPicking(true))}>
          {face ? <img src={face} alt="" /> : <><Icon name="picture" /><span>{entry.picture && shown.ready ? t("On Desktop") : t("Picture")}</span></>}
        </button>
        <Fill id="entry-name" big label={t("Name")} value={entry.name} ear={ear} onWrite={(name) => patch({ name }, "name")} />
      </div>
      {picking && <PictureSheet title={t("Main Picture")} trouble={trouble} onPick={take} onRemove={entry.picture ? () => (patch({ picture: undefined }), setPicking(false)) : undefined} onClose={() => setPicking(false)} />}
      <Fill id="entry-summary" label={t("In One Line")} placeholder={person ? t("Who they are.") : t("What it is.")} value={entry.summary} ear={ear} onWrite={(summary) => patch({ summary }, "summary")} />
      {person ? (
        <>
          <div className="fill">
            <span className="fill-label">{t("Part")}</span>
            <div className="choice" role="group" aria-label={t("Part in the Story")}>
              {TIERS.map((tier) => <button key={tier.id} type="button" aria-pressed={(entry.tier ?? "side") === tier.id} onClick={() => patch({ tier: tier.id })}>{tier.label}</button>)}
            </div>
          </div>
          <Fill id="entry-role" label={t("Role")} placeholder={t("Protagonist, mentor, rival")} value={entry.role ?? ""} ear={ear} onWrite={(role) => patch({ role: role || undefined }, "role")} />
        </>
      ) : (
        <label className="fill">
          <span>{t("Kind")}</span>
          <select value={typeOf(book, entry)?.id ?? entry.kind} onChange={(event) => {
            const type = entryTypes(book).find((item) => item.id === event.target.value);
            patch(type ? { kind: type.kind, type: type.id } : { kind: event.target.value as EntryKind });
          }}>
            {WORLD.map((kind) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}
            {entryTypes(book).map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
          </select>
        </label>
      )}
      <Fill id="entry-aliases" label={t("Other Names")} placeholder={t("Separated by commas")} value={entry.aliases.map((name, at) => (at && /^\S/.test(name) ? ` ${name}` : name)).join(",")} ear={ear} onWrite={(names) => patch({ aliases: names ? names.split(",") : [] }, "aliases")} />
      {person && (
        <div className="fill">
          <span className="fill-label">{t("Sheet")}</span>
          <div className="choice" role="group" aria-label={t("Character Sheet")}>
            <button type="button" aria-pressed={sheet === "short"} onClick={() => patch({ sheet: "short" })}>{t("Short")}</button>
            <button type="button" aria-pressed={sheet === "full"} onClick={() => patch({ sheet: "full" })}>{t("Comprehensive")}</button>
          </div>
        </div>
      )}
      {sheetSections(book, entry).map((section) => (
        <section key={section.title}>
          {section.title && <h3>{section.title}</h3>}
          {section.fields.map(({ key, label, placeholder }) => (
            <Fill key={key} id={`value-${key}`} label={label} placeholder={placeholder} value={entry.values[key] ?? ""} ear={ear} onWrite={(text) => edit((draft) => setValue(draft, id, key, text), `${key}:${id}`)} />
          ))}
        </section>
      ))}
      {entry.extra.map((extra) => (
        <Fill key={extra.id} id={`extra-${extra.id}`} label={extra.label} value={extra.value} ear={ear} onWrite={(value) => edit((draft) => setExtra(draft, id, extra.id, { value }), extra.id)} />
      ))}
      <Relationships entry={entry} book={book} edit={edit} ear={ear} />
      <Fill id="entry-page" label={t("Notes")} placeholder={t("Anything else")} value={entry.page} ear={ear} onWrite={(text) => patch({ page: text }, "page")} />
      <form className="new-field" onSubmit={(event) => {
        event.preventDefault();
        if (field.trim()) edit((draft) => addFields(draft, id, [field]));
        setField("");
      }}>
        <input id="new-field" aria-label={t("New Field")} placeholder={t("New Field")} autoComplete="off" value={field} onChange={(event) => setField(event.target.value)} />
        <button type="submit" disabled={!field.trim()}>{t("Add")}</button>
      </form>
      <References entryId={id} images={entry.images} shown={shown} edit={edit} />
    </>
  );
}

/** Who this one knows, and how. The same links the desktop draws on its map. */
function Relationships({ entry, book, edit, ear }: { entry: Entry; book: Project; edit: Edit; ear: Ear }) {
  const links = relationsOf(book, entry.id);
  const others = (book.bible?.entries ?? []).filter((item) => item.id !== entry.id).sort(byName);
  if (!others.length) return null;
  const nameOf = (id: string) => others.find((item) => item.id === id)?.name.trim() || t("Unnamed");
  return (
    <section>
      <h3>{t("Relationships")}</h3>
      {links.map((link) => {
        const other = nameOf(otherEnd(link, entry.id));
        return (
          <div key={link.id} className="relation">
            <div className="theme">
              <label className="fill">
                <span>{other}</span>
                <select aria-label={t("How {name} and {other} Are Linked", { name: entry.name || t("this one"), other })} value={choiceOf(link, entry.id)} onChange={(event) => edit((draft) => chooseRelation(draft, link, entry.id, event.target.value as RelationChoice))}>
                  {RELATION_CHOICES.map((kind) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}
                </select>
              </label>
              <button type="button" className="icon" aria-label={t("Remove the Link with {other}", { other })} onClick={() => edit((draft) => removeRelation(draft, link.id))}><Icon name="trash" /></button>
            </div>
            <Fill id={`link-${link.id}`} label={t("More About It")} placeholder={t("Owes him money")} value={link.note ?? ""} ear={ear} onWrite={(note) => edit((draft) => updateRelation(draft, link.id, { note }), `link:${link.id}`)} />
          </div>
        );
      })}
      <label className="fill">
        <span>{t("Link With")}</span>
        <select value="" onChange={(event) => event.target.value && edit((draft) => addRelation(draft, entry.id, event.target.value).project)}>
          <option value="">{t("Choose Who or What")}</option>
          {others.map((item) => <option key={item.id} value={item.id}>{item.name.trim() || t("Unnamed")}</option>)}
        </select>
      </label>
    </section>
  );
}

/** A labeled box that grows with its words, and takes dictation when it is the one last tapped. */
export function Fill({ id, label, placeholder, value, big, ear, onWrite }: { id: string; label: string; placeholder?: string; value: string; big?: boolean; ear: Ear; onWrite: (text: string) => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const partial = usePartial();
  const heard = ear.at === id;
  const live = useLiveText(box, value, heard ? partial : "", onWrite);
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    const field = box.current!;
    field.style.height = "0";
    field.style.height = `${field.scrollHeight + 1}px`;
    if (caret.current !== null) field.setSelectionRange(caret.current, caret.current);
    caret.current = null;
    if (heard) ear.voice.current = {
      hear: (text) => {
        const { from, to } = live.spot();
        const before = joinSpoken(value.slice(0, from), text);
        const after = value.slice(to);
        caret.current = before.length;
        onWrite(before + (/^\S/.test(after) && /\S$/.test(before) ? " " : "") + after);
        field.scrollIntoView({ block: "nearest" });
      },
    };
  });
  return (
    <label className={big ? "fill big" : "fill"}>
      <span>{label}</span>
      <textarea id={id} ref={box} rows={1} placeholder={placeholder} autoCapitalize="sentences" value={live.value} onFocus={() => ear.tap(id)} onChange={(event) => live.onChange(event.target.value)} />
    </label>
  );
}
