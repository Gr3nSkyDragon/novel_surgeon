import type { Light } from "../model/tutorial";

/** Finding what the tutorial lights up, and pressing it for the reader when they ask to be shown. */

export type Lit = { element: Element; light: Light; /** A window that is in the way. */ close?: true };

const onScreen = (element: Element) => {
  const { width, height } = element.getBoundingClientRect();
  return width > 0 && height > 0 && element.checkVisibility({ visibilityProperty: true });
};

/** The window on top, if one is open. */
export const topWindow = (): Element | null => [...document.querySelectorAll(".modal-back")].at(-1) ?? null;

function closeButton(over: Element): Lit | null {
  const element = over.querySelector('[aria-label^="Close"]');
  return element && { element, light: { at: "" }, close: true };
}

/** The first of these on the screen. `blocked` says that a window covers it, or that the way to it isn't there yet. */
export function findLit(lights: Light[]): { lit: Lit | null; blocked: boolean } {
  const over = topWindow();
  for (const light of lights) {
    const element = [...document.querySelectorAll(light.at)].find((item) => onScreen(item) && (!over || over.contains(item)));
    if (element) return { lit: { element, light }, blocked: false };
  }
  return { lit: null, blocked: !!over };
}

/** The way out of the window on top. */
export const findClose = (): Lit | null => {
  const over = topWindow();
  return over && closeButton(over);
};

/** Types into a field the way a person would, as far as React can tell. */
function fill(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): void {
  const kind = element instanceof HTMLSelectElement ? HTMLSelectElement : element instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  element.focus();
  Object.getOwnPropertyDescriptor(kind.prototype, "value")!.set!.call(element, value);
  element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

const click = (element: Element, type = "click") => element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));

/** Does what a light asks for. */
export function press({ element, light }: Lit): void {
  if (light.choose !== undefined) return fill(element as HTMLSelectElement, light.choose);
  if (light.type !== undefined) {
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      fill(element, light.type);
      // A name is kept when the field is left.
      if (element.classList.contains("chapter-rename")) element.blur();
      return;
    }
    (element as HTMLElement).focus();
    const { lastElementChild: last } = element;
    window.getSelection()?.selectAllChildren(last ?? element);
    window.getSelection()?.collapseToEnd();
    document.execCommand("insertText", false, light.type);
    return;
  }
  if (light.press === "dblclick") click(element, "dblclick");
  else click((light.press && (element.querySelector(light.press) ?? element.closest(".outline-chapter")?.querySelector(light.press))) || element);
}
