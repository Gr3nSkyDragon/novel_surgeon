import { t } from "../i18n";
/** Committing a book's folder to Git by itself. The work is done by server/git.ts. */
export type GitMode = "off" | "snapshots" | "saves";
export type GitStatus = { mode: GitMode; last: { at: number; message: string } | null; trouble: string };

const URL = "/api/library/git";
async function answer(reply: Response): Promise<GitStatus> {
  const body = (await reply.json()) as GitStatus & { error?: string };
  if (!reply.ok) throw new Error(body.error ?? t("Git could not be reached."));
  return body;
}
export const gitStatus = async (id: string) => answer(await fetch(`${URL}?id=${encodeURIComponent(id)}`, { cache: "no-store" }));
export const setGit = async (id: string, mode: GitMode) => answer(await fetch(URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, mode }) }));
