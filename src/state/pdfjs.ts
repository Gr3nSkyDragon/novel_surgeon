import { t } from "../i18n";
import type { PDFDocumentProxy } from "pdfjs-dist";

/** What PDFs may need besides the reader: the letters every PDF may count on, and what unpacks scanned pages. */
const EXTRAS = import.meta.glob(["/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}", "/node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms_bg}.wasm"], { query: "?url", import: "default" }) as Record<string, () => Promise<string>>;

class Extras {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const found = Object.keys(EXTRAS).find((path) => path.endsWith(`/${filename}`));
    if (!found) throw new Error(t("No {filename}", { filename }));
    return new Uint8Array(await (await fetch(await EXTRAS[found]())).arrayBuffer());
  }
}

/** The PDF reader, loaded the first time something needs it. */
export async function loadPdfjs() {
  const [pdfjs, { default: worker }] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  return pdfjs;
}

/** Opens a PDF for its pages to be drawn. Close it with `loadingTask.destroy()`. */
export async function openPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs();
  // It takes the bytes for itself, so it is given a copy.
  const job = pdfjs.getDocument({ data: bytes.slice(), BinaryDataFactory: Extras, standardFontDataUrl: "extras/", wasmUrl: "extras/", useWorkerFetch: false });
  try {
    return (await job.promise) as PDFDocumentProxy;
  } catch (reason) {
    void job.destroy();
    throw new Error(pdfTrouble(reason as Error));
  }
}

/** What went wrong opening a PDF, in words for the writer. */
export const pdfTrouble = (reason: { name?: string; message?: string }) =>
  reason.name === "PasswordException" ? t("That PDF is locked with a password.") : reason.name === "InvalidPDFException" ? t("That file is not a PDF that can be read.") : (reason.message ?? t("That PDF could not be read."));
