import { currentAppearance, setAppearance } from "./appearance";

/**
 * Minimal mode: only the page. Entering can also take the window full
 * screen; leaving full screen (for example with the browser's own Escape)
 * leaves minimal mode too, so the two never drift apart.
 */

let ownsFullscreen = false;

export function enterMinimal(): void {
  if (currentAppearance().minimal) return;
  setAppearance({ minimal: true });
  if (currentAppearance().minimalFullscreen && !document.fullscreenElement && document.documentElement.requestFullscreen) {
    document.documentElement
      .requestFullscreen()
      .then(() => {
        ownsFullscreen = true;
      })
      .catch(() => {
        // Full screen can be refused (no user gesture, or not allowed here). Minimal mode works without it.
      });
  }
}

export function exitMinimal(): void {
  if (!currentAppearance().minimal) return;
  setAppearance({ minimal: false });
  if (ownsFullscreen && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  ownsFullscreen = false;
}

export function toggleMinimal(): void {
  if (currentAppearance().minimal) exitMinimal();
  else enterMinimal();
}

if (typeof document !== "undefined") {
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && ownsFullscreen) {
      ownsFullscreen = false;
      exitMinimal();
    }
  });
}
