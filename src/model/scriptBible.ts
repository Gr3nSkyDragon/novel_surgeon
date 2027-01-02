import { t } from "../i18n";
import { bible, type Entry } from "./bible";
import { entryPattern } from "./bibleMentions";
import { calm, plainText, scenesOf, type ScriptLine, type ScriptScene } from "./screenplay";
import { speakerEntry } from "./speakers";
import type { Project } from "./types";

/** Who and what in the Story Bible a scene names, those who speak first, and the speakers it doesn't have. */
export function sceneLinks(project: Project, lines: ScriptLine[], scene: ScriptScene): { entries: Entry[]; missing: string[] } {
  const words = lines.slice(scene.at, scene.end).map((line) => plainText(line.text)).join("\n");
  const speakers = scene.cast.map((name) => ({ name, entry: speakerEntry(project, name) }));
  const named = bible(project).entries.filter((entry) => entryPattern(entry)?.test(words));
  return { entries: [...new Set([...speakers.flatMap(({ entry }) => entry ?? []), ...named])], missing: speakers.filter(({ entry }) => !entry).map(({ name }) => calm(name)) };
}

/** Every speaker without an entry, those with the most scenes first. */
export function unlistedSpeakers(project: Project, lines: ScriptLine[]): string[] {
  const scenes = new Map<string, number>();
  for (const scene of scenesOf(lines)) for (const name of scene.cast) scenes.set(name, (scenes.get(name) ?? 0) + 1);
  return [...scenes].filter(([name]) => !speakerEntry(project, name)).sort((left, right) => right[1] - left[1]).map(([name]) => calm(name));
}

/** Where an entry is named, scene by scene: how often, and its first place there. Blocks are counted as the lines are. */
export function entryScenes(entry: Entry, lines: ScriptLine[]): { heading: string; count: number; block: number; at: number; length: number }[] {
  const pattern = entryPattern(entry);
  if (!pattern) return [];
  const scenes = scenesOf(lines);
  const spans = scenes[0]?.at ? [{ at: 0, end: scenes[0].at, heading: "" }, ...scenes] : scenes.length ? scenes : [{ at: 0, end: lines.length, heading: "" }];
  return spans.flatMap(({ at: from, end, heading }) => {
    const found = lines.slice(from, end).flatMap((line, index) => [...plainText(line.text).matchAll(pattern)].map((match) => ({ block: from + index, at: match.index, length: match[0].length })));
    return found.length ? [{ heading: heading || t("Before the first scene"), count: found.length, ...found[0] }] : [];
  });
}
