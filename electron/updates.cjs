/*
 * Keeps the installed app up to date from its own GitHub releases.
 *
 * A new version is looked for and downloaded quietly, checked against the
 * checksums published with it, and then it waits: nothing is installed and the
 * app never restarts until the writer asks for it.
 */
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const REPO = "Gr3nSkyDragon/novel_surgeon";
const FEED = {
  latest: `https://api.github.com/repos/${REPO}/releases/latest`,
  /** Files are only ever taken from this project's own releases. */
  files: `https://github.com/${REPO}/releases/download/`,
  page: `https://github.com/${REPO}/releases/latest`,
};
const SUMS = "SHA256SUMS";
const BUNDLE_ID = "com.gr3nskydragon.novelsurgeon";
const HOUR = 60 * 60 * 1000;

/** Whether version a ("0.10.1") is newer than b. Anything that is not a plain version never is. */
function isNewer(a, b) {
  const parts = (version) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(version))?.slice(1).map(Number);
  const [left, right] = [parts(a), parts(b)];
  if (!left || !right) return false;
  const at = left.findIndex((part, index) => part !== right[index]);
  return at >= 0 && left[at] > right[at];
}

/** The file a computer needs from a release, or null if it doesn't have one. */
function fileFor(version, platform, arch) {
  if (platform === "win32") return `Novel-Surgeon-${version}-Windows-Setup.exe`;
  if (platform === "darwin") return `Novel-Surgeon-${version}-Mac-${arch}.zip`;
  // The same name every time: see electron-builder.yml.
  if (platform === "linux" && arch === "x64") return "Novel-Surgeon-Linux.AppImage";
  return null;
}

/** "<sha256>  <name>" lines, as sha256sum writes them. */
function readSums(text) {
  const sums = new Map();
  for (const line of text.split(/\r?\n/)) {
    const match = /^([0-9a-f]{64})\s+\*?(.+)$/i.exec(line.trim());
    if (match) sums.set(path.basename(match[2].trim()), match[1].toLowerCase());
  }
  return sums;
}

function createUpdater({ version, platform = process.platform, arch = process.arch, folder, target, fetch, feed = FEED, changed = () => {} }) {
  const settingsFile = path.join(folder, "settings.json");
  const settings = readJson(settingsFile) ?? {};
  const status = {
    version,
    auto: settings.auto !== false,
    /** idle, checking, current, downloading, ready, manual (get it from the page) or failed */
    state: "idle",
    latest: null,
    progress: 0,
    message: null,
    page: feed.page,
    /** How the last update went, told once after the restart. */
    outcome: null,
  };
  let ready = null;
  let running = null;
  let timer = null;

  const set = (patch) => {
    Object.assign(status, patch);
    changed();
  };
  const remember = (patch) => {
    Object.assign(settings, patch);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2));
  };

  function start() {
    if (settings.trying) {
      const { to } = settings.trying;
      const worked = !isNewer(to, version);
      status.outcome = { ok: worked, version: to };
      remember({ trying: undefined, failed: worked ? undefined : to });
    }
    // What was downloaded for an update that is done, or was given up, only takes up room.
    for (const name of fs.existsSync(folder) ? fs.readdirSync(folder) : []) {
      if (path.join(folder, name) === settingsFile) continue;
      try {
        fs.rmSync(path.join(folder, name), { recursive: true, force: true });
      } catch {
        // Still in use; the next start gets it.
      }
    }
    if (status.auto) schedule(8000);
  }

  function schedule(wait) {
    clearTimeout(timer);
    timer = setTimeout(() => void check().finally(() => status.auto && schedule(6 * HOUR)), wait);
    timer.unref?.();
  }

  /** Look for a newer version and fetch it. Never throws: the status says what happened. */
  function check() {
    running ??= look()
      .catch((reason) => set({ state: ready ? "ready" : "failed", message: String(reason?.message ?? reason) }))
      .finally(() => {
        running = null;
      });
    return running;
  }

  async function look() {
    if (!ready) set({ state: "checking", message: null });
    const reply = await fetch(feed.latest, { headers: { Accept: "application/vnd.github+json", "User-Agent": "Novel-Surgeon" }, signal: AbortSignal.timeout(20000) });
    // No release yet counts as being up to date.
    if (reply.status === 404) return set({ state: "current" });
    if (!reply.ok) throw new Error("GitHub did not answer. It will be tried again later.");
    const release = await reply.json();
    const latest = String(release.tag_name ?? "").replace(/^v/, "");
    if (!isNewer(latest, version)) return set({ state: "current", latest });
    if (ready?.version === latest) return set({ state: "ready" });

    const name = fileFor(latest, platform, arch);
    const find = (wanted) => (release.assets ?? []).find((asset) => asset.name === wanted && String(asset.browser_download_url).startsWith(feed.files))?.browser_download_url;
    const from = name && find(name);
    const sums = find(SUMS);
    const problem = cannotInstall(platform, target);
    // An update that failed once would likely fail the same way again, so leave that one to the writer.
    if (!from || !sums || problem || settings.failed === latest) return set({ state: "manual", latest, message: problem });

    set({ state: "downloading", latest, progress: 0 });
    const expected = readSums(await (await good(await fetch(sums, { signal: AbortSignal.timeout(20000) }))).text()).get(name);
    if (!expected) throw new Error("The release has no checksum for this computer’s file.");
    fs.mkdirSync(folder, { recursive: true });
    const file = path.join(folder, name);
    const actual = await download(await good(await fetch(from)), file, (progress) => {
      if (progress - status.progress >= 0.01) set({ progress });
    });
    if (actual !== expected) {
      fs.rmSync(file, { force: true });
      throw new Error("The download did not match its checksum, so it was thrown away. It will be tried again later.");
    }
    ready = { version: latest, file, sum: expected };
    return set({ state: "ready", progress: 1 });
  }

  return {
    status: () => ({ ...status }),
    start,
    check,
    schedule,
    setAuto(auto) {
      remember({ auto });
      set({ auto });
      if (auto) schedule(0);
      else clearTimeout(timer);
    },
    /** The writer has read how the last update went. */
    seen: () => set({ outcome: null }),
    isReady: () => ready !== null,
    /** Called once every window has closed and all work is saved. Starts the installer, which opens the new version. */
    async install() {
      if (!ready) return;
      // Checked again, in case the file changed while it waited.
      if ((await sumOf(ready.file)) !== ready.sum) return;
      remember({ trying: { from: version, to: ready.version } });
      try {
        if (platform === "win32") installWindows(ready.file);
        else if (platform === "linux") installLinux({ image: ready.file, target, folder, pid: process.pid });
        else await installMac({ zip: ready.file, version: ready.version, target, folder, pid: process.pid });
      } catch {
        // The next start sees that the version did not change, and says so.
        if (platform === "darwin") reopen(target);
        if (platform === "linux") leave("/bin/sh", ["-c", 'sleep 1; exec "$0"', target], outsideImage(folder));
      }
    },
  };
}

async function good(reply) {
  if (!reply.ok) throw new Error("The download did not work. It will be tried again later.");
  return reply;
}

/** Save a reply to a file and return its checksum. */
async function download(reply, file, progress) {
  const total = Number(reply.headers.get("content-length")) || 0;
  const hash = crypto.createHash("sha256");
  const out = await fs.promises.open(file, "w");
  let done = 0;
  try {
    for await (const chunk of reply.body) {
      hash.update(chunk);
      await out.write(chunk);
      done += chunk.length;
      if (total) progress(done / total);
    }
  } finally {
    await out.close();
  }
  return hash.digest("hex");
}

async function sumOf(file) {
  const hash = crypto.createHash("sha256");
  try {
    for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  } catch {
    return null;
  }
  return hash.digest("hex");
}

/** Why this copy of the app can't replace itself, or null if it can. */
function cannotInstall(platform, target) {
  if (!target && platform === "linux") return "This copy can’t update itself.";
  if (!target) return "This copy was not installed, so it cannot update itself.";
  if (platform === "win32") return null;
  if (platform === "darwin" && (target.includes("/AppTranslocation/") || target.startsWith("/Volumes/"))) return "Move Novel Surgeon to the Applications folder and it can update itself.";
  try {
    fs.accessSync(path.dirname(target), fs.constants.W_OK);
    fs.accessSync(target, fs.constants.W_OK);
    return null;
  } catch {
    return "This account is not allowed to change the folder Novel Surgeon is in.";
  }
}

/** Where the running app is installed: its .app on a Mac, its folder on Windows, and the AppImage itself on Linux. Null for a copy that was never installed. */
function installedAt(execPath, platform = process.platform, env = process.env) {
  if (platform === "linux") {
    // Another program's AppImage may have started this one, and left its own name behind.
    const ours = env.APPIMAGE && env.APPDIR && execPath.startsWith(env.APPDIR + path.sep);
    return ours && fs.existsSync(env.APPIMAGE) ? env.APPIMAGE : null;
  }
  if (platform === "darwin") {
    const app = path.resolve(path.dirname(execPath), "../..");
    return app.endsWith(".app") ? app : null;
  }
  if (platform === "win32") return fs.existsSync(path.join(path.dirname(execPath), "Uninstall Novel Surgeon.exe")) ? path.dirname(execPath) : null;
  return null;
}

/**
 * The Setup file updates the app where it is, without questions, and opens it
 * again. It is not run silently (/S) on purpose: then nothing at all is on
 * screen for the 10 seconds or so it takes, and the app looks like it quit.
 * Run this way, the one-click installer shows a small "Installing, please
 * wait" window with a moving progress bar until the new version opens.
 */
function installWindows(setup) {
  leave(setup, ["--updated", "--force-run"]);
}

/**
 * Unpack the new app, make sure it is what it should be, and leave a small
 * script behind that swaps the two once this one has quit. If the swap fails
 * partway, the old app goes back where it was.
 */
async function installMac({ zip, version, target, folder, pid }) {
  const next = path.join(folder, "next");
  fs.rmSync(next, { recursive: true, force: true });
  fs.mkdirSync(next, { recursive: true });
  await run("/usr/bin/ditto", ["-x", "-k", zip, next]);
  const name = fs.readdirSync(next).find((entry) => entry.endsWith(".app"));
  if (!name) throw new Error("The download holds no app.");
  const app = path.join(next, name);
  const plist = path.join(app, "Contents/Info.plist");
  const read = async (key) => (await run("/usr/bin/plutil", ["-extract", key, "raw", "-o", "-", plist])).trim();
  if ((await read("CFBundleIdentifier")) !== BUNDLE_ID || (await read("CFBundleShortVersionString")) !== version) throw new Error("The download is a different app.");
  await run("/usr/bin/codesign", ["--verify", "--deep", "--strict", app]);
  const script = path.join(folder, "swap.sh");
  fs.writeFileSync(script, SWAP, { mode: 0o700 });
  leave("/bin/sh", [script, String(pid), target, app, path.join(folder, "previous.app")]);
}

const SWAP = `#!/bin/sh
# Swaps in the new Novel Surgeon once the running one has quit, then opens it.
pid="$1"; app="$2"; new="$3"; old="$4"
tries=0
while kill -0 "$pid" 2>/dev/null; do
  tries=$((tries + 1))
  [ "$tries" -gt 300 ] && exit 1
  sleep 0.1
done
rm -rf "$old"
if mv "$app" "$old"; then
  if mv "$new" "$app" || ditto "$new" "$app"; then
    rm -rf "$old"
  else
    rm -rf "$app"
    mv "$old" "$app"
  fi
fi
open "$app"
`;

/**
 * The new AppImage is copied beside the old one first, so that taking its place
 * is a single step that can't stop halfway. The running app keeps the old file
 * open until it quits.
 */
function installLinux({ image, target, folder, pid }) {
  const real = fs.realpathSync(target);
  const next = path.join(path.dirname(real), `.${path.basename(real)}.new`);
  try {
    fs.copyFileSync(image, next);
    fs.chmodSync(next, 0o755);
    fs.renameSync(next, real);
  } catch (reason) {
    fs.rmSync(next, { force: true });
    throw reason;
  }
  leave("/bin/sh", ["-c", 'tries=0; while kill -0 "$1" 2>/dev/null && [ "$tries" -lt 300 ]; do tries=$((tries + 1)); sleep 0.1; done; exec "$0"', target, String(pid)], outsideImage(folder));
}

/** Nothing of the running AppImage may be passed on: it is gone once the app quits. */
function outsideImage(folder) {
  const { APPIMAGE, APPDIR, ARGV0, OWD, ...env } = process.env;
  for (const name of ["PATH", "XDG_DATA_DIRS", "LD_LIBRARY_PATH", "GSETTINGS_SCHEMA_DIR"]) {
    if (!env[name] || !APPDIR) continue;
    env[name] = env[name].split(":").filter((part) => part && !part.startsWith(APPDIR)).join(":");
    if (!env[name]) delete env[name];
  }
  return { cwd: folder, env };
}

function reopen(target) {
  leave("/bin/sh", ["-c", 'sleep 1; open "$0"', target]);
}

/** Start something that outlives this app. */
function leave(command, args, options = {}) {
  const child = spawn(command, args, { ...options, detached: true, stdio: "ignore" });
  child.on("error", () => {});
  child.unref();
}

function run(command, args) {
  return new Promise((done, fail) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "ignore"] });
    let text = "";
    child.stdout.on("data", (chunk) => (text += chunk));
    child.on("error", fail);
    child.on("close", (code) => (code === 0 ? done(text) : fail(new Error(`${path.basename(command)} failed`))));
  });
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

module.exports = { createUpdater, fileFor, installLinux, installMac, installWindows, installedAt, isNewer, readSums };
