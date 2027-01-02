import { t } from "../i18n";
import { unescapeText } from "../model/markdown";
import type { Finding, FindingGroup } from "./types";

export function normalizeFindings(raw: unknown): Finding[] {
  const found: Finding[] = [];
  walk(raw, found, "style");
  const seen = new Set<string>();
  return found.filter((finding) => {
    const key = `${finding.group}|${finding.line}|${finding.column}|${finding.excerpt}|${finding.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function walk(value: unknown, found: Finding[], inherited: FindingGroup): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) walk(item, found, inherited);
    return;
  }
  const record = value as Record<string, unknown>;
  const finding = asFinding(record, inherited);
  if (finding) found.push(finding);
  for (const [key, child] of Object.entries(record)) {
    if (child && typeof child === "object") walk(child, found, groupFrom(key, inherited));
  }
}

function asFinding(record: Record<string, unknown>, inherited: FindingGroup): Finding | null {
  const location = isRecord(record.location) ? record.location : isRecord(record.span) ? record.span : undefined;
  const line = numberFrom(record.line, location?.line, location?.start_line);
  const column = numberFrom(record.column, location?.column, location?.start_column) ?? 1;
  const excerpt = stringFrom(record.excerpt, record.text, record.word, record.match, record.phrase);
  const message = stringFrom(record.message, record.note, record.explanation, record.detail, record.kind, record.rule);
  if (line === undefined || (!excerpt && !message)) return null;
  if (!excerpt && !("kind" in record) && !("rule" in record) && !("message" in record)) return null;
  const group = groupFrom(stringFrom(record.kind, record.rule, record.category, record.group) ?? "", inherited);
  return {
    id: stringFrom(record.id) ?? `${group}-${line}-${column}-${excerpt}`,
    group,
    label: stringFrom(record.kind, record.rule, record.category) ?? group,
    message: message || labelFor(group),
    excerpt: unescapeText(excerpt ?? ""),
    line,
    column,
  };
}

function groupFrom(name: string, inherited: FindingGroup): FindingGroup {
  const value = name.toLowerCase();
  if (/echo|repeat|starter|opening/.test(value)) return "repetition";
  if (/rhythm|monoton|long.?sentence|sentence length/.test(value)) return "rhythm";
  if (/dialog|tag|speaker/.test(value)) return "dialogue";
  if (/tense|pov|person|narrat/.test(value)) return "narrative";
  if (/adverb|hedge|passive|cliche|cliché|filter|wordy|tic|style|nominal/.test(value)) return "style";
  return inherited;
}

function labelFor(group: FindingGroup): string {
  if (group === "repetition") return t("Repeated language");
  if (group === "rhythm") return t("Rhythm");
  if (group === "dialogue") return t("Dialogue");
  if (group === "narrative") return t("Narrative shift");
  return t("Style");
}

function stringFrom(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

function numberFrom(...values: unknown[]): number | undefined {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function highlightNeedle(finding: Finding): string {
  const message = finding.message.trim();
  const excerpt = finding.excerpt.trim();
  if (message && excerpt.toLowerCase().includes(message.toLowerCase()) && message.length <= 40 && message.split(/\s+/).length <= 4) {
    return message;
  }
  const quoted = /[“"]([^”"]{2,40})[”"]/.exec(excerpt);
  if (quoted) return quoted[1];
  // Echo-style notes name the word in the message: echo: "river" repeated within 5 words.
  const named = /[“"]([^”"]{2,40})[”"]/.exec(message);
  if (named && excerpt.toLowerCase().includes(named[1].toLowerCase())) return named[1];
  return excerpt.length <= 48 ? excerpt : "";
}
