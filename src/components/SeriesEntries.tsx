import { t, tn, tx } from "../i18n";
import { useMemo, useState } from "react";
import { ENTRY_KINDS, type Entry } from "../model/bible";
import { spelledOut } from "../model/entryTypes";
import { bringEntry, counterpart, seriesFields, readField, sharedEntries, type SharedEntry } from "../model/series";
import { createId } from "../model/ids";
import type { Project } from "../model/types";
import { libraryStore } from "../storage/library";
import { openSeries, useSiblings, type Siblings } from "../state/series";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { BooksIcon } from "./Icons";

/** What the rest of the series has that this book's Story Bible doesn't, one of each. */
function missing(project: Project, siblings: Siblings, characters: boolean): SharedEntry[] {
  return sharedEntries(siblings.books.map((book) => ({ ...book, texts: {} }))).filter(
    (group) => (group.kind === "character") === characters && group.places[0].entry.name.trim() && !group.places.some((place) => counterpart(place.entry, project)),
  );
}

/** On the Characters and World lists: brings in people and places the other books of the shelf already have. */
export function FromTheSeries({ project, characters }: { project: Project; characters: boolean }) {
  const siblings = useSiblings();
  const [open, setOpen] = useState(false);
  const count = useMemo(() => (siblings ? missing(project, siblings, characters).length : 0), [project, siblings, characters]);
  if (!siblings || !count) return null;
  return (
    <>
      <button type="button" className="link-button small from-series" onClick={() => setOpen(true)}>
        <BooksIcon size={14} /> {tx("{count} more in “{name}”", { count, name: siblings.shelf.name })}
      </button>
      {open && <BringDialog project={project} siblings={siblings} characters={characters} onClose={() => setOpen(false)} />}
    </>
  );
}

function BringDialog({ project, siblings, characters, onClose }: { project: Project; siblings: Siblings; characters: boolean; onClose: () => void }) {
  const studio = useStudio();
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const groups = missing(project, siblings, characters);
  const titles = new Map(siblings.books.map((book) => [book.id, book.title]));
  const bring = async () => {
    setBusy(true);
    const taken = groups.filter((group) => chosen.has(group.key)).map((group) => ({ group, book: siblings.books.find((book) => book.id === group.places[group.places.length - 1].bookId)! }));
    // Pictures come first, so the entry never points at one this book doesn't have.
    for (const { group, book } of taken) {
      const { entry } = group.places[group.places.length - 1];
      for (const path of [entry.picture, ...(entry.images ?? [])]) {
        const bytes = path && (await libraryStore(book.listed).readBytes(path).catch(() => null));
        const type = path?.split(".").pop();
        if (bytes) await studio.storeImage(bytes, `image/${type === "jpg" ? "jpeg" : type}`);
      }
    }
    studio.changeProject(
      (current) =>
        taken.reduce((next, { group, book }) => {
          const { entry } = group.places[group.places.length - 1];
          return bringEntry(next, book.project, entry, entry.seriesId ?? createId("series")).project;
        }, current),
      { label: taken.length === 1 ? t("bringing in an entry") : t("bringing in entries") },
    );
    onClose();
    studio.notify(tn(taken.length, "Added {name}", "Added {taken} entries", { name: taken[0].group.name, taken: taken.length }), { action: { label: t("Undo"), run: studio.undo } });
  };
  return (
    <Dialog title={t("From “{name}”", { name: siblings.shelf.name })} className="stack-dialog series-bring" onClose={onClose}>
      <p className="muted small">{t("Their pages come from the last book they’re in.")}</p>
      <div className="series-bring-list">
        {ENTRY_KINDS.map((kind) => {
          const here = groups.filter((group) => group.kind === kind.id);
          if (!here.length) return null;
          return (
            <div key={kind.id}>
              {!characters && <h3>{kind.plural}</h3>}
              {here.map((group) => (
                <label key={group.key} className="check-line">
                  <input
                    type="checkbox"
                    checked={chosen.has(group.key)}
                    onChange={(event) => {
                      const next = new Set(chosen);
                      if (event.target.checked) next.add(group.key);
                      else next.delete(group.key);
                      setChosen(next);
                    }}
                  />
                  <span>
                    <strong>{group.name}</strong>
                    <span className="muted small"> {group.places.map((place) => titles.get(place.bookId)).join(", ")}</span>
                  </span>
                </label>
              ))}
            </div>
          );
        })}
      </div>
      <div className="row">
        <button type="button" className="primary" disabled={!chosen.size || busy} onClick={() => void bring()}>
          {chosen.size ? t("Add {size} to this book", { size: chosen.size }) : t("Add to this book")}
        </button>
        <button type="button" className="ghost" onClick={() => setChosen(new Set(groups.map((group) => group.key)))}>
          {t("Choose all")}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          {t("Cancel")}
        </button>
      </div>
    </Dialog>
  );
}

/** On an entry's page: which other books of the series have it, and whether they say something else. */
export function AlsoIn({ entry }: { entry: Entry }) {
  const studio = useStudio();
  const siblings = useSiblings();
  if (!siblings || !studio.libraryId) return null;
  const twins = siblings.books.flatMap((book) => {
    const twin = counterpart(entry, book.project);
    return twin ? [{ book, twin: spelledOut(book.project, twin) }] : [];
  });
  if (!twins.length) return null;
  const here = spelledOut(studio.project!, entry);
  const differs = seriesFields([here, ...twins.map((item) => item.twin)]).filter((field) => new Set([here, ...twins.map((item) => item.twin)].map((item) => readField(item, field.key).trim()).filter(Boolean)).size > 1);
  return (
    <p className="muted small also-in">
      <BooksIcon size={14} />{" "}{tx("Also in {map}{differs}", { map: twins.map((item) => item.book.title).join(", "), differs: differs.length > 0 && tn(differs.length, " · {differs} detail differs", " · {differs} details differ", { differs: differs.length }) })}{" "}
      <button type="button" className="link-button" onClick={() => void toSeries(studio, siblings.shelf.id, entry.id)}>
        {t("See the series")}
      </button>
    </p>
  );
}

/** Leaves the open book for its series' page. */
export async function toSeries(studio: { libraryId: string | null; project: Project | null; closeProject: () => Promise<void> }, shelfId: string, entryId?: string): Promise<void> {
  const { libraryId: id, project } = studio;
  if (!id || !project) return;
  // Asked for first, so the library never shows in between.
  openSeries({ shelfId, from: { id, title: project.title }, ...(entryId ? { entry: { bookId: id, entryId } } : {}) });
  await studio.closeProject();
}
