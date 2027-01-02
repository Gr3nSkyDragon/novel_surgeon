import { t } from "../i18n";
import { lazy, Suspense, useEffect, useMemo, useState, type DragEvent } from "react";
import { addResearch, hostOf, KIND_NAMES, removeResearch, RESEARCH_TYPES, researchOf, updateResearch, webAddress, type ResearchItem } from "../model/research";
import { parseProse, type ProseBlock } from "../model/markdown";
import { useStudio } from "../state/studio";
import { focusSoon } from "./focusSoon";
import { ImageIcon, LinkIcon, NoteIcon, OpenBookIcon, PlusIcon, TrashIcon } from "./Icons";
import { ProseView } from "./ProseView";

const PdfPages = lazy(() => import("./PdfPages").then((module) => ({ default: module.PdfPages })));

const icon = (item: ResearchItem) => (item.kind === "picture" ? <ImageIcon size={16} /> : item.kind === "link" || item.kind === "page" ? <LinkIcon size={16} /> : item.kind === "pdf" ? <OpenBookIcon size={16} /> : <NoteIcon size={16} />);
const nameOf = (item: ResearchItem) => item.title.trim() || hostOf(item.url) || t("Untitled");

/** Everything gathered for the book, newest first. */
export function ResearchList({ onShow, chosen }: { onShow: (id: string) => void; /** The one open beside the list. */ chosen?: string }) {
  const studio = useStudio();
  const items = researchOf(studio.project);
  const [query, setQuery] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const needle = query.trim().toLowerCase();
  const shown = [...items].reverse().filter((item) => !needle || [item.title, item.note, item.url].some((text) => text?.toLowerCase().includes(needle)));
  const address = link === null ? null : webAddress(link);
  const addFiles = (files: File[]) => {
    if (files.length) void studio.addResearchFiles(files).then((ids) => ids.length === 1 && onShow(ids[0]));
  };
  const addLink = (url: string) => {
    studio.changeProject((project) => addResearch(project, { title: "", kind: "link", url }).project, { label: t("adding a link") });
    setLink(null);
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    const url = webAddress(event.dataTransfer.getData("text/uri-list").split("\n")[0] ?? "");
    if (event.dataTransfer.files.length) addFiles([...event.dataTransfer.files]);
    else if (url) addLink(url);
  };
  return (
    <div className={over ? "research over" : "research"} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setOver(false)} onDrop={drop}>
      <div className="research-add">
        <label className="button-label">
          <PlusIcon size={15} />{" "}{t("Files")}
          <input type="file" multiple accept={RESEARCH_TYPES} aria-label={t("Add files")} onChange={(event) => { addFiles([...(event.target.files ?? [])]); event.target.value = ""; }} />
        </label>
        <button type="button" aria-expanded={link !== null} onClick={() => { setLink(link === null ? "" : null); focusSoon(".research-link input"); }}>
          <LinkIcon size={15} />{" "}{t("Link")}
        </button>
      </div>
      {link !== null && (
        <form className="research-link" onSubmit={(event) => { event.preventDefault(); if (address) addLink(address); }}>
          <input value={link} placeholder="https://" aria-label={t("Web address")} onChange={(event) => setLink(event.target.value)} onKeyDown={(event) => event.key === "Escape" && setLink(null)} />
          <button type="submit" className="primary" disabled={!address}>{t("Add")}</button>
        </form>
      )}
      {items.length > 7 && <input type="search" value={query} placeholder={t("Search research")} aria-label={t("Search research")} onChange={(event) => setQuery(event.target.value)} />}
      {items.length === 0 && link === null && <p className="muted research-empty">{t("Drop PDFs, pictures, saved web pages, or text here.")}</p>}
      <ul className="research-list">
        {shown.map((item) => (
          <li key={item.id}>
            <button type="button" className={item.id === chosen ? "on" : undefined} aria-current={item.id === chosen || undefined} onClick={() => onShow(item.id)}>
              {icon(item)}
              <span>
                <strong>{nameOf(item)}</strong>
                <span className="muted small">{[KIND_NAMES[item.kind], hostOf(item.url)].filter(Boolean).join(" · ")}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {needle && !shown.length && <p className="muted">{t("Nothing found.")}</p>}
    </div>
  );
}

/** Idea Garden > Research: the list, with the piece that is open beside it. */
export function ResearchPage() {
  const items = researchOf(useStudio().project);
  const [chosen, setChosen] = useState<string | null>(null);
  const item = items.find(({ id }) => id === chosen) ?? items.at(-1);
  return (
    <div className={item ? "research-desk" : "research-desk empty"}>
      <div className="research-side">
        <ResearchList chosen={item?.id} onShow={setChosen} />
      </div>
      {item && <ResearchView key={item.id} item={item} onList={() => setChosen(null)} />}
    </div>
  );
}

/** One piece of research, with the writer's note on it. */
export function ResearchView({ item, onList }: { item: ResearchItem; onList: () => void }) {
  const studio = useStudio();
  const set = (patch: Parameters<typeof updateResearch>[2], what: string) => studio.changeProject((project) => updateResearch(project, item.id, patch), { label: t("the research’s {what}", { what }), coalesce: `research:${item.id}:${what}` });
  return (
    <div className="research-view">
      <div className="research-head">
        <input className="research-title" value={item.title} placeholder={nameOf(item)} aria-label={t("Title")} onChange={(event) => set({ title: event.target.value }, "title")} />
        <button
          type="button"
          className="icon-button"
          aria-label={t("Delete")}
          title={t("Delete")}
          onClick={() => {
            studio.changeProject((project) => removeResearch(project, item.id), { label: t("deleting research") });
            onList();
            studio.notify(t("Deleted {nameOf}.", { nameOf: nameOf(item) }), { action: { label: t("Undo"), run: studio.undo } });
          }}
        >
          <TrashIcon size={16} />
        </button>
      </div>
      {item.url && (
        <a className="research-url" href={item.url} target="_blank" rel="noreferrer noopener" title={item.url}>
          <LinkIcon size={14} /> {item.kind === "link" ? item.url : hostOf(item.url)}
        </a>
      )}
      <textarea className="research-note" rows={2} value={item.note ?? ""} placeholder={t("Notes")} aria-label={t("Notes")} onChange={(event) => set({ note: event.target.value }, "note")} />
      {item.file && <ResearchFile key={item.file} item={item} />}
    </div>
  );
}

type Shown = { pdf: Uint8Array } | { picture: string } | { page: string } | { text: ProseBlock[] };

function ResearchFile({ item }: { item: ResearchItem }) {
  const { readFile } = useStudio();
  const file = item.file!;
  const [shown, setShown] = useState<Shown | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let gone = false;
    let url = "";
    const read = async (): Promise<Shown> => {
      const bytes = await readFile(file);
      if (!bytes) throw new Error(t("This file is missing from the book’s folder."));
      const data = () => bytes.slice().buffer;
      if (item.kind === "pdf") return { pdf: bytes };
      if (item.kind === "picture") return { picture: (url = URL.createObjectURL(new Blob([data()]))) };
      if (item.kind === "page") {
        const { pageToShow, readSavedPage } = await import("../model/savedPage");
        return { page: pageToShow(readSavedPage(file, data())) };
      }
      const [{ blocksFromFile }, { blocksToMarkdown }] = await Promise.all([import("../model/blocks"), import("../model/importPlan")]);
      return { text: parseProse(blocksToMarkdown((await blocksFromFile(file, data())).map((block) => (block.type === "heading" ? { type: "paragraph", markdown: `**${block.text.replace(/([\\*_])/g, "\\$1")}**` } : block)))) };
    };
    void read().then((next) => (gone ? URL.revokeObjectURL(url) : setShown(next)), (reason: Error) => !gone && setError(reason.message || t("That file could not be read.")));
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file, item.kind, readFile]);
  const text = useMemo(() => (shown && "text" in shown ? <ProseView blocks={shown.text} /> : null), [shown]);
  if (error) return <p className="danger-text">{error}</p>;
  if (!shown) return <p className="muted">{t("Opening…")}</p>;
  if ("pdf" in shown) return <Suspense fallback={<p className="muted">{t("Opening…")}</p>}><PdfPages bytes={shown.pdf} /></Suspense>;
  if ("picture" in shown) return <img className="research-picture" src={shown.picture} alt={nameOf(item)} />;
  // Shut in: it can't run anything, load anything, or go anywhere. Its links open in the browser.
  if ("page" in shown) return <iframe className="research-page" title={nameOf(item)} sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={shown.page} />;
  return text;
}
