/**
 * Puts the cursor in a field that is about to appear, such as the name of
 * something just added. The book's change reaches the page a frame or two
 * later, so this waits for the field, for up to half a second.
 */
export function focusSoon(selector: string, options: { select?: boolean; scroll?: boolean } = {}): void {
  let frames = 30;
  const attempt = () => {
    const field = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector);
    if (!field) {
      if ((frames -= 1) > 0) requestAnimationFrame(attempt);
      return;
    }
    if (options.scroll) field.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    field.focus({ preventScroll: !!options.scroll });
    // Still hidden, as a new bubble on a board is until it has been measured.
    if (document.activeElement !== field && (frames -= 1) > 0) {
      requestAnimationFrame(attempt);
      return;
    }
    if (options.select) field.select();
  };
  requestAnimationFrame(attempt);
}
