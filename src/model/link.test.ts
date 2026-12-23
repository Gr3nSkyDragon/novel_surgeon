import { expect, it } from "vitest";
import { newKey, pairingText, readPairing, seal, unseal } from "./link";

const hello = new Uint8Array(16).fill(7);
const file = new Uint8Array([1, 2, 3]);

it("carries a message and its file to the other side", async () => {
  const key = newKey();
  const sealed = await seal(key, "phone", hello, { type: "send", name: "Ideas" }, file);
  expect(await unseal(key, "phone", hello, sealed)).toEqual({ message: { type: "send", name: "Ideas" }, file });
});

it("opens nothing with another key, from another conversation, sent back at the sender, or changed on the way", async () => {
  const key = newKey();
  const sealed = await seal(key, "phone", hello, { type: "fetch" });
  await expect(unseal(newKey(), "phone", hello, sealed)).rejects.toThrow();
  await expect(unseal(key, "phone", new Uint8Array(16).fill(8), sealed)).rejects.toThrow();
  await expect(unseal(key, "desk", hello, sealed)).rejects.toThrow();
  sealed[20] ^= 1;
  await expect(unseal(key, "phone", hello, sealed)).rejects.toThrow();
});

it("reads its own QR code and no other", () => {
  const pairing = { key: newKey(), port: 47821, hosts: ["192.168.1.20", "10.0.0.4"] };
  expect(readPairing(pairingText(pairing))).toEqual(pairing);
  expect(readPairing("https://example.com/a/b/c")).toBeNull();
  expect(readPairing(pairingText({ ...pairing, hosts: ["example.com"] }))).toBeNull();
});
