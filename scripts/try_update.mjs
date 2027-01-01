// Checks on a build machine that an installed copy of the app can replace
// itself with the files just built, and that the new version opens.
//
// Usage (after npm run release): node scripts/try_update.mjs <release folder>
//
// This installs the app on the machine it runs on, so it only runs in CI.

import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, chmodSync, copyFileSync, cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

if (!process.env.CI) throw new Error("This installs Novel Surgeon on this computer. It is meant for the build machines.");

const require = createRequire(import.meta.url);
const { fileFor, installLinux, installMac, installWindows, installedAt } = require("../electron/updates.cjs");
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const file = path.resolve(process.argv[2], fileFor(version, process.platform, process.arch));
if (!existsSync(file)) throw new Error(`${file} was not built. Found: ${readdirSync(process.argv[2]).join(", ")}`);
const folder = mkdtempSync(path.join(tmpdir(), "try-update-"));
const call = (command, ...args) => execFileSync(command, args, { encoding: "utf8" }).trim();

async function until(what, test, seconds = 180) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; ) {
    if (test()) return console.log(`ok: ${what}`);
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error(`Timed out: ${what}`);
}

if (process.platform === "win32") {
  call(file, "/S");
  const programs = path.join(process.env.LOCALAPPDATA, "Programs");
  const exe = readdirSync(programs).map((name) => path.join(programs, name, "Novel Surgeon.exe")).find(existsSync);
  if (!exe || installedAt(exe) !== path.dirname(exe)) throw new Error("The installed app was not found.");
  const missing = path.join(path.dirname(exe), "LICENSES.chromium.html");
  rmSync(missing);
  installWindows(file);
  await until("the update put every file back", () => existsSync(missing));
  const running = () => call("tasklist", "/FI", "IMAGENAME eq Novel Surgeon.exe").includes("Novel Surgeon.exe");
  await until("the app opened again", running);
  try {
    call("taskkill", "/IM", "Novel Surgeon.exe", "/F", "/T");
  } catch {
    // taskkill fails when one of the app's helper processes has already quit on its own.
  }
  await until("the app closed", () => !running(), 30);
} else if (process.platform === "linux") {
  /** The app's own processes, without the helpers it starts: each one's id, command, and environment. */
  const running = (program) =>
    readdirSync("/proc").filter((id) => /^\d+$/.test(id)).flatMap((id) => {
      try {
        const args = readFileSync(`/proc/${id}/cmdline`, "utf8").split("\0");
        if (!args[0].endsWith(program) || args.some((arg) => arg.startsWith("--type="))) return [];
        const env = Object.fromEntries(readFileSync(`/proc/${id}/environ`, "utf8").split("\0").map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
        return [{ id: Number(id), exe: args[0], args, env }];
      } catch {
        return [];
      }
    });
  /** A window only comes once the sandbox and the page are fine, and then the pages have a process each. */
  const hasPage = () => readdirSync("/proc").some((id) => {
    try {
      return /^\d+$/.test(id) && readFileSync(`/proc/${id}/cmdline`, "utf8").includes("--type=renderer");
    } catch {
      return false;
    }
  });
  const close = async () => {
    for (const { id } of running("/novel-surgeon")) process.kill(id);
    await until("the app closed", () => running("/novel-surgeon").length === 0 && !hasPage(), 30);
  };
  const open = (program) => spawn(program, [], { detached: true, stdio: "ignore" }).unref();

  const target = path.join(folder, "Novel Surgeon.AppImage");
  copyFileSync(file, target);
  // Still runs, but isn't the same file as the new one.
  appendFileSync(target, "old");
  chmodSync(target, 0o755);
  const replaced = () => call("sha256sum", target).split(" ")[0] === call("sha256sum", file).split(" ")[0];
  open(target);
  await until("the AppImage opened", () => running("/novel-surgeon").length === 1 && hasPage(), 60);
  const [old] = running("/novel-surgeon");
  console.log(`   ${old.args.filter(Boolean).join(" ")}`);
  if (installedAt(old.exe, "linux", old.env) !== target) throw new Error("The running AppImage was not found.");
  // From inside the app, as an update is.
  Object.assign(process.env, old.env);
  installLinux({ image: file, target, folder: mkdtempSync(path.join(tmpdir(), "updates-")), pid: old.id });
  if (!replaced()) throw new Error("The AppImage was not replaced.");
  if (!running("/novel-surgeon").some(({ id }) => id === old.id)) throw new Error("The old version did not keep running.");
  process.kill(old.id);
  await until("the app opened again", () => running("/novel-surgeon").some(({ id }) => id !== old.id) && hasPage(), 60);
  await close();

  const deb = path.resolve(process.argv[2], `Novel-Surgeon-${version}-Linux.deb`);
  const admin = process.getuid() === 0 ? [] : ["sudo"];
  call(...admin, "apt-get", "install", "-y", deb);
  open("/usr/bin/novel-surgeon");
  await until("the installed .deb opened", () => running("/novel-surgeon").length === 1 && hasPage(), 60);
  const [installed] = running("/novel-surgeon");
  if (installed.args.includes("--no-sandbox")) throw new Error("The .deb runs without its sandbox.");
  await close();
  call(...admin, "apt-get", "remove", "-y", "novel-surgeon");
} else {
  const target = "/Applications/Novel Surgeon.app";
  const plist = path.join(target, "Contents/Info.plist");
  const installed = () => {
    try {
      return call("plutil", "-extract", "CFBundleShortVersionString", "raw", "-o", "-", plist);
    } catch {
      return null;
    }
  };
  call("ditto", "-x", "-k", file, folder);
  cpSync(path.join(folder, "Novel Surgeon.app"), target, { recursive: true, verbatimSymlinks: true });
  call("plutil", "-replace", "CFBundleShortVersionString", "-string", "0.0.1", plist);
  call("codesign", "--force", "--deep", "--sign", "-", target);
  if (installed() !== "0.0.1") throw new Error("The old version was not set up.");
  const old = spawn("sleep", ["3"], { stdio: "ignore" });
  await installMac({ zip: file, version, target, folder: mkdtempSync(path.join(tmpdir(), "updates-")), pid: old.pid });
  if (installed() !== "0.0.1") throw new Error("The app was replaced while it was still running.");
  await until(`the app is now ${version}`, () => installed() === version);
  await until("the app opened again", () => {
    try {
      return call("pgrep", "-f", `${target}/Contents/MacOS`) !== "";
    } catch {
      return false;
    }
  });
  call("codesign", "--verify", "--deep", "--strict", target);
  call("pkill", "-f", `${target}/Contents/MacOS`);
}
console.log("The app can update itself.");
