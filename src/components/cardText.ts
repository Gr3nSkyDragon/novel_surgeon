import type { MouseEvent } from "react";

/**
 * A card that is dragged from anywhere, words included. Its text boxes (class
 * `card-text`) let the pointer through to the card until they are being typed
 * in; a click on one, rather than a drag, starts typing where it was clicked.
 */
export function typeWhereClicked(event: MouseEvent<HTMLElement>): void {
  const { clientX: x, clientY: y, currentTarget: card } = event;
  if ((event.target as Element).closest("button, input, textarea, select, label")) return;
  const field = [...card.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(".card-text")].find((element) => {
    const box = element.getBoundingClientRect();
    return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  });
  if (!field) return;
  field.focus({ preventScroll: true });
  const spot = document.caretPositionFromPoint?.(x, y);
  const at = spot?.offsetNode === field ? spot.offset : field.value.length;
  field.setSelectionRange(at, at);
}
