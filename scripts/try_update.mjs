// Checks on a build machine that an installed copy of the app can replace
// itself with the files just built, and that the new version opens.
//
// Usage (after npm run release): node scripts/try_update.mjs <release folder>
//
// This installs the app on the machine it runs on, so it only runs in CI.

import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";

if (!process.env.CI) throw new Error("This installs Novel Surgeon on this computer. It is meant for the build machines.");

const require = createRequire(import.meta.url);
const { fileFor, installMac, installWindows, installedAt } = require("../electron/updates.cjs");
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
