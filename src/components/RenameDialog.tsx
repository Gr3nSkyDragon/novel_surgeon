import { t, tn } from "../i18n";
import { Fragment, useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Entry } from "../model/bible";
import { RENAME_GROUPS, renameEverywhere, renameHits, suggestPairs, type NamePair, type RenameHit } from "../model/rename";
import { counterpart, type SeriesBook } from "../model/series";
import { applyEdits } from "../model/words";
import { BookDesk, inSeriesTurn, settleNames, settleSeries, stillOpen, useSiblings, type BookChange } from "../state/series";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { Toggle } from "./controls";
import { CloseIcon, PlusIcon } from "./Icons";

/** Past this many, a group's places come a page at a time. */
const PAGE = 150;

/** One book the name is changed in, and the entry it is there. */
export type RenamePlace = { book: SeriesBook; entry: Entry };

/** A book with an entry's names changed, everywhere but in the places skipped. */
export const renameIn = (entry: Entry, pairs: NamePair[], skipped: Set<string>): BookChange => (book) => {
  const { project, edits, count } = renameEverywhere(book.project, book.texts, entry, pairs, skipped);
  if (!count) return book;
  return settleNames({ project: project(book.project), texts: { ...book.texts, ...Object.fromEntries(Object.entries(edits).map(([id, list]) => [id, applyEdits(book.texts[id] ?? "", list).text])) } });
};

/** Gives an entry a new name throughout the open book, and through the rest of its series if wanted, after showing every place it would change. */
export function RenameDialog({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const studio = useStudio();
  const siblings = useSiblings();
  const project = studio.project!;
  const [series, setSeries] = useState(true);
  const [desk, setDesk] = useState<BookDesk | null>(null);
  const shared = (siblings?.books ?? []).filter((book) => counterpart(entry, book.project));
  const names = shared.map((book) => book.title).join(", ");
  useEffect(() => {
    if (!shared.length) return;
    let gone = false;
    const next = new BookDesk(() => undefined, (message) => studio.notify(message, { tone: "error" }));
    // What was typed in this book a moment ago may still be on its way to them.
    void settleSeries()
      .then(() => next.load(shared.map((book) => book.listed)))
      .then(() => !gone && setDesk(next))
      .catch(() => undefined);
    return () => void (gone = true);
    // Read once, as the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names]);
  const others = useMemo(() => (desk && series ? desk.books.flatMap((book) => counterpart(entry, book.project) ?? []).map((twin, index) => ({ book: desk.books[index], entry: twin })) : []), [desk, series, entry]);
  const here = useMemo<RenamePlace>(() => ({ book: { id: "", title: project.title, project, texts: studio.texts }, entry }), [project, studio.texts, entry]);
  const places = useMemo(() => [here, ...others], [here, others]);
  const rename = (pairs: NamePair[], skipped: Map<string, Set<string>>) => {
    const count = studio.renameEntry(entry.id, pairs, skipped.get("") ?? new Set());
    const changes = new Map(others.map(({ book, entry: twin }) => [book.id, renameIn(twin, pairs, skipped.get(book.id) ?? new Set())]));
    const more = !!desk?.change(changes, t("the new name"), { backup: "asked" });
    onClose();
    if (desk && more) inSeriesTurn(studio.libraryId, () => desk.flush());
    if (!count && !more) return;
    studio.notify(more ? t("Renamed through the series") : t("Renamed in {x}", { x: tn(count, "one place", "{count} places", { count: count.toLocaleString() }) }), {
      action: {
        label: t("Undo"),
        run: () => {
          // On the series page by now, where the other books are open: Undo there does it.
          if (more && !stillOpen(studio.libraryId)) return;
          if (count) studio.undo();
          if (!more) return;
          desk!.undo();
          inSeriesTurn(studio.libraryId, () => desk!.flush());
        },
      },
    });
  };
  return (
    <RenamePlaces places={places} onRename={rename} onClose={onClose}>
      {shared.length > 0 && <Toggle checked={series} onChange={setSeries} label={t("Also in {names}", { names })} hint={!desk && series ? t("Reading…") : t("Backed up first.")} />}
    </RenamePlaces>
  );
}

/** The dialog itself, for one book or several. */
export function RenamePlaces({ places, onRename, onClose, children }: { places: RenamePlace[]; onRename: (pairs: NamePair[], skipped: Map<string, Set<string>>) => void; onClose: () => void; children?: ReactNode }) {
  const { entry } = places[0];
  const [name, setName] = useState(entry.name.trim());
  /** Spellings the writer has set themselves; the rest follow the new name. */
  const [own, setOwn] = useState<Record<string, string>>({});
  const [added, setAdded] = useState<NamePair[]>([]);
  /** Places left alone, each marked with its book. */
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const suggested = suggestAll(places, name).map((pair, index) => (index > 0 && pair.from in own ? { ...pair, to: own[pair.from] } : pair));
  const pairs = useDeferredValue(JSON.stringify([...suggested, ...added]));
  const found = useMemo(
    () => places.map(({ book, entry: here }) => ({ book, hits: renameHits(book.project, book.texts, here, JSON.parse(pairs) as NamePair[]).map((hit) => ({ ...hit, id: `${book.id}\n${hit.id}` })) })),
    [places, pairs],
  );
  const hits = found.flatMap((item) => item.hits);
  const taken = hits.filter((hit) => !skipped.has(hit.id)).length;
  const settled = pairs === JSON.stringify([...suggested, ...added]);
  const toggle = (ids: string[], on: boolean) =>
    setSkipped((old) => {
      const next = new Set(old);
      for (const id of ids) if (on) next.delete(id);
        else next.add(id);
      return next;
    });
  const rename = () => {
    const left = new Map(places.map(({ book }) => [book.id, new Set([...skipped].filter((id) => id.startsWith(`${book.id}\n`)).map((id) => id.slice(book.id.length + 1)))]));
    onRename(JSON.parse(pairs) as NamePair[], left);
  };
  return (
    <Dialog title={t("Rename “{name}” everywhere", { name: entry.name.trim() })} className="stack-dialog split-dialog rename-dialog" onClose={onClose}>
      <label className="front-field">
        <span>{t("New name")}</span>
        <input data-tour="new-name" autoFocus value={name} maxLength={300} onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />
      </label>
      {(suggested.length > 1 || added.length > 0) && (
        <div className="rename-pairs" role="group" aria-label={t("Other names")}>
          {suggested.slice(1).map((pair) => (
            <label key={pair.from}>
              <span>{pair.from}</span>
              <span aria-hidden="true">→</span>
              <input value={pair.to} aria-label={t("{from} becomes", { from: pair.from })} placeholder={t("Leave as it is")} onChange={(event) => setOwn({ ...own, [pair.from]: event.target.value })} />
            </label>
          ))}
          {added.map((pair, index) => {
            const edit = (patch: Partial<NamePair>) => setAdded(added.map((item, at) => (at === index ? { ...item, ...patch } : item)));
            return (
              <div key={index} className="rename-own">
                <input value={pair.from} placeholder={t("Another spelling")} aria-label={t("Another spelling")} onChange={(event) => edit({ from: event.target.value })} />
                <span aria-hidden="true">→</span>
                <input value={pair.to} placeholder={t("Becomes")} aria-label={t("Becomes")} onChange={(event) => edit({ to: event.target.value })} />
                <button type="button" className="icon-button" aria-label={t("Remove this spelling")} onClick={() => setAdded(added.filter((_, at) => at !== index))}>
                  <CloseIcon size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {suggested.length > 0 && (
        <button type="button" className="link-button small rename-add" onClick={() => setAdded([...added, { from: "", to: "" }])}>
          <PlusIcon size={12} />{" "}{t("Another spelling")}
        </button>
      )}
      {children}
      <div className="rename-places">
        {hits.length > 0 ? (
          found.map((item) => (
            <Fragment key={item.book.id}>
              {places.length > 1 && item.hits.length > 0 && <h3 className="rename-book">{item.book.title}</h3>}
              {RENAME_GROUPS.map((group) => {
                const here = item.hits.filter((hit) => hit.group === group.id);
                return here.length ? <Places key={group.id} label={group.label} hits={here} skipped={skipped} toggle={toggle} /> : null;
              })}
            </Fragment>
          ))
        ) : (
          <p className="muted small">{suggested.length ? t("Not found anywhere.") : t("Type the new name.")}</p>
        )}
      </div>
      {entry.say && taken > 0 && <p className="muted small">{t("Its pronunciation is cleared.")}</p>}
      <div className="row">
        <button type="button" className="primary" data-tour="rename-go" disabled={!taken || !settled} onClick={rename}>
          {taken ? t("Rename in {x}", { x: tn(taken, "1 place", "{taken} places", { taken: taken.toLocaleString() }) }) : t("Rename")}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          {t("Cancel")}
        </button>
      </div>
    </Dialog>
  );
}

/** The new name's other spellings, from every book: a nickname only one of them has changes too. */
function suggestAll(places: RenamePlace[], name: string): NamePair[] {
  const all = places.flatMap(({ book, entry }) => suggestPairs(book.project, { ...entry, name: places[0].entry.name }, name));
  return all.filter((pair, index) => all.findIndex((other) => other.from === pair.from) === index);
}

function Places({ label, hits, skipped, toggle }: { label: string; hits: RenameHit[]; skipped: Set<string>; toggle: (ids: string[], on: boolean) => void }) {
  const [room, setRoom] = useState(PAGE);
  const on = hits.filter((hit) => !skipped.has(hit.id)).length;
  return (
    <details open={hits.length <= 40}>
      <summary>
        <input
          type="checkbox"
          aria-label={t("All in {label}", { label })}
          checked={on === hits.length}
          ref={(box) => {
            if (box) box.indeterminate = on > 0 && on < hits.length;
          }}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => toggle(hits.map((hit) => hit.id), event.target.checked)}
        />
        <strong>{label}</strong>
        <span className="muted small">{on === hits.length ? hits.length.toLocaleString() : t("{on} of {hits}", { on: on.toLocaleString(), hits: hits.length.toLocaleString() })}</span>
      </summary>
      {hits.slice(0, room).map((hit) => (
        <label key={hit.id} className="rename-hit">
          <input type="checkbox" checked={!skipped.has(hit.id)} onChange={(event) => toggle([hit.id], event.target.checked)} />
          <span>
            <span className="muted small rename-where">{hit.where}</span>
            {hit.before}
            <del>{hit.found}</del> <ins>{hit.to}</ins>
            {hit.after}
          </span>
        </label>
      ))}
      {hits.length > room && (
        <button type="button" className="link-button small" onClick={() => setRoom(room + PAGE)}>
          {t("Show more")}
        </button>
      )}
    </details>
  );
}
