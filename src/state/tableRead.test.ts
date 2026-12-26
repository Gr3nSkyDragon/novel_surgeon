import { describe, expect, it } from "vitest";
import { proposeNames } from "../model/autofill";
import { entriesOf } from "../model/bible";
import { bookText } from "../model/bibleMentions";
import { createEmptyProject } from "../model/project";
import { FIRST_VOICE, VOICE_GROUPS } from "../voice/voices";
import { castNames, suggestVoices } from "./tableRead";

describe("casting a table read", () => {
  it("starts from a book with no Story Bible", () => {
    const { project } = createEmptyProject("Cast");
    const line = (who: string, text: string) => `“${text},” said ${who}. ${who} looked at the river.`;
    const texts = { [project.chapters[0].id]: Array.from({ length: 6 }, (_, at) => `${line("Mara", `Come in ${at}`)}\n\n${line("Julian", `Not yet ${at}`)}`).join("\n\n") };
    const picks = proposeNames(project, bookText(project, texts)).filter((pick) => pick.found.kind === "character");
    const next = castNames(project, texts, picks, FIRST_VOICE);
    const people = entriesOf(next, "character");
    expect(people.map((person) => person.name).sort()).toEqual(["Julian", "Mara"]);
    const voices = people.map((person) => next.tableRead!.voices[person.id]);
    expect(new Set([...voices, FIRST_VOICE]).size).toBe(3);
  });

  it("uses the better voices before the rougher ones", () => {
    const rough = new Set(VOICE_GROUPS.flatMap((group) => group.voices).filter((voice) => voice.rough).map((voice) => voice.id));
    const many = suggestVoices(Array.from({ length: 6 }, (_, at) => ({ id: String(at), gender: "he" })), {}, FIRST_VOICE);
    expect(Object.values(many).slice(0, 5).some((voice) => rough.has(voice))).toBe(false);
    expect(rough.has(many["5"])).toBe(true);
  });
});
