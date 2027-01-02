import { ProseTable } from "./ProseTable";
import { PictureFigure, shownHtml } from "./PictureFigure";
import { useEffect, useMemo, useState } from "react";
import { boxClassAt, verseClassAt, verseInlines } from "../model/book";
import { inlinesText, isBox, parseProse, wordCount } from "../model/markdown";
import { manuscriptOrder } from "../model/project";
import { setOpening } from "../model/openings";
import { headingOf } from "../model/splitChapter";
import type { Passage } from "../model/types";
import { requestCaret, settleTyping } from "../state/caret";
import { openChapterTool, useChapterTool } from "../state/chapterTools";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { ExportChapters } from "./ExportChapters";
import { SnapshotsDialog } from "./Snapshots";
import { VersionsDialog } from "./VersionsDialog";

export function ChapterTools() {
  const tool = useChapterTool();
  const { project } = useStudio();
  const passage = tool?.kind === "passage" ? project?.passages?.find((item) => item.id === tool.id) : undefined;
  const gone = tool !== null && (tool.kind === "passage" ? !passage : !project?.chapters.some((chapter) => chapter.id === tool.id));
  useEffect(() => {
    if (gone) openChapterTool(null);
  }, [gone]);
  useEffect(() => () => openChapterTool(null), []);
  if (!tool || gone) return null;
  if (tool.kind === "export") return <ExportChapters key={tool.id} id={tool.id} onClose={close} />;
  if (tool.kind === "versions") return <VersionsDialog key={tool.id} id={tool.id} beatId={tool.beatId} onClose={close} />;
  if (tool.kind === "snapshots") return <SnapshotsDialog key={tool.id} id={tool.id} onClose={close} />;
  if (tool.kind === "opening") return <OpeningDialog key={tool.id} id={tool.id} />;
  if (passage) return <PassageDialog passage={passage} />;
  return tool.kind === "merge" ? <MergeDialog key={tool.id} id={tool.id} /> : <SplitDialog key={tool.id} id={tool.id} />;
}

const close = () => openChapterTool(null);

/** What stands under a chapter's title, and whether the contents list it. */
function OpeningDialog({ id }: { id: string }) {
  const studio = useStudio();
  const chapter = studio.project!.chapters.find((item) => item.id === id)!;
  const epigraph = chapter.epigraph ?? { quote: "", source: "" };
  const change = (patch: Parameters<typeof setOpening>[2], field: string) => studio.changeProject((project) => setOpening(project, id, patch), { label: "the chapter’s opening", coalesce: `opening:${id}:${field}` });
  return (
    <Dialog title="Subtitle and epigraph" className="stack-dialog" onClose={close}>
      <label className="front-field">
        <span>Subtitle</span>
        <input value={chapter.subtitle ?? ""} autoFocus onChange={(event) => change({ subtitle: event.target.value }, "subtitle")} />
      </label>
      <label className="front-field">
        <span>Epigraph</span>
        <textarea rows={4} value={epigraph.quote} onChange={(event) => change({ epigraph: { ...epigraph, quote: event.target.value } }, "quote")} />
      </label>
      <label className="front-field">
        <span>Who or what it is from</span>
        <input value={epigraph.source} onChange={(event) => change({ epigraph: { ...epigraph, source: event.target.value } }, "source")} />
      </label>
      <label className="toggle-line">
        <input type="checkbox" checked={!!chapter.omitFromContents} onChange={(event) => change({ omitFromContents: event.target.checked || undefined }, "contents")} />
        <span className="switch" aria-hidden="true" />
        Leave out of the contents
      </label>
      <div className="row">
        <button type="button" className="primary" onClick={close}>
          Done
        </button>
      </div>
    </Dialog>
  );
}

function MergeDialog({ id }: { id: string }) {
  const studio = useStudio();
  const order = useMemo(() => manuscriptOrder(studio.project!), [studio.project]);
  const at = order.indexOf(id);
  // The last chapter has nothing after it, so it joins the one before.
  const [first, setFirst] = useState(() => order[at === order.length - 1 ? Math.max(0, at - 1) : at]);
  const [last, setLast] = useState(() => order[Math.min(order.length - 1, at + 1)]);
  const [scenes, setScenes] = useState(true);
  const title = (chapterId: string) => studio.project!.chapters.find((chapter) => chapter.id === chapterId)?.title || "Untitled chapter";
  const ids = order.slice(order.indexOf(first), order.indexOf(last) + 1);
  const words = ids.reduce((sum, chapterId) => sum + wordCount(studio.texts[chapterId] ?? ""), 0);
  const pick = (label: string, value: string, options: string[], onChange: (value: string) => void) => (
    <label className="front-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((chapterId) => (
          <option key={chapterId} value={chapterId}>
            {title(chapterId)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Dialog title="Merge chapters" className="stack-dialog" onClose={close}>
      {order.length < 2 ? (
        <p className="muted">There is only one chapter.</p>
      ) : (
        <>
          {pick("From", first, order.slice(0, -1), (value) => {
            setFirst(value);
            if (order.indexOf(last) <= order.indexOf(value)) setLast(order[order.indexOf(value) + 1]);
          })}
          {pick("Through", last, order.slice(order.indexOf(first) + 1), setLast)}
          <label className="toggle-line">
            <input type="checkbox" checked={scenes} onChange={(event) => setScenes(event.target.checked)} />
            <span className="switch" aria-hidden="true" />
            Scene break where they meet
          </label>
          <p className="muted small">
            Makes one chapter of {words.toLocaleString()} words, called “{title(first)}”. Outline cards, notes and synopses come along.
          </p>
          <div className="row">
            <button
              type="button"
              className="primary"
              onClick={() => {
                close();
                studio.mergeChapters(ids, scenes);
              }}
            >
              Merge {ids.length} chapters
            </button>
            <button type="button" className="ghost" onClick={close}>
              Cancel
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}

function SplitDialog({ id }: { id: string }) {
  const studio = useStudio();
  // The words as they are when the dialog opens, the last few typed included.
  useEffect(settleTyping, []);
  const prose = studio.texts[id] ?? "";
  const blocks = useMemo(() => parseProse(prose), [prose]);
  const headings = useMemo(() => blocks.map((block) => (block.type === "paragraph" ? headingOf(inlinesText(block.inlines)) : null)), [blocks]);
  const [cuts, setCuts] = useState<Set<number>>(new Set());
  /** A scene break or heading is the break itself, so there is no second place to split right after it. */
  const canCut = (index: number) => {
    if (index === 0 || index >= blocks.length) return false;
    if (blocks[index].type === "scene") return index < blocks.length - 1;
    return blocks[index - 1].type !== "scene" && headings[index - 1] === null;
  };
  const places = blocks.flatMap((_, index) => (canCut(index) ? [index] : []));
  const scenes = places.filter((index) => blocks[index].type === "scene");
  const titled = places.filter((index) => headings[index] !== null);
  const toggle = (index: number) =>
    setCuts((old) => {
      const next = new Set(old);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  const chosen = [...cuts].filter(canCut);
  return (
    <Dialog title={`Split “${studio.project!.chapters.find((chapter) => chapter.id === id)?.title ?? ""}”`} className="stack-dialog split-dialog" onClose={close}>
      {places.length === 0 ? (
        <p className="muted">A chapter needs two paragraphs to split.</p>
      ) : (
        <>
          <p className="muted">Click between paragraphs to split there.</p>
          <div className="row">
            {scenes.length > 0 && (
              <button type="button" className="small" data-tour="split-scenes" onClick={() => setCuts(new Set([...chosen, ...scenes]))}>
                At every scene break ({scenes.length})
              </button>
            )}
            {titled.length > 0 && (
              <button type="button" className="small" onClick={() => setCuts(new Set([...chosen, ...titled]))}>
                At every chapter heading ({titled.length})
              </button>
            )}
            {chosen.length > 0 && (
              <button type="button" className="ghost small" onClick={() => setCuts(new Set())}>
                Clear
              </button>
            )}
          </div>
          <div className="split-text">
            {blocks.map((block, index) => {
              const on = cuts.has(index) && canCut(index);
              return (
                <div key={index}>
                  {canCut(index) && (
                    <button type="button" className={on ? "split-here on" : "split-here"} aria-pressed={on} onClick={() => toggle(index)}>
                      <span>{on ? `New chapter${headings[index] ? `: ${headings[index]}` : ""}` : "Split here"}</span>
                    </button>
                  )}
                  {block.type === "scene" ? (
                    <p className={on ? "scene used" : "scene"}>* * *</p>
                  ) : block.type === "picture" ? (
                    <PictureFigure picture={block} />
                  ) : block.type === "cell" ? (
                    <ProseTable blocks={blocks} index={index}>{(cell) => <span dangerouslySetInnerHTML={{ __html: shownHtml(cell.inlines) }} />}</ProseTable>
                  ) : block.type === "quote" ? (
                    <blockquote dangerouslySetInnerHTML={{ __html: shownHtml(block.inlines) }} />
                  ) : isBox(block.type) ? (
                    <p className={boxClassAt(blocks, index)} dangerouslySetInnerHTML={{ __html: shownHtml(block.inlines) }} />
                  ) : block.type === "verse" ? (
                    <div className={verseClassAt(blocks, index)}>
                      <p dangerouslySetInnerHTML={{ __html: shownHtml(verseInlines(block.inlines)) }} />
                    </div>
                  ) : (
                    <p className={on && headings[index] !== null ? "used" : undefined} dangerouslySetInnerHTML={{ __html: shownHtml(block.inlines) }} />
                  )}
                </div>
              );
            })}
          </div>
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={chosen.length === 0}
              onClick={() => {
                close();
                studio.splitChapterAt(id, chosen);
              }}
            >
              {chosen.length === 0 ? "Split" : `Split into ${chosen.length + 1} chapters`}
            </button>
            <button type="button" className="ghost" onClick={close}>
              Cancel
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}

function PassageDialog({ passage }: { passage: Passage }) {
  const studio = useStudio();
  const blocks = useMemo(() => parseProse(passage.text), [passage.text]);
  const home = studio.project!.chapters.find((chapter) => chapter.id === passage.pin.chapterId);
  const activeId = studio.activeChapterId;
  const active = studio.project!.chapters.find((chapter) => chapter.id === activeId);
  const words = wordCount(passage.text);
  return (
    <Dialog title="Cut passage" className="stack-dialog split-dialog" onClose={close}>
      <p className="muted small">
        {words.toLocaleString()} word{words === 1 ? "" : "s"} from “{passage.from || "Untitled chapter"}”
        {passage.createdAt > 0 && `, cut ${new Date(passage.createdAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}`}
      </p>
      <div className="split-text">
        {blocks.map((block, index) =>
          block.type === "scene" ? (
            <p key={index} className="scene">
              * * *
            </p>
          ) : block.type === "picture" ? (
            <PictureFigure key={index} picture={block} />
          ) : block.type === "cell" ? (
            <ProseTable key={index} blocks={blocks} index={index}>{(cell) => <span dangerouslySetInnerHTML={{ __html: shownHtml(cell.inlines) }} />}</ProseTable>
          ) : block.type === "quote" ? (
            <blockquote key={index} dangerouslySetInnerHTML={{ __html: shownHtml(block.inlines) }} />
          ) : isBox(block.type) ? (
            <p key={index} className={boxClassAt(blocks, index)} dangerouslySetInnerHTML={{ __html: shownHtml(block.inlines) }} />
          ) : block.type === "verse" ? (
            <div key={index} className={verseClassAt(blocks, index)}>
              <p dangerouslySetInnerHTML={{ __html: shownHtml(verseInlines(block.inlines)) }} />
            </div>
          ) : (
            <p key={index} dangerouslySetInnerHTML={{ __html: shownHtml(block.inlines) }} />
          ),
        )}
      </div>
      <div className="row">
        <button
          type="button"
          className="primary"
          disabled={!home}
          title={home ? `Back into “${home.title}”` : "Its chapter has been deleted"}
          onClick={() => {
            close();
            studio.returnPassage(passage.id);
          }}
        >
          Put back where it was
        </button>
        <button
          type="button"
          disabled={!active}
          title={active ? `Into “${active.title}”. Cut Content keeps a copy.` : undefined}
          onClick={() => {
            close();
            studio.setView("manuscript");
            studio.selectChapter(activeId!);
            requestCaret(activeId!, { kind: "insert", text: passage.text, markdown: true });
          }}
        >
          Insert at cursor
        </button>
        <button type="button" onClick={() => void navigator.clipboard.writeText(passage.text).then(() => studio.notify("Copied"))}>
          Copy
        </button>
        <button
          type="button"
          className="ghost danger-text"
          onClick={() => {
            close();
            studio.deletePassage(passage.id);
          }}
        >
          Delete
        </button>
      </div>
    </Dialog>
  );
}
