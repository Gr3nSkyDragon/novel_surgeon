import { bookLanguage, bookQuotes, isRtl, languageCss } from "../model/bookLanguage";
import { setQuoteMarks } from "../model/punctuation";
import type { Project } from "../model/types";

/** Sets the open book's language on every surface its words are on, given as a selector, and its marks on what is typed. */
export function applyBookLanguage(project: Pick<Project, "ebook" | "quotes"> | null | undefined, pages: string): string {
  const language = bookLanguage(project);
  setQuoteMarks(bookQuotes(project));
  document.documentElement.dataset.bookDir = isRtl(language) ? "rtl" : "ltr";
  let sheet = document.getElementById("book-language") as HTMLStyleElement | null;
  if (!sheet) document.head.append((sheet = Object.assign(document.createElement("style"), { id: "book-language" })));
  // The locale picks the right shapes for characters that Chinese and Japanese share, and the right hyphens.
  sheet.textContent = `${pages} { direction: ${isRtl(language) ? "rtl" : "ltr"};${language === "en" ? "" : ` -webkit-locale: "${language}";`} }\n${languageCss(pages, language)}`;
  return language;
}
