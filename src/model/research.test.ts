import { describe, expect, it } from "vitest";
import { parseProject } from "./project";
import { hostOf, researchKind, researchOf, webAddress } from "./research";

describe("research", () => {
  it("keeps what it can read and nothing that points outside its folder", () => {
    const project = parseProject(JSON.stringify({ version: 1, chapters: [], acts: [], research: [
      { id: "a", title: "Tides", kind: "link", url: "https://example.com/x", note: "High", at: 1 },
      { id: "b", title: "Bad", kind: "pdf", file: "../../secret.pdf", at: 1 },
      { id: "c", title: "Script", kind: "link", url: "javascript:alert(1)", at: 1 },
    ] }));
    expect(researchOf(project).map((item) => item.id)).toEqual(["a"]);
    expect(researchOf(parseProject(JSON.stringify(project)))).toEqual(researchOf(project));
  });
  it("knows addresses and kinds of file", () => {
    expect(webAddress("example.com/a")).toBe("https://example.com/a");
    expect(webAddress("javascript:alert(1)")).toBeNull();
    expect(hostOf("https://www.example.com/a")).toBe("example.com");
    expect([researchKind("a.PDF"), researchKind("b.mhtml"), researchKind("c.png"), researchKind("d.exe")]).toEqual(["pdf", "page", "picture", null]);
  });
});
