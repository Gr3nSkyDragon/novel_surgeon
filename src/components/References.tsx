import { t } from "../i18n";
import { useEffect, useState } from "react";
import { addImages, removeImage } from "../model/bible";
import type { Project } from "../model/types";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { PlusIcon } from "./Icons";
import { fitted } from "./Portrait";

/** Pictures to look at while writing: an actor, a coat, a street. At the bottom of a Story Bible page; `entryId` is null for the Overview. */
export function References({ entryId, images = [], of, change }: { entryId: string | null; images?: string[]; of: string; change: (recipe: (draft: Project) => Project, label: string) => void }) {
  const studio = useStudio();
  const [over, setOver] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const at = open ? images.indexOf(open) : -1;
  const step = (by: number) => setOpen(images[(at + by + images.length) % images.length]);
  const take = async (files: File[]) => {
    const paths: string[] = [];
    let failed = 0;
    for (const file of files) {
      try {
        const { bytes, mime } = await fitted(file);
        const path = await studio.storeImage(bytes, mime);
        if (path) paths.push(path);
      } catch {
        failed += 1;
      }
    }
    if (paths.length) change((draft) => addImages(draft, entryId, paths), paths.length > 1 ? t("reference images") : t("a reference image"));
    if (failed) studio.notify(failed === files.length ? t("Couldn’t read that picture. Try another.") : t("{failed} of {files} pictures couldn’t be read.", { failed, files: files.length }));
  };
  useEffect(() => {
    if (at < 0) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") step(-1);
      if (event.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <section
      className={`bible-entry-section references${over ? " over" : ""}`}
      aria-label={t("Reference images")}
      onDragOver={(event) => {
        if (![...event.dataTransfer.types].includes("Files")) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        void take([...event.dataTransfer.files]);
      }}
    >
      <h3>{t("Reference images")}</h3>
      <div className="reference-grid">
        {images.map((path, index) => (
          <button key={path} type="button" className="reference" aria-label={t("Open reference image {index}", { index: index + 1 })} onClick={() => setOpen(path)}>
            {studio.assetUrls[path] ? <img src={studio.assetUrls[path]} alt="" loading="lazy" draggable={false} /> : <span className="muted small">{t("Missing")}</span>}
          </button>
        ))}
        <label className="reference reference-add" title={t("Add pictures, or drop them here")}>
          <PlusIcon size={16} />
          <span>{t("Add")}</span>
          <input
            type="file"
            accept="image/*"
            multiple
            aria-label={t("Add reference images to {of}", { of })}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              void take(files);
            }}
          />
        </label>
      </div>
      {open && at >= 0 && (
        <Dialog title={images.length > 1 ? t("Reference image {at} of {images}", { at: at + 1, images: images.length }) : t("Reference image")} className="reference-dialog" onClose={() => setOpen(null)}>
          <img src={studio.assetUrls[open]} alt={t("Reference image {at} of {of}", { at: at + 1, of })} />
          <div className="modal-actions reference-actions">
            <button
              type="button"
              className="ghost"
              onClick={() => {
                change((draft) => removeImage(draft, entryId, open), t("a reference image"));
                setOpen(images[at + 1] ?? images[at - 1] ?? null);
              }}
            >
              {t("Remove")}
            </button>
            {images.length > 1 && (
              <>
                <button type="button" onClick={() => step(-1)}>{t("Previous")}</button>
                <button type="button" onClick={() => step(1)}>{t("Next")}</button>
              </>
            )}
          </div>
        </Dialog>
      )}
    </section>
  );
}
