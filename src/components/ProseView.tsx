import { inlinesToHtml, type ProseBlock } from "../model/markdown";

/** Prose to read, not to write in. */
export function ProseView({ blocks }: { blocks: ProseBlock[] }) {
  return (
    <div className="split-text reference-prose">
      {blocks.map((block, index) => {
        if (block.type === "scene") return <p key={index} className="compare-scene">* * *</p>;
        const html = { __html: inlinesToHtml(block.inlines) };
        if (block.type === "verse") return <p key={index} className={block.stanza ? "verse-line stanza" : "verse-line"} dangerouslySetInnerHTML={html} />;
        return block.type === "quote" ? <blockquote key={index} dangerouslySetInnerHTML={html} /> : <p key={index} dangerouslySetInnerHTML={html} />;
      })}
    </div>
  );
}
