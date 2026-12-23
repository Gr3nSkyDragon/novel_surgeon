import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { useState } from "react";
import { Sheet } from "./App";
import { settle, toMarkdown, toNumbered } from "./model/outline";
import { docName, type NotesDoc, type OutlineDoc, type ScratchDoc } from "./store";

/** What each level turns into in the desktop's "From an outline…". */
function landing(doc: OutlineDoc): string {
  const deepest = Math.max(...settle(doc.points.filter((point) => point.text.trim())).map((point) => point.depth));
  if (deepest <= 0) return "On the desktop, each point becomes a chapter.";
  if (deepest === 1) return "On the desktop, numbers become chapters and letters become their beats.";
  const base = "On the desktop, numbers become acts, letters become chapters and numerals (i, ii) become beats.";
  return deepest > 2 ? `${base} Anything deeper also becomes a beat, so it loses its extra nesting.` : base;
}

export function SendSheet({ doc, onClose }: { doc: ScratchDoc | NotesDoc | OutlineDoc; onClose: () => void }) {
  const [said, setSaid] = useState("");
  const markdown = doc.mode === "outline" ? toMarkdown(doc.points) : doc.mode === "notes" ? doc.notes.map((note) => note.text.trim()).filter(Boolean).join("\n\n") : doc.text;
  const native = Capacitor.isNativePlatform();

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setSaid("Copied");
    } catch {
      setSaid("Couldn't copy. Select the text above instead.");
    }
  };
  const share = async () => {
    try {
      const name = docName(doc).replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "Untitled";
      const file = await Filesystem.writeFile({ path: `${name}.md`, data: markdown, directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Share.share({ title: docName(doc), files: [file.uri] });
    } catch (error) {
      if (!/cancel/i.test(String(error))) setSaid("Couldn't open sharing. Copy it instead.");
    }
  };

  return (
    <Sheet title="Send to desktop" onClose={onClose}>
      <p>{doc.mode === "outline" ? landing(doc) : `Paste this into the desktop scratchpad, or share it as a file.${doc.mode === "notes" ? " This sends the words. Share a recording from its own note." : ""}`}</p>
      <pre tabIndex={0}>{doc.mode === "outline" ? toNumbered(doc.points) : markdown}</pre>
      <div className="actions">
        {native && (
          <button type="button" className="primary" onClick={share}>
            Share file
          </button>
        )}
        <button type="button" className={native ? "" : "primary"} onClick={() => copy(markdown)}>
          Copy for desktop
        </button>
        {doc.mode === "outline" && (
          <button type="button" onClick={() => copy(toNumbered(doc.points))}>
            Copy with numbers
          </button>
        )}
      </div>
      {doc.mode === "outline" && <p className="hint">In Novel Surgeon, open Outline, choose From an outline… and paste it there.</p>}
      <p role="status">{said}</p>
    </Sheet>
  );
}
