import { useState } from "react";
import type { ScrivenerReport } from "../model/importScrivener";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { FolderDrop } from "./FolderDrop";

export function ScrivenerDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title="Import from Scrivener" className="scrivener" onClose={() => !busy && onClose()}>
      <FolderDrop
        folder="Choose the .scriv folder"
        zip="Choose a zip of it"
        busyText="Reading the project…"
        onBusy={setBusy}
        onFiles={async (files) => {
          const problem = await studio.importScrivener(files);
          if (problem) throw new Error(problem);
        }}
      >
        <p>Drop your <strong>.scriv</strong> project here, or choose it.</p>
      </FolderDrop>
      <p className="muted small">Close it in Scrivener first.</p>
    </Dialog>
  );
}

export const some = (count: number, one: string, more = `${one}s`) => (count ? [`${count.toLocaleString()} ${count === 1 ? one : more}`] : []);

export function scrivenerSaid(title: string, report: ScrivenerReport): string {
  const came = [...some(report.chapters, "chapter"), ...some(report.entries, "Story Bible entry", "Story Bible entries"), ...some(report.notes, "note"), ...some(report.research, "research file"), ...some(report.pages, "page on the Scratchpad", "pages on the Scratchpad"), ...some(report.cut, "piece in Cut Content", "pieces in Cut Content")];
  const said = [`Imported ${title}${came.length ? `: ${came.join(", ")}` : ""}.`];
  if (report.skipped) said.push(`${some(report.skipped, "file")[0]} left out.`);
  if (report.unread.length) said.push(`Could not read ${report.unread.slice(0, 3).map((name) => `“${name}”`).join(", ")}${report.unread.length > 3 ? ` and ${report.unread.length - 3} more` : ""}.`);
  return said.join(" ");
}
