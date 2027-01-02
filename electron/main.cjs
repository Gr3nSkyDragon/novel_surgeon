const { app, BrowserWindow, dialog, ipcMain, net, powerSaveBlocker, protocol, session, shell, systemPreferences } = require("electron");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { createLink } = require("./link.cjs");
const { createScribe } = require("./scribe.cjs");
const { createUpdater, installedAt } = require("./updates.cjs");

/*
 * Two ways to run:
 * - npm run desktop: a window onto the development server, started if needed.
 * - an installed release: the built desk, served to the window by this process
 *   over app://, so nothing listens on the network. The one exception is the
 *   line to the phone app, while Apprentice is open or phones keep in step by
 *   themselves (see link.cjs).
 */
const packaged = app.isPackaged;
const projectRoot = path.join(__dirname, "..");
const port = 1420;
const devUrl = `http://127.0.0.1:${port}/`;
// The address also names where the desk keeps its settings, so it must never change.
const releaseUrl = "app://desk/";
const url = packaged ? releaseUrl : devUrl;

if (packaged) {
  protocol.registerSchemesAsPrivileged([
    { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
  ]);
  // Two windows on the same book would overwrite each other's work.
  if (!app.requestSingleInstanceLock()) app.exit(0);
}

/* ---------- Updates (releases) ---------- */

let updater;
/** Set when the writer chose to restart into a new version. */
let updating = false;

function keepUpdated() {
  updater = createUpdater({
    version: app.getVersion(),
    // An Intel copy running on Apple silicon moves to the faster build.
    arch: app.runningUnderARM64Translation ? "arm64" : process.arch,
    folder: path.join(app.getPath("userData"), "updates"),
    target: installedAt(process.execPath),
    fetch: (address, options) => net.fetch(address, options),
  });
  updater.start();
}

/** What the desk asks about updates. */
async function answerUpdates(request, action) {
  if (request.method === "POST") {
    if (action === "check") void updater.check();
    else if (action === "seen") updater.seen();
    else if (action === "auto") updater.setAuto((await request.json()).auto === true);
    else if (action === "restart" && updater.isReady()) {
      updating = true;
      // Closes the way the writer would close it: everything typed is saved first.
      setTimeout(() => BrowserWindow.getAllWindows().forEach((window) => window.close()), 50);
    } else return new Response("Not found", { status: 404 });
  }
  return Response.json(updater.status(), { headers: { "Cache-Control": "no-store" } });
}

/** Reading a whole book into MP3s takes a while: the screen may go dark, but the computer should not fall asleep. */
let awake = null;
function keepAwake(on) {
  if (on && awake === null) awake = powerSaveBlocker.start("prevent-app-suspension");
  if (!on && awake !== null) {
    powerSaveBlocker.stop(awake);
    awake = null;
  }
  return new Response(null, { status: 204 });
}

/* ---------- The built desk (releases) ---------- */

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
};

// Dictation runs the speech model on several threads, which is only allowed on
// a page cut off from other sites (the dev server does the same, see vite.config.ts).
const ISOLATED = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

/**
 * Only the desk's own scripts run in its window, never one that came inside a
 * book or a page shown in it. WebAssembly and blob: are for the models that
 * read aloud and take dictation.
 */
const GUARDED = {
  "Content-Security-Policy": "script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; base-uri 'self'; form-action 'none'",
};

/** Saves still being written; the window waits for them before it closes. */
let writing = 0;
/** Copies the books worked on in this session to Backups. Set once the books folder is being served. */
let backUpSession = () => undefined;

function serveDesk() {
  const { answerLibrary, backUpSession: backUp } = require("../dist-electron/library.cjs");
  backUpSession = backUp;
  const root = path.join(projectRoot, "dist");
  protocol.handle("app", async (request) => {
    const { pathname, search } = new URL(request.url);
    if (pathname.startsWith("/api/library")) {
      const saving = request.method !== "GET" && !pathname.startsWith("/api/library/grammar/");
      if (saving) writing += 1;
      try {
        const reply = await answerLibrary({ method: request.method, url: pathname + search, body: () => request.text() });
        return new Response(reply.body, { status: reply.status, headers: reply.headers });
      } finally {
        if (saving) writing -= 1;
      }
    }
    if (pathname.startsWith("/api/awake/")) return keepAwake(pathname.endsWith("/on"));
    if (pathname.startsWith("/api/updates")) return answerUpdates(request, pathname.slice("/api/updates/".length));
    const file = path.join(root, decodeURIComponent(pathname === "/" ? "/index.html" : pathname));
    if (!file.startsWith(root + path.sep)) return new Response("Not found", { status: 404 });
    try {
      const body = await fs.readFile(file);
      const type = TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
      return new Response(body, { headers: { "Content-Type": type, ...ISOLATED, ...(type === TYPES[".html"] && GUARDED) } });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  });
}

/* ---------- The development server ---------- */

function serverIsUp() {
  return new Promise((resolve) => {
    const request = http.get(devUrl, (response) => {
      response.resume();
      resolve(response.statusCode >= 200 && response.statusCode < 500);
    });
    request.on("error", () => resolve(false));
    request.setTimeout(800, () => {
      request.destroy();
      resolve(false);
    });
  });
}

function waitForServer() {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = async () => {
      if (await serverIsUp()) {
        resolve();
        return;
      }
      if (Date.now() - started > 30000) {
        reject(new Error("The writing desk did not start."));
        return;
      }
      setTimeout(tick, 300);
    };
    tick();
  });
}

function startVite() {
  const nodeHome = path.dirname(process.execPath);
  const pathValue = [`C:\\Program Files\\nodejs`, nodeHome, process.env.PATH].filter(Boolean).join(path.delimiter);
  return spawn("npm", ["run", "dev", "--", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: projectRoot,
    shell: true,
    stdio: "inherit",
    env: { ...process.env, PATH: pathValue },
    windowsHide: true,
  });
}

function stopVite() {
  if (!vite) return;
  // npm runs the server through a shell; on Windows, stopping the shell alone would leave the server behind.
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(vite.pid), "/T", "/F"], { windowsHide: true });
  else vite.kill();
}

/* ---------- The window ---------- */

/** What the desk may ask for: the microphone (dictation), full screen, the clipboard and folders the writer picks. */
const ALLOWED = new Set(["fullscreen", "fileSystem", "clipboard-read", "clipboard-sanitized-write"]);

/**
 * The open book's own words count as spelled right, and only while it is open.
 * The dictionary can be the whole computer's, so what the app put there is
 * written down and taken out again, and a word the writer had there stays.
 */
let spelling = Promise.resolve();
function teachSpelling(words) {
  const wanted = new Set((Array.isArray(words) ? words : []).filter((word) => typeof word === "string" && word.length < 100).slice(0, 20000));
  spelling = spelling.then(async () => {
    const list = path.join(app.getPath("userData"), "spelling.json");
    const ours = new Set(await fs.readFile(list, "utf8").then(JSON.parse, () => []));
    const held = new Set(await session.defaultSession.listWordsInSpellCheckerDictionary());
    const fresh = [...wanted].filter((word) => !held.has(word));
    const keep = [...wanted].filter((word) => ours.has(word) || !held.has(word));
    const gone = [...ours].filter((word) => !wanted.has(word));
    if (!fresh.length && !gone.length) return;
    // Written down first, so that a crash halfway leaves nothing behind for good.
    await fs.writeFile(list, JSON.stringify([...new Set([...keep, ...gone])]));
    for (const word of fresh) session.defaultSession.addWordToSpellCheckerDictionary(word);
    for (const word of gone) session.defaultSession.removeWordFromSpellCheckerDictionary(word);
    await fs.writeFile(list, JSON.stringify(keep));
  }).catch(() => {});
}

function guardPermissions() {
  session.defaultSession.setPermissionRequestHandler((contents, permission, answer, details) => {
    if (!contents.getURL().startsWith(url)) return answer(false);
    if (permission !== "media") return answer(ALLOWED.has(permission));
    if (details.mediaTypes?.includes("video")) return answer(false);
    // macOS asks the writer itself, the first time.
    if (process.platform === "darwin") {
      systemPreferences.askForMediaAccess("microphone").then(answer, () => answer(false));
      return undefined;
    }
    return answer(true);
  });
}

/**
 * Hiding the window makes the desk save whatever was typed last (see the
 * visibility handlers in src/state/studio.tsx and ManuscriptView.tsx), so hide
 * first and only close once those saves have landed.
 */
function closeAfterSaving(window) {
  let closing = false;
  window.on("close", (event) => {
    event.preventDefault();
    if (closing) return;
    closing = true;
    window.hide();
    const started = Date.now();
    const tick = () => {
      const waited = Date.now() - started;
      if (waited <= 8000 && !(waited > 1500 && writing === 0)) return void setTimeout(tick, 100);
      try {
        backUpSession();
      } catch {
        // Never keep the app from closing.
      }
      window.destroy();
    };
    tick();
  });
}

/* ---------- Saving PDFs ---------- */

/** Asks where to save a PDF and writes it there. Null when the writer closes the save window. */
async function savePdfAs(window, name, bytes) {
  const base = String(name).replace(/[\\/:*?"<>|]+/g, "-").trim() || "Untitled";
  const { canceled, filePath } = await dialog.showSaveDialog(window, {
    defaultPath: path.join(app.getPath("documents"), base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`),
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (canceled || !filePath) return null;
  await fs.writeFile(filePath, bytes);
  return filePath;
}

/** The same pages the print window would make: the page size, margins and backgrounds come from the book's own print CSS. */
const PDF_OPTIONS = { printBackground: true, preferCSSPageSize: true, margins: { marginType: "none" } };

function answerPdfs(window) {
  const ours = (event) => event.sender === window.webContents && event.senderFrame?.url.startsWith(url);
  ipcMain.handle("pdf:save-window", async (event, name) => {
    if (!ours(event)) return null;
    return savePdfAs(window, name, await window.webContents.printToPDF(PDF_OPTIONS));
  });
  ipcMain.handle("pdf:save-html", async (event, name, html) => {
    if (!ours(event)) return null;
    // Laid out in a window of its own that is never shown, scripts off, then closed.
    const page = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true, contextIsolation: true } });
    try {
      await page.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      return await savePdfAs(window, name, await page.webContents.printToPDF(PDF_OPTIONS));
    } finally {
      page.destroy();
    }
  });
}

/* ---------- Folders the writer picks ---------- */

function answerFolders(window) {
  ipcMain.handle("spelling:words", (event, words) => void (ours(event) && teachSpelling(words)));
  ipcMain.handle("folder:choose", async (event, title) => {
    if (event.sender !== window.webContents || !event.senderFrame?.url.startsWith(url)) return null;
    const { canceled, filePaths } = await dialog.showOpenDialog(window, { title: String(title), properties: ["openDirectory", "createDirectory"] });
    return canceled ? null : (filePaths[0] ?? null);
  });
}

/* ---------- The phone ---------- */

function answerPhones(window) {
  const ours = (event) => event.sender === window.webContents && event.senderFrame?.url.startsWith(url);
  const tell = (...what) => !window.isDestroyed() && window.webContents.send(...what);
  const link = createLink({ passOn: (message) => tell("phone:message", message), onGone: () => tell("phone:gone") });
  ipcMain.handle("phone:listen", async (event, port, hello) => {
    if (!ours(event)) return null;
    try {
      return await link.listen(port, hello);
    } catch (reason) {
      return { problem: reason.message };
    }
  });
  ipcMain.handle("phone:answer", (event, data, hello) => void (ours(event) && link.answer(data, hello)));
  ipcMain.handle("phone:stop", async (event) => void (ours(event) && (await link.stop())));
  // A page that is gone cannot answer.
  window.webContents.on("did-navigate", () => void link.stop());
  window.on("closed", () => void link.stop());
}

/* ---------- Handwritten pages ---------- */

let scribe;

function answerScribe(window) {
  const ours = (event) => event.sender === window.webContents && event.senderFrame?.url.startsWith(url);
  scribe = createScribe({
    folder: path.join(app.getPath("userData"), "scribe"),
    fetch: (address, options) => net.fetch(address, options),
    tell: (news) => !window.isDestroyed() && window.webContents.send("scribe:progress", news),
  });
  // Problems are part of the answer: Electron puts its own words around an error it passes on.
  const answer = (name, act) =>
    ipcMain.handle(`scribe:${name}`, async (event, ...given) => {
      if (!ours(event)) return null;
      try {
        return { ok: true, value: await act(...given) };
      } catch (reason) {
        return { ok: false, stopped: reason.name === "AbortError", said: reason.message };
      }
    });
  answer("status", () => scribe.status());
  answer("download", (model) => scribe.download(model));
  answer("read", (model, jpeg) => scribe.read(model, Buffer.from(jpeg)));
  answer("stop", () => scribe.stop());
  answer("rest", () => scribe.rest());
  answer("remove", (model) => scribe.remove(model));
  window.on("closed", () => scribe.close());
}

let vite;

app.whenReady().then(async () => {
  guardPermissions();
  if (packaged) {
    serveDesk();
    keepUpdated();
  } else {
    if (!(await serverIsUp())) vite = startVite();
    await waitForServer();
  }
  const window = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1100,
    minHeight: 720,
    title: "Novel Surgeon",
    backgroundColor: "#1c1916",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      // Reading aloud and making MP3s go on at full speed while the window is out of sight.
      backgroundThrottling: false,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });
  // Web links open in the writer's browser, never in place of the desk.
  const openOutside = (target) => {
    if (/^https?:/.test(target)) void shell.openExternal(target);
  };
  window.webContents.setWindowOpenHandler(({ url: target }) => {
    openOutside(target);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, target) => {
    if (target.startsWith(url)) return;
    event.preventDefault();
    openOutside(target);
  });
  app.on("second-instance", () => {
    if (window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  closeAfterSaving(window);
  answerPdfs(window);
  answerFolders(window);
  answerPhones(window);
  answerScribe(window);
  await window.loadURL(url);
});

app.on("window-all-closed", async () => {
  stopVite();
  // A save that never finished matters more than the update, which can wait.
  if (updating && writing === 0) await updater.install();
  app.quit();
});
