import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import init, { analyze } from "bluepencil-node/browser";
import { normalizeFindings } from "./normalize";

describe("Blue Pencil findings", () => {
  it("maps rule names onto the writing-desk groups", async () => {
    const wasm = await readFile(new URL("../../node_modules/bluepencil-node/browser/bluepencil_web_bg.wasm", import.meta.url));
    await init(wasm);
    const text = "The river was very cold and really dark. The river was cold.\n\n\"Come home,\" she said softly.";
    const findings = normalizeFindings(JSON.parse(analyze(text, "markdown")));
    expect(findings.some((finding) => finding.group === "style" && finding.excerpt.includes("very"))).toBe(true);
    expect(findings.some((finding) => finding.group === "repetition" && finding.message.toLowerCase().includes("river"))).toBe(true);
    expect(findings.some((finding) => finding.group === "dialogue")).toBe(true);
  });
});
