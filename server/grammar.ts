import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * The line to a LanguageTool server on this computer. The address is fixed:
 * only the port can be chosen, and an answer that sends the request elsewhere
 * is refused, so no words of a book can leave the computer from here.
 */
const HOST = "127.0.0.1";
/** How long a stretch of a book may take. The first one is slow, while LanguageTool reads its rules. */
const PATIENCE = 90_000;

type Request = { method: string; url: string; body: () => Promise<string> };
type Reply = { status: number; headers: Record<string, string>; body: string };

let running: { child: ChildProcess; port: number } | null = null;
/** Why the last one stopped, until the next is started. */
let trouble = "";

const json = (status: number, value: unknown): Reply => ({ status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(value) });

class Refusal extends Error {}

const portOf = (value: unknown): number => {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Refusal("The port is a number from 1 to 65535.");
  return port;
};

async function ask(port: number, route: "languages" | "check", body?: URLSearchParams, patience = PATIENCE): Promise<unknown> {
  const reply = await fetch(`http://${HOST}:${port}/v2/${route}`, { ...(body ? { method: "POST", body } : {}), redirect: "error", signal: AbortSignal.timeout(patience) });
  const text = await reply.text();
  if (!reply.ok) throw new Refusal(text.replace(/^Error:\s*/, "").trim().slice(0, 300) || `LanguageTool answered ${reply.status}.`);
  return JSON.parse(text);
}

/** The languages LanguageTool on this port knows, or null if it isn't LanguageTool or isn't there. */
async function languagesAt(port: number): Promise<{ name: string; code: string }[] | null> {
  try {
    const found = await ask(port, "languages", undefined, 4000);
    if (!Array.isArray(found) || !found.length || !found.every((item) => typeof item?.longCode === "string" && typeof item?.name === "string")) return null;
    return found.map((item) => ({ name: item.name as string, code: item.longCode as string }));
  } catch {
    return null;
  }
}

/** The server's file in the folder picked, or in the one folder a download unpacks to inside it. */
export async function findServer(folder: string): Promise<string | null> {
  const inside = async (place: string) => {
    const names = await fs.readdir(place).catch((): string[] => []);
    const jar = names.find((name) => /^languagetool-server.*\.jar$/i.test(name));
    return { names, jar: jar && path.join(place, jar) };
  };
  if (!path.isAbsolute(folder)) return null;
  const { names, jar } = await inside(folder);
  if (jar) return jar;
  for (const name of names.filter((item) => /^languagetool/i.test(item))) {
    const { jar: deeper } = await inside(path.join(folder, name));
    if (deeper) return deeper;
  }
  return null;
}

async function start(folder: string, port: number): Promise<void> {
  if (await languagesAt(port)) return;
  const jar = await findServer(folder);
  if (!jar) throw new Refusal("LanguageTool isn’t in that folder. Pick the one that has languagetool-server.jar.");
  stopGrammar();
  trouble = "";
  const home = path.dirname(jar);
  const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, "bin", "java") : "java";
  // Without --public it answers this computer alone.
  const child = spawn(java, ["-cp", [jar, path.join(home, "*"), path.join(home, "libs", "*")].join(path.delimiter), "org.languagetool.server.HTTPServer", "--port", String(port)], { cwd: home, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  running = { child, port };
  let said = "";
  child.stderr?.on("data", (chunk: Buffer) => (said = (said + chunk.toString()).slice(-4000)));
  const over = (why: string) => {
    if (running?.child !== child) return;
    running = null;
    trouble = why;
  };
  child.on("error", (reason: NodeJS.ErrnoException) => over(reason.code === "ENOENT" ? "LanguageTool needs Java, and there is none on this computer." : reason.message));
  child.on("exit", () =>
    over(/UnsupportedClassVersionError/.test(said) ? "LanguageTool needs a newer Java than the one on this computer." : /BindException|already in use/i.test(said) ? `Something else is using port ${port}.` : "LanguageTool stopped."),
  );
}

export function stopGrammar(): void {
  const child = running?.child;
  running = null;
  child?.kill();
}
// It is never left running behind the app.
process.on("exit", stopGrammar);

const FIELDS = ["data", "language", "motherTongue", "level", "disabledRules"] as const;

/** Everything under /api/library/grammar. */
export async function answerGrammar(request: Request): Promise<Reply> {
  const url = new URL(request.url, "http://desk");
  const act = `${request.method} ${url.pathname.split("/").pop()}`;
  try {
    if (act === "GET status") {
      const port = portOf(url.searchParams.get("port"));
      const languages = await languagesAt(port);
      return json(200, { up: !!languages, languages: languages ?? [], ours: running?.port === port, trouble: languages ? "" : trouble });
    }
    const given = JSON.parse((await request.body()) || "{}") as Record<string, unknown>;
    if (act === "POST start") {
      await start(String(given.folder ?? ""), portOf(given.port));
      return json(200, {});
    }
    if (act === "POST stop") {
      stopGrammar();
      return json(200, {});
    }
    if (act === "POST check") {
      const form = new URLSearchParams();
      for (const field of FIELDS) if (typeof given[field] === "string" && given[field]) form.set(field, given[field]);
      return json(200, await ask(portOf(given.port), "check", form));
    }
    return json(404, { error: "Not found" });
  } catch (reason) {
    if (reason instanceof Refusal) return json(400, { error: reason.message });
    return json(502, { error: reason instanceof Error && reason.name === "TimeoutError" ? "LanguageTool took too long to answer." : "LanguageTool isn’t running." });
  }
}
