import { openPdf } from "../state/pdfjs";
import { jpegOf, KEPT } from "./photo";

export const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

/** Draws a scanned PDF's pages one after another. `take` gets each as a photo, and says whether to go on. */
export async function pagesOfPdf(file: File, take: (jpeg: Blob, done: number, total: number) => Promise<boolean>): Promise<void> {
  const pdf = await openPdf(new Uint8Array(await file.arrayBuffer()));
  try {
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: KEPT / Math.max(width, height) });
      const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(viewport.width), height: Math.round(viewport.height) });
      await page.render({ canvas, viewport, background: "white" }).promise;
      const jpeg = await jpegOf(canvas);
      page.cleanup();
      if (!(await take(jpeg, number, pdf.numPages))) return;
    }
  } finally {
    void pdf.loadingTask.destroy();
  }
}
