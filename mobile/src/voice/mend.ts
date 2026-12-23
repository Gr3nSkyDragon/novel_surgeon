/**
 * The phone's model sometimes hears "new paragraph" as "you paragraph", or
 * takes it for speech and puts quotation marks around it. Put back what was
 * said, so the spoken command works.
 */
export function mendParagraphs(heard: string): string {
  let quoted = false;
  const text = heard.replace(/(["“]\s*)?\b(?:a\s+)?(["“]\s*)?(?:new|you)["”]?\s+paragraph\b(["”]\s*[.,;:!?]?)?/gi, (all, before?: string, inside?: string, closed?: string) => {
    if ((before || inside) && !closed) quoted = true;
    // "A new paragraph" with no odd quotation marks is talk about paragraphs.
    return /^a\s+new/i.test(all) ? all : "new paragraph";
  });
  return quoted ? text.replace(/["”]\s*$/, "") : text;
}
