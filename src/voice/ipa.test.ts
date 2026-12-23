import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromIpa, isIpa, sayingParts } from "./ipa";
import { Pronouncer } from "./pronounce";

const alphabet = JSON.parse(readFileSync("public/voice/alphabet.json", "utf8")) as Record<string, number>;

describe("sayings in IPA", () => {
  it("are told apart from plain spellings", () => {
    for (const ipa of ["/kiva/", "[kiva]", "ˈkiːvə", "ʃəˈvɔːn"]) expect(isIpa(ipa), ipa).toBe(true);
    for (const plain of ["KEE-va", "NEEV", "tha-LASS-ar", "Æthel", "and/or", "zoe-ee"]) expect(isIpa(plain), plain).toBe(false);
  });

  it("match how the voice's own dictionary writes the same words", () => {
    const us = { "ˈfɑːðər": "fˈɑðəɹ", "d͡ʒʌd͡ʒ": "ʤˈʌʤ", tʃɜːrtʃ: "ʧˈɜɹʧ", deɪ: "dˈA", kaʊ: "kˈW", bɔɪ: "bˈY", "ˈmjuːzɪk": "mjˈuzɪk", hɪər: "hˈɪɹ", "ˈlɪt(ə)l": "lˈɪtəl", kɑːrd: "kˈɑɹd", dɔːr: "dˈɔɹ", hɒt: "hˈɑt", bed: "bˈɛd", "ʃəˈvɔn": "ʃəvˈɔn", "ˈbʌtn̩": "bˈʌtᵊn" };
    for (const [ipa, said] of Object.entries(us)) expect(fromIpa(`/${ipa}/`, "us"), ipa).toBe(said);
    const gb = { "ˈfɑːðə": "fˈɑːðə", tʃɜːtʃ: "ʧˈɜːʧ", tʃɜrtʃ: "ʧˈɜːʧ", ɡəʊ: "ɡˈQ", hot: "hˈQt", hɒt: "hˈɒt", heə: "hˈɛː", hɪə: "hˈɪə", kɑːrd: "kˈɑːd", kæt: "kˈat", "ˈrɪvər": "ɹˈɪvə" };
    for (const [ipa, said] of Object.entries(gb)) expect(fromIpa(`/${ipa}/`, "gb"), ipa).toBe(said);
  });

  it("puts the stress on the vowel, wherever it was written", () => {
    expect(fromIpa("/ˌhɜːrˈmaɪ.ə.ni/", "us")).toBe("hˌɜɹmˈIəni");
    expect(fromIpa("/ˈstreɪndʒər/", "us")).toBe("stɹˈAnʤəɹ");
    expect(fromIpa("/xoˈse/", "us")).toBe("xOsˈA");
    expect(fromIpa("/'kiva/", "us")).toBe("kˈivɑ");
  });

  it("only uses sounds the voice has", () => {
    for (const accent of ["us", "gb"] as const) {
      for (const sound of fromIpa("/ʀɬʍɦɱɓɗɠʐʑʉɵʏɘɞʰʷç ñãøœyɯɤʎɲɣχβɸ/", accent)) expect(alphabet[sound], `${accent} ${sound} ${sound.codePointAt(0)!.toString(16)}`).toBeDefined();
    }
  });

  it("keeps a part for each word of a longer name", () => {
    expect(sayingParts("/ˈkiːrən hoʊlt/")).toEqual(["/ˈkiːrən/", "/hoʊlt/"]);
    expect(sayingParts("KEER-an /hoʊlt/")).toEqual(["KEER-an", "/hoʊlt/"]);
  });

  it("are read in the story, endings and all", () => {
    const dictionary = readFileSync("public/voice/us.txt", "utf8");
    const reader = new Pronouncer("us", dictionary, () => "?");
    reader.setOwn([{ word: "Caoimhe", as: "/ˈkiːvə/" }]);
    expect(reader.sounds("Caoimhe left.")).toBe("kˈivə lˈɛft.");
    expect(reader.sounds("Caoimhe’s")).toBe("kˈivəz");
  });
});
