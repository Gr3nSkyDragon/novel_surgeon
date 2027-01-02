import { t } from "../i18n";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { useLayoutEffect, useRef, useState } from "react";
import { TRIM_GROUPS, type TrimSize } from "../model/exportPrint";
import { resolvePage } from "../model/pageStyle";
import { PICTURE_WIDTHS, cleanAlt, type Picture } from "../model/pictures";
import { useStudio } from "../state/studio";
import { pictureAt, setPicture } from "./picture";
import { useDismiss } from "./useDismiss";

/** Under a picture that is selected: where it goes, how large it is, and what ebooks and paper do with it. */
export function PictureCard({ editor }: { editor: Editor }) {
  const chosen = useEditorState({ editor, selector: ({ editor: page }) => (page.isDestroyed ? null : pictureAt(page)) });
  const [closed, setClosed] = useState<number | null>(null);
  const pos = chosen?.pos ?? null;
  useLayoutEffect(() => setClosed(null), [pos]);
  if (!chosen || closed === pos) return null;
  return <Card editor={editor} pos={chosen.pos} picture={chosen.node.attrs as Picture} onClose={() => setClosed(chosen.pos)} />;
}

function Card({ editor, pos, picture, onClose }: { editor: Editor; pos: number; picture: Picture; onClose: () => void }) {
  const { project, changeProject } = useStudio();
  const card = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const figure = () => editor.view.nodeDOM(pos) as HTMLElement | null;
  useDismiss(true, onClose, card);
  useLayoutEffect(() => {
    const place = () => {
      const box = figure()?.getBoundingClientRect();
      const size = card.current?.getBoundingClientRect();
      if (!box || !size) return;
      const top = box.bottom + 8 + size.height < window.innerHeight ? box.bottom + 8 : Math.max(8, box.top - 8 - size.height);
      const left = Math.min(Math.max(8, box.left + box.width / 2 - size.width / 2), window.innerWidth - size.width - 8);
      setAt((now) => (now && Math.abs(now.left - left) < 1 && Math.abs(now.top - top) < 1 ? now : { left, top }));
    };
    place();
    const scroller = editor.view.dom.closest(".page-scroll");
    scroller?.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      scroller?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  });
  const set = (change: Parameters<typeof setPicture>[2]) => setPicture(editor.view, pos, change);
  const page = resolvePage(project?.theme.page);
  const size = page.width === "print" ? (project?.print?.trim ?? "trade") : "";
  const resize = (trim: string) =>
    changeProject(
      (draft) => ({ ...draft, ...(trim ? { print: { ...draft.print, trim: trim as TrimSize } } : {}), theme: { ...draft.theme, page: { ...page, width: trim ? "print" : "medium" } } }),
      { label: t("the page size") },
    );
  return (
    <div ref={card} className="note-card picture-card" role="dialog" aria-label={t("Picture")} style={at ?? { left: 0, top: 0, visibility: "hidden" }}>
      <div className="row">
        <div className="segmented" role="group" aria-label={t("Place")}>
          {(["left", "center", "right"] as const).map((place) => (
            <button key={place} type="button" className={picture.place === place ? "on" : ""} aria-pressed={picture.place === place} onClick={() => set({ place })}>
              {place[0].toUpperCase() + place.slice(1)}
            </button>
          ))}
        </div>
        <button type="button" className="ghost small danger-text" onClick={() => editor.chain().focus().deleteSelection().run()}>
          {t("Remove")}
        </button>
      </div>
      <label>
        <span>{t("Width")}</span>
        <input type="range" min={PICTURE_WIDTHS.min} max={PICTURE_WIDTHS.max} value={picture.width} onChange={(event) => set({ width: Number(event.target.value) })} />
        <output>{picture.width}%</output>
      </label>
      <label>
        <span>{t("Shows")}</span>
        <input type="text" placeholder={t("For readers who can’t see it")} maxLength={300} defaultValue={picture.alt ?? ""} onBlur={(event) => cleanAlt(event.target.value) !== (picture.alt ?? "") && set({ alt: cleanAlt(event.target.value) || null })} onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()} />
      </label>
      <label title={t("Shows the page as wide as it prints, so words wrap where they will on paper")}>
        <span>{t("Page Size")}</span>
        <select value={size} onChange={(event) => resize(event.target.value)}>
          <option value="">{t("Screen")}</option>
          {TRIM_GROUPS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.sizes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {picture.place !== "center" && (
        <>
          <label className="picture-own">
            <input type="checkbox" checked={!picture.apart} onChange={(event) => set({ apart: event.target.checked ? null : true })} />
            {t("Wrap Words Around It")}
          </label>
          {!picture.apart && (
            <label className="picture-own">
              <input type="checkbox" checked={!!picture.scenes} onChange={(event) => set({ scenes: event.target.checked || null })} />
              {t("Wrap Scene Breaks Too")}
            </label>
          )}
        </>
      )}
      <label className="picture-own">
        <input type="checkbox" checked={!!picture.own} onChange={(event) => set({ own: event.target.checked || null })} />
        {t("Own Page in Ebooks")}
      </label>
    </div>
  );
}
