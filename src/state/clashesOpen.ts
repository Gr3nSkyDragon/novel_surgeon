/** Whether the paragraphs changed on both the desktop and the phone are being gone through. */
let open = false;
const listeners = new Set<() => void>();
const set = (next: boolean) => {
  open = next;
  for (const listener of listeners) listener();
};
export const openClashes = () => set(true);
export const closeClashes = () => set(false);
export const clashesOpen = {
  get: () => open,
  subscribe: (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener)),
};
