import { t } from "../i18n";
import { useMemo, useSyncExternalStore } from "react";
import { clashesOf, settled, withoutClash, type Clash, type Side } from "../model/clashes";
import { compareProse } from "../model/compare";
import { settleTyping } from "../state/caret";
import { clashesOpen, closeClashes } from "../state/clashesOpen";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { Row } from "./Snapshots";

/** Paragraphs written differently on the desktop and on the phone, to choose between. */
export function ClashesDialog() {
  const open = useSyncExternalStore(clashesOpen.subscribe, clashesOpen.get);
  const studio = useStudio();
  const { project } = studio;
  const clashes = project ? clashesOf(project) : [];
  if (!open || !project || !clashes.length) return null;
  const choose = (clash: Clash, side: Side) => {
    settleTyping();
    if (clashes.length === 1) closeClashes();
    const text = studio.texts[clash.chapterId] ?? "";
    const next = settled(text, clash, side);
    if (next === text) studio.changeProject((book) => withoutClash(book, clash.id), { label: t("choosing a paragraph") });
    else studio.rewriteChapter(clash.chapterId, next, t("choosing a paragraph"), (book) => withoutClash(book, clash.id));
  };
  return (
    <Dialog title={t("Desktop or phone")} className="stack-dialog clashes-dialog" onClose={closeClashes}>
      <ul className="clashes">
        {clashes.map((clash) => (
          <li key={clash.id}>
            <div className="clash-head">
              <strong>{project.chapters.find((chapter) => chapter.id === clash.chapterId)?.title || t("Untitled chapter")}</strong>
              {clash.mine && clash.theirs && (
                <button type="button" className="ghost small" onClick={() => choose(clash, "both")}>
                  {t("Keep both")}
                </button>
              )}
            </div>
            <Sides clash={clash} onPick={(side) => choose(clash, side)} />
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

/** The two versions beside each other, each with its own words marked. */
export function Sides({ clash: { mine, theirs }, names = ["Desktop", "Phone"], picked, onPick }: { clash: Clash; names?: [string, string]; /** The one chosen so far, where the choice can still change. */ picked?: Side; onPick: (side: Side) => void }) {
  const { rows } = useMemo(() => compareProse(mine, theirs), [mine, theirs]);
  const side = (name: string, id: "mine" | "theirs", without: "gone" | "new") => {
    const text = id === "mine" ? mine : theirs;
    return (
      <button type="button" className={picked === id ? "clash-side on" : "clash-side"} aria-pressed={picked && picked === id} onClick={() => onPick(id)}>
        <span className="muted small">{name}</span>
        <span className="compare-text">{text ? rows.map((row, index) => row.op !== without && <Row key={index} row={{ ...row, pieces: row.pieces.filter((piece) => piece.op !== without).map((piece) => (piece.op === "same" ? piece : { ...piece, op: "new" })) }} />) : <em className="muted">{t("Deleted")}</em>}</span>
      </button>
    );
  };
  return (
    <div className="clash-sides">
      {side(names[0], "mine", "new")}
      {side(names[1], "theirs", "gone")}
    </div>
  );
}
