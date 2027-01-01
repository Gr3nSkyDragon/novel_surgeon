import { beforeEach, describe, expect, it, vi } from "vitest";

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
vi.stubGlobal("document", { documentElement: { dataset: {}, style: { setProperty: () => {}, removeProperty: () => {} }, classList: { toggle: () => {} } } });
const { currentAppearance, setAppearance } = await import("./appearance");
const { setLayout, setNotesPanel, setSidebar } = await import("./notesPanel");

describe("the sidebars", () => {
  beforeEach(() => setAppearance({ sidebar: "open", besideSidebar: "collapsed", padSidebar: "open", hideChapters: false }));

  it("keep their own setting for the page alone, side by side, and with the scratchpad", () => {
    setLayout("beside");
    setSidebar();
    expect(currentAppearance()).toMatchObject({ sidebar: "open", besideSidebar: "open", padSidebar: "open" });
    setLayout("pad");
    setSidebar();
    expect(currentAppearance()).toMatchObject({ sidebar: "open", besideSidebar: "open", padSidebar: "collapsed" });
  });

  it("share one setting between the writing and the scratchpad", () => {
    setLayout("scratchpad");
    setSidebar("collapsed");
    expect(currentAppearance().sidebar).toBe("collapsed");
  });

  it("come back when asked for after being hidden in Settings", () => {
    setLayout("pad");
    setAppearance({ hideChapters: true });
    setSidebar();
    expect(currentAppearance()).toMatchObject({ hideChapters: false, padSidebar: "open" });
  });

  it("remember which panel was open", () => {
    setNotesPanel({ open: true, tab: "reference" });
    expect(currentAppearance().panel).toBe("reference");
    setNotesPanel({ open: false });
    expect(currentAppearance().panel).toBe("closed");
  });
});
