/**
 * Turns what the speech model heard into text for the page: drops its notes
 * about noises, and carries out the few spoken commands a novelist needs.
 */
export function speechToText(heard: string): string {
  let text = heard
    // "[BLANK_AUDIO]", "(wind blowing)", "♪": the model describing sounds, not words.
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // "... a new paragraph" is talk about paragraphs; "new paragraph" on its own is a command.
  text = text.replace(
    /\s*([,;:]?)\s*(?<!\b(?:a|an|the|this|that|each|every|another|his|her|my|your|their)\s)\bnew paragraph\b[.,;:!?]*\s*/gi,
    (_, comma: string) => (comma ? ".\n\n" : "\n\n"),
  );
  text = text.replace(/ *\bopen quotes?\b[.,;:]* */gi, ' "').replace(/([.,;:!?]?) *\bclose quotes?\b([.,;:!?]?)/gi, closeQuote);
  return text
    .replace(/(\n\n"?)([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase())
    .replace(/((?:^|\s)")([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase())
    .replace(/\n\n "/g, '\n\n"')
    .replace(/^ +| +$/g, "");
}

/** The model punctuates around the words "close quote"; the page wants one mark, inside the quotation. */
function closeQuote(_: string, before: string, after: string, at: number): string {
  if (/[.!?]/.test(before)) return `${before}"`;
  // Said on its own, it closes a phrase that already has its punctuation.
  if (at === 0) return '"';
  return `${after || before}"`;
}
