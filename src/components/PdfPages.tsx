import { t } from "../i18n";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { loadPdfjs, openPdf } from "../state/pdfjs";

/** A PDF, page under page, as wide as it is given. Pages are drawn as they come into sight, and their words can be selected. */
export function PdfPages({ bytes }: { bytes: Uint8Array }) {
  const [pdf, setPdf] = useState<{ file: PDFDocumentProxy; ratio: number } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let file: PDFDocumentProxy | null = null;
    let gone = false;
    void openPdf(bytes)
      .then(async (opened) => {
        file = opened;
        const { width, height } = (await opened.getPage(1)).getViewport({ scale: 1 });
        if (gone) void opened.loadingTask.destroy();
        else setPdf({ file: opened, ratio: height / width });
      })
      .catch((reason: Error) => !gone && setError(reason.message));
    return () => {
      gone = true;
      void file?.loadingTask.destroy();
    };
  }, [bytes]);
  if (error) return <p className="danger-text">{error}</p>;
  if (!pdf) return <p className="muted">{t("Opening…")}</p>;
  return (
    <div className="pdf-pages">
      {Array.from({ length: pdf.file.numPages }, (_, index) => (
        <PdfPage key={index} file={pdf.file} number={index + 1} ratio={pdf.ratio} />
      ))}
    </div>
  );
}

function PdfPage({ file, number, ratio }: { file: PDFDocumentProxy; number: number; ratio: number }) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const node = holder.current!;
    const sight = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "600px 0px" });
    sight.observe(node);
    let timer = 0;
    const size = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setWidth(Math.round(node.clientWidth)), 120);
    });
    size.observe(node);
    return () => {
      sight.disconnect();
      size.disconnect();
      window.clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    if (near && !page) void file.getPage(number).then(setPage, () => undefined);
  }, [near, page, file, number]);
  useEffect(() => {
    const [paper, text] = [canvas.current, words.current];
    if (!near || !page || !width || !paper || !text) return;
    const own = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: width / own.width });
    const sharp = Math.min(window.devicePixelRatio || 1, 2);
    paper.width = Math.round(viewport.width * sharp);
    paper.height = Math.round(viewport.height * sharp);
    const job = page.render({ canvas: paper, viewport, transform: [sharp, 0, 0, sharp, 0, 0] });
    // Stopped when the page goes out of sight before it is done.
    job.promise.catch(() => undefined);
    let gone = false;
    void loadPdfjs().then((pdfjs) => {
      if (gone) return;
      text.replaceChildren();
      text.style.setProperty("--total-scale-factor", String(viewport.scale));
      void new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport }).render().catch(() => undefined);
    });
    return () => {
      gone = true;
      job.cancel();
    };
  }, [near, page, width]);
  const shape = page ? page.getViewport({ scale: 1 }) : null;
  return (
    <div ref={holder} className="pdf-page" style={{ aspectRatio: shape ? `${shape.width} / ${shape.height}` : `1 / ${ratio}` }} role="group" aria-label={t("Page {number}", { number })}>
      {near && <canvas ref={canvas} />}
      {near && <div ref={words} className="pdf-words" />}
    </div>
  );
}
