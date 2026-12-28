/** Opening a board from anywhere. The Board page may not be showing yet, so the one asked for waits until it is. */
const EVENT = "novel-surgeon:open-board";
let pending: string | null = null;

export function requestBoard(id: string): void {
  pending = id;
  window.dispatchEvent(new Event(EVENT));
}

export function takeBoard(): string | null {
  const id = pending;
  pending = null;
  return id;
}

export function onBoardRequest(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
