import { t, tn, tnx } from "../../src/i18n";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { addImages, removeImage } from "../../src/model/bible";
import type { Project } from "../../src/model/types";
import { Sheet } from "./App";
import { Icon } from "./Icon";
import { PictureSheet, type Shown } from "./PictureSheet";
import { keepPicture } from "./pictures";

/** The pictures at the bottom of a Story Bible page. `entryId` is null for the Overview. */
export function References({ entryId, images = [], shown: { pictures, ready }, edit }: { entryId: string | null; images?: string[]; shown: Shown; edit: (recipe: (book: Project) => Project) => void }) {
  const [picking, setPicking] = useState(false);
  const [trouble, setTrouble] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  // Photos take a moment to read, and the page may have changed by then.
  const latest = useRef(edit);
  latest.current = edit;
  const here = images.filter((path) => pictures[path]);
  const away = ready ? images.length - here.length : 0;
  const at = open ? here.indexOf(open) : -1;
  const take = async (_: File | undefined, files: File[]) => {
    setTrouble("");
    const kept: string[] = [];
    let problem = "";
    for (const file of files) {
      try {
        kept.push((await keepPicture(file)).picture);
      } catch (reason) {
        problem = (reason as Error).message;
      }
    }
    if (kept.length) latest.current((book) => addImages(book, entryId, kept));
    if (problem) setTrouble(files.length > 1 ? t("Some pictures weren't added. {problem}", { problem }) : problem);
    else if (files.length) setPicking(false);
  };
  return (
    <section>
      <h3>{t("Reference images")}</h3>
      <div className="references">
        {here.map((path, index) => (
          <button key={path} type="button" aria-label={t("Open reference image {index}", { index: index + 1 })} onClick={() => setOpen(path)}><img src={pictures[path]} alt="" /></button>
        ))}
        <button type="button" className="new" aria-label={t("Add reference images")} onClick={() => (setTrouble(""), setPicking(true))}><Icon name="plus" /></button>
      </div>
      {away > 0 && <p className="away">{tnx(away, "{x} on the desktop. To see it here, receive the book again and choose pictures.", "{x} on the desktop. To see them here, receive the book again and choose pictures.", { x: tn(away, "1 more is", "{away} more are", { away }) })}</p>}
      {picking && <PictureSheet title={t("Reference images")} many trouble={trouble} onPick={take} onClose={() => setPicking(false)} />}
      {open && at >= 0 && createPortal(
        <Sheet title={here.length > 1 ? t("Reference image {at} of {here}", { at: at + 1, here: here.length }) : t("Reference image")} onClose={() => setOpen(null)}>
          <img className="full" src={pictures[open]} alt={t("Reference image {at}", { at: at + 1 })} />
          <div className="actions">
            {here.length > 1 && <button type="button" onClick={() => setOpen(here[(at - 1 + here.length) % here.length])}>{t("Previous")}</button>}
            {here.length > 1 && <button type="button" onClick={() => setOpen(here[(at + 1) % here.length])}>{t("Next")}</button>}
            <button type="button" onClick={() => (edit((book) => removeImage(book, entryId, open)), setOpen(here[at + 1] ?? here[at - 1] ?? null))}>{t("Remove")}</button>
          </div>
        </Sheet>,
        document.body,
      )}
    </section>
  );
}
