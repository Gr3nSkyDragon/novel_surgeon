import type { TitlePage } from "../model/screenplay";
import { keepSettings } from "./keptSettings";

/** The writer's name and how to reach them, typed on one title page and there for the next script. */
const KEY = "novel-surgeon.script-contact";
type Contact = Pick<TitlePage, "author" | "contact">;

export function savedContact(): Contact {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Contact>;
    return { author: typeof saved.author === "string" ? saved.author : "", contact: typeof saved.contact === "string" ? saved.contact : "" };
  } catch {
    return { author: "", contact: "" };
  }
}

export function keepContact({ author, contact }: Contact): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ author, contact }));
    keepSettings();
  } catch {
    // Only a convenience.
  }
}
