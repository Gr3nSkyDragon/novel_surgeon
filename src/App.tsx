import { useEffect, useState } from "react";
import { AnalysisView } from "./components/AnalysisView";
import { BoardView } from "./components/BoardView";
import { ManuscriptView } from "./components/ManuscriptView";
import { OutlineView } from "./components/OutlineView";
import { setTheme } from "./model/project";
import { ACCENT_COLORS, type Accent, type ChromeTheme, type PaperPreset } from "./model/types";
import { StudioProvider, useStudio } from "./state/studio";

export function App() {
  return (
    <StudioProvider>
      <Shell />
    </StudioProvider>
  );
}

function Shell() {
  const studio = useStudio();
  if (!studio.project) return <Welcome />;
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <strong>{studio.project.title}</strong>
          <span>{studio.status}</span>
        </div>
        <nav className="views" aria-label="Views">
          {(
            [
              ["manuscript", "Manuscript"],
              ["outline", "Outline"],
              ["brainstorm", "Brainstorm"],
              ["mood", "Mood"],
              ["analysis", "Analysis"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} className={studio.view === id ? "active" : ""} type="button" onClick={() => studio.setView(id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="tools">
          <label className="file-button">
            Import
            <input
              type="file"
              accept=".docx,.md,.markdown,.txt,.rtf"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void studio.importFile(file);
              }}
            />
          </label>
          <button type="button" onClick={() => void studio.exportDocx()}>DOCX</button>
          <button type="button" onClick={() => void studio.exportEpub()}>EPUB</button>
          <button type="button" onClick={() => studio.openPrint("trade")}>PDF</button>
          <button type="button" disabled={!studio.canUndo} onClick={studio.undo}>Undo order</button>
          {studio.inMemory && (
            <button type="button" onClick={() => void studio.saveToFolder()}>Save to folder</button>
          )}
        </div>
      </header>
      <ThemeBar />
      {studio.error && (
        <div className="banner" role="alert">
          {studio.error}
          <button type="button" onClick={studio.dismissError}>Dismiss</button>
        </div>
      )}
      {studio.view === "manuscript" && <ManuscriptView />}
      {studio.view === "outline" && <OutlineView />}
      {studio.view === "brainstorm" && <BoardView kind="brainstorm" />}
      {studio.view === "mood" && <BoardView kind="mood" />}
      {studio.view === "analysis" && <AnalysisView />}
      {studio.importPrompt && <ImportDialog />}
      {studio.printHtml && <PrintDialog html={studio.printHtml} onClose={studio.closePrint} />}
    </div>
  );
}

function Welcome() {
  const studio = useStudio();
  return (
    <div className="welcome">
      <div className="welcome-card">
        <p className="eyebrow">Bookplate</p>
        <h1>A desk for the book itself.</h1>
        <p>Chapters stay as Markdown files in a folder you choose. The outline, colors, boards, and analysis sit beside them.</p>
        <div className="welcome-actions">
          <button type="button" onClick={() => void studio.newProject()}>New project folder</button>
          <button type="button" onClick={() => void studio.openProject()}>Open project folder</button>
          <button type="button" onClick={studio.openSample}>Try a sample</button>
        </div>
      </div>
    </div>
  );
}

function ThemeBar() {
  const studio = useStudio();
  const theme = studio.project?.theme;
  if (!theme) return null;
  const set = (patch: Partial<typeof theme>) =>
    studio.changeProject((project) => setTheme(project, { ...project.theme, ...patch }));
  return (
    <div className="themebar">
      <label>
        Desk
        <select value={theme.chrome} onChange={(event) => set({ chrome: event.target.value as ChromeTheme })}>
          <option value="dark">Dark</option>
          <option value="light">Light</option>
        </select>
      </label>
      <div className="accents" aria-label="Accent">
        {(Object.keys(ACCENT_COLORS) as Accent[]).map((accent) => (
          <button
            key={accent}
            type="button"
            aria-label={accent}
            className={theme.accent === accent ? "swatch active" : "swatch"}
            style={{ background: ACCENT_COLORS[accent] }}
            onClick={() => set({ accent })}
          />
        ))}
      </div>
      <label>
        Paper
        <select value={theme.paper} onChange={(event) => set({ paper: event.target.value as PaperPreset })}>
          <option value="sepia">Sepia</option>
          <option value="cream">Cream</option>
          <option value="white">White</option>
          <option value="custom">Custom hex</option>
        </select>
      </label>
      {theme.paper === "custom" && (
        <>
          <input
            aria-label="Paper color"
            type="color"
            value={theme.paperHex}
            onChange={(event) => set({ paperHex: event.target.value })}
          />
          <input
            aria-label="Paper hex"
            value={theme.paperHex}
            onChange={(event) => set({ paperHex: event.target.value })}
          />
        </>
      )}
    </div>
  );
}

function ImportDialog() {
  const studio = useStudio();
  const prompt = studio.importPrompt;
  if (!prompt) return null;
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="import-title">
      <div className="modal">
        <h2 id="import-title">Which heading should become a chapter?</h2>
        <p>{prompt.name} has more than one possible split. Pick the level that marks chapters.</p>
        <div className="choices">
          {prompt.preview.choices.map((choice) => (
            <button key={choice.level} type="button" onClick={() => studio.confirmImport(choice.level)}>
              <strong>{choice.label}</strong>
              <span>{choice.titles.slice(0, 6).join(" · ")}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={studio.cancelImport}>Cancel</button>
      </div>
    </div>
  );
}

function PrintDialog({ html, onClose }: { html: string; onClose: () => void }) {
  const [trim, setTrim] = useState<"trade" | "digest">("trade");
  const studio = useStudio();
  useEffect(() => {
    const host = document.getElementById("paged-preview");
    if (!host) return;
    let cancelled = false;
    const parsed = new DOMParser().parseFromString(html, "text/html");
    const content = document.createElement("div");
    content.innerHTML = parsed.body.innerHTML;
    const style = document.createElement("style");
    style.textContent = parsed.querySelector("style")?.textContent ?? "";
    document.head.appendChild(style);
    host.replaceChildren();
    void import("pagedjs")
      .then(async ({ Previewer }) => {
        if (cancelled) return;
        const previewer = new Previewer();
        await previewer.preview(content, [], host);
      })
      .catch(() => {
        if (!cancelled) host.replaceChildren(content);
      });
    return () => {
      cancelled = true;
      style.remove();
    };
  }, [html]);
  return (
    <div className="modal-back print-back" role="dialog" aria-modal="true" aria-labelledby="print-title">
      <div className="print-panel">
        <div className="outline-tools">
          <h2 id="print-title">Print PDF</h2>
          <label>
            Trim
            <select
              value={trim}
              onChange={(event) => {
                const next = event.target.value as "trade" | "digest";
                setTrim(next);
                studio.openPrint(next);
              }}
            >
              <option value="trade">6 × 9 in</option>
              <option value="digest">5.5 × 8.5 in</option>
            </select>
          </label>
          <button type="button" onClick={() => window.print()}>
            Print or save as PDF
          </button>
          <button type="button" onClick={onClose}>Close</button>
        </div>
        <div id="paged-preview" className="paged-preview" />
      </div>
    </div>
  );
}
