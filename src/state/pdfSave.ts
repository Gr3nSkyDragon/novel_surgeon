/** What the desktop app offers the desk (electron/preload.cjs). Missing in a plain browser. */
type Desk = {
  savePdf: (name: string) => Promise<string | null>;
  savePdfFromHtml: (name: string, html: string) => Promise<string | null>;
  chooseFolder?: (title: string) => Promise<string | null>;
  spelling?: (words: string[]) => Promise<void>;
};

function desk(): Desk | undefined {
  return (window as unknown as { novelSurgeonDesk?: Desk }).novelSurgeonDesk;
}

/** Whether the spelling check can be told a book’s own words: in the desktop app. */
export const canTeachSpelling = (): boolean => !!desk()?.spelling;

/** Words the spelling check should take as right while this book is open. A browser keeps its own dictionary, which no page can add to. */
export function teachSpelling(words: string[]): void {
  void desk()?.spelling?.(words);
}

/** Asks for a folder in the system's own window and answers with its path. Missing in a plain browser, which never tells a page where a folder is. */
export function folderChooser(): ((title: string) => Promise<string | null>) | undefined {
  return desk()?.chooseFolder;
}

/** Whether a PDF can be saved straight to a file, without the print window. */
export function canSavePdf(): boolean {
  return !!desk()?.savePdf;
}

/**
 * Saves the window as it would print, as a PDF file.
 * "saved" once it is on disk, "canceled" when the writer closed the save window,
 * "printed" where only the print window can make one (there, the writer picks Save as PDF).
 */
export async function savePagesPdf(name: string): Promise<"saved" | "canceled" | "printed"> {
  const app = desk();
  if (!app) {
    window.print();
    return "printed";
  }
  return (await app.savePdf(name)) ? "saved" : "canceled";
}

/** Saves a page of its own, such as the cover template, as a PDF file. Falls back to printing the frame it is shown in. */
export async function saveHtmlPdf(name: string, html: string, frame?: HTMLIFrameElement | null): Promise<"saved" | "canceled" | "printed"> {
  const app = desk();
  if (!app) {
    frame?.contentWindow?.print();
    return "printed";
  }
  return (await app.savePdfFromHtml(name, html)) ? "saved" : "canceled";
}
