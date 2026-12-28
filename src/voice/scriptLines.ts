import { calm, headingParts, parseFountain, plainText, type ScriptLine } from "../model/screenplay";
import type { Speech } from "../model/speakers";
import { PAUSE, spansOf, type Line } from "./lines";

/**
 * A screenplay cut into lines to read aloud. The headings are said in full,
 * and in a table read those with a voice of their own need no name before
 * they speak.
 */
export function scriptLines(script: string, speeches: Speech[] = [], voices: Record<string, string> = {}): Line[] {
  const { lines } = parseFountain(script);
  const said = new Map(speeches.map((speech) => [speech.block, speech.who]));
  const out: Line[] = [];
  lines.forEach((line, block) => {
    const text = plainText(line.text);
    const whole = (words: string, pause: number) => /[\p{L}\p{N}]/u.test(words) && out.push({ block, at: 0, length: text.length, text: words, pause });
    if (line.type === "scene") {
      const last = out.at(-1);
      if (last) last.pause = PAUSE.scene;
      whole(spokenHeading(text), PAUSE.title);
    } else if (line.type === "character") {
      const who = speakerNext(lines, block, said);
      if (!who || !voices[who]) whole(`${calm(text.replace(/\s*\([^)]*\)?/g, " ").trim())}.`, PAUSE.sentence);
    } else if (line.type === "transition") whole(`${calm(text).replace(/[:.]*$/, "")}.`, PAUSE.paragraph);
    else {
      const who = line.type === "dialogue" ? said.get(block) : undefined;
      const spans = spansOf(text).filter(([from, to]) => /[\p{L}\p{N}]/u.test(text.slice(from, to)));
      spans.forEach(([from, to], index) => out.push({ block, at: from, length: to - from, text: text.slice(from, to).replace(/\s*\n\s*/g, " "), pause: line.type === "parenthetical" || index < spans.length - 1 ? PAUSE.sentence : PAUSE.paragraph, ...(who ? { who } : {}) }));
    }
  });
  return out;
}

function speakerNext(lines: ScriptLine[], from: number, said: Map<number, string | null>): string | null {
  for (let at = from + 1; lines[at]?.type === "parenthetical" || lines[at]?.type === "dialogue"; at += 1) if (lines[at].type === "dialogue") return said.get(at) ?? null;
  return null;
}

function spokenHeading(text: string): string {
  const { inside, place, time } = headingParts(text);
  const where = !inside ? "" : /INT|I\s*\//.test(inside) && /EXT|\/\s*E/.test(inside) ? "Inside and outside" : inside.startsWith("INT") ? "Interior" : inside.startsWith("EXT") ? "Exterior" : "Establishing";
  return [where, calm(place), calm(time)].filter(Boolean).map((part) => `${part}.`).join(" ");
}
