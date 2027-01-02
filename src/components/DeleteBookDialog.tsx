import { t } from "../i18n";
import { createPortal } from "react-dom";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";

export function DeleteBookDialog({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  const studio = useStudio();
  return createPortal(
    <Dialog title={t("Delete “{title}”?", { title })} onClose={onClose}>
      <p className="muted">{t("You can restore it from Deleted.")}</p>
      <div className="dialog-actions">
        <button type="button" className="ghost" autoFocus onClick={onClose}>
          {t("Keep it")}
        </button>
        <button
          type="button"
          className="danger"
          onClick={() => {
            onClose();
            void studio.deleteProject(id);
          }}
        >
          {t("Move to Deleted")}
        </button>
      </div>
    </Dialog>,
    document.body,
  );
}
