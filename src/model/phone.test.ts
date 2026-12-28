import { describe, expect, it } from "vitest";
import { bringHome, homecomingText, joinOutline, marksOf, outlineMarks, pageMarks, readPages, rememberDesks, sameBook, takePages, withStart, writePages, type Copy } from "./phone";
import { settled } from "./clashes";
import { outlineOf, outlineText, parseOutline, planFromOutline, withIds } from "./outlinePlan";
import type { Board, Project } from "./types";
import { addChapter, createEmptyProject, manuscriptOrder, parseProject, removeChapter, restoreChapter } from "./project";

/** A desktop book of three chapters, and the same one as the phone opens it. */
function pair(): { desk: Copy; phone: Copy; ids: string[] } {
  let { project } = createEmptyProject("The Crossing");
  project = addChapter(addChapter(project).project).project;
  const ids = manuscriptOrder(project);
  const desk = { project, texts: Object.fromEntries(ids.map((id, at) => [id, `Words ${at}.`])) };
  return { desk, ids, phone: { project: { ...project, phone: { base: marksOf(desk) } }, texts: { ...desk.texts } } };
}
const write = (copy: Copy, id: string, text: string): Copy => ({ ...copy, texts: { ...copy.texts, [id]: text } });
const titles = (copy: Copy) => manuscriptOrder(copy.project).map((id) => copy.project.chapters.find((chapter) => chapter.id === id)!.title);
/** Everything goes through a saved file on the way. */
const saved = ({ project, texts }: Copy): Copy => ({ project: parseProject(JSON.stringify(project)), texts });

describe("work coming home from the phone", () => {
  it("brings in what only the phone changed and leaves what only the desktop changed", () => {
    const { desk, phone, ids } = pair();
    const home = bringHome(write(desk, ids[0], "Desk words."), saved(write(phone, ids[1], "Phone words.")));
    expect(home.texts).toEqual({ [ids[0]]: "Desk words.", [ids[1]]: "Phone words.", [ids[2]]: "Words 2." });
    expect(home.report).toMatchObject({ updated: ["Chapter Two"], added: [], both: [] });
  });

  it("keeps both versions of a chapter changed in both places", () => {
    const { desk, phone, ids } = pair();
    const home = bringHome(write(desk, ids[1], "Desk words."), write(phone, ids[1], "Phone words."));
    expect(home.texts[ids[1]]).toBe("Desk words.");
    expect(home.texts[`${ids[1]}-phone`]).toBe("Phone words.");
    expect(titles(home)).toEqual(["Chapter One", "Chapter Two", "Chapter Three"]);
    expect(home.project.cut).toEqual([`${ids[1]}-phone`]);
    expect(homecomingText(home.report)).toContain("both places");
  });

  it("changes nothing when the same file is brought in again, even after more desktop work", () => {
    const { desk, phone, ids } = pair();
    const file = write(write(phone, ids[1], "Phone words."), ids[2], "Phone too.");
    let home: Copy = saved(bringHome(write(desk, ids[2], "Desk words."), file));
    home = write(home, ids[1], "Phone words, polished.");
    const again = bringHome(home, file);
    expect(again.texts).toEqual(home.texts);
    expect(homecomingText(again.report)).toBe("Nothing new from the phone.");
  });

  it("takes later phone work too, into the same second copy where there is one", () => {
    const { desk, phone, ids } = pair();
    let home: Copy = bringHome(write(desk, ids[2], "Desk words."), write(write(phone, ids[1], "One."), ids[2], "One."));
    home = bringHome(home, write(write(phone, ids[1], "Two."), ids[2], "Two."));
    expect(home.texts).toMatchObject({ [ids[1]]: "Two.", [ids[2]]: "Desk words.", [`${ids[2]}-phone`]: "Two." });
    expect(manuscriptOrder(home.project)).toHaveLength(3);
    // The second copy is worked on here, so the next version gets its own.
    home = bringHome(write(home, `${ids[2]}-phone`, "Mine now."), write(phone, ids[2], "Three."));
    expect(Object.values(home.texts)).toEqual(expect.arrayContaining(["Desk words.", "Mine now.", "Three."]));
  });

  it("puts new chapters where the phone had them, once", () => {
    const { desk, phone, ids } = pair();
    const act = phone.project.acts[0];
    const file: Copy = {
      project: { ...phone.project, chapters: [...phone.project.chapters, { ...phone.project.chapters[0], id: "ch-new", title: "The Ferry" }], acts: [{ ...act, chapterIds: [ids[0], "ch-new", ids[1], ids[2]] }] },
      texts: { ...phone.texts, "ch-new": "New words." },
    };
    const home = bringHome(desk, file);
    expect(manuscriptOrder(home.project)).toEqual([ids[0], "ch-new", ids[1], ids[2]]);
    expect(new Set(home.project.chapters.map((chapter) => chapter.filename)).size).toBe(4);
    expect(bringHome(home, file).report.added).toEqual([]);
  });

  it("sets a deleted chapter aside, and only brings back a deleted chapter with new words in it", () => {
    const { desk, phone, ids } = pair();
    const without = (copy: Copy, id: string): Copy => ({ ...copy, project: removeChapter(copy.project, id) });
    const kept = bringHome(desk, without(phone, ids[0]));
    expect(kept.texts[ids[0]]).toBe("Words 0.");
    expect(kept.project.cut).toEqual([ids[0]]);
    expect(kept.report.removed).toEqual(["Chapter One"]);
    expect(manuscriptOrder(bringHome(without(desk, ids[0]), phone).project)).not.toContain(ids[0]);
    expect(bringHome(without(desk, ids[0]), write(phone, ids[0], "Still going.")).texts[ids[0]]).toBe("Still going.");
  });

  it("takes a title changed on the phone, unless it was changed here", () => {
    const { desk, phone, ids } = pair();
    const name = (copy: Copy, title: string): Copy => ({ ...copy, project: { ...copy.project, chapters: copy.project.chapters.map((chapter) => (chapter.id === ids[0] ? { ...chapter, title } : chapter)) } });
    expect(titles(bringHome(desk, name(phone, "The Bell")))[0]).toBe("The Bell");
    expect(titles(bringHome(name(desk, "The Storm"), name(phone, "The Bell")))[0]).toBe("The Storm");
  });

  it("does not take a difference in spacing for a change", () => {
    const { desk, phone, ids } = pair();
    const spaced = write(desk, ids[0], "One.\n\n\nTwo\nlines.");
    const file = write({ ...phone, project: { ...phone.project, phone: { base: marksOf(spaced) } } }, ids[0], "One.\n\nTwo lines.");
    expect(bringHome(spaced, file).texts[ids[0]]).toBe("One.\n\n\nTwo\nlines.");
  });

  it("knows a different book", () => {
    const [one, two] = [pair().desk.project, pair().phone.project];
    expect(sameBook({ ...one, createdAt: 1 }, { ...two, createdAt: 2 })).toBe(false);
    expect(sameBook({ ...one, createdAt: undefined }, two)).toBe(false);
  });
});

const board = (id: string, name: string, x = 0): Board => ({ id, name, kind: "brainstorm", nodes: [{ id: `${id}-n`, kind: "major", label: "Mara", text: "", tagIds: [], x, y: 0 }], links: [], bends: {} });
const note = (id: string, text: string) => ({ id, text, createdAt: 1 });

describe("pages sent from the phone", () => {
  const send = (book: Project, pages: Parameters<typeof writePages>[0]) => {
    const file = readPages(writePages(pages))!;
    return takePages(book, file, file.base);
  };
  const blank = () => createEmptyProject("The Crossing").project;

  it("adds a page once, updates it when it is sent again, and leaves it alone when nothing changed", () => {
    const page = (text: string, x: number) => ({ notes: [note("n", text)], boards: [board("b", "Ideas", x)], pads: [{ id: "p", title: "Bells", text }] });
    let { project, news } = send(blank(), page("One.", 0));
    expect(news).toHaveLength(3);
    expect(project.pad).toBe("Bells\nOne.");
    project = parseProject(JSON.stringify({ ...project, pad: `Mine.\n\n${project.pad}\n\nAlso mine.` }));
    expect(send(project, page("One.", 0)).news).toEqual([]);
    ({ project } = send(project, page("Two.", 50)));
    expect(project.pad).toBe("Mine.\n\nBells\nTwo.\n\nAlso mine.");
    expect(project.scratch!.map((item) => item.text)).toEqual(["Two."]);
    expect(project.boards.filter((item) => item.id === "b").map((item) => item.nodes[0].x)).toEqual([50]);
  });

  it("takes in a board from when there were mood boards as an update, not as a second copy", () => {
    const mood = (x: number) => ({ ...board("b", "Faces", x), kind: "mood" as Board["kind"] });
    const base = pageMarks({ notes: [], boards: [mood(0)], pads: [] });
    const desk = parseProject(JSON.stringify({ ...blank(), boards: [mood(0)] }));
    const { project, news } = send(desk, { boards: [mood(50)], base });
    expect(project.boards.map((item) => [item.id, item.kind, item.nodes[0].x])).toEqual([["b", "brainstorm", 50]]);
    expect(news).toEqual(["board “Faces” updated"]);
    // One the phone only looked at does not undo what was done here since.
    const moved = { ...desk, boards: [{ ...desk.boards[0], nodes: [{ ...desk.boards[0].nodes[0], x: 9 }] }] };
    expect(send(moved, { boards: [mood(0)], base }).news).toEqual([]);
  });

  it("keeps both when the desktop has changed it too, and does not bring back what was deleted", () => {
    let { project } = send(blank(), { notes: [note("n", "One."), note("gone", "Old.")], boards: [board("b", "Ideas")] });
    project = { ...project, scratch: [note("n", "Desk.")], boards: [board("b", "Ideas", 99)] };
    ({ project } = send(project, { notes: [note("n", "Phone."), note("gone", "Old.")], boards: [board("b", "Ideas", 5)] }));
    expect(project.scratch!.map((item) => item.text)).toEqual(["Desk.", "Phone."]);
    expect(project.boards.map((item) => [item.name, item.nodes[0].x])).toEqual([["Ideas", 99], ["Ideas (from phone)", 5]]);
    // A later version goes to the same second copy.
    ({ project } = send(project, { boards: [board("b", "Ideas", 6)] }));
    expect(project.boards.map((item) => item.nodes[0].x)).toEqual([99, 6]);
  });

  it("puts a scratchpad opened from the desktop back, adding only new lines if both changed", () => {
    const book = { ...blank(), pad: "a\nb" };
    const base = pageMarks({ notes: [], boards: [], pads: [{ id: "pad", text: "a\nb" }] });
    const sent = { base, pads: [{ id: "pad", text: "a\nb\nphone", was: "a\nb" }] };
    expect(send(book, sent).project.pad).toBe("a\nb\nphone");
    expect(send({ ...book, pad: "a\ndesk" }, sent).project.pad).toBe("a\ndesk\n\nphone");
  });

  it("brings notes and boards home with the book, and leaves the desktop's own look alone", () => {
    const { desk, phone } = pair();
    const dressed: Copy = { ...desk, project: { ...desk.project, scratch: [note("n", "One.")], boards: [board("b", "Ideas")], theme: { ...desk.project.theme, page: { font: "garamond" } as never }, own: { pieces: [] } } };
    const away: Copy = { ...phone, project: { ...dressed.project, phone: { base: marksOf(dressed) }, scratch: [note("n", "Two.")], boards: [board("b", "Ideas", 9)], theme: desk.project.theme, own: undefined } };
    const home = bringHome(dressed, away);
    expect(home.report.also).toEqual(["1 note updated", "board “Ideas” updated"]);
    expect(home.project.theme).toEqual(dressed.project.theme);
    expect(home.project.own).toEqual(dressed.project.own);
  });

  it("does not take a whole book or something else for pages", () => {
    expect(readPages("PK")).toBeNull();
    expect(readPages("{}")).toBeNull();
    expect(readPages("{broken")).toBeNull();
  });
});

describe("an outline from the phone", () => {
  const book = () => {
    const { desk, ids } = pair();
    const project = { ...desk.project, chapters: desk.project.chapters.map((chapter, at) => ({ ...chapter, synopsis: `About ${at}`, beats: [{ id: `beat${at}`, text: `beat ${at}` }] })) };
    return { project, texts: desk.texts, ids };
  };

  it("keeps a renamed and moved chapter's words, and its synopsis", () => {
    const { project, texts, ids } = book();
    const outline = outlineOf(project);
    const was = outlineMarks(outline);
    const [one, two, three] = outline[0].chapters;
    const sent = [{ ...outline[0], chapters: [three, { ...one, title: "The Ferry", synopsis: "" }, two] }];
    const plan = planFromOutline(project, texts, joinOutline(project, { outline: sent, was }));
    expect(plan.cut).toEqual([]);
    expect(manuscriptOrder(plan.project)).toEqual([ids[2], ids[0], ids[1]]);
    expect(plan.project.chapters.find((chapter) => chapter.id === ids[0])).toMatchObject({ title: "The Ferry", synopsis: "About 0" });
    expect(plan.texts[ids[0]]).toBe("Words 0.");
  });

  it("keeps beats and chapters the desktop has added since", () => {
    const { project, ids } = book();
    const outline = outlineOf(project);
    const was = outlineMarks(outline);
    const added = addChapter(project, "Later");
    const now = { ...added.project, chapters: added.project.chapters.map((chapter) => (chapter.id === ids[0] ? { ...chapter, beats: [...chapter.beats, { id: "x", text: "desk beat" }] } : chapter)) };
    const sent = [{ ...outline[0], chapters: outline[0].chapters.map((chapter) => (chapter.id === ids[0] ? { ...chapter, beats: [...chapter.beats, "phone beat"] } : chapter)) }];
    const joined = joinOutline(now, { outline: sent, was });
    expect(joined[0].chapters.map((chapter) => chapter.title)).toEqual(["Chapter One", "Chapter Two", "Chapter Three", "Later"]);
    expect(joined[0].chapters[0].beats).toEqual(["beat 0", "phone beat", "desk beat"]);
  });

  it("finds its chapters again after its text is edited", () => {
    const { project } = book();
    const from = outlineOf(project);
    const text = outlineText(from).replace("# Draft", "# Act One").replace("About 1", "Changed");
    expect(withIds(parseOutline(text), from)[0].chapters.map((chapter) => chapter.id)).toEqual(from[0].chapters.map((chapter) => chapter.id));
  });
});

it("takes only real picture names along with a board", () => {
  const good = "assets/0123456789abcdef01234567.jpg";
  const file = readPages(writePages({ pictures: { [good]: "AAAA", "assets/../project.toml": "AAAA", "assets/cover.jpg": "AAAA", "assets/0123456789abcdef01234567.svg": "AAAA" } }));
  expect(file?.pictures).toEqual({ [good]: "AAAA" });
});

describe("one phone between two desktops", () => {
  /** What the phone holds after taking a copy from the desktop called `desk`. */
  const taken = (from: Copy, desk: string, before?: Project["phone"]): Copy => ({ project: { ...from.project, phone: rememberDesks(before, { base: marksOf(from), brought: from.project.phone?.brought, desk }) }, texts: { ...from.texts } });
  const sent = (phone: Copy): Copy => saved({ ...phone, project: { ...phone.project, phone: { ...phone.project.phone, brought: marksOf(phone) } } });

  it("carries one desktop's work to the other, both ways, without second copies", () => {
    const { desk, ids } = pair();
    const phone = write(taken(desk, "one"), ids[1], "Phone.");
    // The other desktop has never had the book, so it takes it whole.
    const file = sent(phone);
    let two: Copy = { project: { ...file.project, phone: { brought: file.project.phone!.brought } }, texts: file.texts };
    two = write(two, ids[2], "Desk two.");
    const back = bringHome(two, phone, "two");
    expect(back.report).toMatchObject({ updated: [], added: [], both: [] });
    const onPhone = taken(back, "two", phone.project.phone);
    const home = bringHome(write(desk, ids[0], "Desk one."), sent(onPhone), "one");
    expect(home.texts).toEqual({ [ids[0]]: "Desk one.", [ids[1]]: "Phone.", [ids[2]]: "Desk two." });
    expect(home.report.both).toEqual([]);
    const again = bringHome(two, sent(taken(home, "one", onPhone.project.phone)), "two");
    expect(again.texts).toEqual({ [ids[0]]: "Desk one.", [ids[1]]: "Phone.", [ids[2]]: "Desk two." });
    expect(again.report.both).toEqual([]);
  });

  it("keeps both versions when the other desktop's copy came some other way, and never passes older words off as news", () => {
    const { desk, ids } = pair();
    const old = write(desk, ids[0], "An old draft.");
    old.project = { ...old.project, scratch: [{ id: "n", text: "Old note", createdAt: 1 }] };
    const newer = { ...desk, project: { ...desk.project, scratch: [{ id: "n", text: "New note", createdAt: 1 }] } };
    const home = bringHome(old, sent(taken(newer, "one")), "two");
    expect(home.texts[ids[0]]).toBe("An old draft.");
    expect(home.texts[`${ids[0]}-phone`]).toBe("Words 0.");
    expect(home.project.scratch?.map((note) => note.text).sort()).toEqual(["New note", "Old note"]);
    expect(home.report.both).toEqual(["Chapter One"]);
  });

  it("knows a book by when it was made, even with no chapter left in common", () => {
    const one = createEmptyProject("A").project;
    expect(sameBook({ ...one, createdAt: 5 }, { ...createEmptyProject("B").project, createdAt: 5 })).toBe(true);
    expect(sameBook({ ...one, createdAt: 5 }, { ...one, createdAt: 6 })).toBe(false);
    expect(sameBook({ ...one, createdAt: undefined }, one)).toBe(true);
  });
});

describe("one chapter written in both places", () => {
  /** The phone's file, with the words its changed chapters started from. */
  const from = (phone: Copy, start: Copy["texts"]): Copy => saved({ ...phone, project: withStart(phone, start) });
  const start = "One fish swam.\n\nTwo birds sang.\n\nThree dogs ran.";
  const begin = () => {
    const { desk, phone, ids } = pair();
    const with3 = write(desk, ids[0], start);
    return { id: ids[0], ids, desk: with3, phone: { ...write(phone, ids[0], start), project: { ...phone.project, phone: { base: marksOf(with3) } } }, words: with3.texts };
  };

  it("joins both sides' paragraphs, and words in one paragraph that don't touch", () => {
    const { id, desk, phone, words } = begin();
    const home = bringHome(write(desk, id, "One fish swam away.\n\nTwo birds sang.\n\nThree dogs ran."), from(write(phone, id, "One red fish swam.\n\nTwo birds sang.\n\nNew here.\n\nThree dogs ran."), words));
    expect(home.texts[id]).toBe("One red fish swam away.\n\nTwo birds sang.\n\nNew here.\n\nThree dogs ran.");
    expect(home.report).toMatchObject({ clashes: 0, both: [], updated: ["Chapter One"] });
    expect(home.project.cut ?? []).toEqual([]);
  });

  it("keeps the desktop's words where both changed the same ones, and asks once", () => {
    const { id, desk, phone, words } = begin();
    const theirs = from(write(phone, id, "One fish swam.\n\nTwo larks sang.\n\nFour dogs ran."), words);
    const home = saved(bringHome(write(desk, id, "One fish swam.\n\nTwo crows sang.\n\nThree dogs ran."), theirs));
    expect(home.texts[id]).toBe("One fish swam.\n\nTwo crows sang.\n\nFour dogs ran.");
    expect(home.project.clashes).toMatchObject([{ chapterId: id, mine: "Two crows sang.", theirs: "Two larks sang." }]);
    const again = bringHome(home, theirs);
    expect(again.report).toMatchObject({ clashes: 0, updated: [] });
    const [clash] = home.project.clashes!;
    expect(settled(home.texts[id], clash, "theirs")).toBe("One fish swam.\n\nTwo larks sang.\n\nFour dogs ran.");
    expect(settled(home.texts[id], clash, "both")).toBe("One fish swam.\n\nTwo crows sang.\n\nTwo larks sang.\n\nFour dogs ran.");
    expect(settled(`Before.\n\n${home.texts[id]}`, clash, "theirs")).toContain("Before.\n\nOne fish swam.\n\nTwo larks");
    // Later work on the phone is set against what it sent, so nothing already settled is asked again.
    const more = bringHome(home, from(write(phone, id, "One fish swam.\n\nTwo larks sang.\n\nFour dogs ran home."), words));
    expect(more.texts[id]).toBe("One fish swam.\n\nTwo crows sang.\n\nFour dogs ran home.");
    expect(more.report.clashes).toBe(0);
  });

  it("goes back and forth without second copies, and takes back what the phone undid", () => {
    const { id, desk, phone, words } = begin();
    let home: Copy = saved(bringHome(write(desk, id, `${start}\n\nDesk.`), from(write(phone, id, `Phone.\n\n${start}`), words)));
    expect(home.texts[id]).toBe(`Phone.\n\n${start}\n\nDesk.`);
    // The phone takes that copy in, having written on meanwhile.
    const theirs = from(write(phone, id, `Phone, more.\n\n${start}`), words);
    const caught = bringHome(home, theirs, undefined, true);
    expect(caught.texts[id]).toBe(`Phone, more.\n\n${start}\n\nDesk.`);
    const next: Copy = { ...caught, project: { ...caught.project, phone: { base: marksOf(home), brought: home.project.phone!.brought } } };
    home = saved(bringHome(home, from(next, home.texts)));
    expect(home.texts[id]).toBe(caught.texts[id]);
    // Back to how the phone got it: a change like any other.
    home = bringHome(home, from(write(next, id, `Phone.\n\n${start}\n\nDesk.`), { ...words, [id]: `Phone.\n\n${start}\n\nDesk.` }));
    expect(home.texts[id]).toBe(`Phone.\n\n${start}\n\nDesk.`);
  });

  /** What a phone that syncs by itself does: sends its book, then takes the desktop's if that is any different (see mobile/src/sync). */
  const round = (desk: Copy, phone: Copy, origin: Copy["texts"], send = true, take = true) => {
    const marked = from(phone, origin);
    const sent: Copy = { ...marked, project: { ...marked.project, phone: { ...marked.project.phone, brought: marksOf(phone) } } };
    const home = send ? saved(bringHome(desk, sent)) : desk;
    if (!take) return { desk: home, phone, origin };
    const caught = saved(bringHome(home, from(phone, origin), undefined, true));
    return { desk: home, phone: { ...caught, project: { ...caught.project, phone: { base: marksOf(home), brought: home.project.phone?.brought } } }, origin: home.texts };
  };

  it("still joins both sides' work after the phone sent a chapter just as it had come", () => {
    const { id, desk, phone, words } = begin();
    let now = round(write(desk, id, `${start}\n\nDesk.`), write(phone, id, `Phone.\n\n${start}`), words);
    now = round(now.desk, now.phone, now.origin, true, false);
    now = round(write(now.desk, id, `${now.desk.texts[id]} More.`), write(now.phone, id, `${now.phone.texts[id]} Other.`), now.origin);
    expect(now.desk.project.cut ?? []).toEqual([]);
    expect(now.desk.project.clashes).toHaveLength(1);
    expect(now.phone.texts[id]).toBe(now.desk.texts[id]);
  });

  it("never loses a word, whatever order things are written and synced in", () => {
    for (let seed = 1; seed <= 150; seed++) {
      let state = seed * 7919;
      const random = (most: number) => ((state = (state * 1103515245 + 12345) % 2147483648), Math.floor((state / 2147483648) * most));
      const { id, desk, phone, words } = begin();
      let now: ReturnType<typeof round> = { desk, phone, origin: words };
      const typed: string[] = [];
      const edit = (copy: Copy): Copy => {
        const paragraphs = copy.texts[id].split("\n\n");
        const word = `w${seed}x${typed.length}`;
        typed.push(word);
        const at = random(paragraphs.length);
        const kind = random(3);
        if (kind === 0) paragraphs.splice(at, 0, `${word}.`);
        else paragraphs[at] = kind === 1 ? `${paragraphs[at]} ${word}` : `${word} ${paragraphs[at]}`;
        return write(copy, id, paragraphs.join("\n\n"));
      };
      for (let step = 0; step < 14; step++) {
        const what = random(4);
        if (what === 0) now = { ...now, desk: edit(now.desk) };
        else if (what === 1) now = { ...now, phone: edit(now.phone) };
        else now = round(now.desk, now.phone, now.origin, random(4) > 0, random(3) > 0);
      }
      now = round(now.desk, now.phone, now.origin);
      now = round(now.desk, now.phone, now.origin);
      const kept = JSON.stringify([now.desk.texts, now.desk.project.clashes]);
      expect(typed.filter((word) => !new RegExp(`${word}\\b`).test(kept)), `seed ${seed}`).toEqual([]);
      expect(now.phone.texts[id], `seed ${seed}`).toBe(now.desk.texts[id]);
      expect(now.desk.project.cut ?? [], `seed ${seed}`).toEqual([]);
    }
  });

  it("takes a deleted chapter out on both sides, unless it was worked on or put back", () => {
    const { ids, desk, phone, words } = begin();
    const gone = from({ ...phone, project: removeChapter(phone.project, ids[1]) }, words);
    const home = saved(bringHome(desk, gone));
    expect(home.project.cut).toEqual([ids[1]]);
    expect(homecomingText(bringHome(desk, gone).report)).toBe("1 chapter deleted there is in Cut Content.");
    expect(bringHome(home, gone, undefined, true).project.chapters.map((chapter) => chapter.id)).not.toContain(ids[1]);
    const back: Copy = { ...home, project: restoreChapter(home.project, ids[1]) };
    expect(bringHome(back, gone).project.cut ?? []).toEqual([]);
    expect(manuscriptOrder(bringHome(back, gone, undefined, true).project)).toContain(ids[1]);
    expect(bringHome(write(desk, ids[1], "Worked on."), gone).report.kept).toEqual(["Chapter Two"]);
  });

  it("takes out notes and boards deleted on the phone, if nothing was done to them here", () => {
    const { desk, phone } = begin();
    const full = (copy: Copy): Copy => ({ ...copy, project: { ...copy.project, scratch: [note("a", "One"), note("b", "Two"), note("c", "")], boards: [board("x", "X"), board("y", "Y")] } });
    const here = full(desk);
    const file = saved({ ...phone, project: { ...phone.project, phone: { base: marksOf(here) }, scratch: [], boards: [] } });
    const changed: Copy = { ...here, project: { ...here.project, scratch: [note("a", "One"), note("b", "Two, more"), note("c", "")] } };
    const home = bringHome(changed, file);
    expect(home.project.scratch!.map((item) => item.id)).toEqual(["b", "c"]);
    expect(home.project.boards).toEqual([]);
    expect(home.report.also).toEqual(["1 note deleted", "board “X” and “Y” deleted"]);
  });
});
