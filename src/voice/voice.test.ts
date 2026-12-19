import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadGuesser } from "./guess";
import { id3 } from "./id3";
import { PAUSE, chapterLines, spansOf } from "./lines";
import { cardinal, ordinal, spellNumbers, year } from "./numbers";
import { Pronouncer, tidy } from "./pronounce";
import { VOICE_RATE, trimSilence } from "./sound";

const file = (name: string) => readFileSync(new URL(`../../public/voice/${name}`, import.meta.url));
function reader(accent: "us" | "gb"): Pronouncer {
  const guesses = file(`${accent}.bin`);
  return new Pronouncer(accent, file(`${accent}.txt`).toString("utf8"), loadGuesser(guesses.buffer.slice(guesses.byteOffset, guesses.byteOffset + guesses.length) as ArrayBuffer));
}
const us = reader("us");
const gb = reader("gb");

describe("numbers as they are said", () => {
  it("counts, orders and names years", () => {
    expect(cardinal(3412)).toBe("three thousand four hundred and twelve");
    expect(ordinal(21)).toBe("twenty-first");
    expect(ordinal(30)).toBe("thirtieth");
    expect([1984, 1905, 1900, 2006].map(year)).toEqual(["nineteen eighty-four", "nineteen oh five", "nineteen hundred", "two thousand and six"]);
  });
  it("reads times, money and decades", () => {
    expect(spellNumbers("At 10:05 he paid $5.50.")).toBe("At ten oh five he paid five dollars and fifty cents.");
    expect(spellNumbers("$1 in the 1920s")).toBe("one dollar in the nineteen twenties");
    expect(spellNumbers("3.5 miles, 50%")).toBe("three point five miles, fifty percent");
  });
});

describe("tidy", () => {
  it("writes out short forms and keeps one kind of every mark", () => {
    expect(tidy("Mr. Ashgrove met Dr. Vale...")).toBe("Mister Ashgrove met Doctor Vale…");
    expect(tidy('"Wait--" He paused.')).toBe("“Wait—” He paused.");
    expect(tidy("Chapter IV")).toBe("Chapter four");
  });
});

describe("pronunciation", () => {
  it("tells apart words that are spelled the same", () => {
    expect(us.sounds("He had read it.")).toContain("ɹˈɛd");
    expect(us.sounds("She will read it.")).toContain("ɹˈid");
    expect(us.sounds("They live here.")).toContain("lˈɪv");
    expect(us.sounds("The live music stopped.")).toContain("lˈIv");
    expect(us.sounds("Close the door.")).toContain("klˈOz");
    expect(us.sounds("He stood close to her.")).toContain("klˈOs");
    expect(us.sounds("He wound the rope; the wound bled.")).toBe("hˌi wˈWnd ðə ɹˈOp; ðə wˈund blˈɛd.");
    expect(us.sounds("I object to that object.")).toContain("əbʤˈɛkt tə ðæt ˈɑbʤəkt");
    expect(us.sounds("She used to run.")).toContain("jˈust");
  });
  it("changes the small words before a vowel", () => {
    expect(us.sounds("the apple, the river")).toBe("ði ˈæpᵊl, ðə ɹˈɪvəɹ");
  });
  it("builds endings, and knows common names", () => {
    expect(us.sounds("Chloe's")).toBe("klˈOiz");
    expect(us.sounds("stumblin' home")).toBe("stˈʌmbᵊlɪn hˈOm");
    expect(gb.sounds("bath")).toBe("bˈɑːθ");
  });
  it("guesses invented names, and says them the writer's way when told", () => {
    expect(us.sounds("Ashgrove")).toBe("ˈæʃɡɹOv");
    us.setOwn([{ word: "Thalassar", as: "tha-LASS-ar" }]);
    const said = us.sounds("Thalassar's");
    us.setOwn([]);
    expect(said).not.toBe(us.sounds("Thalassar's"));
    expect(said).toMatch(/lˈæs.*z$/);
  });
  it("lists the words it would only be guessing at, most used first", () => {
    expect(us.unsure("Thalassar met Undhlawafa. Thalassar smiled at Mara and Chloe.")).toEqual(["Thalassar", "Undhlawafa"]);
  });
});

describe("lines", () => {
  const text = (value: string) => spansOf(value).map(([from, to]) => value.slice(from, to));
  it("reads short sentences together and keeps names whole", () => {
    expect(text("No. Not yet. The river was cold, and the river kept the cold long after the sun had gone.")).toHaveLength(1);
    expect(text("She walked to the end of the pier and waited for Mr. Ashgrove to come. The tide was already going out by the time he did.")).toEqual([
      "She walked to the end of the pier and waited for Mr. Ashgrove to come.",
      "The tide was already going out by the time he did.",
    ]);
  });
  it("splits very long sentences without losing a word", () => {
    const long = `${"The road went on past the mill, over the bridge and up the hill, ".repeat(12)}and stopped.`;
    const parts = text(long);
    expect(parts.every((part) => part.length <= 300)).toBe(true);
    expect(parts.join(" ")).toBe(long);
  });
  it("starts with the title and rests at scene breaks and the end", () => {
    const lines = chapterLines("3", "The river was cold, and it kept the cold.\n\n***\n\nMorning came.");
    expect(lines.map((line) => [line.block, line.text, line.pause])).toEqual([
      [-1, "Chapter 3.", PAUSE.title],
      [0, "The river was cold, and it kept the cold.", PAUSE.scene],
      [2, "Morning came.", PAUSE.chapter],
    ]);
  });
});

describe("sound files", () => {
  it("cuts silence but not speech", () => {
    const samples = new Float32Array(VOICE_RATE);
    samples.fill(0.3, 10000, 12000);
    const cut = trimSilence(samples);
    expect(cut.length).toBe(2000 + VOICE_RATE * 0.09);
    expect(trimSilence(new Float32Array(500)).length).toBe(0);
  });
  it("labels an MP3 with its title and chapters", () => {
    const label = id3({ title: "Café", album: "Café", chapters: [{ title: "One", start: 0, end: 2.5 }] });
    const size = (label[6] << 21) | (label[7] << 14) | (label[8] << 7) | label[9];
    expect(size).toBe(label.length - 10);
    const plain = Buffer.from(label).toString("latin1");
    for (const part of ["ID3", "TIT2", "CTOC", "CHAP"]) expect(plain).toContain(part);
    expect(Buffer.from(label).includes(Buffer.from("Café", "utf16le"))).toBe(true);
  });
});
