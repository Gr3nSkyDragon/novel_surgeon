import { t, tn } from "../i18n";
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { fillIn, proposeNames, proposeRest, withNames, type NameChoice, type NamePick } from "../model/autofill";
import { entryById, ENTRY_KINDS, type EntryKind } from "../model/bible";
import { bookText, mentionContext } from "../model/bibleMentions";
import { relationKind } from "../model/relations";
import { sceneLine } from "../model/scenes";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";

/** Opens the dialog. Off until there is something written to read. */
export function AutofillButton({ label, className }: { label: string; className?: string }) {
  const studio = useStudio();
  const [open, setOpen] = useState(false);
  const written = Object.values(studio.texts).some((text) => text.trim());
  return (
    <>
      <button type="button" className={className} disabled={!written} title={written ? t("Characters, places, scenes and relationships, found in what you’ve written") : t("Write something first")} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && <AutofillDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** Past this many, a group's rows come a page at a time. */
const PAGE = 60;

type Row = { key: string; on: boolean; body: ReactNode; side?: ReactNode; title?: string };

/** What the manuscript says about its own people, places and scenes, to keep or drop before any of it goes in. */
function AutofillDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  // Read once: the book can't be written in while this is open.
  const [project] = useState(studio.project!);
  const [texts] = useState(studio.texts);
  const [names, setNames] = useState<NamePick[] | null>(null);
  /** Rows switched from how they were offered. */
  const [flipped, setFlipped] = useState<Set<string>>(new Set());
  /** A kind picked by hand, or "=" and the id of the one it is the same as. */
  const [kinds, setKinds] = useState<Record<string, string>>({});
  const [narrator, setNarrator] = useState("");
  // Let the dialog show before the reading starts, which takes a moment for a long book.
  useEffect(() => {
    const timer = window.setTimeout(() => setNames(proposeNames(project, bookText(project, texts))), 30);
    return () => window.clearTimeout(timer);
  }, [project, texts]);

  const isOn = (key: string, offered: boolean) => offered !== flipped.has(key);
  const keptNames = (names ?? []).filter((pick) => isOn(pick.id, !!pick.entry || pick.found.sure));
  const kindOf = (pick: NamePick) => kinds[pick.id] ?? pick.entry?.kind ?? pick.found.kind;
  const choices = JSON.stringify([keptNames.map((pick) => [pick.id, kindOf(pick)]), narrator]);
  const settled = useDeferredValue(choices);
  const rest = useMemo(() => {
    if (!names) return null;
    const [kept, teller] = JSON.parse(settled) as [[string, string][], string];
    const made = new Map(kept);
    const choose = ({ id }: NamePick): NameChoice => {
      const kind = made.get(id);
      return !kind ? null : kind.startsWith("=") ? { sameAs: kind.slice(1) } : { kind: kind as EntryKind };
    };
    return proposeRest(withNames(project, names, choose), texts, made.has(teller) || entryById(project, teller) ? teller : undefined);
  }, [names, settled, project, texts]);

  const toggle = (rows: Row[], on: boolean) =>
    setFlipped((old) => {
      const next = new Set(old);
      for (const row of rows) {
        if (row.on === on) continue;
        if (next.has(row.key)) next.delete(row.key);
        else next.add(row.key);
      }
      return next;
    });

  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title.trim() || t("Untitled")]));
  const people = [...(names ?? []).filter((pick) => keptNames.includes(pick) && kindOf(pick) === "character")];
  const nameRow = (pick: NamePick): Row => {
    const { found, entry } = pick;
    const on = keptNames.includes(pick);
    const kind = kindOf(pick);
    const seen = mentionContext(found.first);
    const others = [...people.filter((item) => item.id !== pick.id).map((item) => ({ id: item.id, name: item.found.name })), ...(project.bible?.entries ?? []).filter((item) => !people.some((other) => other.id === item.id)).map((item) => ({ id: item.id, name: item.name.trim() || t("Unnamed") }))];
    return {
      key: pick.id,
      on,
      title: `${seen.before}${seen.name}${seen.after}`,
      body: entry ? (
        <>
          <strong>{entry.name}</strong> <span className="muted small">{t("is also called {newAliases}", { newAliases: pick.newAliases.join(", ") })}</span>
        </>
      ) : (
        <>
          <strong>{found.name}</strong> <span className="muted small">{[found.aliases.join(", "), t("{count} times in {chapters}", { count: found.count.toLocaleString(), chapters: tn(found.chapters, "one chapter", "{chapters} chapters", { chapters: found.chapters }) })].filter(Boolean).join(" · ")}</span>
        </>
      ),
      side: entry ? undefined : (
        <select value={kind} disabled={!on} aria-label={t("What {name} is", { name: found.name })} onChange={(event) => setKinds({ ...kinds, [pick.id]: event.target.value })}>
          {ENTRY_KINDS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
          {others.length > 0 && (
            <optgroup label={t("Another name for")}>
              {others.slice(0, 40).map((item) => (
                <option key={item.id} value={`=${item.id}`}>
                  {item.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      ),
    };
  };
  const worldly = (pick: NamePick) => (pick.entry?.kind ?? pick.found.kind) !== "character";
  const label = (id: string) => (rest && entryById(rest.project, id)?.name.trim()) || t("Unnamed");
  const groups: { id: string; label: string; hint?: string; rows: Row[]; top?: ReactNode }[] = [
    { id: "people", label: t("Characters"), rows: (names ?? []).filter((pick) => !worldly(pick)).map(nameRow) },
    { id: "world", label: t("World"), rows: (names ?? []).filter(worldly).map(nameRow) },
    {
      id: "scenes",
      label: t("Scenes"),
      hint: t("in the Outline"),
      top: rest && (rest.needsNarrator || narrator) && people.length > 0 && (
        <label className="autofill-teller">
          <span>{t("Parts are told by an “I”. Who is it?")}</span>
          <select value={narrator} onChange={(event) => setNarrator(event.target.value)}>
            <option value="">{t("Not said")}</option>
            {people.map((pick) => (
              <option key={pick.id} value={pick.id}>
                {pick.entry?.name ?? pick.found.name}
              </option>
            ))}
          </select>
        </label>
      ),
      rows: (rest?.scenes ?? []).map((pick) => ({
        key: pick.key,
        on: isOn(pick.key, true),
        body: (
          <>
            <span className="muted small autofill-where">
              {titles.get(pick.chapterId)}
              {pick.scene > 0 || rest!.scenes.some((item) => item.chapterId === pick.chapterId && item.scene > 0) ? t(", scene {scene}", { scene: pick.scene + 1 }) : ""}
              {pick.text ? ` · ${pick.text}` : ""}
            </span>
            {sceneLine(rest!.project, { id: "", text: "", scene: pick.details })}
          </>
        ),
      })),
    },
    {
      id: "relations",
      label: t("Relationships"),
      rows: (rest?.relations ?? []).map((pick) => ({
        key: pick.key,
        on: isOn(pick.key, pick.sure),
        body: (
          <>
            <strong>
              {label(pick.from)} & {label(pick.to)}
            </strong>{" "}
            <span className="muted small">
              {relationKind(pick.kind).label} · {pick.why}
            </span>
          </>
        ),
      })),
    },
    { id: "overview", label: t("Overview"), rows: (rest?.overview ?? []).map((pick) => ({ key: pick.key, on: isOn(pick.key, true), body: <><span className="muted small autofill-where">{pick.label}</span>{pick.value}</> })) },
  ];
  const taken = groups.reduce((sum, group) => sum + group.rows.filter((row) => row.on).length, 0);
  const apply = () => {
    if (!rest) return;
    const skipped = new Set(groups.flatMap((group) => group.rows.filter((row) => !row.on).map((row) => row.key)));
    const filled = fillIn(rest, skipped);
    studio.changeProject(() => filled, { label: t("filling in from the manuscript") });
    onClose();
    studio.notify(t("Filled in from the manuscript"), { action: { label: t("Undo"), run: studio.undo } });
  };
  const found = groups.some((group) => group.rows.length);
  return (
    <Dialog title={t("Fill in from the manuscript")} className="stack-dialog split-dialog rename-dialog" onClose={onClose}>
      <p className="muted small">{t("Untick what’s wrong. What you’ve filled in stays.")}</p>
      <div className="rename-places">
        {!names || !rest ? (
          <p className="muted small">{t("Reading the manuscript…")}</p>
        ) : found ? (
          groups.map((group) => (group.rows.length ? <Group key={group.id} {...group} onToggle={toggle} /> : null))
        ) : (
          <p className="muted small" data-tour="nothing-found">{t("Nothing new to fill in.")}</p>
        )}
      </div>
      <div className="row">
        <button type="button" className="primary" data-tour="fill-in" disabled={!taken || settled !== choices} onClick={apply}>
          {taken ? tn(taken, "Fill in {taken} thing", "Fill in {taken} things", { taken: taken.toLocaleString() }) : t("Fill in")}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          {t("Cancel")}
        </button>
      </div>
    </Dialog>
  );
}

function Group({ label, hint, rows, top, onToggle }: { label: string; hint?: string; rows: Row[]; top?: ReactNode; onToggle: (rows: Row[], on: boolean) => void }) {
  const [room, setRoom] = useState(PAGE);
  const [open, setOpen] = useState(label === t("Characters"));
  const on = rows.filter((row) => row.on).length;
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <input
          type="checkbox"
          aria-label={t("All {label}", { label: label.toLowerCase() })}
          checked={on === rows.length}
          ref={(box) => {
            if (box) box.indeterminate = on > 0 && on < rows.length;
          }}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => onToggle(rows, event.target.checked)}
        />
        <strong>{label}</strong>
        <span className="muted small">
          {on === rows.length ? rows.length.toLocaleString() : t("{on} of {rows}", { on: on.toLocaleString(), rows: rows.length.toLocaleString() })}
          {hint && ` · ${hint}`}
        </span>
      </summary>
      {open && top}
      {open &&
        rows.slice(0, room).map((row) => (
          <div key={row.key} className="autofill-row" title={row.title}>
            <label className="rename-hit">
              <input type="checkbox" checked={row.on} onChange={(event) => onToggle([row], event.target.checked)} />
              <span>{row.body}</span>
            </label>
            {row.side}
          </div>
        ))}
      {rows.length > room && (
        <button type="button" className="link-button small" onClick={() => setRoom(room + PAGE)}>
          {t("Show more")}
        </button>
      )}
    </details>
  );
}
