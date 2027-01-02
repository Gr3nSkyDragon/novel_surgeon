import { t } from "../i18n";
/**
 * Small sums for a game's stats: `CON * 10 + Level`, `floor(STR / 2)`. Numbers,
 * + - * / ^, parentheses, a few functions, and the names of other stats, which
 * may have spaces in them. Anything else is an error in plain words.
 */
export class FormulaError extends Error {}

const FUNCTIONS: Record<string, (...given: number[]) => number> = { floor: Math.floor, ceil: Math.ceil, round: Math.round, abs: Math.abs, sqrt: Math.sqrt, min: Math.min, max: Math.max };

type Token = { kind: "number"; value: number } | { kind: "name"; value: string } | { kind: "call"; value: string } | { kind: "mark"; value: string };

/** "HP = CON * 10" is read as "CON * 10". */
export const formulaBody = (text: string): string => text.slice(text.indexOf("=") + 1).trim();

function tokens(text: string, names: string[]): Token[] {
  const known = [...names].filter(Boolean).sort((a, b) => b.length - a.length);
  const out: Token[] = [];
  let at = 0;
  while (at < text.length) {
    const rest = text.slice(at);
    const space = /^\s+/.exec(rest);
    if (space) {
      at += space[0].length;
      continue;
    }
    const call = Object.hasOwn(FUNCTIONS, (/^[a-z]+(?=\s*\()/i.exec(rest)?.[0] ?? "").toLowerCase());
    const name = !call && known.find((item) => rest.slice(0, item.length).toLowerCase() === item.toLowerCase() && !(/[\p{L}\p{N}]$/u.test(item) && /^[\p{L}\p{N}_]/u.test(rest.slice(item.length))));
    if (name) {
      out.push({ kind: "name", value: name });
      at += name.length;
      continue;
    }
    const number = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(rest);
    if (number) {
      out.push({ kind: "number", value: Number(number[0]) });
      at += number[0].length;
      continue;
    }
    const word = /^[\p{L}_][\p{L}\p{N}_]*/u.exec(rest);
    if (word) {
      if (!Object.hasOwn(FUNCTIONS, word[0].toLowerCase())) throw new FormulaError(t("No stat is called “{x}”.", { x: word[0] }));
      out.push({ kind: "call", value: word[0].toLowerCase() });
      at += word[0].length;
      continue;
    }
    const mark = { "×": "*", "÷": "/", "−": "-", "–": "-" }[rest[0]] ?? rest[0];
    if (!"+-*/^(),".includes(mark)) throw new FormulaError(t("“{x}” can’t be used here.", { x: rest[0] }));
    out.push({ kind: "mark", value: mark });
    at += 1;
  }
  return out;
}

/** Works a formula out. `value` answers for each name. */
export function calculate(text: string, names: string[], value: (name: string) => number): number {
  const list = tokens(formulaBody(text), names);
  let at = 0;
  const is = (mark: string) => list[at]?.kind === "mark" && list[at].value === mark;
  const take = (mark: string) => is(mark) && !!(at += 1);
  const expect = (mark: string) => {
    if (!take(mark)) throw new FormulaError(t("A “{mark}” is missing.", { mark }));
  };
  const atom = (): number => {
    const token = list[at];
    if (!token) throw new FormulaError(t("It stops too soon."));
    at += 1;
    if (token.kind === "number") return token.value;
    if (token.kind === "name") return value(token.value);
    if (token.kind === "call") {
      expect("(");
      const given = [sum()];
      while (take(",")) given.push(sum());
      expect(")");
      return FUNCTIONS[token.value](...given);
    }
    if (token.value === "(") {
      const inside = sum();
      expect(")");
      return inside;
    }
    throw new FormulaError(t("“{value}” is out of place.", { value: token.value }));
  };
  const power = (): number => {
    const base = atom();
    return take("^") ? base ** signed() : base;
  };
  const signed = (): number => (take("-") ? -signed() : take("+") ? signed() : power());
  const product = (): number => {
    let total = signed();
    for (;;) {
      if (take("*")) total *= signed();
      else if (take("/")) total /= signed();
      else return total;
    }
  };
  const sum = (): number => {
    let total = product();
    for (;;) {
      if (take("+")) total += product();
      else if (take("-")) total -= product();
      else return total;
    }
  };
  const total = sum();
  if (at < list.length) throw new FormulaError(t("“{value}” is out of place.", { value: list[at].value }));
  if (!Number.isFinite(total)) throw new FormulaError(t("It divides by zero."));
  return Math.round(total * 100) / 100;
}
