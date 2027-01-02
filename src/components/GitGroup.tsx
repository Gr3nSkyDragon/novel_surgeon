import { useEffect, useState } from "react";
import { gitStatus, setGit, type GitMode, type GitStatus } from "../storage/git";
import { Choice, Group } from "./controls";

/** Settings > Books and backups: committing the open book's folder to Git by itself. */
export function GitGroup({ id, title }: { id: string; title: string }) {
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let here = true;
    gitStatus(id).then((found) => here && setStatus(found), () => here && setStatus({ mode: "off", last: null, trouble: "" }));
    return () => void (here = false);
  }, [id]);
  const choose = async (mode: GitMode) => {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      setStatus(await setGit(id, mode));
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : "Git could not be reached.");
    } finally {
      setBusy(false);
    }
  };
  if (!status) return null;
  const trouble = problem || status.trouble;
  return (
    <Group title="Git" hint={`Commits the folder of “${title}” for you, on this computer. Nothing is pushed.`}>
      <Choice<GitMode> label="Commit" value={status.mode} options={[["off", "Never"], ["snapshots", "With snapshots"], ["saves", "After saves"]]} onChange={(mode) => void choose(mode)} />
      {trouble ? (
        <p className="danger-text small" role="alert">
          {trouble}
        </p>
      ) : (
        status.last && (
          <p className="muted small" role="status">
            Last commit: {status.last.message}, {new Date(status.last.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
          </p>
        )
      )}
    </Group>
  );
}
