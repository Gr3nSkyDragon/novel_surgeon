import { backPages } from "./backPages";
import { bookAuthor, frontPages, type BookPage } from "./frontPages";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

/**
 * The book as one Markdown file: front pages, then each chapter under its
 * title, then the back pages. Chapter files are already Markdown, so their
 * wording is kept as written.
 */
export function buildMarkdown(project: Project, texts: Record<string, string>): string {
  const parts: string[] = [`# ${project.title.trim() || "Untitled"}`];
  const author = bookAuthor(project);
  if (author) parts.push(author);
  for (const page of frontPages(project)) parts.push(pageMarkdown(page));
  for (const id of manuscriptOrder(project)) {
    const chapter = project.chapters.find((item) => item.id === id);
    const title = chapter?.title.trim() || "Untitled chapter";
    const prose = (texts[id] ?? "").trim();
    parts.push(prose ? `## ${title}\n\n${prose}` : `## ${title}`);
  }
  for (const page of backPages(project)) parts.push(pageMarkdown(page));
  return `${parts.join("\n\n")}\n`;
}

function pageMarkdown(page: BookPage): string {
  const heading = (page.heading ?? page.title).trim();
  const body = page.paragraphs.map((paragraph) => paragraph.trim()).filter(Boolean);
  for (const { term, definition } of page.terms ?? []) body.push(definition ? `**${term}**: ${definition}` : `**${term}**`);
  if (page.link) body.push(`[${page.link.label}](${page.link.href})`);
  return body.length ? `## ${heading}\n\n${body.join("\n\n")}` : `## ${heading}`;
}
