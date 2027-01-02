import { useSyncExternalStore } from "react";
import { parseTemplates, templateFromText, type FieldTemplate } from "../model/bible";
import { createId } from "../model/ids";
import { outlineSourceFromHtml } from "../model/outlinePlan";
import { keepSettings } from "./keptSettings";

/**
 * The writer's own field templates for the Story Bible, kept on this computer
 * so a template imported once is offered in every book. Settings are copied
 * beside the books too (see keptSettings), so an update doesn't lose them.
 * A template's fields are copied into each entry it is used on, so a book
 * never needs the template itself.
 */
export const TEMPLATES_KEY = "novel-surgeon.fieldTemplates";

let cache: FieldTemplate[] | null = null;
const listeners = new Set<() => void>();

function load(): FieldTemplate[] {
  if (cache) return cache;
  try {
    cache = parseTemplates(JSON.parse(localStorage.getItem(TEMPLATES_KEY) ?? "[]"));
  } catch {
    cache = [];
  }
  return cache;
}

function save(next: FieldTemplate[]): void {
  cache = next;
  try {
    if (next.length) localStorage.setItem(TEMPLATES_KEY, JSON.stringify(next));
    else localStorage.removeItem(TEMPLATES_KEY);
  } catch {
    // Storage refused: they still hold until the app closes.
  }
  keepSettings();
  for (const listener of listeners) listener();
}

export function useFieldTemplates(): FieldTemplate[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load,
  );
}

/** Keeps a template, replacing one of the same name. */
export function keepTemplate(template: Omit<FieldTemplate, "id">): FieldTemplate {
  const kept = { ...template, id: createId("template") };
  save([...load().filter((item) => item.name.toLowerCase() !== template.name.toLowerCase()), kept]);
  return kept;
}

export function forgetTemplate(id: string): void {
  save(load().filter((item) => item.id !== id));
}

/** A character sheet from another app or a book: Markdown or text as it is, a Word document by its headings and lists. */
export const readTemplateFile = async (file: File): Promise<Omit<FieldTemplate, "id">> => (await readTemplateText(file)).template;

export async function readTemplateText(file: File): Promise<{ text: string; template: Omit<FieldTemplate, "id"> }> {
  let text: string;
  if (/\.docx$/i.test(file.name)) {
    const mammoth = await import("mammoth");
    text = outlineSourceFromHtml((await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })).value);
  } else text = await file.text();
  return { text, template: templateFromText(text, file.name) };
}
