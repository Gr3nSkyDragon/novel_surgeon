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
  // A Markdown file holds no pictures, so a map is its name and what is on it.
  for (const map of page.maps ?? []) body.push(`**${map.name || "Map"}**${map.pins.length ? `: ${map.pins.map((pin) => pin.name).join(", ")}` : ""}`);
  for (const section of page.sections ?? []) {
    body.push(`### ${section.title}`);
    for (const { term, definition, details } of section.entries) body.push([[term && `**${term}**`, definition].filter(Boolean).join(": "), ...(details ?? []).map(({ label, value }) => `*${label}:* ${value.replace(/\s*\n\s*/g, " ")}`)].join("  \n"));
  }
  if (page.link) body.push(`[${page.link.label}](${page.link.href})`);
  return body.length ? `## ${heading}\n\n${body.join("\n\n")}` : `## ${heading}`;
}
