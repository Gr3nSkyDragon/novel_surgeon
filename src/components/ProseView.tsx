import { ProseTable } from "./ProseTable";
import { PictureFigure, shownHtml } from "./PictureFigure";
import { boxClassAt, verseInlines } from "../model/book";
import { isBox, type ProseBlock } from "../model/markdown";

/** Prose to read, not to write in. */
export function ProseView({ blocks }: { blocks: ProseBlock[] }) {
  return (
    <div className="split-text reference-prose">
      {blocks.map((block, index) => {
        if (block.type === "scene") return <p key={index} className="compare-scene">* * *</p>;
        if (block.type === "picture") return <PictureFigure key={index} picture={block} />;
        if (block.type === "cell") return <ProseTable key={index} blocks={blocks} index={index}>{(cell) => <span dangerouslySetInnerHTML={{ __html: shownHtml(cell.inlines) }} />}</ProseTable>;
        const html = { __html: shownHtml(block.type === "verse" ? verseInlines(block.inlines) : block.inlines) };
        if (isBox(block.type)) return <p key={index} className={boxClassAt(blocks, index)} dangerouslySetInnerHTML={html} />;
        if (block.type === "verse") return <p key={index} className={["verse-line", block.stanza && "stanza", block.side].filter(Boolean).join(" ")} dangerouslySetInnerHTML={html} />;
        return block.type === "quote" ? <blockquote key={index} dangerouslySetInnerHTML={html} /> : <p key={index} dangerouslySetInnerHTML={html} />;
      })}
    </div>
  );
}
