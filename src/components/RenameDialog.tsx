import { useDeferredValue, useMemo, useState } from "react";
import type { Entry } from "../model/bible";
import { RENAME_GROUPS, renameHits, suggestPairs, type NamePair, type RenameHit } from "../model/rename";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { CloseIcon, PlusIcon } from "./Icons";

/** Past this many, a group's places come a page at a time. */
const PAGE = 150;

/** Gives an entry a new name throughout the book, after showing every place it would change. */
export function RenameDialog({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const studio = useStudio();
  const project = studio.project!;
  const [name, setName] = useState(entry.name.trim());
  /** Spellings the writer has set themselves; the rest follow the new name. */
  const [own, setOwn] = useState<Record<string, string>>({});
  const [added, setAdded] = useState<NamePair[]>([]);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const suggested = suggestPairs(project, entry, name).map((pair, index) => (index > 0 && pair.from in own ? { ...pair, to: own[pair.from] } : pair));
  const pairs = useDeferredValue(JSON.stringify([...suggested, ...added]));
  const hits = useMemo(() => renameHits(project, studio.texts, entry, JSON.parse(pairs) as NamePair[]), [project, studio.texts, entry, pairs]);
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
    const count = studio.renameEntry(entry.id, JSON.parse(pairs) as NamePair[], skipped);
    onClose();
    if (count) studio.notify(`Renamed in ${count === 1 ? "one place" : `${count.toLocaleString()} places`}`, { action: { label: "Undo", run: studio.undo } });
  };
  return (
    <Dialog title={`Rename “${entry.name.trim()}” everywhere`} className="stack-dialog split-dialog rename-dialog" onClose={onClose}>
      <label className="front-field">
        <span>New name</span>
        <input autoFocus value={name} maxLength={300} onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />
      </label>
      {(suggested.length > 1 || added.length > 0) && (
        <div className="rename-pairs" role="group" aria-label="Other names">
          {suggested.slice(1).map((pair) => (
            <label key={pair.from}>
              <span>{pair.from}</span>
              <span aria-hidden="true">→</span>
              <input value={pair.to} aria-label={`${pair.from} becomes`} placeholder="Leave as it is" onChange={(event) => setOwn({ ...own, [pair.from]: event.target.value })} />
            </label>
          ))}
          {added.map((pair, index) => {
            const edit = (patch: Partial<NamePair>) => setAdded(added.map((item, at) => (at === index ? { ...item, ...patch } : item)));
            return (
              <div key={index} className="rename-own">
                <input value={pair.from} placeholder="Another spelling" aria-label="Another spelling" onChange={(event) => edit({ from: event.target.value })} />
                <span aria-hidden="true">→</span>
                <input value={pair.to} placeholder="Becomes" aria-label="Becomes" onChange={(event) => edit({ to: event.target.value })} />
                <button type="button" className="icon-button" aria-label="Remove this spelling" onClick={() => setAdded(added.filter((_, at) => at !== index))}>
                  <CloseIcon size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {suggested.length > 0 && (
        <button type="button" className="link-button small rename-add" onClick={() => setAdded([...added, { from: "", to: "" }])}>
          <PlusIcon size={12} /> Another spelling
        </button>
      )}
      <div className="rename-places">
        {hits.length > 0 ? (
          RENAME_GROUPS.map((group) => {
            const here = hits.filter((hit) => hit.group === group.id);
            return here.length ? <Places key={group.id} label={group.label} hits={here} skipped={skipped} toggle={toggle} /> : null;
          })
        ) : (
          <p className="muted small">{suggested.length ? "Not found anywhere." : "Type the new name to see every place it will change."}</p>
        )}
      </div>
      {entry.say && taken > 0 && <p className="muted small">How it’s said is cleared, since it was for the old name.</p>}
      <div className="row">
        <button type="button" className="primary" disabled={!taken || !settled} onClick={rename}>
          {taken ? `Rename in ${taken === 1 ? "1 place" : `${taken.toLocaleString()} places`}` : "Rename"}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Dialog>
  );
}

function Places({ label, hits, skipped, toggle }: { label: string; hits: RenameHit[]; skipped: Set<string>; toggle: (ids: string[], on: boolean) => void }) {
  const [room, setRoom] = useState(PAGE);
  const on = hits.filter((hit) => !skipped.has(hit.id)).length;
  return (
    <details open={hits.length <= 40}>
      <summary>
        <input
          type="checkbox"
          aria-label={`All in ${label}`}
          checked={on === hits.length}
          ref={(box) => {
            if (box) box.indeterminate = on > 0 && on < hits.length;
          }}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => toggle(hits.map((hit) => hit.id), event.target.checked)}
        />
        <strong>{label}</strong>
        <span className="muted small">{on === hits.length ? hits.length.toLocaleString() : `${on.toLocaleString()} of ${hits.length.toLocaleString()}`}</span>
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
          Show more
        </button>
      )}
    </details>
  );
}
