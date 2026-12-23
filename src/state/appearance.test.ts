import { afterEach, describe, expect, it, vi } from "vitest";

/** Starts the app's settings afresh, with these already saved. */
async function startWith(saved: Record<string, unknown>) {
  vi.resetModules();
  vi.stubGlobal("localStorage", { getItem: (key: string) => (key === "novel-surgeon.appearance" ? JSON.stringify(saved) : null), setItem: () => {} });
  return (await import("./appearance")).currentAppearance();
}

afterEach(() => vi.unstubAllGlobals());

describe("the desk's saved settings", () => {
  it("are all still there at the next start", async () => {
    const customDesk = { bg: "#e2ecf4", panel: "#ecf3f9", text: "#1a2733" };
    const saved = { desk: "custom", customDesk, accent: "#3d7ea6", vimKeys: true, liveWords: false, pageZoom: 1.2, minimalZoom: 1 };
    expect(await startWith(saved)).toMatchObject(saved);
  });

  it("fall back one at a time when one can't be read", async () => {
    expect(await startWith({ desk: "gone", customDesk: { bg: 3 }, pageZoom: 9, typewriter: true })).toMatchObject({ desk: "ember", pageZoom: 1, typewriter: true });
  });
});
