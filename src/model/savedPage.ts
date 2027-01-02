import { t } from "../i18n";
import { decodeText } from "./blocks";

/**
 * Web pages saved to a file: plain HTML, a browser's single-file .mhtml, and
 * Safari's and Scrivener's .webarchive. Each becomes one HTML text with its
 * pictures and styles inside it.
 */
export type SavedPage = { html: string; url?: string };
type Part = { type: string; url: string; id: string; bytes: Uint8Array };

const latin = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);
const raw = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));

function decoded(bytes: Uint8Array, charset?: string): string {
  if (charset) {
    try {
      return new TextDecoder(charset).decode(bytes);
    } catch {
      // Not a name this browser knows: the bytes themselves say.
    }
  }
  return decodeText(bytes.slice().buffer);
}

const base64 = (bytes: Uint8Array) => {
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
};

export function readSavedPage(name: string, data: ArrayBuffer): SavedPage {
  const bytes = new Uint8Array(data);
  if (/\.webarchive$/i.test(name)) return fromWebArchive(bytes);
  if (/\.mht(?:ml)?$/i.test(name)) return fromMhtml(bytes);
  const charset = /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(latin(bytes.subarray(0, 4096)))?.[1];
  const html = decoded(bytes, charset);
  return { html, url: /<!--\s*saved from url=\(\d+\)(https?:\S+?)\s*-->/i.exec(html)?.[1] };
}

/** The headers of a mail-like part, and where its body starts. */
function headed(text: string): { head: (name: string) => string; body: string } {
  const end = /\r?\n\r?\n/.exec(text);
  const lines = (end ? text.slice(0, end.index) : text).replace(/\r?\n[ \t]+/g, " ");
  return { head: (name) => new RegExp(`^${name}:\\s*(.*)$`, "im").exec(lines)?.[1].trim() ?? "", body: end ? text.slice(end.index + end[0].length) : "" };
}

function fromMhtml(bytes: Uint8Array): SavedPage {
  const whole = headed(latin(bytes));
  const edge = /boundary="?([^";]+)"?/i.exec(whole.head("Content-Type"))?.[1];
  const chunks = edge ? whole.body.split(`--${edge}`).slice(1).filter((chunk) => !chunk.startsWith("--")).map((chunk) => chunk.replace(/^\r?\n/, "").replace(/\r?\n$/, "")) : [latin(bytes)];
  let main: SavedPage | null = null;
  const parts: Part[] = [];
  for (const chunk of chunks) {
    const { head, body } = headed(chunk);
    const how = head("Content-Transfer-Encoding").toLowerCase();
    const type = head("Content-Type");
    const content = how === "base64" ? raw(atob(body.replace(/[^A-Za-z0-9+/=]/g, ""))) : how === "quoted-printable" ? raw(body.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))) : raw(body);
    if (!main && /^text\/html/i.test(type)) main = { html: decoded(content, /charset="?([\w-]+)/i.exec(type)?.[1]), url: head("Content-Location") || undefined };
    else parts.push({ type: type.split(";")[0].trim(), url: head("Content-Location"), id: head("Content-ID").replace(/^<|>$/g, ""), bytes: content });
  }
  if (!main) throw new Error(t("That saved page could not be read."));
  return { html: withParts(main.html, main.url, parts), url: main.url };
}

type Plist = string | number | boolean | null | Uint8Array | Plist[] | { [key: string]: Plist };

function fromWebArchive(bytes: Uint8Array): SavedPage {
  const top = latin(bytes.subarray(0, 8)) === "bplist00" ? readPlist(bytes) : null;
  const get = (value: Plist | undefined, key: string) => (value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Uint8Array) ? value[key] : undefined);
  const main = get(top, "WebMainResource");
  const text = (value: Plist | undefined) => (typeof value === "string" ? value : "");
  const data = get(main, "WebResourceData");
  if (!(data instanceof Uint8Array)) throw new Error(t("That saved page could not be read."));
  const url = text(get(main, "WebResourceURL")) || undefined;
  const others = get(top, "WebSubresources");
  const parts = (Array.isArray(others) ? others : []).flatMap((part) => {
    const content = get(part, "WebResourceData");
    return content instanceof Uint8Array ? [{ type: text(get(part, "WebResourceMIMEType")), url: text(get(part, "WebResourceURL")), id: "", bytes: content }] : [];
  });
  return { html: withParts(decoded(data, text(get(main, "WebResourceTextEncodingName")) || undefined), url, parts), url };
}

/** Apple's binary property list, as much of it as a web archive uses. */
function readPlist(bytes: Uint8Array): Plist {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const number = (at: number, size: number) => {
    let value = 0;
    for (let index = 0; index < size; index += 1) value = value * 256 + bytes[at + index];
    return value;
  };
  const tail = bytes.length - 32;
  const [offsetSize, refSize] = [bytes[tail + 6], bytes[tail + 7]];
  const [root, table] = [number(tail + 16, 8), number(tail + 24, 8)];
  const read = (index: number, depth: number): Plist => {
    if (depth > 40) return null;
    let at = number(table + index * offsetSize, offsetSize);
    const mark = bytes[at++];
    const [kind, low] = [mark >> 4, mark & 15];
    if (kind === 0) return mark === 9 ? true : mark === 8 ? false : null;
    if (kind === 1) return number(at, 2 ** low);
    if (kind === 2 || kind === 3) return low === 3 ? view.getFloat64(at) : 0;
    let count = low;
    if (low === 15) {
      const size = 2 ** (bytes[at++] & 15);
      count = number(at, size);
      at += size;
    }
    if (kind === 4) return bytes.slice(at, at + count);
    if (kind === 5) return latin(bytes.subarray(at, at + count));
    if (kind === 6) return new TextDecoder("utf-16be").decode(bytes.subarray(at, at + count * 2));
    const refs = (from: number) => Array.from({ length: count }, (_, step) => number(from + step * refSize, refSize));
    if (kind === 10) return refs(at).map((ref) => read(ref, depth + 1));
    if (kind === 13) {
      const values = refs(at + count * refSize);
      return Object.fromEntries(refs(at).map((ref, step) => [String(read(ref, depth + 1)), read(values[step], depth + 1)]));
    }
    return null;
  };
  return read(root, 0);
}

const absolute = (link: string, base?: string) => {
  try {
    return new URL(link.replace(/&amp;/g, "&"), base).href;
  } catch {
    return link;
  }
};

/** The page with every picture and style it was saved with written into it. */
function withParts(html: string, url: string | undefined, parts: Part[]): string {
  const found = new Map<string, Part>();
  for (const part of parts) {
    if (part.url) found.set(absolute(part.url, url), part);
    if (part.id) found.set(`cid:${part.id}`, part);
  }
  const data = (part: Part) => `data:${/^[\w.+-]+\/[\w.+-]+$/.test(part.type) ? part.type : "application/octet-stream"};base64,${base64(part.bytes)}`;
  const partAt = (link: string, base = url) => found.get(absolute(link.trim(), base)) ?? found.get(link.trim());
  const styled = (css: string, base?: string) =>
    css.replace(/url\(\s*(["']?)([^)"']+)\1\s*\)/g, (all, _quote: string, link: string) => {
      const part = partAt(link, base);
      return part ? `url("${data(part)}")` : all;
    });
  return html
    .replace(/<link\b[^>]*>/gi, (tag) => {
      const link = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
      const part = link && /stylesheet/i.test(tag) ? partAt(link) : undefined;
      return part ? `<style>${styled(decoded(part.bytes, "utf-8"), part.url || url).replace(/<\/style/gi, "")}</style>` : tag;
    })
    .replace(/(<(?:img|source|image)\b[^>]*?\s(?:src|href)\s*=\s*)(["'])([^"']+)\2/gi, (all, lead: string, quote: string, link: string) => {
      const part = partAt(link);
      return part ? `${lead}${quote}${data(part)}${quote}` : all;
    })
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_, open: string, css: string, close: string) => `${open}${styled(css, url)}${close}`);
}

/** The page's own title, as one line. */
export function pageTitle(html: string): string {
  const text = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "";
  const names: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…" };
  return text.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, dec?: string, hex?: string, name?: string) => (dec ? String.fromCodePoint(Math.min(Number(dec), 0x10ffff)) : hex ? String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)) : (names[name!.toLowerCase()] ?? all))).replace(/\s+/g, " ").trim();
}

/** What a saved page may do when it is shown: nothing but be read. It loads nothing from the web and runs nothing. */
const RULES = "default-src 'none'; img-src data:; media-src data:; font-src data:; style-src 'unsafe-inline'";

export function pageToShow({ html, url }: SavedPage): string {
  const page = new DOMParser().parseFromString(html, "text/html");
  for (const node of page.querySelectorAll("script, noscript, iframe, frame, object, embed, base, link, meta, template, dialog, portal")) node.remove();
  for (const node of page.querySelectorAll("*")) for (const { name } of [...node.attributes]) if (/^on/i.test(name)) node.removeAttribute(name);
  for (const link of page.querySelectorAll("a[href], area[href]")) {
    const href = link.getAttribute("href")!;
    if (href.startsWith("#")) continue;
    const whole = absolute(href, url);
    if (/^https?:/i.test(whole)) {
      link.setAttribute("href", whole);
      link.setAttribute("target", "_blank");
      link.setAttribute("rel", "noreferrer noopener");
    } else link.removeAttribute("href");
  }
  for (const form of page.querySelectorAll("form")) form.removeAttribute("action");
  const rules = page.createElement("meta");
  rules.setAttribute("http-equiv", "Content-Security-Policy");
  rules.setAttribute("content", RULES);
  const fit = page.createElement("style");
  fit.textContent = "html{background:#fff;color:#111;overflow-wrap:anywhere}img,video,table{max-width:100%;height:auto}";
  page.head.prepend(rules, fit);
  return `<!doctype html>${page.documentElement.outerHTML}`;
}
