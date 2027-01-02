import { t } from "../i18n";
import type { PdfPage, PdfWord } from "./importScriptPdf";

/** The bit of pdf.js used here, so the browser's copy and the tests' can both be handed in. */
type PdfJs = { getDocument: (source: { data: Uint8Array; isEvalSupported?: boolean; fontExtraProperties?: boolean; disableFontFace?: boolean }) => { promise: Promise<{ numPages: number; getPage: (number: number) => Promise<PdfJsPage> }>; destroy: () => Promise<void> } };
type PdfJsPage = {
  getViewport: (options: { scale: number }) => { width: number; height: number; convertToViewportPoint: (x: number, y: number) => number[] };
  getOperatorList: () => Promise<unknown>;
  getTextContent: () => Promise<{ items: unknown[] }>;
  commonObjs: { has: (id: string) => boolean; get: (id: string) => { bold?: boolean; italic?: boolean; data?: Uint8Array } };
  cleanup: () => void;
};

const MOST_PAGES = 1000;

/** Every word of a PDF, with where it is and whether it is bold or italic. */
export async function pdfPages(pdfjs: PdfJs, data: Uint8Array): Promise<PdfPage[]> {
  const job = pdfjs.getDocument({ data, isEvalSupported: false, disableFontFace: true, fontExtraProperties: true });
  try {
    const document = await job.promise;
    if (document.numPages > MOST_PAGES) throw new Error(t("That PDF has more pages than any script. Choose a shorter one."));
    const pages: PdfPage[] = [];
    const styles = new Map<string, { bold?: boolean; italic?: boolean }>();
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number);
      const view = page.getViewport({ scale: 1 });
      // The fonts, and so their names, only arrive once the page is worked out.
      await page.getOperatorList().catch(() => null);
      const { items } = await page.getTextContent();
      const words = items.flatMap((item): PdfWord[] => {
        const { str, transform, width, fontName } = item as { str?: string; transform: number[]; width: number; fontName: string };
        if (!str) return [];
        const [x, y] = view.convertToViewportPoint(transform[4], transform[5]);
        let style = styles.get(fontName);
        if (!style && page.commonObjs.has(fontName)) {
          const font = page.commonObjs.get(fontName);
          const name = nameInside(font.data);
          style = { ...(font.bold || /bold/i.test(name) ? { bold: true } : {}), ...(font.italic || /italic|oblique/i.test(name) ? { italic: true } : {}) };
          styles.set(fontName, style);
        }
        return [{ text: str, x, y, width, ...style }];
      });
      pages.push({ width: view.width, height: view.height, words });
      page.cleanup();
    }
    return pages;
  } finally {
    await job.destroy().catch(() => undefined);
  }
}

/** What a font calls itself. pdf.js doesn't pass a font's name on, but the font's own file has it. */
function nameInside(data: Uint8Array | undefined): string {
  if (!data || data.length < 12) return "";
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (let at = 12; at + 16 <= data.length && at < 12 + view.getUint16(4) * 16; at += 16) {
    if (String.fromCharCode(...data.subarray(at, at + 4)) !== "name") continue;
    const start = view.getUint32(at + 8);
    // Names are kept in one or two bytes a letter; without the empty ones they read the same.
    return String.fromCharCode(...data.subarray(start, start + Math.min(view.getUint32(at + 12), 4000)).filter((byte) => byte > 31 && byte < 127));
  }
  return "";
}
