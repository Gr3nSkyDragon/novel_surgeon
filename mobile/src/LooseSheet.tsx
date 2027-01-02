import { t } from "../../src/i18n";
import { Sheet } from "./App";
import { Icon } from "./Icon";

export type PageRow = { id: string; name: string; about: string };

/** Under a page in the Scratchpad: which one it is, and the way to the others. */
export function LooseButton({ at, rows, onOpen }: { at: string; rows: PageRow[]; onOpen: () => void }) {
  return (
    <button type="button" className="which" aria-label={t("Loose Pages. Page {findIndex} of {rows} open", { findIndex: rows.findIndex(({ id }) => id === at) + 1, rows: rows.length })} onClick={onOpen}>
      <Icon name="pages" />
      {rows.findIndex(({ id }) => id === at) + 1}/{rows.length}
    </button>
  );
}

/** Every page the Scratchpad can show, to go from one to another. `keep` is the project's own page, which can't be deleted. */
export function LooseSheet({ at, rows, keep, onOpen, onDrop, onClose }: { at: string; rows: PageRow[]; keep?: string; onOpen: (id: string) => void; onDrop: (id: string, name: string) => void; onClose: () => void }) {
  return (
    <Sheet title={t("Loose Pages")} onClose={onClose}>
      <ul className="pages">
        {rows.map(({ id, name, about }) => (
          <li key={id} className={id === at ? "current" : ""}>
            <button type="button" aria-current={id === at || undefined} onClick={() => onOpen(id)}>
              {name}
              {about && <small>{about}</small>}
            </button>
            {id !== keep && (
              <button type="button" className="icon" aria-label={t("Delete {name}", { name })} onClick={() => onDrop(id, name)}>
                <Icon name="trash" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
