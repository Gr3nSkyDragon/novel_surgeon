import { describe, expect, it } from "vitest";
import { createEmptyProject, parseProject } from "../model/project";
import { addScratchNote, dictateIntoNote, joinSpoken, removeScratchNote } from "../model/scratch";
import { FRAME, SAMPLE_RATE, Segmenter } from "./segmenter";
import { speechToText } from "./speech";

describe("speechToText", () => {
  it("drops descriptions of noises", () => {
    expect(speechToText(" [BLANK_AUDIO]")).toBe("");
    expect(speechToText("(wind blowing) She waited.")).toBe("She waited.");
  });

  it("starts paragraphs on command, but not when talking about one", () => {
    expect(speechToText("It was cold. New paragraph. She left.")).toBe("It was cold.\n\nShe left.");
    expect(speechToText("It was cold, new paragraph, she left.")).toBe("It was cold.\n\nShe left.");
    expect(speechToText("New paragraph.")).toBe("\n\n");
    expect(speechToText("She began a new paragraph in her diary.")).toBe("She began a new paragraph in her diary.");
  });

  it("writes spoken quotation marks", () => {
    expect(speechToText("Open quote, come home, close quote, it said.")).toBe('"Come home," it said.');
    expect(speechToText("It said, open quote come home. Close quote. New paragraph, open quote no, close quote.")).toBe('It said, "Come home."\n\n"No."');
  });
});

describe("dictated notes", () => {
  it("joins phrases with one space and keeps paragraph breaks", () => {
    expect(joinSpoken("", "Hello.")).toBe("Hello.");
    expect(joinSpoken("One.", "Two.")).toBe("One. Two.");
    expect(joinSpoken("One.\n\n", "Two.")).toBe("One.\n\nTwo.");
    expect(joinSpoken('It said, "', "Come home.")).toBe('It said, "Come home.');
    expect(joinSpoken('"Come home.', speechToText("Close quote."))).toBe('"Come home."');
    expect(joinSpoken("One. ", "\n\nTwo.")).toBe("One.\n\nTwo.");
  });

  it("adds to the chosen note, or a new one if it was deleted, and survives saving", () => {
    const start = addScratchNote(createEmptyProject("Book").project, "First");
    const more = dictateIntoNote(start.project, start.id, "second.");
    expect(more.project.scratch?.map((note) => note.text)).toEqual(["First second."]);
    const gone = dictateIntoNote(removeScratchNote(more.project, start.id), start.id, "Third.");
    expect(gone.id).not.toBe(start.id);
    expect(parseProject(JSON.stringify(gone.project)).scratch).toEqual(gone.project.scratch);
    expect(parseProject(JSON.stringify({ ...gone.project, scratch: undefined })).scratch).toEqual([]);
  });
});

describe("Segmenter", () => {
  const frames = (seconds: number, level: number) =>
    Array.from({ length: Math.round((seconds * SAMPLE_RATE) / FRAME) }, () => Float32Array.from({ length: FRAME }, (_, i) => Math.sin(i / 3) * level));
  const run = (...parts: Float32Array[][]) => {
    const segmenter = new Segmenter();
    const phrases = parts.flat().map((frame) => segmenter.push(frame)).filter((phrase) => phrase !== null);
    return { segmenter, lengths: phrases.map((phrase) => phrase.length / SAMPLE_RATE) };
  };

  it("cuts at pauses and ignores silence and blips", () => {
    expect(run(frames(5, 0.001)).lengths).toEqual([]);
    expect(run(frames(0.1, 0.2), frames(2, 0.001)).lengths).toEqual([]);
    const { lengths } = run(frames(1, 0.001), frames(2, 0.2), frames(1, 0.001), frames(3, 0.2), frames(1, 0.001));
    expect(lengths).toHaveLength(2);
    expect(lengths[0]).toBeGreaterThan(2);
    expect(lengths[0]).toBeLessThan(3.5);
  });

  it("learns the hum of a noisy room", () => {
    expect(run(frames(20, 0.007), frames(2, 0.2), frames(2, 0.007)).lengths.length).toBeGreaterThan(0);
  });

  it("splits long speech at the quietest moment and loses nothing", () => {
    const { segmenter, lengths } = run(frames(22, 0.2), frames(0.1, 0.08), frames(10, 0.2));
    expect(lengths).toHaveLength(1);
    expect(lengths[0]).toBeCloseTo(22.1, 0);
    expect((segmenter.flush()?.length ?? 0) / SAMPLE_RATE + lengths[0]).toBeCloseTo(32.1, 0);
  });
});
