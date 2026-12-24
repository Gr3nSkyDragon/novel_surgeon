/**
 * Makes public/thesaurus/words.bin, the thesaurus the desk looks words up in,
 * from WordNet 3.1:
 *
 *   npm pack wordnet-db@3.1.14 && tar xzf wordnet-db-3.1.14.tgz
 *   node scripts/build_thesaurus.mjs package/dict
 *
 * The file is gzipped text of two parts with an empty line between them:
 *   senses: part of speech (n v a r), meaning, words, narrower senses, alike senses, wider senses where there is nothing else
 *   words:  the word, then its senses, the usual ones first
 * Fields are split by tabs and lists by "|". A sense is known by its line.
 * It ends in .bin so no web server unpacks it on the way.
 */
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const dict = process.argv[2];
const fiction = JSON.parse(fs.readFileSync(new URL("../src/analysis/data/fiction-words.json", import.meta.url), "utf8"));
const rates = new Map(fiction.words.split(" ").map((word, index) => [word, fiction.rates[index]]));
const rate = (word) => rates.get(word) ?? (word.includes(" ") ? Math.min(...word.split(" ").map((part) => rates.get(part) ?? 0)) / 50 : 0);
/** Slurs and insults are not suggestions. */
const RUDE = /\b(?:ethnic slur|offensive|obscene|vulgar|disparaging|derogatory|slur|insulting terms?)\b/i;
/** As many narrower words as are worth reading through. */
const NARROW = 40;
const CRUDE = /fuck|shit|cunt|nigg|\bfag|\bpiss|\bwop\b|\bspic\b|\bkike/;

const lines = (name) => fs.readFileSync(path.join(dict, name), "utf8").split("\n").filter((line) => line && !line.startsWith("  "));
const FILES = { n: "noun", v: "verb", a: "adj", r: "adv" };
const senses = new Map();
for (const [pos, name] of Object.entries(FILES)) {
  for (const line of lines(`data.${name}`)) {
    const [head, gloss = ""] = line.split(" | ");
    const parts = head.split(" ");
    const count = parseInt(parts[3], 16);
    const words = [];
    for (let n = 0; n < count; n += 1) words.push(parts[4 + n * 2].replace(/\((?:a|p|ip)\)$/, "").replace(/_/g, " "));
    const from = 4 + count * 2 + 1;
    const pointers = [];
    for (let at = from; at < from + Number(parts[from - 1]) * 4; at += 4) pointers.push([parts[at], `${parts[at + 2] === "s" ? "a" : parts[at + 2]}${parts[at + 1]}`]);
    if (RUDE.test(gloss)) continue;
    // Names of people and places are not words to choose between.
    const plain = words.filter((word) => /^[a-z][a-z' -]*$/.test(word) && word.split(" ").length <= 3 && !CRUDE.test(word));
    if (!plain.length) continue;
    senses.set(`${pos}${parts[0]}`, { pos, gloss: gloss.split(/; "|;/)[0].replace(/^\([^)]*\)\s*/, "").trim().slice(0, 90), words: [...new Set(plain)].sort((a, b) => (rate(b) > rate(a) ? 1 : 0) - (rate(a) > rate(b) ? 1 : 0)), narrow: pointers.filter(([kind]) => kind === "~").map(([, to]) => to), broad: pointers.filter(([kind]) => kind === "@").map(([, to]) => to), alike: pointers.filter(([kind]) => kind === "&" || kind === "^").map(([, to]) => to) });
  }
}
// A sense with no other word for it has at least the one it is a kind of: "whisper" has "speak".
for (const sense of senses.values()) if (sense.words.length === 1 && !sense.narrow.some((key) => senses.has(key)) && !sense.alike.length) sense.wide = sense.broad;
const order = new Map([...senses.keys()].map((key, index) => [key, index]));
const usual = (key) => Math.max(...senses.get(key).words.map(rate));
const list = (keys, most) => [...new Set(keys)].filter((key) => order.has(key)).sort((a, b) => usual(b) - usual(a)).slice(0, most).map((key) => order.get(key)).join("|");
const first = [...senses.values()].map((sense) => [sense.pos, sense.gloss, sense.words.join("|"), sense.pos === "a" || sense.pos === "r" ? "" : list(sense.narrow, NARROW), list(sense.alike, NARROW), list(sense.wide ?? [], 3)].join("\t"));

const byWord = new Map();
const used = new Map();
for (const line of lines("index.sense")) {
  const [key, offset, , tagged] = line.split(" ");
  const pos = " nvara"[Number(key.split("%")[1][0])];
  used.set(`${pos}${offset}${key.split("%")[0]}`, Number(tagged));
}
for (const [pos, name] of Object.entries(FILES)) {
  for (const line of lines(`index.${name}`)) {
    const parts = line.trim().split(/\s+/);
    const word = parts[0].replace(/_/g, " ");
    const found = parts.slice(-Number(parts[2])).map((offset) => `${pos}${offset}`).filter((key) => order.has(key) && senses.get(key).words.includes(word));
    if (found.length) byWord.set(word, [...(byWord.get(word) ?? []), ...found.map((key, index) => ({ key, index, times: used.get(`${key}${parts[0]}`) ?? 0 }))]);
  }
}
/** Something to offer: another word for it, or a sense near it that has one. */
const helps = (key) => senses.get(key).words.length > 1 || senses.get(key).narrow.length || senses.get(key).alike.length || senses.get(key).wide?.length;
const second = [...byWord].sort(([a], [b]) => (a < b ? -1 : 1)).map(([word, found]) => {
  const keys = found.filter(({ key }) => helps(key)).sort((a, b) => b.times - a.times || a.index - b.index).map(({ key }) => order.get(key));
  return keys.length ? `${word}\t${keys.join("|")}` : "";
}).filter(Boolean);

const text = `${first.join("\n")}\n\n${second.join("\n")}\n`;
const out = new URL("../public/thesaurus/words.bin", import.meta.url);
fs.writeFileSync(out, gzipSync(text, { level: 9 }));
console.log(`${first.length} senses, ${second.length} words, ${(text.length / 1e6).toFixed(1)} MB, ${(fs.statSync(out).size / 1e6).toFixed(2)} MB packed`);
