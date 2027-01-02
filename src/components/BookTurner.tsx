import { t } from "../i18n";
import { ChevronLeftIcon, ChevronRightIcon } from "./Icons";
import { COVER_OPENING, lastOpening, openingLabel } from "../model/spreads";

/** Under the open book: turn a page, or slide through the whole of it. */
export function BookTurner({ opening, pages, cover, onTurn }: { opening: number; pages: number; cover: boolean; onTurn: (opening: number) => void }) {
  const first = cover ? COVER_OPENING : 0;
  const last = lastOpening(pages);
  const label = openingLabel(opening, pages);
  return (
    <div className="book-turner">
      <button type="button" className="ghost icon-button" aria-label={t("Previous Pages")} title={t("Previous Pages (←)")} disabled={opening <= first} onClick={() => onTurn(opening - 1)}>
        <ChevronLeftIcon size={18} />
      </button>
      <input type="range" min={first} max={last} step={1} value={opening} aria-label={t("Place in the Book")} aria-valuetext={label} onChange={(event) => onTurn(Number(event.target.value))} />
      <button type="button" className="ghost icon-button" aria-label={t("Next Pages")} title={t("Next Pages (→)")} disabled={opening >= last} onClick={() => onTurn(opening + 1)}>
        <ChevronRightIcon size={18} />
      </button>
      <span className="muted small book-turner-label" aria-live="polite">{label}</span>
    </div>
  );
}
