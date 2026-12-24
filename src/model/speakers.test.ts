import { describe, expect, it } from "vitest";
import { chapterLines } from "../voice/lines";
import { addEntry, updateEntry } from "./bible";
import { createEmptyProject, manuscriptOrder } from "./project";
import { castOf, chapterSpeeches, fixSpeech, parseTableRead, speechesIn } from "./speakers";
import { blockTexts } from "./notePins";

function people(prose: string) {
  const { project } = createEmptyProject("Test");
  const mara = addEntry(project, "character", "Mara Holt");
  const tom = addEntry(mara.project, "character", "Tom");
  const ida = addEntry(tom.project, "character", "Ida Holt");
  const all = updateEntry(ida.project, tom.id, { aliases: ["the ferryman"] });
  const [chapterId] = manuscriptOrder(all);
  const cast = castOf(all, { [chapterId]: prose });
  const names = new Map([[mara.id, "Mara"], [tom.id, "Tom"], [ida.id, "Ida"]]);
  const who = (speeches: ReturnType<typeof speechesIn>) => speeches.map((speech) => `${speech.who ? names.get(speech.who) : "?"}${speech.sure ? "" : "~"}`);
  return { project: all, chapterId, cast, who, mara: mara.id, tom: tom.id, ida: ida.id, names };
}
const heard = (prose: string) => {
  const { cast, who } = people(prose);
  return who(speechesIn(prose, cast));
};

describe("who says what", () => {
  it("reads tags either side, with other names, and leaves the one spoken to alone", () => {
    expect(heard("“Come in,” said Mara.\n\nTom quietly asked, “Is it cold?”\n\n“Always,” the ferryman said to Mara.\n\n“No,” Mara told Tom, “it isn’t.”")).toEqual(["Mara", "Tom", "Tom", "Mara", "Mara"]);
  });

  it("takes turns when nobody is named, and says it is guessing", () => {
    expect(heard("“Come in,” said Mara.\n\n“Is it cold?” asked Tom.\n\n“Always.”\n\n“I see.”\n\n“Do you?”")).toEqual(["Mara", "Tom", "Mara~", "Tom~", "Mara~"]);
  });

  it("goes by who acts beside the words", () => {
    expect(heard("Mara closed the door. “Sit down.”\n\nTom looked at Mara. “I’d rather stand.”")).toEqual(["Mara~", "Tom~"]);
  });

  it("follows she and he from how the prose uses them", () => {
    expect(heard("Mara pulled her coat around her.\n\nTom rubbed his hands.\n\n“Cold,” he said.\n\n“It is,” she said.")).toEqual(["Tom", "Mara"]);
  });

  it("takes someone the prose has just named over the scene's cast list", () => {
    const prose = "Mara shook the rain from her sleeves.\n\n“You’re late,” said Tom.\n\n“The bridge is out.” She hung up her coat.\n\n“Again?”";
    const { cast, who, tom, ida } = people(prose);
    expect(who(speechesIn(prose, cast, [{ cast: [tom, ida] }]))).toEqual(["Tom", "Mara~", "Tom~"]);
  });

  it("carries a speech on over paragraphs", () => {
    expect(heard("“It began,” said Tom, “in the spring.\n\n“Nobody saw it.”")).toEqual(["Tom", "Tom", "Tom"]);
  });

  it("leaves words quoted for their own sake to the narrator", () => {
    expect(heard("The “ferry” was a raft.\n\nIt had a sign, “No Swimming”, and a rope.")).toEqual([]);
  });

  it("does not guess with nothing to go on, or by a last name two share", () => {
    expect(heard("“Who’s there?”")).toEqual(["?~"]);
    expect(heard("“Come in,” said Holt.")).toEqual(["?~"]);
  });

  it("uses the scene's point of view for I, and its cast for the answer", () => {
    const prose = "“Come in,” I said.\n\n“Thank you.”";
    const { cast, who, mara, tom } = people(prose);
    expect(who(speechesIn(prose, cast, [{ pov: mara, cast: [mara, tom] }]))).toEqual(["Mara", "Tom~"]);
  });

  it("keeps the writer's corrections when the words around them change", () => {
    const prose = "“Yes.”\n\n“Yes.”";
    const { project, chapterId, cast, who, ida } = people(prose);
    const fixed = fixSpeech(project, chapterId, prose, chapterSpeeches(project, chapterId, prose, cast), 1, ida);
    const later = `Rain.\n\n${prose}\n\nMore rain.`;
    expect(who(chapterSpeeches(fixed, chapterId, later, cast))).toEqual(["?~", "Ida"]);
    expect(parseTableRead(JSON.parse(JSON.stringify(fixed.tableRead)), new Set([chapterId]))).toEqual(fixed.tableRead);
    expect(parseTableRead({ voices: { a: 1 }, fixes: [{ chapterId: "gone", text: "", nth: 0, who: "" }] }, new Set())).toEqual({ voices: {} });
  });
});

describe("lines for a table read", () => {
  it("cuts speech from narration, losing and moving nothing", () => {
    const prose = "“Come in,” said Mara, “and shut the door. It is cold.” She sat.\n\n—\n\nNobody spoke.";
    const { cast, mara } = people(prose);
    const lines = chapterLines("", prose, speechesIn(prose, cast));
    expect(lines.map((line) => [line.who === mara, line.text])).toEqual([
      [true, "“Come in,”"],
      [false, "said Mara,"],
      [true, "“and shut the door. It is cold.”"],
      [false, "She sat."],
      [false, "Nobody spoke."],
    ]);
    const blocks = blockTexts(prose);
    for (const line of lines) expect(blocks[line.block].slice(line.at, line.at + line.length)).toBe(line.text);
    expect(chapterLines("", prose).every((line) => !line.who)).toBe(true);
  });
});
