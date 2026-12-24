import { buildFountain, parseFountain, plainText, type ReadScript, type ScriptInfo, type ScriptLine } from "../model/screenplay";
import { saveBlob } from "./studio";

/** Scripts coming in from other apps, and going out to them. */
export const SCRIPT_FILES = ".fountain,.spmd,.txt,.fdx,.pdf";
const TOO_BIG = 100 * 1024 * 1024;

export async function readScriptFile(file: File): Promise<ReadScript> {
  if (file.size > TOO_BIG) throw new Error("That file is too large to be a script.");
  const kind = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase();
  let script: ReadScript;
  if (kind === "fdx") script = (await import("../model/scriptFdx")).parseFdx(await file.text());
  else if (kind === "pdf") {
    const [pdfjs, { default: worker }, { pdfPages }, { readScriptPdf }] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url"), import("../model/pdfWords"), import("../model/importScriptPdf")]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker;
    const pages = await pdfPages(pdfjs, new Uint8Array(await file.arrayBuffer())).catch((reason: { name?: string; message?: string }) => {
      throw new Error(reason.name === "PasswordException" ? "That PDF is locked with a password." : reason.name === "InvalidPDFException" ? "That file is not a PDF that can be read." : (reason.message ?? "That PDF could not be read."));
    });
    script = readScriptPdf(pages);
  } else if (kind && ["fountain", "spmd", "txt", "md"].includes(kind)) script = parseFountain(await file.text());
  else throw new Error("Choose a .fountain, .fdx or .pdf file.");
  if (!script.lines.length) throw new Error("There is no script in that file.");
  if (!script.titlePage.title) script.titlePage.title = file.name.replace(/\.[^.]+$/, "");
  return script;
}

export type ScriptFormat = "pdf" | "fountain" | "fdx";

export async function exportScript(format: ScriptFormat, title: string, info: ScriptInfo, all: ScriptLine[]): Promise<void> {
  const name = title.replace(/[\\/:*?"<>|]+/g, "").trim() || "Screenplay";
  // An empty line waiting on the page is not part of the script.
  const lines = all.filter((line) => plainText(line.text).trim() || (format !== "pdf" && line.note));
  const titlePage = info.showTitlePage ? { ...info.titlePage, title } : undefined;
  if (format === "fountain") {
    const cuts = (info.omitted ?? []).map((text) => `\n/*\n${text.replace(/\*\//g, "* /")}\n*/\n`).join("");
    return saveBlob(`${name}.fountain`, new Blob([buildFountain(lines, { titlePage, forOthers: true }), cuts], { type: "text/plain" }));
  }
  if (format === "fdx") return saveBlob(`${name}.fdx`, new Blob([(await import("../model/scriptFdx")).buildFdx(lines, titlePage)], { type: "application/xml" }));
  const font = async (face: string) => {
    const answer = await fetch(`${import.meta.env.BASE_URL}fonts/screenplay/CourierPrime-${face}.ttf`);
    if (!answer.ok) throw new Error("The script font could not be loaded.");
    return new Uint8Array(await answer.arrayBuffer());
  };
  const [{ layOut }, { buildScriptPdf }, regular, bold, italic, boldItalic] = await Promise.all([import("../model/scriptPages"), import("../model/scriptPdf"), font("Regular"), font("Bold"), font("Italic"), font("BoldItalic")]);
  saveBlob(`${name}.pdf`, new Blob([buildScriptPdf(layOut(lines), { regular, bold, italic, boldItalic }, titlePage, title) as BlobPart], { type: "application/pdf" }));
}
