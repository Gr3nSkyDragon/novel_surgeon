import { t } from "../i18n";
import { TRIM_SIZES, type TrimSize } from "./exportPrint";

/**
 * A paperback wrap sized to Amazon KDP: bleed, back, spine, front.
 * Spine thickness is pages times the paper's inches per page.
 */

export const KDP_PAPER = { white: 0.002252, cream: 0.0025, groundwood: 0.00235 } as const;
export type KdpPaper = keyof typeof KDP_PAPER;

export const KDP_PAPERS: { id: KdpPaper; label: string }[] = [
  { id: "white", label: t("White paper") },
  { id: "cream", label: t("Cream paper") },
  { id: "groundwood", label: t("Groundwood paper") },
];

export const KDP_BLEED = 0.125;

export type CoverSize = {
  trimWidth: number;
  trimHeight: number;
  pages: number;
  paper: KdpPaper;
  spine: number;
  width: number;
  height: number;
};

export function trimInches(trim: TrimSize): { width: number; height: number } {
  const size = TRIM_SIZES.find((item) => item.id === trim)?.size ?? "6in 9in";
  const [width, height] = size.split(/\s+/).map((part) => Number.parseFloat(part));
  return { width: width || 6, height: height || 9 };
}

export function coverSize(trim: TrimSize, paper: KdpPaper, pages: number): CoverSize {
  const { width: trimWidth, height: trimHeight } = trimInches(trim);
  const count = Math.max(0, Math.round(pages));
  const spine = count * KDP_PAPER[paper];
  return {
    trimWidth,
    trimHeight,
    pages: count,
    paper,
    spine,
    width: KDP_BLEED + trimWidth + spine + trimWidth + KDP_BLEED,
    height: KDP_BLEED + trimHeight + KDP_BLEED,
  };
}

export function kdpCoverHtml({
  trim,
  paper,
  pages,
  title,
  author,
}: {
  trim: TrimSize;
  paper: KdpPaper;
  pages: number;
  title: string;
  author?: string;
}): string {
  const size = coverSize(trim, paper, pages);
  const { trimWidth: tw, trimHeight: th, spine, width: W, height: H } = size;
  const bleed = KDP_BLEED;
  const inch = (n: number) => t("{n}in", { n: n.toFixed(4) });
  const box = (x: number, y: number, w: number, h: number, cls: string, label = "") =>
    `<div class="${cls}" style="left:${inch(x)};top:${inch(y)};width:${inch(w)};height:${inch(h)}">${label}</div>`;
  const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const fmt = (n: number) => n.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  const mm = (n: number) => (n * 25.4).toFixed(1);
  const backX = bleed;
  const spineX = bleed + tw;
  const frontX = bleed + tw + spine;
  const safe = 0.125;
  const spineText = size.pages >= 79;
  const paperName = KDP_PAPERS.find((item) => item.id === paper)?.label ?? paper;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>KDP cover template</title><style>
@page { size: ${inch(W)} ${inch(H)}; margin: 0; }
html, body { margin: 0; padding: 0; }
body { width: ${inch(W)}; height: ${inch(H)}; position: relative; overflow: hidden; font: 8pt/1.35 "Segoe UI", "Helvetica Neue", Arial, sans-serif; color: #1f4f8a; background: #fff; }
div { position: absolute; box-sizing: border-box; }
.bleed { background: #f6d5d5; }
.trim { border: 1px solid #c0392b; background: #fff; }
.spine { background: #eef3fa; border-left: 1px solid #1f4f8a; border-right: 1px solid #1f4f8a; }
.safe { border: 1px dashed #1f4f8a; }
.spinesafe { border-left: 1px dashed #1f4f8a; border-right: 1px dashed #1f4f8a; }
.barcode { background: #fff7d6; border: 1px solid #b7950b; color: #7d6608; display: flex; align-items: center; justify-content: center; text-align: center; padding: 0.08in; }
.lbl { padding: 0.06in; }
.panel { display: flex; align-items: center; justify-content: center; text-align: center; color: #9fb4cf; font-size: 20pt; letter-spacing: 0.12em; }
.info { color: #1f4f8a; }
.vert { writing-mode: vertical-rl; display: flex; align-items: center; justify-content: center; text-align: center; color: #1f4f8a; font-size: 7pt; }
</style></head><body>
${box(0, 0, W, H, "bleed")}
${box(bleed, bleed, W - 2 * bleed, H - 2 * bleed, "trim")}
${box(spineX, bleed, spine, th, "spine")}
${box(backX + safe, bleed + safe, tw - 2 * safe, th - 2 * safe, "safe")}
${box(frontX + safe, bleed + safe, tw - 2 * safe, th - 2 * safe, "safe")}
${spine > 0.125 ? box(spineX + 0.0625, bleed + safe, spine - 0.125, th - 2 * safe, "spinesafe") : ""}
${box(backX, bleed, tw, th, "panel", "BACK COVER")}
${box(frontX, bleed, tw, th, "panel", "FRONT COVER")}
${box(backX + tw - 0.25 - 2, bleed + th - 0.25 - 1.2, 2, 1.2, "barcode", "Barcode area (KDP adds it here)<br>2 × 1.2 in")}
${box(frontX + safe + 0.05, bleed + safe + 0.05, tw - 2 * safe - 0.1, 1.6, "lbl info", `<b>${esc(title)}</b>${author ? " · " + esc(author) : ""}<br>
Full cover: ${fmt(W)} × ${fmt(H)} in (${mm(W)} × ${mm(H)} mm), bleed included<br>
Trim: ${fmt(tw)} × ${fmt(th)} in · ${size.pages} pages · ${esc(paperName)}<br>
Spine: ${fmt(spine)} in (${mm(spine)} mm)${spineText ? "" : t(" · under 79 pages: no text on the spine")}<br>
<span style="color:#c0392b">Pink: bleed, cut off. Red line: trim.</span> Dashed: keep text inside.<br>
Use this page as a guide layer and hide it before you export your cover: one PDF, at least 300 DPI.</div>`)}
${spine > 0.3 ? box(spineX, bleed, spine, th, "vert", "SPINE") : ""}
</body></html>`;
}
