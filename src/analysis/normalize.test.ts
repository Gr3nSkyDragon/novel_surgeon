import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import init, { analyze } from "bluepencil-node/browser";
import { highlightNeedle, normalizeFindings } from "./normalize";
import { chunkText } from "./chunk";

describe("Blue Pencil findings", () => {
  it("maps rule names onto the writing-desk groups", async () => {
    const wasm = await readFile(new URL("../../node_modules/bluepencil-node/browser/bluepencil_web_bg.wasm", import.meta.url));
    await init(wasm);
    const text = "The river was very cold and really dark. The river was cold.\n\n\"Come home,\" she said softly.";
    const findings = normalizeFindings(JSON.parse(analyze(text, "markdown")));
    expect(findings.some((finding) => finding.group === "style" && finding.excerpt.includes("very"))).toBe(true);
    expect(findings.some((finding) => finding.group === "repetition" && finding.message.toLowerCase().includes("river"))).toBe(true);
    expect(findings.some((finding) => finding.group === "dialogue")).toBe(true);
    const intensifier = findings.find((finding) => finding.message === "very");
    expect(intensifier && highlightNeedle(intensifier)).toBe("very");
  });

  it("splits a long chapter so analysis can cover more than the first section", () => {
    const text = Array.from({ length: 12 }, (_, index) => `Paragraph ${index} has several ordinary words in it.`).join("\n\n");
    const chunks = chunkText(text, 8);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].lineOffset).toBe(0);
    expect(chunks[1].lineOffset).toBeGreaterThan(0);
  });

  it("still finds a note that appears only after the first section of a long chapter", async () => {
    const wasm = await readFile(new URL("../../node_modules/bluepencil-node/browser/bluepencil_web_bg.wasm", import.meta.url));
    await init(wasm);
    const early = Array.from({ length: 30 }, () => "The river was cold and the bank was quiet.").join("\n\n");
    const late = "The letter was very short.";
    const chunks = chunkText(`${early}\n\n${late}`, 40);
    expect(chunks.length).toBeGreaterThan(1);
    const findings = chunks.flatMap((chunk) =>
      normalizeFindings(JSON.parse(analyze(chunk.text, "markdown"))).map((finding) => ({
        ...finding,
        line: finding.line + chunk.lineOffset,
      })),
    );
    expect(findings.some((finding) => finding.message === "very" && finding.line > 1)).toBe(true);
  });
});
