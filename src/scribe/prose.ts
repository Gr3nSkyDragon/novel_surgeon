import { isSceneMarker, serializeProse, type ProseBlock } from "../model/markdown";
import type { Lines } from "./lines";

/** A page's words as a chapter has them. Sentences make a paragraph of each line; the other ways keep the lines as they are, like verse. */
export function proseOf(text: string, way: Lines): string {
  let gap = false;
  return serializeProse(
    text.split("\n").flatMap((whole): ProseBlock[] => {
      const line = whole.trim();
      if (!line) {
        gap = true;
        return [];
      }
      const stanza = gap;
      gap = false;
      if (isSceneMarker(line)) return [{ type: "scene" }];
      if (way === "joined") return [{ type: "paragraph", inlines: [{ text: line }] }];
      return [{ type: "verse", inlines: [{ text: whole.trimEnd() }], ...(stanza ? { stanza: true } : {}) }];
    }),
  );
}
