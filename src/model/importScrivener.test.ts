import { describe, expect, it } from "vitest";
import { isScrivener, readScrivener, type ScrivenerFiles } from "./importScrivener";
import { cutOrder, manuscriptOrder, parseProject } from "./project";
import { parseXml, textOf } from "./xml";

const rtf = (...lines: string[]) => `{\\rtf1\\ansi\\ansicpg1252{\\fonttbl\\f0 Courier;}\\f0 ${lines.join("\\par\n")}}`;
const files = (contents: Record<string, string>, root = "My Novel.scriv/"): ScrivenerFiles => new Map(Object.entries(contents).map(([path, text]) => [root + path, async () => new TextEncoder().encode(text).buffer as ArrayBuffer]));
const item = (id: string, type: string, title: string, { kids = "", meta = "<IncludeInCompile>Yes</IncludeInCompile>" } = {}) => `<BinderItem UUID="${id}" Type="${type}"><Title>${title}</Title><MetaData>${meta}</MetaData>${kids ? `<Children>${kids}</Children>` : ""}</BinderItem>`;
const scrivx = (binder: string) => `<?xml version="1.0" encoding="UTF-8"?>
<ScrivenerProject Version="2.0"><Binder>${binder}</Binder>
<LabelSettings><Labels><Label ID="-1">No Label</Label><Label ID="4" Color="1 0 0">Mara</Label></Labels></LabelSettings>
<StatusSettings><StatusItems><Status ID="1">To Do</Status><Status ID="5">Final Draft</Status></StatusItems></StatusSettings></ScrivenerProject>`;

describe("importing a Scrivener project", () => {
  it("makes acts, chapters and scenes, with synopses, statuses, notes and people", async () => {
    const yes = "<IncludeInCompile>Yes</IncludeInCompile>";
    const binder = [
      item("D", "DraftFolder", "Manuscript", {
        kids:
          item("P1", "Folder", "Part One", { kids:
            item("C1", "Folder", "The Bell &amp; the Boat", { kids: item("S1", "Text", "Arrival", { meta: `<LabelID>4</LabelID><StatusID>5</StatusID>${yes}` }) + item("S2", "Text", "The quay") + item("S3", "Text", "Old opening", { meta: "" }) + item("S4", "Text", "Leaving") }) }) +
          item("T1", "Text", "Epilogue"),
      }),
      item("R", "ResearchFolder", "Research", { kids: item("N1", "Text", "Tides") + item("I1", "Image", "Map.png") }),
      item("CF", "Folder", "Characters", { kids: item("M", "Text", "Mara Holt") }),
      item("PF", "Folder", "Places", { kids: item("H", "Text", "Harrow") }),
      item("TS", "Folder", "Template Sheets", { kids: item("X", "Text", "Character Sketch") }),
      item("Z", "TrashFolder", "Trash", { kids: item("Z1", "Text", "Gone") }),
    ].join("");
    const source = files({
      "My Novel.scrivx": scrivx(binder),
      "Files/Data/S1/content.rtf": rtf("<$Scr_Ps::0>Mara {\\i ran}.<!$Scr_Ps::0>", "She stopped.\\{\\\\Scrv_annot \\\\color=\\{\\\\R=1.0\\} \\\\text=check this\\\\end_Scrv_annot\\}"),
      "Files/Data/S1/synopsis.txt": "Mara comes\nhome.",
      "Files/Data/S1/notes.rtf": rtf("Make it colder."),
      "Files/Data/S2/content.rtf": rtf("The quay was empty.", "***", "Later, it wasn\\'92t."),
      "Files/Data/S3/content.rtf": rtf("It was a dark night."),
      "Files/Data/S4/synopsis.txt": "They leave.",
      "Files/Data/C1/synopsis.txt": "Home again.",
      "Files/Data/T1/content.rtf": rtf("The end."),
      "Files/Data/N1/content.rtf": rtf("High water at noon."),
      "Files/Data/M/content.rtf": rtf("Role: diver", "Born by the river."),
      "Files/Data/M/synopsis.txt": "A diver with a debt.",
      "Files/Data/Z1/content.rtf": rtf("Thrown away."),
      "Files/Data/X/content.rtf": rtf("Role:"),
    });
    expect(isScrivener(source.keys())).toBe(true);
    const { title, project, texts, report } = await readScrivener(source);
    expect(title).toBe("My Novel");
    expect(project.acts.map((act) => [act.title, act.chapterIds.length])).toEqual([["Part One", 1], ["Draft", 1]]);
    const [one, two] = manuscriptOrder(project).map((id) => project.chapters.find((chapter) => chapter.id === id)!);
    expect([one.title, one.synopsis, two.title]).toEqual(["The Bell & the Boat", "Home again.", "Epilogue"]);
    expect(texts[one.id]).toBe("Mara *ran*.\n\nShe stopped.\n\n---\n\nThe quay was empty.\n\n---\n\nLater, it wasn’t.");
    const mara = project.bible!.entries.find((entry) => entry.kind === "character")!;
    expect(one.beats.map((beat) => [beat.text, beat.scene])).toEqual([["Arrival: Mara comes home.", { pov: mara.id, status: "done" }], ["The quay", undefined], ["The quay (continued)", undefined], ["Leaving: They leave.", undefined]]);
    expect([mara.name, mara.summary, mara.page]).toEqual(["Mara Holt", "A diver with a debt.", "Role: diver\nBorn by the river."]);
    expect(project.bible!.entries.map((entry) => entry.name)).toEqual(["Mara Holt", "Harrow"]);
    expect(cutOrder(project).map((id) => texts[id])).toEqual(["It was a dark night."]);
    expect(project.scratch!.map((note) => note.text)).toEqual(["Arrival\nMake it colder."]);
    expect(project.pad).toBe("Research › Tides\n\nHigh water at noon.");
    expect(JSON.stringify([project, texts])).not.toContain("Thrown away");
    expect(report).toEqual({ chapters: 2, scenes: 4, cut: 1, entries: 2, notes: 1, pages: 1, research: 0, skipped: 1, unread: [] });
    // It is a book like any other once saved.
    expect(manuscriptOrder(parseProject(JSON.stringify(project)))).toEqual(manuscriptOrder(project));
  });

  it("reads an older project, whose documents are numbered files, and one of loose texts", async () => {
    const old = `<ScrivenerProject><Binder><BinderItem ID="0" Type="DraftFolder"><Title>Draft</Title><Children><BinderItem ID="3" Type="Text"><Title>One</Title></BinderItem><BinderItem ID="4" Type="Text"><Title>Two</Title></BinderItem></Children></BinderItem></Binder></ScrivenerProject>`;
    const { project, texts, report } = await readScrivener(files({ "project.scrivx": old, "Files/Docs/3.rtf": rtf("First."), "Files/Docs/3_synopsis.txt": "It starts.", "Files/Docs/4.rtf": rtf("Second.") }));
    expect(manuscriptOrder(project).map((id) => texts[id])).toEqual(["First.", "Second."]);
    expect(project.chapters[0]).toMatchObject({ title: "One", synopsis: "It starts.", beats: [] });
    expect(report.cut).toBe(0);
  });

  it("makes chapters of texts in a part when they are named as chapters", async () => {
    const binder = item("D", "DraftFolder", "Draft", { kids: item("P", "Folder", "The Flood", { kids: item("A", "Text", "Chapter 1") + item("B", "Text", "Chapter 2") }) });
    const { project } = await readScrivener(files({ "a.scrivx": scrivx(binder) }));
    expect(project.acts.map((act) => act.title)).toEqual(["The Flood"]);
    expect(project.chapters.map((chapter) => chapter.title)).toEqual(["Chapter 1", "Chapter 2"]);
  });

  it("opens an empty draft as an empty book, and says when it is not a project", async () => {
    const { project } = await readScrivener(files({ "a.scrivx": scrivx(item("D", "DraftFolder", "Draft")) }));
    expect(project.chapters.length).toBe(1);
    await expect(readScrivener(files({ "notes.txt": "" }))).rejects.toThrow("No Scrivener project");
  });
});

describe("reading XML", () => {
  it("handles entities, CDATA, comments and tags left open", () => {
    const root = parseXml('<?xml version="1.0"?><!-- x --><a b="1 &lt; 2"><c>x &amp; y</c><d><![CDATA[<raw>]]></d><e/></a>');
    expect([root.name, root.at.b, textOf(root), root.kids.length]).toEqual(["a", "1 < 2", "x & y<raw>", 3]);
    expect(() => parseXml("nothing here")).toThrow();
  });
});
