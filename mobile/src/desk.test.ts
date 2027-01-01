import { beforeEach, expect, it, vi } from "vitest";

const CODE = `NOVELSURGEON1/${"k".repeat(43)}/4127/192.168.1.5`;
const KEY = "novel-surgeon-mobile.desk";
const phone = vi.hoisted(() => ({ platform: "android", file: "", broken: false }));
const shelf = new Map<string, string>();

vi.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: () => phone.platform, isNativePlatform: () => true },
  registerPlugin: () => ({
    kept: async () => ({ code: phone.file }),
    keep: async ({ code }: { code: string }) => {
      if (phone.broken) throw new Error("full");
      phone.file = code;
    },
  }),
}));

async function start(platform: string, file = "", old = "") {
  Object.assign(phone, { platform, file, broken: false });
  shelf.clear();
  if (old) shelf.set(KEY, old);
  vi.resetModules();
  return import("./desk");
}
const settled = () => new Promise((done) => setTimeout(done));

beforeEach(() => {
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => shelf.get(key) ?? null,
    setItem: (key: string, value: string) => void shelf.set(key, value),
    removeItem: (key: string) => void shelf.delete(key),
  });
});

it("keeps the code out of what Android backs up", async () => {
  const desk = await start("android");
  await desk.openDesk();
  expect(desk.pairWith(CODE)).toBe(true);
  expect(desk.pairedDesk()?.port).toBe(4127);
  await settled();
  expect([phone.file, shelf.has(KEY)]).toEqual([CODE, false]);
  desk.unpair();
  await settled();
  expect([desk.pairedDesk(), phone.file]).toEqual([null, ""]);
});

it("stays paired through an update and a restart", async () => {
  let desk = await start("android", "", CODE);
  expect(desk.pairedDesk()).not.toBeNull();
  await desk.openDesk();
  expect([desk.pairedDesk()?.port, phone.file, shelf.has(KEY)]).toEqual([4127, CODE, false]);
  desk = await start("android", CODE);
  await desk.openDesk();
  expect(desk.pairedDesk()?.port).toBe(4127);
});

it("leaves the old code alone when it can't be moved, and heeds a pairing made meanwhile", async () => {
  let desk = await start("android", "", CODE);
  phone.broken = true;
  await desk.openDesk();
  expect([desk.pairedDesk()?.port, shelf.get(KEY)]).toEqual([4127, CODE]);
  desk = await start("android", CODE);
  const opening = desk.openDesk();
  desk.unpair();
  await opening;
  await settled();
  expect([desk.pairedDesk(), phone.file]).toEqual([null, ""]);
});

it("works as before elsewhere", async () => {
  const desk = await start("ios");
  await desk.openDesk();
  desk.pairWith(CODE);
  expect([shelf.get(KEY), desk.pairedDesk()?.port]).toEqual([CODE, 4127]);
  desk.unpair();
  expect(shelf.has(KEY)).toBe(false);
});
