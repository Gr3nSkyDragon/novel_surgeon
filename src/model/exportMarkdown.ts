import { backPages } from "./backPages";
import { quotePages, quoteProse, quoteText } from "./bookLanguage";
import { bookAuthor, frontPages, type BookPage } from "./frontPages";
import { noteSpan, serializeInlines } from "./markdown";
import { openingOf } from "./openings";
import { pictureWords, readPicture } from "./pictures";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

/**
 * The book as one Markdown file: front pages, then each chapter under its
 * title, then the back pages. Chapter files are already Markdown, so their
 * wording is kept as written.
 */
export function buildMarkdown(project: Project, texts: Record<string, string>): string {
  let noted = 0;
  const parts: string[] = [`# ${project.title.trim() || "Untitled"}`];
  const author = bookAuthor(project);
  if (author) parts.push(author);
  for (const page of quotePages(frontPages(project), project.quotes)) parts.push(pageMarkdown(page));
  for (const id of manuscriptOrder(project)) {
    const chapter = project.chapters.find((item) => item.id === id);
    const title = quoteText(chapter?.title.trim() || "Untitled chapter", project.quotes);
    const { prose, count } = listNotes(wordedPictures(quoteProse((texts[id] ?? "").trim(), project.quotes)), noted);
    noted += count;
    const { subtitle, quote, source } = openingOf(chapter ?? {});
    const plain = (text: string) => serializeInlines([{ text: quoteText(text, project.quotes) }]);
    parts.push([`## ${title}`, subtitle && `*${plain(subtitle)}*`, quote.length && [...quote, source].filter(Boolean).map((line) => `> ${plain(line)}`).join("  \n"), prose].filter(Boolean).join("\n\n"));
  }
  for (const page of quotePages(backPages(project), project.quotes)) parts.push(pageMarkdown(page));
  return `${parts.join("\n\n")}\n`;
}

/** A Markdown file holds no pictures, so each is what it shows. */
const INSET = /\^\[(!\[[^\]\n]*\]\(assets\/[^()\n]*\)(?:\{[^{}\n]*\})?)\]/g;
const wordedPictures = (prose: string) => (prose.includes("](assets/") ? prose.replace(INSET, (whole, line: string) => { const picture = readPicture(line); return picture ? pictureWords(picture) : whole; }).split("\n").map((line) => { const picture = readPicture(line); return picture ? `*${pictureWords(picture)}*` : line; }).join("\n") : prose);

/** Footnotes the way most Markdown apps read them: a number in the text, and the notes under the chapter. */
function listNotes(prose: string, before: number): { prose: string; count: number } {
  const notes: string[] = [];
  let out = "";
  for (let at = 0; at < prose.length; at += 1) {
    const end = noteSpan(prose, at);
    if (!end) {
      out += prose[at];
      if (prose[at] === "\\" && at + 1 < prose.length) out += prose[(at += 1)];
      continue;
    }
    const note = prose.slice(at + 2, end - 1).trim();
    if (note) {
      notes.push(note);
      out += `[^${before + notes.length}]`;
    }
    at = end - 1;
  }
  return { prose: [out, ...notes.map((note, index) => `[^${before + index + 1}]: ${note}`)].join("\n\n"), count: notes.length };
}

function pageMarkdown(page: BookPage): string {
  const heading = (page.heading ?? page.title).trim();
  const body = page.paragraphs.map((paragraph) => paragraph.trim()).filter(Boolean);
  for (const { term, say, definition } of page.terms ?? []) body.push(`**${term}**${say ? ` (${say})` : ""}${definition ? `: ${definition}` : ""}`);
  // A Markdown file holds no pictures, so a map or a chart is its name and what is on it.
  for (const map of page.maps ?? []) body.push(`**${map.name || (map.svg ? "Family Tree" : map.chart ? "Chart" : "Map")}**${map.pins.length ? `: ${map.pins.map((pin) => pin.name).join(", ")}` : ""}`);
  for (const section of page.sections ?? []) {
    body.push(`### ${section.title}`);
    for (const { term, say, part, definition, details } of section.entries) body.push([[term && `**${term}**${say ? ` (${say})` : ""}${part ? ` *${part}*` : ""}`, definition].filter(Boolean).join(": "), ...(details ?? []).map(({ label, value }) => `*${label}:* ${value.replace(/\s*\n\s*/g, " ")}`)].join("  \n"));
  }
  if (page.link) body.push(`[${page.link.label}](${page.link.href})`);
  return body.length ? `## ${heading}\n\n${body.join("\n\n")}` : `## ${heading}`;
}
