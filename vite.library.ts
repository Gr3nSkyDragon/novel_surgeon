import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import os from "node:os";
import path from "node:path";
import type { Plugin } from "vite";

type ProjectListing = {
  id: string;
  title: string;
  folder: string;
  updatedAt?: number;
  words?: number;
  chapters?: number;
};

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export function bookplateLibrary(): Plugin {
  return {
    name: "bookplate-library",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith("/api/library")) {
          next();
          return;
        }
        void handleLibrary(req, res).catch((reason: unknown) => {
          send(res, 500, { error: reason instanceof Error ? reason.message : "The projects folder could not be read." });
        });
      });
    },
  };
}

async function handleLibrary(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const root = libraryRoot();
  fs.mkdirSync(root, { recursive: true });

  if (req.method === "GET" && url.pathname === "/api/library") {
    send(res, 200, { root, projects: listProjects(root) });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/library") {
    const body = (await readJson(req)) as { title?: string };
    const created = createProjectFolder(root, body.title ?? "Untitled");
    send(res, 200, created);
    return;
  }

  const doomed = /^\/api\/library\/([^/]+)$/.exec(url.pathname);
  if (req.method === "DELETE" && doomed) {
    const folder = projectFolder(root, decodeURIComponent(doomed[1]));
    fs.rmSync(folder, { recursive: true, force: true });
    send(res, 200, { ok: true });
    return;
  }

  const match = /^\/api\/library\/([^/]+)\/(text|bytes|list|rename|file|raw)$/.exec(url.pathname);
  if (!match) {
    send(res, 404, { error: "Unknown projects request." });
    return;
  }
  const projectRoot = projectFolder(root, decodeURIComponent(match[1]));
  const action = match[2];
  const rel = url.searchParams.get("path") ?? url.searchParams.get("dir") ?? "";

  if (req.method === "GET" && action === "text") {
    const file = safeJoin(projectRoot, rel);
    send(res, 200, { text: fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null });
    return;
  }
  if (req.method === "PUT" && action === "text") {
    const body = (await readJson(req)) as { path?: string; contents?: string };
    const file = safeJoin(projectRoot, body.path ?? "");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, body.contents ?? "", "utf8");
    send(res, 200, { ok: true });
    return;
  }
  if (req.method === "GET" && action === "raw") {
    const file = safeJoin(projectRoot, rel);
    if (!fs.existsSync(file)) {
      send(res, 404, { error: "That file is not in the project." });
      return;
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
    fs.createReadStream(file).pipe(res);
    return;
  }
  if (req.method === "GET" && action === "bytes") {
    const file = safeJoin(projectRoot, rel);
    send(res, 200, { bytes: fs.existsSync(file) ? fs.readFileSync(file).toString("base64") : null });
    return;
  }
  if (req.method === "PUT" && action === "bytes") {
    const body = (await readJson(req)) as { path?: string; contents?: string };
    const file = safeJoin(projectRoot, body.path ?? "");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(body.contents ?? "", "base64"));
    send(res, 200, { ok: true });
    return;
  }
  if (req.method === "GET" && action === "list") {
    const dir = safeJoin(projectRoot, rel);
    const names = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
    send(res, 200, { files: names });
    return;
  }
  if (req.method === "POST" && action === "rename") {
    const body = (await readJson(req)) as { from?: string; to?: string };
    const from = safeJoin(projectRoot, body.from ?? "");
    const to = safeJoin(projectRoot, body.to ?? "");
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
    send(res, 200, { ok: true });
    return;
  }
  if (req.method === "DELETE" && action === "file") {
    const file = safeJoin(projectRoot, rel);
    fs.rmSync(file, { force: true });
    send(res, 200, { ok: true });
    return;
  }
  send(res, 405, { error: "That projects request is not allowed." });
}

function libraryRoot(): string {
  return path.join(documentsDir(), "Bookplate");
}

function documentsDir(): string {
  const oneDrive = process.env.OneDrive;
  if (oneDrive) {
    const oneDriveDocs = path.join(oneDrive, "Documents");
    if (fs.existsSync(oneDriveDocs)) return oneDriveDocs;
  }
  return path.join(os.homedir(), "Documents");
}

function listProjects(root: string): ProjectListing[] {
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const folder = path.join(root, entry.name);
      const projectFile = path.join(folder, "project.json");
      if (!fs.existsSync(projectFile)) return null;
      let title = entry.name;
      try {
        const parsed = JSON.parse(fs.readFileSync(projectFile, "utf8")) as { title?: string };
        if (parsed.title?.trim()) title = parsed.title.trim();
      } catch {
        title = entry.name;
      }
      return { id: entry.name, title, folder, ...projectSummary(folder, projectFile) };
    })
    .filter((entry): entry is ProjectListing => Boolean(entry))
    .sort((left, right) => left.title.localeCompare(right.title));
}

function projectSummary(folder: string, projectFile: string): { updatedAt: number; words: number; chapters: number } {
  let updatedAt = fs.statSync(projectFile).mtimeMs;
  let words = 0;
  let chapters = 0;
  const chaptersDir = path.join(folder, "chapters");
  if (fs.existsSync(chaptersDir)) {
    for (const name of fs.readdirSync(chaptersDir)) {
      if (!name.endsWith(".md")) continue;
      const file = path.join(chaptersDir, name);
      const stat = fs.statSync(file);
      updatedAt = Math.max(updatedAt, stat.mtimeMs);
      chapters += 1;
      const body = fs.readFileSync(file, "utf8").replace(/<!--[\s\S]*?-->/g, " ").replace(/^\s*(\*\s*){3,}\s*$|^\s*-{3,}\s*$/gm, " ");
      const matches = body.match(/[A-Za-z0-9\u00C0-\u024F'\u2019-]+/g);
      words += matches ? matches.filter((word) => /[A-Za-z0-9\u00C0-\u024F]/.test(word)).length : 0;
    }
  }
  return { updatedAt: Math.round(updatedAt), words, chapters };
}

function createProjectFolder(root: string, title: string): ProjectListing {
  const base = slugFolder(title);
  let id = base;
  let n = 2;
  while (fs.existsSync(path.join(root, id))) {
    id = `${base}-${n}`;
    n += 1;
  }
  const folder = path.join(root, id);
  fs.mkdirSync(folder, { recursive: true });
  return { id, title: title.trim() || "Untitled", folder };
}

function projectFolder(root: string, id: string): string {
  if (!id || id !== path.basename(id) || id === "." || id === "..") {
    throw new Error("That project name is not allowed.");
  }
  const folder = path.join(root, id);
  if (!fs.existsSync(folder)) throw new Error("That project folder is missing.");
  return folder;
}

function safeJoin(root: string, rel: string): string {
  const cleaned = rel.replace(/\\/g, "/").replace(/^\/+/, "");
  if (cleaned.split("/").some((part) => part === ".." || part === "")) {
    if (cleaned !== "") throw new Error("That path is outside the project.");
  }
  const resolved = path.resolve(root, cleaned);
  const base = path.resolve(root);
  if (resolved !== base && !resolved.startsWith(base + path.sep)) {
    throw new Error("That path is outside the project.");
  }
  return resolved;
}

function slugFolder(title: string): string {
  const cleaned = title
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .slice(0, 80);
  return cleaned || "Untitled";
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}
