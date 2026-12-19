import JSZip from "jszip";
import type { BookChapter } from "./book";
import { escapeHtml, inlinesToHtml } from "./markdown";

const STYLE = `body { margin: 0; padding: 0; }
p { font-size: 1em; line-height: 1.45; text-indent: 1.2em; margin: 0 0 0.2em; }
p.chapter-open, p.scene, blockquote p { text-indent: 0; }
h1 { font-size: 1.4em; font-weight: 600; text-align: center; margin: 2em 0 1.4em; line-height: 1.2; }
blockquote { margin: 0.6em 1.2em; }
p.scene { text-align: center; text-indent: 0; margin: 1em 0; }
span.dropcaps {
  float: left;
  font-size: 320%;
  line-height: 0.8;
  margin: 0.04em 0.08em 0 0;
  font-weight: 600;
}
@media amzn-kf8 {
  span.dropcaps {
    font-weight: normal;
    font-size: 320%;
    float: left;
    margin: -0.15em 0.05em 0 0;
    line-height: 1;
  }
}
`;

export async function buildEpub(title: string, chapters: BookChapter[]): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file("META-INF/container.xml", containerXml());
  const oebps = zip.folder("OEBPS");
  if (!oebps) throw new Error("Could not build the EPUB.");
  oebps.file("style.css", STYLE);
  oebps.file("title.xhtml", page("title", `<h1>${escapeHtml(title)}</h1>`));
  oebps.file("nav.xhtml", navDocument(title, chapters));
  chapters.forEach((chapter, index) => {
    oebps.file(`chapter-${String(index + 1).padStart(3, "0")}.xhtml`, chapterDocument(chapter));
  });
  oebps.file("content.opf", opf(title, chapters));
  return zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
  });
}

function chapterDocument(chapter: BookChapter): string {
  const body = chapter.blocks
    .map((block) => {
      if (block.type === "scene") return `<p class="scene">* * *</p>`;
      const html = inlinesToHtml(block.inlines, block.opening);
      if (block.type === "quote") return `<blockquote><p>${html}</p></blockquote>`;
      return `<p${block.opening ? ` class="chapter-open"` : ""}>${html}</p>`;
    })
    .join("\n");
  return page(chapter.title, `<h1>${escapeHtml(chapter.title)}</h1>\n${body}`);
}

function page(title: string, body: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
<head>
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
${body}
</body>
</html>
`;
}

function navDocument(title: string, chapters: BookChapter[]): string {
  const items = chapters
    .map(
      (chapter, index) =>
        `<li><a href="chapter-${String(index + 1).padStart(3, "0")}.xhtml">${escapeHtml(chapter.title)}</a></li>`,
    )
    .join("\n");
  return page(
    "Contents",
    `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>
<li><a href="title.xhtml">${escapeHtml(title)}</a></li>
${items}
</ol></nav>`,
  );
}

function opf(title: string, chapters: BookChapter[]): string {
  const manifest = [
    `<item id="style" href="style.css" media-type="text/css"/>`,
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>`,
    ...chapters.map(
      (_, index) =>
        `<item id="ch${index + 1}" href="chapter-${String(index + 1).padStart(3, "0")}.xhtml" media-type="application/xhtml+xml"/>`,
    ),
  ].join("\n    ");
  const spine = ["title", ...chapters.map((_, index) => `ch${index + 1}`)]
    .map((id) => `<itemref idref="${id}"/>`)
    .join("\n    ");
  return `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:${crypto.randomUUID()}</dc:identifier>
    <dc:title>${escapeHtml(title)}</dc:title>
    <dc:language>en</dc:language>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</meta>
  </metadata>
  <manifest>
    ${manifest}
  </manifest>
  <spine>
    ${spine}
  </spine>
</package>
`;
}

function containerXml(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`;
}
