import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const { createUpdater, fileFor, installedAt, installLinux, isNewer, readSums } = createRequire(import.meta.url)("../electron/updates.cjs");

const FILES = "https://github.com/Gr3nSkyDragon/novel_surgeon/releases/download/";
const setup = new TextEncoder().encode("the new version");
const sum = createHash("sha256").update(setup).digest("hex");

/** A pretend GitHub with one release on it. */
function github(version: string, { sums = `${sum}  ${fileFor(version, "win32", "x64")}\n`, files = FILES } = {}) {
  const asked: string[] = [];
  const name = fileFor(version, "win32", "x64");
  const fetch = async (address: string) => {
    asked.push(address);
    if (address.includes("api.github.com")) {
      return Response.json({ tag_name: `v${version}`, assets: [name, "SHA256SUMS"].map((item) => ({ name: item, browser_download_url: `${files}v${version}/${item}` })) });
    }
    return new Response(address.endsWith("SHA256SUMS") ? sums : setup);
  };
  return { fetch, asked };
}

const folder = () => mkdtempSync(join(tmpdir(), "updates-"));
const make = (options: object) => createUpdater({ version: "0.2.0", platform: "win32", arch: "x64", folder: folder(), target: "C:/app", ...options });

describe("updates", () => {
  it("compares versions by number", () => {
    expect(isNewer("0.10.0", "0.9.9")).toBe(true);
    expect(isNewer("v1.0.0", "0.9.9")).toBe(true);
    expect(isNewer("0.2.0", "0.2.0")).toBe(false);
    expect(isNewer("0.1.9", "0.2.0")).toBe(false);
    expect(isNewer("1.0.0-beta", "0.2.0")).toBe(false);
  });

  it("reads checksum lists", () => {
    expect(readSums(`${sum}  a.exe\n${sum.toUpperCase()} *b.zip\nnonsense`)).toEqual(new Map([["a.exe", sum], ["b.zip", sum]]));
  });

  it("downloads a newer version and waits", async () => {
    const at = folder();
    const updater = make({ ...github("0.3.0"), folder: at });
    await updater.check();
    expect(updater.status()).toMatchObject({ state: "ready", latest: "0.3.0" });
    expect(readFileSync(join(at, fileFor("0.3.0", "win32", "x64")))).toEqual(Buffer.from(setup));
  });

  it("leaves a current version alone", async () => {
    const server = github("0.2.0");
    const updater = make(server);
    await updater.check();
    expect(updater.status().state).toBe("current");
    expect(server.asked).toHaveLength(1);
  });

  it("throws away a download that does not match, or that has no checksum", async () => {
    for (const sums of [`${"0".repeat(64)}  ${fileFor("0.3.0", "win32", "x64")}`, ""]) {
      const at = folder();
      const updater = make({ ...github("0.3.0", { sums }), folder: at });
      await updater.check();
      expect(updater.status().state).toBe("failed");
      expect(updater.isReady()).toBe(false);
      expect(readdirSync(at)).toEqual([]);
    }
  });

  it("takes files only from its own releases", async () => {
    const server = github("0.3.0", { files: "https://example.com/Gr3nSkyDragon/novel_surgeon/releases/download/" });
    const updater = make(server);
    await updater.check();
    expect(updater.status().state).toBe("manual");
    expect(server.asked).toHaveLength(1);
  });

  it("points a copy that can't replace itself to the download page", async () => {
    const updater = make({ ...github("0.3.0"), target: null });
    await updater.check();
    expect(updater.status()).toMatchObject({ state: "manual", page: "https://github.com/Gr3nSkyDragon/novel_surgeon/releases/latest" });
  });

  it("knows a running AppImage, and leaves every other Linux copy to the download page", () => {
    const image = join(folder(), "Novel Surgeon.AppImage");
    writeFileSync(image, "");
    const env = { APPIMAGE: image, APPDIR: "/tmp/.mount_Novel" };
    expect(installedAt("/tmp/.mount_Novel/novel-surgeon", "linux", env)).toBe(image);
    expect(installedAt("/opt/Novel Surgeon/novel-surgeon", "linux", {})).toBeNull();
    // Started from another program's AppImage.
    expect(installedAt("/opt/Novel Surgeon/novel-surgeon", "linux", env)).toBeNull();
    expect(fileFor("0.3.0", "linux", "x64")).toBe("Novel-Surgeon-Linux.AppImage");
    expect(fileFor("0.3.0", "linux", "arm64")).toBeNull();
  });

  it.skipIf(process.platform === "win32")("puts a new AppImage in the old one's place, ready to run, and leaves nothing behind", () => {
    const [at, updates] = [folder(), folder()];
    const [target, image] = [join(at, "Novel Surgeon.AppImage"), join(updates, "new")];
    writeFileSync(target, "old");
    writeFileSync(image, "#!/bin/sh\n");
    installLinux({ image, target, folder: updates, pid: 2 ** 30 });
    expect(readFileSync(target, "utf8")).toBe("#!/bin/sh\n");
    expect(statSync(target).mode & 0o111).toBe(0o111);
    expect(readdirSync(at)).toEqual(["Novel Surgeon.AppImage"]);
    expect(() => installLinux({ image: join(updates, "gone"), target, folder: updates, pid: 2 ** 30 })).toThrow();
    expect(readFileSync(target, "utf8")).toBe("#!/bin/sh\n");
    expect(readdirSync(at)).toEqual(["Novel Surgeon.AppImage"]);
  });

  it("survives being offline", async () => {
    const updater = make({ fetch: () => Promise.reject(new Error("offline")) });
    await updater.check();
    expect(updater.status()).toMatchObject({ state: "failed", message: "offline" });
  });

  it("tells how the last update went, and doesn't retry one that failed", async () => {
    const at = folder();
    const trying = () => writeFileSync(join(at, "settings.json"), JSON.stringify({ auto: false, trying: { from: "0.2.0", to: "0.3.0" } }));
    trying();
    writeFileSync(join(at, "old.exe"), "");
    const after = make({ version: "0.3.0", folder: at });
    after.start();
    expect(after.status()).toMatchObject({ auto: false, outcome: { ok: true, version: "0.3.0" } });
    expect(existsSync(join(at, "old.exe"))).toBe(false);
    trying();
    const still = make({ ...github("0.3.0"), folder: at });
    still.start();
    expect(still.status().outcome).toEqual({ ok: false, version: "0.3.0" });
    await still.check();
    expect(still.status().state).toBe("manual");
  });

  it("remembers being turned off", () => {
    const at = folder();
    make({ folder: at }).setAuto(false);
    expect(make({ folder: at }).status().auto).toBe(false);
  });
});
