import { t, tx } from "../i18n";
import { useState } from "react";
import type { ScrivenerReport } from "../model/importScrivener";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { FolderDrop } from "./FolderDrop";

export function ScrivenerDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title={t("Import from Scrivener")} className="scrivener" onClose={() => !busy && onClose()}>
      <FolderDrop
        folder={t("Choose the .scriv Folder")}
        zip={t("Choose a Zip of It")}
        busyText={t("Reading the project…")}
        onBusy={setBusy}
        onFiles={async (files) => {
          const problem = await studio.importScrivener(files);
          if (problem) throw new Error(problem);
        }}
      >
        <p>{tx("Drop your {x} project here, or choose it.", { x: <strong>.scriv</strong> })}</p>
      </FolderDrop>
      <p className="muted small">{t("Close it in Scrivener first.")}</p>
    </Dialog>
  );
}

export const some = (count: number, one: string, more = `${one}s`) => (count ? [`${count.toLocaleString()} ${count === 1 ? one : more}`] : []);

export function scrivenerSaid(title: string, report: ScrivenerReport): string {
  const came = [...some(report.chapters, "chapter"), ...some(report.entries, t("Story Bible entry"), t("Story Bible Entries")), ...some(report.notes, "note"), ...some(report.research, t("research file")), ...some(report.pages, t("page on the Scratchpad"), t("pages on the Scratchpad")), ...some(report.cut, t("piece in Cut Content"), t("pieces in Cut Content"))];
  const said = [t("Imported {title}{x}.", { title, x: came.length ? `: ${came.join(", ")}` : "" })];
  if (report.skipped) said.push(t("{x} left out.", { x: some(report.skipped, "file")[0] }));
  if (report.unread.length) said.push(t("Could not read {map}{x}.", { map: report.unread.slice(0, 3).map((name) => `“${name}”`).join(", "), x: report.unread.length > 3 ? t(" and {unread} more", { unread: report.unread.length - 3 }) : "" }));
  return said.join(" ");
}
