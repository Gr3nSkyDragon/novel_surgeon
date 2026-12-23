import { describe, expect, it } from "vitest";
import { toWav } from "../voice/wav";
import { mendParagraphs } from "../voice/mend";
import { speechToText } from "../../../src/dictation/speech";
import { dropEmpty, keepRecording, speakIntoNote } from "./notes";
import { speakInto, type Point } from "./outline";
import { clearSpot } from "./board";

describe("dictated notes", () => {
  it("starts a note, then adds to it", () => {
    const first = speakIntoNote([], null, "Mara lies.");
    const second = speakIntoNote(first.notes, first.id, "The bell knows.");
    expect(second.notes.map((note) => note.text)).toEqual(["Mara lies. The bell knows."]);
  });

  it("keeps a recording even when no words were heard, and only then keeps an empty note", () => {
    const [note] = keepRecording([], null, { id: "r", seconds: 3, createdAt: 0 });
    expect(note).toMatchObject({ text: "", recordings: [{ id: "r" }] });
    expect(dropEmpty([note], note.id)).toHaveLength(1);
    expect(dropEmpty([{ ...note, recordings: [] }], note.id)).toHaveLength(0);
  });

  it("writes a playable WAV", async () => {
    const view = new DataView(await toWav([new Int16Array([1, 2]), new Int16Array([3])]).arrayBuffer());
    expect([view.byteLength, view.getUint32(40, true), view.getUint32(24, true), view.getInt16(48, true)]).toEqual([50, 6, 16000, 3]);
  });
});

describe("dictated outlines", () => {
  const talk = (points: Point[], ...phrases: string[]) => {
    let step = { points, focus: points.at(-1)!.id, caret: 0, pending: null } as ReturnType<typeof speakInto>;
    for (const phrase of phrases) step = speakInto(step.points, step.focus, phrase, step.pending);
    return step.points.map((point) => `${point.depth} ${point.text}`);
  };
  const blank = () => [{ id: "a", text: "", depth: 0 }];

  it("follows spoken commands", () => {
    expect(talk(blank(), "The Crossing.", "Go deeper.", "The Ferry.", "Subpoint.", "Mara pays.", "Next point.", "The bell.", "Go back up.", "The Storm.", "Go to the top.", "The Island.")).toEqual([
      "0 The Crossing", "1 The Ferry", "2 Mara pays", "2 The bell", "1 The Storm", "0 The Island",
    ]);
    expect(talk(blank(), "One", "top level", "Two")).toEqual(["0 One", "0 Two"]);
  });

  it("only takes a whole phrase as a command", () => {
    expect(talk(blank(), "The next point is weak.")).toEqual(["0 The next point is weak"]);
  });
});

it("puts a spoken idea somewhere clear", () => {
  const spot = clearSpot([{ id: "a", text: "", x: 0, y: 0, scale: 1, color: "" }], { x: 0, y: 0 }, () => ({ w: 160, h: 50 }));
  expect(Math.abs(spot.x) > 172 || Math.abs(spot.y) > 59).toBe(true);
});

it.each([
  ['He laughed, "New paragraph, that is why the bell stops ringing."', "He laughed.\n\nThat is why the bell stops ringing."],
  ['Her own, a "You" paragraph, that is why.', "Her own.\n\nThat is why."],
  ['Her own "You Paragraph" ? that is why.', "Her own\n\nThat is why."],
  ['Her own, "You Paragraph", that is why.', "Her own.\n\nThat is why."],
  ["He laughed new paragraph. That is why.", "He laughed\n\nThat is why."],
  ["He started a new paragraph.", "He started a new paragraph."],
  ['She said, "Go home."', 'She said, "Go home."'],
])("mends %s", (heard, wanted) => expect(speechToText(mendParagraphs(heard))).toBe(wanted));
