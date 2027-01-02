import { t } from "../i18n";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { bible, byName } from "../model/bible";
import { familyTree, printTree, setTreeLook, treePlace, treeSvg, type TreeInk, type TreePlace } from "../model/familyTree";
import { addRelation, chooseRelation, relationsOf } from "../model/relations";
import type { Project } from "../model/types";
import { drawSvg, toBlob } from "../state/mapArt";
import { saveBlob, useStudio } from "../state/studio";
import { MinusIcon, PlusIcon } from "./Icons";

/** On screen, it goes by the desk's own colors. */
const DESK: TreeInk = { paper: "", card: "var(--raised)", ink: "var(--text)", muted: "var(--muted)", line: "var(--tree-line)" };

/** The Story Bible's Family tree tab. */
export function FamilyTreeView({ onOpen }: { onOpen: (id: string) => void }) {
  const studio = useStudio();
  const project = studio.project!;
  const look = project.bible?.tree ?? {};
  const [zoom, setZoom] = useState(1);
  const stage = useRef<HTMLDivElement>(null);
  const tree = useMemo(() => familyTree(project), [project.bible]); // eslint-disable-line react-hooks/exhaustive-deps
  const svg = useMemo(() => treeSvg(tree, DESK, true), [tree]);
  // A wide tree opens whole, unless its names would be too small to read.
  useLayoutEffect(() => setZoom(Math.min(1, Math.max(0.5, (stage.current?.clientWidth ?? tree.width) / tree.width))), [look.by]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (recipe: (draft: Project) => Project, label: string) => studio.changeProject(recipe, { label });
  const save = async (kind: "svg" | "png") => {
    const name = t("{replace} family tree.{kind}", { replace: project.title.replace(/[\\/:*?"<>|]/g, "").trim() || t("Book"), kind });
    const drawn = treeSvg(tree);
    try {
      saveBlob(name, kind === "svg" ? new Blob([drawn], { type: "image/svg+xml" }) : await toBlob(await drawSvg(drawn, Math.min(8000, Math.max(tree.width, tree.height) * 3)), "image/png"));
    } catch {
      studio.notify(t("The family tree could not be saved as a picture."), { tone: "error" });
    }
  };
  const chosen = (target: EventTarget) => (target as Element).closest("[data-entry]")?.getAttribute("data-entry");
  return (
    <div className="family-page">
      <div className="family-tools">
        <div className="segmented" role="group" aria-label={t("Arranged by")}>
          <button type="button" className={look.by ? "" : "on"} aria-pressed={!look.by} onClick={() => change((draft) => setTreeLook(draft, { by: undefined }), t("the family tree"))}>
            {t("Generations")}
          </button>
          <button type="button" className={look.by ? "on" : ""} aria-pressed={!!look.by} title={t("By the group each is a member of, or their subgroup")} onClick={() => change((draft) => setTreeLook(draft, { by: "houses" }), t("the family tree"))}>
            {t("Houses and factions")}
          </button>
        </div>
        <label className="toggle-line small-toggle">
          <input type="checkbox" checked={!!look.ties} onChange={(event) => change((draft) => setTreeLook(draft, { ties: event.target.checked || undefined }), t("the family tree"))} />
          <span className="switch" aria-hidden="true" />
          <span>{t("Loves and rivals")}</span>
        </label>
        <span className="family-tools-end">
          {project.kind !== "screenplay" && (
            <label className="bible-inline">
              <span>{t("Print")}</span>
              <select value={treePlace(project)} onChange={(event) => change((draft) => printTree(draft, event.target.value as TreePlace), t("the printed family tree"))}>
                <option value="no">{t("Not in the book")}</option>
                <option value="front">{t("At the front, with the maps")}</option>
                <option value="back">{t("At the back")}</option>
              </select>
            </label>
          )}
          <button type="button" className="ghost small" disabled={!tree.cards.length} onClick={() => void save("png")}>
            {t("Save as PNG")}
          </button>
          <button type="button" className="ghost small" disabled={!tree.cards.length} onClick={() => void save("svg")}>
            {t("Save as SVG")}
          </button>
        </span>
      </div>
      <AddTie project={project} change={change} />
      {tree.cards.length ? (
        <div className="family-stage">
          <div className="family-scroll" ref={stage}>
            <div
              className="family-tree"
              style={{ width: tree.width * zoom }}
              onClick={(event) => {
                const id = chosen(event.target);
                if (id) onOpen(id);
              }}
              onKeyDown={(event) => {
                const id = (event.key === "Enter" || event.key === " ") && chosen(event.target);
                if (!id) return;
                event.preventDefault();
                onOpen(id);
              }}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </div>
          <div className="family-zoom" role="group" aria-label={t("Zoom")}>
            <button type="button" className="ghost icon-button" aria-label={t("Zoom out")} title={t("Zoom out")} disabled={zoom <= 0.3} onClick={() => setZoom(Math.max(0.3, zoom / 1.25))}>
              <MinusIcon size={15} />
            </button>
            <button type="button" className="ghost icon-button" aria-label={t("Zoom in")} title={t("Zoom in")} disabled={zoom >= 2} onClick={() => setZoom(Math.min(2, zoom * 1.25))}>
              <PlusIcon size={15} />
            </button>
          </div>
        </div>
      ) : (
        <p className="muted bible-hint bible-entry-empty">{bible(project).entries.filter((entry) => entry.kind === "character").length < 2 ? t("Add two characters, then say how they’re related here.") : t("Say who is whose parent or spouse, and the tree draws itself.")}</p>
      )}
    </div>
  );
}

/** "Mara is the parent of Tobias", in three choices. */
function AddTie({ project, change }: { project: Project; change: (recipe: (draft: Project) => Project, label: string) => void }) {
  const [one, setOne] = useState("");
  const [how, setHow] = useState<"parent" | "spouse" | "member">("parent");
  const [other, setOther] = useState("");
  const entries = bible(project).entries.filter((entry) => entry.name.trim()).sort(byName);
  const people = entries.filter((entry) => entry.kind === "character");
  if (people.length < 2) return null;
  const others = (how === "member" ? entries.filter((entry) => entry.kind === "group") : people).filter((entry) => entry.id !== one);
  const options = (list: typeof entries) =>
    list.map((entry) => (
      <option key={entry.id} value={entry.id}>
        {entry.name}
      </option>
    ));
  return (
    <form
      className="family-add"
      onSubmit={(event) => {
        event.preventDefault();
        change((draft) => {
          // Two people who have a looser link already, such as family, get this one beside it.
          const added = addRelation(draft, one, other, how);
          const link = relationsOf(added.project).find((item) => item.id === added.id);
          return how === "parent" && link ? chooseRelation(added.project, link, one, "child") : added.project;
        }, t("a relationship"));
        setOther("");
      }}
    >
      <select value={one} aria-label={t("Who")} onChange={(event) => setOne(event.target.value)}>
        <option value="">{t("Someone")}</option>
        {options(people)}
      </select>
      <select
        value={how}
        aria-label={t("How they are related")}
        onChange={(event) => {
          setHow(event.target.value as typeof how);
          setOther("");
        }}
      >
        <option value="parent">{t("is the parent of")}</option>
        <option value="spouse">{t("is married to")}</option>
        <option value="member">{t("is a member of")}</option>
      </select>
      <select value={others.some((entry) => entry.id === other) ? other : ""} aria-label={t("Whom")} onChange={(event) => setOther(event.target.value)}>
        <option value="">{how === "member" ? (others.length ? t("A group") : t("No groups yet")) : t("Someone")}</option>
        {options(others)}
      </select>
      <button type="submit" className="ghost small" disabled={!one || !others.some((entry) => entry.id === other)}>
        <PlusIcon size={14} />{" "}{t("Add")}
      </button>
    </form>
  );
}
