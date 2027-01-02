import { Document, HeadingLevel, Packer, Paragraph } from "docx";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { addLoose, bendLink, boardEdges, boardToOpen, connectNodes, connectedTo, defaultBoardId, duplicateBoard, groupNodes, groupOf, putPicture, removeBoard, removeLink, setDefaultBoard, takePicture, tidyNodes, toggleLine, updateNode } from "./board";
import { blocksFromHtml, blocksFromPlain, blocksFromRtf } from "./blocks";
import { bookFromProject } from "./book";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildPrintHtml } from "./exportPrint";
import { previewSplit, splitBlocks } from "./importPlan";
import { docToProse, joinChapterFile, parseProse, proseToDoc, serializeProse, splitChapterFile } from "./markdown";
import { assignChapterNumbers, classifyTitle, parseEnglishNumber } from "./numbers";
import { addAct, addChapter, createEmptyProject, filenameRenames, moveAct, moveChapter, parseProject, placeAct, placeActAt, placeChapter, placeChapterAt, removeAct, setChapterColor, tagGroups } from "./project";
import { createSample } from "./sample";
import { upsertBluepencilToml } from "./toml";

describe("chapter ids from a book someone else made", () => {
  const hostile = `x"><img src=x onerror="alert(1)">`;
  it("refuses a book whose ids are not the desk's own", () => {
    const { project, id } = addChapter(createEmptyProject("Book").project, "One");
    const raw = JSON.stringify(project);
    expect(parseProject(raw).chapters.at(-1)?.id).toBe(id);
    expect(() => parseProject(raw.replaceAll(id, JSON.stringify(hostile).slice(1, -1)))).toThrow(/did not make/);
    expect(() => parseProject(raw.replaceAll(`"${id}"`, "7"))).toThrow(/did not make/);
  });
  it("prints an id as text, never as a tag", () => {
    const chapter = { id: hostile, title: "One", blocks: [] };
    const contents = { heading: "Contents", acts: [{ title: "Draft", chapters: [chapter] }] };
    const html = buildPrintHtml("Book", [chapter], "trade", { front: [{ id: "contents", paragraphs: [], contents }] } as never);
    expect(html).toContain("toc-pg");
    expect(html).not.toContain("<img");
  });
});

describe("numbering", () => {
  it("reads word numbers, digits, and roman numerals", () => {
    expect(parseEnglishNumber("twelve")).toBe(12);
    expect(parseEnglishNumber("twenty-one")).toBe(21);
    expect(parseEnglishNumber("one hundred and two")).toBe(102);
    expect(classifyTitle("Chapter Twelve")).toEqual({ kind: "word", value: 12 });
    expect(classifyTitle("Chapter 10")).toEqual({ kind: "digit", value: 10 });
    expect(classifyTitle("Chapter IV")).toEqual({ kind: "roman", value: 4 });
    expect(classifyTitle("Prologue")).toEqual({ kind: "prologue" });
  });

  it("numbers Chapter One through Chapter Twelve in reading order", () => {
    const words = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
    const numbered = assignChapterNumbers(words.map((word) => ({ title: `Chapter ${word}`, markdown: "Text." })));
    expect(numbered.map((chapter) => chapter.filename.slice(0, 3))).toEqual(
      words.map((_, index) => String(index + 1).padStart(3, "0")),
    );
    expect(numbered[11].title).toBe("Chapter Twelve");
    expect(numbered[11].filename.startsWith("012-")).toBe(true);
  });

  it("keeps increasing digits and renumbers digits that disagree with reading order", () => {
    const kept = assignChapterNumbers([
      { title: "Chapter 2", markdown: "A" },
      { title: "Chapter 10", markdown: "B" },
    ]);
    expect(kept.map((chapter) => chapter.filename.slice(0, 3))).toEqual(["002", "010"]);

    const flipped = assignChapterNumbers([
      { title: "Chapter 12", markdown: "A" },
      { title: "Chapter 2", markdown: "B" },
    ]);
    expect(flipped.map((chapter) => chapter.filename.slice(0, 3))).toEqual(["001", "002"]);
    expect(flipped[0].title).toBe("Chapter 12");
  });

  it("puts a prologue before chapter 1", () => {
    const numbered = assignChapterNumbers([
      { title: "Chapter 1", markdown: "A" },
      { title: "Prologue", markdown: "Before" },
      { title: "Epilogue", markdown: "After" },
    ]);
    expect(numbered.map((chapter) => chapter.title)).toEqual(["Prologue", "Chapter 1", "Epilogue"]);
    expect(numbered[0].filename.startsWith("000-")).toBe(true);
  });
});

describe("import", () => {
  it("asks when two heading levels could both be chapters", () => {
    const blocks = blocksFromHtml(`
      <h1>Part One</h1><h1>Part Two</h1>
      <h2>Chapter One</h2><p>Cold water.</p>
      <h2>Chapter Two</h2><p>A letter.</p>
      <h2>Chapter Three</h2><p>The road.</p>
    `);
    const preview = previewSplit(blocks);
    expect(preview.auto).toBe(false);
    expect(preview.choices.map((choice) => choice.level)).toEqual([1, 2]);
    const chapters = splitBlocks(blocks, 2);
    expect(chapters.map((chapter) => chapter.title)).toEqual(["Chapter One", "Chapter Two", "Chapter Three"]);
  });

  it("splits a single heading level without asking", () => {
    const blocks = blocksFromPlain("Chapter One\n\nThe river.\n\nChapter Two\n\nThe letter.\n");
    const preview = previewSplit(blocks);
    expect(preview.auto).toBe(true);
    expect(splitBlocks(blocks, preview.choices[0].level).map((chapter) => chapter.title)).toEqual([
      "Chapter One",
      "Chapter Two",
    ]);
  });

  it("asks before importing a file with no chapter headings", () => {
    const blocks = blocksFromPlain("Just a paragraph about a river and a letter.");
    const preview = previewSplit(blocks);
    expect(preview.auto).toBe(false);
    expect(preview.choices.some((choice) => choice.level === 0)).toBe(true);
  });

  it("splits plain chapter titles that were never styled as headings", () => {
    const blocks = blocksFromHtml(`
      <p>Prologue</p><p>Before the river.</p>
      <p><strong>Chapter 1</strong></p><p>The water was cold.</p>
      <p>Chapter One</p><p>She kept the letter.</p>
      <p>CHAPTER TWO: The Letter</p><p>He read it twice.</p>
      <p>Epilogue</p><p>The road home.</p>
      <p>Chapter one of her life began when the river flooded the town and she left.</p>
    `);
    const preview = previewSplit(blocks);
    expect(preview.auto).toBe(true);
    expect(preview.choices[0].label).toBe("Chapter Titles in the Text");
    expect(splitBlocks(blocks, 1).map((chapter) => chapter.title)).toEqual([
      "Prologue",
      "Chapter 1",
      "Chapter One",
      "CHAPTER TWO: The Letter",
      "Epilogue",
    ]);
    expect(blocks.some((block) => block.type === "paragraph" && block.markdown.startsWith("Chapter one of her life"))).toBe(true);
  });

  it("reads outline levels from RTF", () => {
    const rtf = String.raw`{\rtf1\ansi\pard\outlinelevel0 Chapter One\par\pard The river was cold.\par\pard\outlinelevel0 Chapter Two\par\pard She left.\par}`;
    const blocks = blocksFromRtf(rtf);
    expect(previewSplit(blocks).auto).toBe(true);
    expect(splitBlocks(blocks, 1).map((chapter) => chapter.title)).toEqual(["Chapter One", "Chapter Two"]);
  });
});

describe("manuscript order", () => {
  it("renames files when a chapter moves earlier", () => {
    let { project } = createEmptyProject("Book");
    project = addChapter(project, "Middle").project;
    project = addChapter(project, "Last").project;
    const last = project.chapters[2];
    const moved = moveChapter(moveChapter(project, last.id, -1), last.id, -1);
    expect(moved.chapters.map((chapter) => chapter.title)).toEqual(["Last", "Chapter One", "Middle"]);
    expect(moved.chapters.map((chapter) => chapter.filename.slice(0, 3))).toEqual(["001", "002", "003"]);
    const renames = filenameRenames(project, moved);
    expect(renames.some((rename) => rename.to.endsWith(moved.chapters[0].filename))).toBe(true);
  });

  it("groups chapters by tag for the outline without touching the acts", () => {
    let { project } = createEmptyProject("Book");
    const red = project.colorTags.find((tag) => tag.name === "Red")!;
    const yellow = project.colorTags.find((tag) => tag.name === "Gold")!;
    project = setChapterColor(project, project.chapters[0].id, yellow.id);
    const second = addChapter(project, "Two");
    project = setChapterColor(second.project, second.id, red.id);
    project = addChapter(project, "Three").project;
    const fourth = addChapter(project, "Four");
    project = setChapterColor(fourth.project, fourth.id, yellow.id);
    const ids = project.chapters.map((chapter) => chapter.id);
    const acts = project.acts;
    const groups = tagGroups(project);
    // Tags in their own order, the untagged chapters last, and each group in the book's order.
    expect(groups.map((group) => group.title)).toEqual(["Red", "Gold", "Untagged"]);
    expect(groups.map((group) => group.chapterIds)).toEqual([[ids[1]], [ids[0], ids[3]], [ids[2]]]);
    expect(project.acts).toBe(acts);
  });

  it("can place a chapter in another section and move a section", () => {
    let { project } = createEmptyProject("Book");
    project = addChapter(project, "Two").project;
    project = addAct(project, "Later");
    const later = project.acts[1];
    const two = project.chapters.find((chapter) => chapter.title === "Two")!;
    const placed = placeChapter(project, two.id, later.id, 0);
    expect(placed.acts[1].chapterIds).toEqual([two.id]);
    const moved = moveAct(placed, later.id, -1);
    expect(moved.acts.map((act) => act.title)).toEqual(["Later", "Draft"]);
    const first = project.chapters.find((chapter) => chapter.title === "Chapter One")!;
    const down = placeChapter(project, first.id, project.acts[0].id, 1);
    expect(down.acts[0].chapterIds).toEqual([two.id, first.id]);
    const withThird = addAct(moved, "Third");
    const sections = placeAct(withThird, withThird.acts[0].id, 2);
    expect(sections.acts.map((act) => act.title)).toEqual(["Draft", "Third", "Later"]);
    const kept = removeAct(placed, placed.acts[0].id);
    expect(kept.acts).toHaveLength(1);
    expect(kept.acts[0].chapterIds).toEqual([
      project.chapters.find((chapter) => chapter.title === "Chapter One")!.id,
      two.id,
    ]);
    expect(removeAct(kept, kept.acts[0].id)).toBe(kept);
    const beforeSecond = placeChapterAt(project, first.id, project.acts[0].id, 1);
    expect(beforeSecond.acts[0].chapterIds).toEqual([first.id, two.id]);
    const ahead = placeChapterAt(project, first.id, project.acts[0].id, 2);
    expect(ahead.acts[0].chapterIds).toEqual([two.id, first.id]);
    const actsMoved = placeActAt(withThird, withThird.acts[0].id, 2);
    expect(actsMoved.acts.map((act) => act.title)).toEqual(["Draft", "Later", "Third"]);
  });
});

describe("boards", () => {
  it("draws a line to every major tag, including a second tag", () => {
    const { project } = createSample();
    const board = project.boards[0];
    const edges = boardEdges(board.nodes);
    const sub = board.nodes.find((node) => node.kind === "sub")!;
    expect(sub.tagIds).toHaveLength(2);
    expect(edges.filter((edge) => edge.target === sub.id)).toHaveLength(2);
    const twin = duplicateBoard(project, board.id);
    const copy = twin.project.boards.find((item) => item.id === twin.id)!;
    expect(copy.nodes.map((node) => node.kind)).toEqual(board.nodes.map((node) => node.kind));
    expect(copy.nodes.some((node) => board.nodes.some((old) => old.id === node.id))).toBe(false);
    expect(boardEdges(copy.nodes)).toHaveLength(2);
    expect(copy.nodes.map((node) => `${node.x},${node.y}`)).toEqual(board.nodes.map((node) => `${node.x},${node.y}`));
  });

  it("can link two major bubbles and add an unconnected bubble", () => {
    const sample = createSample();
    const board = sample.project.boards[0];
    const majors = board.nodes.filter((node) => node.kind === "major");
    const linked = {
      ...sample.project,
      boards: sample.project.boards.map((item) =>
        item.id === board.id
          ? {
              ...item,
              nodes: item.nodes.map((node) =>
                node.id === majors[0].id ? { ...node, tagIds: [majors[1].id] } : node,
              ),
            }
          : item,
      ),
    };
    expect(boardEdges(linked.boards[0].nodes).some((edge) => edge.source === majors[1].id && edge.target === majors[0].id)).toBe(true);
    const loose = addLoose(sample.project, board.id);
    const added = loose.boards[0].nodes.find((node) => node.kind === "sub" && node.tagIds.length === 0);
    expect(added).toBeTruthy();
    expect(boardEdges(loose.boards[0].nodes).some((edge) => edge.target === added?.id)).toBe(false);
  });

  it("keeps a hand-drawn line between any two bubbles and colors one bubble alone", () => {
    const sample = createSample();
    const board = sample.project.boards[0];
    const loose = addLoose(sample.project, board.id);
    const subs = loose.boards[0].nodes.filter((node) => node.kind === "sub");
    const linked = connectNodes(loose, board.id, subs[0].id, subs[1].id, "right", "top");
    const edge = boardEdges(linked.boards[0].nodes, linked.boards[0].links).find((item) => item.source === subs[0].id && item.target === subs[1].id);
    expect(edge?.sourceHandle).toBe("right");
    expect(edge?.targetHandle).toBe("top");
    const majors = linked.boards[0].nodes.filter((node) => node.kind === "major");
    const painted = updateNode(linked, board.id, majors[0].id, { color: "#112233" });
    expect(painted.boards[0].nodes.find((node) => node.id === majors[0].id)?.color).toBe("#112233");
    expect(painted.boards[0].nodes.find((node) => node.id === majors[1].id)?.color).not.toBe("#112233");
    const bent = bendLink(linked, board.id, edge!.id, { x: 18, y: -12 });
    expect(bent.boards[0].links?.find((link) => link.id === edge!.id)?.bend).toEqual({ x: 18, y: -12 });
    const cleared = removeLink(bent, board.id, edge!.id);
    expect(cleared.boards[0].links).toHaveLength(0);
  });

  it("lets a tag line keep a bend and removes that line by dropping the tag", () => {
    const sample = createSample();
    const board = sample.project.boards[0];
    const edge = boardEdges(board.nodes)[0];
    const bent = bendLink(sample.project, board.id, edge.id, { x: 10, y: 6 });
    expect(boardEdges(bent.boards[0].nodes, bent.boards[0].links, bent.boards[0].bends).find((item) => item.id === edge.id)?.bend).toEqual({
      x: 10,
      y: 6,
    });
    const cleared = removeLink(bent, board.id, edge.id);
    expect(boardEdges(cleared.boards[0].nodes, cleared.boards[0].links, cleared.boards[0].bends).some((item) => item.id === edge.id)).toBe(false);
  });

  it("opens the last board, then the default, then one with something on it", () => {
    const empty = { id: "empty", name: "Ideas", kind: "brainstorm" as const, nodes: [] };
    const filled = { id: "filled", name: "People pictures", kind: "brainstorm" as const, nodes: [{ id: "n", kind: "major" as const, label: "Mara", text: "", tagIds: [], x: 0, y: 0 }] };
    expect(boardToOpen([empty, filled], undefined, undefined)?.id).toBe("filled");
    expect(boardToOpen([empty, filled], undefined, "empty")?.id).toBe("empty");
    expect(boardToOpen([empty, filled], "filled", "empty")?.id).toBe("filled");
    const sample = createSample();
    const removed = removeBoard(sample.project, sample.project.boards[0].id);
    expect(removed.boards).toHaveLength(0);
    // Older books had two kinds of board, and a default for each.
    const old = parseProject(JSON.stringify({ ...sample.project, boards: [empty, { ...filled, kind: "mood" }], defaultBoardIds: { mood: "filled" }, scratch: [{ id: "note", text: "A face", createdAt: 1, page: "mood" }] }));
    expect(old.boards.map((board) => board.kind)).toEqual(["brainstorm", "brainstorm"]);
    expect(old.scratch![0].page).toBe("brainstorm");
    expect(defaultBoardId(old)).toBe("filled");
    expect(defaultBoardId(setDefaultBoard(old, "empty"))).toBe("empty");
    expect(defaultBoardId(removeBoard(old, "filled"))).toBeUndefined();
  });

  it("puts a picture in any idea, and takes it out again", () => {
    const { project } = createSample();
    const { id, nodes } = project.boards[0];
    const [topic, note] = [nodes.find((node) => node.kind === "major")!, nodes.find((node) => node.kind === "sub")!];
    const find = (from: typeof project, nodeId: string) => from.boards[0].nodes.find((node) => node.id === nodeId)!;
    const both = putPicture(putPicture(project, id, topic.id, "assets/a.png"), id, note.id, "assets/b.png");
    expect(find(both, topic.id)).toEqual({ ...topic, image: "assets/a.png" });
    expect(find(both, note.id)).toEqual({ ...note, image: "assets/b.png" });
    expect(find(takePicture(both, id, note.id), note.id)).toEqual(note);
    // Without words there is only the picture.
    const loose = addLoose(project, id);
    const blank = loose.boards[0].nodes.at(-1)!;
    const picture = putPicture(loose, id, blank.id, "assets/c.png");
    expect(find(picture, blank.id).kind).toBe("image");
    expect(find(takePicture(picture, id, blank.id), blank.id).kind).toBe("sub");
  });

  it("groups, joins, parts, and tidies several at once", () => {
    const loose = addLoose(addLoose(createSample().project, "board_sample"), "board_sample");
    const board = loose.boards[0];
    const [a, b] = board.nodes.slice(-2).map((node) => node.id);
    const mara = board.nodes[0].id;
    expect(connectedTo(board, mara)).toHaveLength(3);
    expect(connectedTo(board, a)).toEqual([a]);
    const joined = toggleLine(loose, board.id, a, mara);
    expect(connectedTo(joined.boards[0], mara)).toHaveLength(4);
    expect(boardEdges(toggleLine(joined, board.id, mara, a).boards[0].nodes, [])).toHaveLength(2);
    expect(toggleLine(joined, board.id, mara, a).boards[0].links).toEqual([]);
    const first = groupNodes(loose, board.id, [a, b]);
    expect(groupOf(first.project.boards[0], [b, a])?.id).toBe(first.id);
    const second = groupNodes(first.project, board.id, [b, mara]);
    expect(second.project.boards[0].groups?.map((group) => group.nodeIds)).toEqual([[a], [b, mara]]);
    const tidy = tidyNodes(loose, board.id, [a, b]).boards[0].nodes;
    const [left, right] = [a, b].map((id) => tidy.find((node) => node.id === id)!);
    expect(Math.abs(left.x - right.x) >= 220 || Math.abs(left.y - right.y) >= 90).toBe(true);
    expect(tidy.slice(0, 3)).toEqual(board.nodes.slice(0, 3));
  });
});

describe("markdown and export", () => {
  it("round-trips bold, italic, quotes, and scene breaks", () => {
    const source = "The river was **cold** and *still*.\n\n> Come home\n\n---\n\nShe went.";
    expect(serializeProse(parseProse(source))).toBe(source);
    expect(docToProse(proseToDoc(source))).toBe(source);
    const wrapped = joinChapterFile("ch_test", source);
    expect(splitChapterFile(wrapped)).toEqual({ id: "ch_test", prose: source });
  });

  it("builds a docx without drop caps and an EPUB with them", async () => {
    const { project, texts } = createSample();
    const book = bookFromProject(project, texts);
    const docx = await buildDocx(project.title, book);
    const word = await JSZip.loadAsync(docx);
    const xml = await word.file("word/document.xml")?.async("string");
    expect(xml).toContain("The River");
    expect(xml).not.toContain("dropCap");
    expect(xml?.toLowerCase()).not.toContain("w:dropcap");

    const epub = await buildEpub(project.title, book);
    const bookZip = await JSZip.loadAsync(epub);
    const css = await bookZip.file("OEBPS/style.css")?.async("string");
    const chapter = await bookZip.file("OEBPS/chapter-001.xhtml")?.async("string");
    expect(bookZip.file("mimetype")).toBeTruthy();
    expect(css).toContain("span.dropcaps");
    expect(css).toContain("amzn-kf8");
    expect(css).toContain("font-size: 1em");
    expect(chapter).toContain('class="dropcaps ');
    expect(chapter).not.toContain("color:");

    const print = buildPrintHtml(project.title, book, "trade");
    expect(print).toContain("chapter-open::first-letter");
    expect(print).toContain("size: 6in 9in");
    expect(print).toContain("color: #221c14");
    expect(print).toContain('data-initial=');
    expect(print).toContain("initial-letter: 3");
    expect(buildPrintHtml(project.title, book, "letter")).toContain("size: 8.5in 11in");
  });

  it("keeps a custom Blue Pencil setting when refreshing the file list", () => {
    const next = upsertBluepencilToml('[echoes]\nwindow = 40\n\n[project]\nfiles = ["old/*.md"]\n');
    expect(next).toContain('files = ["chapters/*.md"]');
    expect(next).toContain("window = 40");
  });
});

describe("docx headings", () => {
  it("imports Heading styles as chapter levels", async () => {
    const document = new Document({
      sections: [
        {
          children: [
            new Paragraph({ heading: HeadingLevel.HEADING_1, text: "Part One" }),
            new Paragraph({ heading: HeadingLevel.HEADING_1, text: "Part Two" }),
            new Paragraph({ heading: HeadingLevel.HEADING_2, text: "Chapter One" }),
            new Paragraph({ text: "The river was cold." }),
            new Paragraph({ heading: HeadingLevel.HEADING_2, text: "Chapter Twelve" }),
            new Paragraph({ text: "She left at dawn." }),
          ],
        },
      ],
    });
    const buffer = await Packer.toBuffer(document);
    const mammoth = await import("mammoth");
    const html = await mammoth.convertToHtml({ buffer });
    const blocks = blocksFromHtml(html.value);
    const preview = previewSplit(blocks);
    expect(preview.auto).toBe(false);
    const chapters = splitBlocks(blocks, 2);
    expect(chapters.map((chapter) => chapter.filename.slice(0, 3))).toEqual(["001", "002"]);
    expect(chapters[1].title).toBe("Chapter Twelve");
  });
});
