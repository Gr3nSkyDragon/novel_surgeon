import { bible, biblePictures, parseBible, type Entry } from "./bible";
import { entryPattern } from "./bibleMentions";
import { bareText, inlinesText, parseProse, type ProseBlock } from "./markdown";
import { manuscriptOrder } from "./project";
import { escapeMarks, type ScriptLine } from "./screenplay";
import { sceneEntries } from "./scenes";
import { castOf, chapterSpeeches, type Speech } from "./speakers";
import type { Beat, Project } from "./types";

/**
 * A screenplay begun from a novel. Each scene brings its heading, worked out
 * from its details, and its outline as the card. With its words, speech
 * becomes dialogue under the speaker's name and the rest is action, to cut down.
 */
export type NovelScene = { /** Its chapter, and which scene of it. */ key: string; chapterId: string; index: number; name: string; beat?: Beat; blocks: ProseBlock[]; /** Where its first paragraph is in the chapter. */ from: number };

export function novelScenes(project: Project, texts: Record<string, string>): NovelScene[] {
  return manuscriptOrder(project).flatMap((chapterId) => {
    const beats = project.chapters.find((chapter) => chapter.id === chapterId)?.beats ?? [];
    const parts: { blocks: ProseBlock[]; from: number }[] = [{ blocks: [], from: 0 }];
    parseProse(texts[chapterId] ?? "").forEach((block, at) => {
      if (block.type === "scene") parts.push({ blocks: [], from: at + 1 });
      else parts.at(-1)!.blocks.push(block);
    });
    return Array.from({ length: Math.max(parts.length, beats.length) }, (_, index): NovelScene => {
      const { blocks, from } = parts[index] ?? { blocks: [], from: 0 };
      const beat = beats[index];
      const opening = blocks.map(plainOf).find((text) => text.trim()) ?? "";
      const name = beat?.text.trim().split("\n")[0] || opening.replace(/\s+/g, " ").slice(0, 90);
      return { key: `${chapterId}:${index}`, chapterId, index, name, beat, blocks, from };
    }).filter((scene) => scene.name);
  });
}

const plainOf = (block: ProseBlock) => (block.type === "scene" ? "" : bareText(inlinesText(block.inlines)));

const TIMES: [RegExp, string][] = [
  [/\b(?:midnight|night|nightfall|moonlight|moonlit)\b/i, "NIGHT"],
  [/\b(?:dusk|sunset|twilight)\b/i, "DUSK"],
  [/\b(?:dawn|sunrise|daybreak)\b/i, "DAWN"],
  [/\bevening\b/i, "EVENING"],
  [/\bmorning\b/i, "MORNING"],
  [/\bafternoon\b/i, "AFTERNOON"],
];

function headingOf(project: Project, scene: NovelScene, places: { entry: Entry; pattern: RegExp }[]): string {
  const words = scene.blocks.map(plainOf).join("\n");
  const named = (scene.beat && sceneEntries(project, scene.beat).place) ?? places.map(({ entry, pattern }) => ({ entry, count: words.match(pattern)?.length ?? 0 })).filter(({ count }) => count).sort((left, right) => right.count - left.count)[0]?.entry;
  const when = `${scene.beat?.scene?.when ?? ""}`;
  // What its details say first; then whichever the words name first.
  const first = [...TIMES].map(([pattern, time]) => ({ time, at: words.search(pattern) })).filter(({ at }) => at >= 0).sort((left, right) => left.at - right.at)[0];
  const time = TIMES.find(([pattern]) => pattern.test(when))?.[1] ?? first?.time ?? "DAY";
  return `INT./EXT. ${named?.name.trim().toUpperCase() || "PLACE"} - ${time}`;
}

/** "she said", "Mara asked quietly": what a script says by where the words stand. */
const TAG = /^[\s,.—–-]*(?:(?:\p{L}[\p{L}'’.-]*\s+){1,3}(?:said|says|asked|asks|replied|replies|answered|answers)|(?:said|asked|replied|answered)\s+(?:\p{L}[\p{L}'’.-]*\s*){1,3})(?:\s+(\p{Ll}+ly))?\s*[,.:—–-]*\s*$/u;

function linesOf(texts: string[], from: number, speeches: Speech[], nameOf: (id: string) => string): ScriptLine[] {
  const lines: ScriptLine[] = [];
  let speaker = "";
  const action = (text: string) => {
    const said = text.trim();
    if (!/[\p{L}\p{N}]/u.test(said)) return;
    lines.push({ type: "action", text: escapeMarks(said) });
    speaker = "";
  };
  texts.forEach((text, index) => {
    const here = speeches.filter((speech) => speech.block === from + index);
    speaker = "";
    if (!here.length) return action(text);
    let done = 0;
    const narration = (end: number) => {
      const between = text.slice(done, end);
      const tag = TAG.exec(between);
      if (!tag) return action(between.replace(/^[\s,]+/, ""));
      if (tag[1] && speaker) {
        const last = lines.at(-1);
        // How it was said goes before what was said.
        if (last?.type === "dialogue" && lines.at(-2)?.type === "character") lines.splice(-1, 0, { type: "parenthetical", text: tag[1] });
      }
    };
    for (const speech of here) {
      narration(speech.from);
      done = speech.to;
      const said = text.slice(speech.from, speech.to).trim().replace(/^["“]|["”]$/g, "").trim();
      if (!said) continue;
      // “You’re late,” she said, “again” goes on; after a full stop it doesn’t.
      const next = here[here.indexOf(speech) + 1];
      const goesOn = !!next && !/[.!?]\s*$/.test(text.slice(speech.to, next.from));
      const words = escapeMarks(said.replace(/,$/, goesOn ? "," : "."));
      const name = speech.who ? nameOf(speech.who) : "SPEAKER";
      const last = lines.at(-1);
      if (speaker === name && last?.type === "dialogue") last.text += ` ${words}`;
      else lines.push({ type: "character", text: name }, { type: "dialogue", text: words });
      speaker = name;
    }
    narration(text.length);
  });
  return lines;
}

export function adaptScenes(project: Project, texts: Record<string, string>, keys: Set<string>, words: boolean): ScriptLine[] {
  const people = bible(project).entries;
  const cast = words ? castOf(project, texts) : [];
  const names = new Map(people.map((entry) => [entry.id, (entry.name.trim() || "Unnamed").toUpperCase()]));
  const places = people.filter((entry) => entry.kind === "place").flatMap((entry) => {
    const pattern = entryPattern(entry);
    return pattern ? [{ entry, pattern }] : [];
  });
  // Without an outline, the card says which chapter it is from.
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title.trim()]));
  const spoken = new Map<string, Speech[]>();
  const speeches = (id: string) => {
    if (!spoken.has(id)) spoken.set(id, chapterSpeeches(project, id, texts[id] ?? "", cast));
    return spoken.get(id)!;
  };
  return novelScenes(project, texts).filter((scene) => keys.has(scene.key)).flatMap((scene): ScriptLine[] => {
    const note = scene.beat?.text.trim() || titles.get(scene.chapterId) || "";
    // Speeches count from the text with footnotes marked, so those come out after.
    const plain = scene.blocks.map((block) => (block.type === "scene" ? "" : inlinesText(block.inlines)));
    return [
      { type: "scene", text: headingOf(project, scene, places), ...(note ? { note } : {}) },
      ...(words ? linesOf(plain, scene.from, speeches(scene.chapterId), (id) => names.get(id) ?? "SPEAKER").map((line) => ({ ...line, text: bareText(line.text) })) : []),
    ];
  });
}

/** What a screenplay takes along from its novel: the Story Bible, less what points at chapters, and the table read's voices. */
export function broughtAlong(project: Project): { more: Partial<Project>; pictures: string[] } {
  if (!project.bible) return { more: {}, pictures: [] };
  const book = parseBible(project.bible, [])!;
  const { main, references } = biblePictures(book);
  const voices = project.tableRead?.voices ?? {};
  return { more: { bible: book, ...(project.sayings ? { sayings: project.sayings } : {}), ...(project.calendar ? { calendar: project.calendar } : {}), ...(Object.keys(voices).length ? { tableRead: { voices } } : {}) }, pictures: [...main, ...references] };
}
