/** Writes website/apothecary.html from the app's own list: npm run apothecary, after changing src/model/apothecary.ts. */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DISCLOSURE, DRAWERS, hasAffiliates, type Drawer, type Source } from "../src/model/apothecary.ts";

const text = (words: string): string => words.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;").replace(/’/g, "&rsquo;").replace(/“/g, "&ldquo;").replace(/”/g, "&rdquo;");
const slug = (name: string): string => name.toLowerCase().replace(/[^a-z]+/g, "-");
/** Drawn like the app's icons: a 24px grid and round strokes. */
const ICONS = {
  article: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
  video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  podcast: '<path d="M4 17v-4a8 8 0 0 1 16 0v4"/><rect x="4" y="14" width="4" height="6" rx="1.5"/><rect x="16" y="14" width="4" height="6" rx="1.5"/>',
  reference: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  book: '<path d="M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2zM12 6.5v14"/>',
};
/** An icon says what kind of thing it is. Words that only repeat it are in <i>, which small screens leave out. */
function kindOf(kind = ""): { icon: keyof typeof ICONS; label: string } {
  if (kind.startsWith("Video")) return { icon: "video", label: kind.includes(", ") ? kind.replace("Video, ", "<i>Video, </i>") : "<i>Video</i>" };
  if (kind === "Article" || kind === "Podcast" || kind === "Reference") return { icon: kind.toLowerCase() as keyof typeof ICONS, label: `<i>${kind}</i>` };
  return { icon: "book", label: kind === "Free book" ? "Free<i> book</i>" : kind && `<i>${kind}</i>` };
}

export function apothecaryPage(drawers: Drawer[] = DRAWERS): string {
  const row = ({ title, by, url, kind, isbn }: Source): string => {
    const { icon, label } = kindOf(kind);
    const end = isbn ? '<small class="buy">Buy on Bookshop (Affiliate)</small>' : label ? `<small>${label}</small>` : "";
    return `        <li><a href="${text(url)}" rel="${isbn ? "sponsored noopener" : "noopener"}" target="_blank"><svg aria-hidden="true"><use href="#${icon}"/></svg> <span class="what"><strong>${text(title)}</strong>${by ? ` <span>${text(by)}</span>` : ""}</span> ${end}</a></li>`;
  };
  const tabs = drawers.map((drawer, at) => `    <button type="button" data-tab="a:${slug(drawer.name)}" aria-pressed="${at === 0}"><span>${text(drawer.name)}</span></button>`);
  const views = drawers.map((drawer, at) => {
    return `  <section data-view="a:${slug(drawer.name)}" aria-label="${text(drawer.name)}"${at ? " hidden" : ""}>
    <h2 hidden>${text(drawer.name)}</h2>${hasAffiliates(drawer) ? `
    <p class="disclosure">${text(DISCLOSURE)} Bookshop.org shares its sales with independent bookstores.</p>` : ""}
${drawer.shelves.map((shelf) => `${shelf.title ? `    <h3>${text(shelf.title)}</h3>\n` : ""}    <ul>
${shelf.sources.map((source) => row(source)).join("\n")}
    </ul>`).join("\n")}
  </section>`;
  });
  return `<!doctype html>
<!-- Made by scripts/apothecary-page.ts from the app's list. Change it there. -->
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Novel Writing Resources | Novel Surgeon</title>
  <meta name="description" content="Articles, videos, tools, and books on writing, sorted into drawers: prose, revision, structure, character, worldbuilding, perspective, pitching, and publishing.">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Novel Writing Resources | Novel Surgeon">
  <meta property="og:description" content="Articles, videos, tools, and books on writing, sorted into drawers: prose, revision, structure, character, worldbuilding, perspective, pitching, and publishing.">
  <link rel="canonical" href="https://novelsurgeon.com/apothecary">
  <meta property="og:url" content="https://novelsurgeon.com/apothecary">
  <meta property="og:image" content="https://novelsurgeon.com/images/share.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Novel Surgeon showing the writing page">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#171513">
  <link rel="icon" href="favicon.svg?5" type="image/svg+xml">
  <link rel="apple-touch-icon" href="images/apprentice-icon.png?2">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500&amp;family=Inter:wght@400;500;600&amp;display=swap">
  <link rel="stylesheet" href="style.css?10">
  <script src="site.js?4" defer></script>
  <!-- Without scripts the drawers can't open, so show what is in them all. -->
  <noscript><style>[data-view], h2[hidden] { display: block !important } .cabinet { display: none !important }</style></noscript>
</head>
<body>

<header class="top-bar">
  <nav aria-label="Main">
    <a class="brand" href="/">
      <img src="images/logo.svg?4" width="38" height="44" alt="">
      <span class="name">Novel Surgeon</span>
    </a>
    <div class="links">
      <a href="/#tools">Tools</a>
      <a href="/#minimal">Minimal Mode</a>
      <a href="/#apprentice">Apprentice</a>
      <a href="/apothecary" aria-current="page">Apothecary</a>
    </div>
    <a class="button small main" href="/#download">Download</a>
  </nav>
</header>

<svg hidden>
${Object.entries(ICONS).map(([id, shape]) => `  <symbol id="${id}" viewBox="0 0 24 24">${shape}</symbol>`).join("\n")}
</svg>

<main class="wrap apothecary">
  <h1>Apothecary</h1>
  <div class="cabinet" role="group" aria-label="Drawers">
${tabs.join("\n")}
  </div>
${views.join("\n")}
</main>

<footer>
  <div>
    <span class="brand"><img src="images/logo.svg?4" width="26" height="30" alt=""><span class="name">Novel Surgeon</span></span>
    <a href="/faq">FAQ</a>
    <a href="/privacy">Privacy</a>
    <a href="/terms">Terms</a>
    <a href="/projects">Incorporated Projects</a>
    <a href="mailto:author@tayloragreen.com">Contact</a>
    <a href="https://github.com/Gr3nSkyDragon/novel_surgeon">GitHub</a>
    <a href="https://github.com/Gr3nSkyDragon/novel_surgeon/releases">All Releases</a>
  </div>
</footer>

</body>
</html>
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(fileURLToPath(new URL("../website/apothecary.html", import.meta.url)), apothecaryPage());
