/**
 * The interface's words, gathered from the code into lang/en.json.
 *
 *   npm run language            rewrites lang/en.json
 *   npm run language -- fr      starts or updates lang/fr.json: what is new comes in empty, what is gone is dropped
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const CALLS = new Set(["t", "tx", "tn", "tnx", "kept", "many"]);

function* sources(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) yield* sources(path);
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.ts$|\.d\.ts$/.test(entry.name)) yield path;
  }
}

/** Every text in the code, and any call the words of which can't be read from it. */
export async function gather() {
  const { parseAst } = await import("rolldown/parseAst");
  const words = new Map();
  const unread = [];
  const text = (node) => (node?.type === "Literal" && typeof node.value === "string" ? node.value : null);
  for (const file of [...sources(join(root, "src")), ...sources(join(root, "mobile/src"))].sort()) {
    const source = readFileSync(file, "utf8");
    if (!source.includes("i18n\"") || file.endsWith("i18n.ts")) continue;
    const visit = (node) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const item of node) visit(item);
        return;
      }
      // Nothing inside these is called.
      if (node.type === "Literal" || node.type === "ImportDeclaration" || node.type === "JSXText" || node.type === "TemplateElement" || node.type === "TSTypeAnnotation") return;
      if (node.type === "CallExpression" && node.callee.type === "Identifier" && CALLS.has(node.callee.name)) {
        const { name } = node.callee;
        const [first, second, third] = node.arguments;
        if (name === "tn" || name === "tnx") {
          const [one, other] = [text(second), text(third)];
          if (one === null || other === null) unread.push(`${relative(root, file)}: ${source.slice(node.start, node.end).slice(0, 80)}`);
          else words.set(other, { one, other });
        } else if (name === "many") {
          const one = text(second);
          if (one !== null) words.set(`{count} ${text(third) ?? `${one}s`}`, { one: `{count} ${one}`, other: `{count} ${text(third) ?? `${one}s`}` });
        } else if (text(first) !== null && !words.has(text(first))) words.set(text(first), text(first));
      }
      for (const [key, value] of Object.entries(node)) if (key !== "parent" && typeof value === "object") visit(value);
    };
    visit(parseAst(source, { lang: file.endsWith("x") ? "tsx" : "ts" }));
  }
  return { words: Object.fromEntries([...words].sort(([a], [b]) => (a < b ? -1 : 1))), unread };
}

export const written = (words) => `${JSON.stringify(words, null, 2)}\n`;

/** A translation brought up to date: kept where the English still is, and empty where it is new. */
export function updated(english, had, language) {
  const forms = new Intl.PluralRules(language).resolvedOptions().pluralCategories;
  return Object.fromEntries(Object.entries(english).map(([key, entry]) => [key, had[key] ?? (typeof entry === "string" ? "" : Object.fromEntries(forms.map((form) => [form, ""])))]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { words, unread } = await gather();
  for (const call of unread) console.warn(`Can't read: ${call}`);
  const english = join(root, "lang/en.json");
  writeFileSync(english, written(words));
  console.log(`lang/en.json: ${Object.keys(words).length} texts`);
  for (const language of process.argv.slice(2)) {
    const path = join(root, `lang/${language}.json`);
    const now = updated(words, existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {}, language);
    writeFileSync(path, written(now));
    const done = Object.values(now).filter((entry) => (typeof entry === "string" ? entry : entry.other)).length;
    console.log(`lang/${language}.json: ${done} of ${Object.keys(now).length} done`);
  }
}
