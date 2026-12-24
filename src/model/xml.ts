import { decodeEntities } from "./importInlines";

/** An element of an XML file: enough to read the ones other writing apps save. */
export type XmlNode = { name: string; at: Record<string, string>; kids: (XmlNode | string)[] };

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\]\s*)?>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;

/** Reads the file's outermost element. Nothing outside the file is ever looked up. */
export function parseXml(source: string): XmlNode {
  const top: XmlNode = { name: "", at: {}, kids: [] };
  const open = [top];
  for (const [, data, close, name, attributes, empty, text] of source.replace(/^\uFEFF/, "").matchAll(TOKEN)) {
    const here = open[open.length - 1];
    if (data !== undefined) here.kids.push(data);
    else if (text !== undefined) here.kids.push(decodeEntities(text));
    else if (name && close) {
      const at = open.map((node) => node.name).lastIndexOf(name);
      if (at > 0) open.length = at;
    } else if (name) {
      const node: XmlNode = { name, at: {}, kids: [] };
      for (const [, key, double, single] of attributes.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.at[key] = decodeEntities(double ?? single ?? "");
      here.kids.push(node);
      if (!empty) open.push(node);
    }
  }
  const root = top.kids.find((kid): kid is XmlNode => typeof kid !== "string");
  if (!root) throw new Error("That file could not be read.");
  return root;
}

export const kidsOf = (node: XmlNode | undefined, name: string): XmlNode[] => (node?.kids ?? []).filter((kid): kid is XmlNode => typeof kid !== "string" && kid.name === name);
export const kidOf = (node: XmlNode | undefined, name: string): XmlNode | undefined => kidsOf(node, name)[0];
export const textOf = (node: XmlNode | undefined): string => (node?.kids ?? []).map((kid) => (typeof kid === "string" ? kid : textOf(kid))).join("");
