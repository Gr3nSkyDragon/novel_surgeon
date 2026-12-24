import { escapeHtml } from "./markdown";
import { continued, runsOf, shownRuns, textOfRuns, withoutContd, plainText, type Element, type ReadScript, type Run, type ScriptLine, type TitlePage } from "./screenplay";
import { columnOf } from "./scriptPages";
import { kidOf, kidsOf, parseXml, textOf, type XmlNode } from "./xml";

/** Final Draft's .fdx, which is XML with a paragraph for each line. */

const NAMES: Record<Element, string> = { scene: "Scene Heading", action: "Action", character: "Character", parenthetical: "Parenthetical", dialogue: "Dialogue", transition: "Transition", shot: "Shot" };
const TYPES = new Map(Object.entries(NAMES).map(([type, name]) => [name.toLowerCase(), type as Element]));

export function parseFdx(source: string): ReadScript {
  const root = parseXml(source);
  if (root.name !== "FinalDraft") throw new Error("That is not a Final Draft script.");
  const lines: ScriptLine[] = [];
  const read = (node: XmlNode) => {
    // Two people speaking at once are inside a paragraph of their own.
    const dual = kidOf(node, "DualDialogue");
    if (dual) return void kidsOf(dual, "Paragraph").forEach(read);
    const type = TYPES.get((node.at.Type ?? "").toLowerCase()) ?? "action";
    const runs = runsIn(node);
    const note = kidsOf(kidOf(node, "SceneProperties"), "Summary").flatMap((summary) => kidsOf(summary, "Paragraph").map((paragraph) => textOf(paragraph).trim())).filter(Boolean).join("\n");
    let text = textOfRuns(runs).replace(/\s+$/, "");
    if (!text.trim() && !note) return;
    if (type === "parenthetical") text = text.trim().replace(/^\(/, "").replace(/\)$/, "");
    lines.push({ type, text, ...(type === "scene" && note ? { note } : {}), ...(type === "action" && node.at.Alignment === "Center" ? { center: true } : {}) });
  };
  kidsOf(kidOf(root, "Content"), "Paragraph").forEach(read);
  return { titlePage: titleFrom(kidsOf(kidOf(kidOf(root, "TitlePage"), "Content"), "Paragraph").map((node) => ({ text: textOf(node).trim(), middle: node.at.Alignment === "Center" }))), lines: withoutContd(lines), omitted: [] };
}

function runsIn(node: XmlNode): Run[] {
  return kidsOf(node, "Text").map((text) => {
    const style = text.at.Style ?? "";
    // Straight from the file: spaces at the ends of a run count.
    return { text: textOf(text).replace(/\r?\n/g, "\n"), ...(/Bold/.test(style) ? { bold: true } : {}), ...(/Italic/.test(style) ? { italic: true } : {}), ...(/Underline/.test(style) ? { underline: true } : {}) };
  });
}

/** A title page is only words on a page, so what they are is told by where they stand. */
export function titleFrom(rows: { text: string; middle: boolean }[]): Partial<TitlePage> {
  const middle: string[] = [];
  const rest: string[] = [];
  for (const { text, middle: centered } of rows) if (text) (centered ? middle : rest).push(text);
  const page: Partial<TitlePage> = {};
  const credit = middle.findIndex((text) => /^(?:a (?:screenplay|teleplay|script) )?(?:written|screenplay|teleplay|story|script)?\s*(?:and directed )?by\b/i.test(text));
  if (middle.length) page.title = middle.slice(0, credit > 0 ? credit : 1).join(" ");
  if (credit >= 0) {
    const [, words, name] = /^(.*?\bby\b)\s*(.*)$/i.exec(middle[credit])!;
    page.credit = words.trim();
    const after = name ? [name, ...middle.slice(credit + 1)] : middle.slice(credit + 1);
    if (after.length) page.author = after[0];
    if (after.length > 1) page.source = after.slice(1).join("\n");
  }
  if (rest.length) page.contact = rest.join("\n");
  return page;
}

const attribute = (name: string, on: unknown, value: string) => (on ? ` ${name}="${value}"` : "");

function paragraph(type: string, runs: Run[], { extra = "", inside = "" } = {}): string {
  const texts = (runs.length ? runs : [{ text: "" } as Run]).map((run) => {
    const style = [run.bold && "Bold", run.italic && "Italic", run.underline && "Underline"].filter(Boolean).join("+");
    return `      <Text${attribute("Style", style, style)}>${escapeHtml(run.text)}</Text>`;
  });
  return `    <Paragraph${attribute("Type", type, type)}${extra}>\n${inside}${texts.join("\n")}\n    </Paragraph>`;
}

export function buildFdx(lines: ScriptLine[], titlePage?: TitlePage): string {
  const contd = continued(lines);
  const body = lines.flatMap((line, index) => {
    if (!plainText(line.text).trim() && !line.note) return [];
    let runs = shownRuns(line);
    if (contd.has(index)) runs = [...runs, { text: " (CONT'D)" }];
    if (line.type === "parenthetical") runs = [{ text: "(" }, ...runs, { text: ")" }];
    const note = line.type === "scene" && line.note ? `      <SceneProperties><Summary>${line.note.split("\n").map((row) => `<Paragraph><Text>${escapeHtml(row)}</Text></Paragraph>`).join("")}</Summary></SceneProperties>\n` : "";
    return [paragraph(NAMES[line.type], runs, { extra: attribute("Alignment", line.center, "Center"), inside: note })];
  });
  const settings = (Object.keys(NAMES) as Element[]).map((type) => {
    const { left, width, above } = columnOf(type);
    return `  <ElementSettings Type="${NAMES[type]}"><FontSpec AdornmentStyle="0" Font="Courier Prime" Size="12" Style="${type === "scene" || type === "character" || type === "transition" || type === "shot" ? "AllCaps" : ""}"/><ParagraphSpec Alignment="${type === "transition" ? "Right" : "Left"}" LeftIndent="${(left / 10).toFixed(2)}" RightIndent="${((left + width) / 10).toFixed(2)}" SpaceBefore="${above * 12}" Spacing="1"/></ElementSettings>`;
  });
  const title: string[] = [];
  if (titlePage?.title.trim()) {
    const row = (text: string, middle: boolean) => title.push(paragraph("", runsOf("").concat({ text }), { extra: ` Alignment="${middle ? "Center" : "Left"}"` }));
    for (let count = 0; count < 18; count += 1) row("", true);
    row(titlePage.title.toUpperCase(), true);
    row("", true);
    for (const text of [titlePage.credit, titlePage.author, ...titlePage.source.split("\n")]) if (text.trim()) row(text, true);
    for (let count = 0; count < 18; count += 1) row("", true);
    for (const text of [titlePage.draft, ...titlePage.contact.split("\n")]) if (text.trim()) row(text, false);
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">
  <Content>
${body.join("\n")}
  </Content>
${settings.join("\n")}
${title.length ? `  <TitlePage>\n    <Content>\n${title.join("\n")}\n    </Content>\n  </TitlePage>\n` : ""}</FinalDraft>
`;
}
