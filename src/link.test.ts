import { createRequire } from "node:module";
import net from "node:net";
import { afterEach, describe, expect, it } from "vitest";

type Link = { listen: (port: number, hello: Uint8Array) => Promise<{ port: number; hosts: string[] }>; stop: () => Promise<void>; answer: (data: Uint8Array, hello: Uint8Array) => void };
const { createLink, homeAddresses, isNearby } = createRequire(import.meta.url)("../electron/link.cjs") as {
  createLink: (options: { passOn: (message: Uint8Array) => void; addresses?: () => string[] }) => Link;
  homeAddresses: (faces: Record<string, { family: string; address: string }[]>) => string[];
  isNearby: (address?: string) => boolean;
};
const hello = (fill: number) => new Uint8Array(16).fill(fill);
const addresses = () => ["192.168.1.2"];

/** What a phone gets when it sends this, the greeting first. */
function phone(port: number, ...parts: (Buffer | string)[]): Promise<Buffer> {
  return new Promise((resolve) => {
    const got: Buffer[] = [];
    const line = net.connect(port, "127.0.0.1", () => parts.forEach((part, index) => setTimeout(() => line.write(part), index * 20)));
    line.on("data", (part) => got.push(part as Buffer));
    line.on("error", () => {});
    line.on("close", () => resolve(Buffer.concat(got)));
  });
}
const size = (length: number) => Buffer.from([length >>> 24, (length >>> 16) & 255, (length >>> 8) & 255, length & 255]);

let link: Link;
afterEach(() => link?.stop());

describe("the line to the phone", () => {
  it("passes messages both ways, one phone at a time, and stops", async () => {
    let turn = 1;
    link = createLink({ addresses, passOn: (message) => setTimeout(() => link.answer(Uint8Array.from(message).reverse(), hello(++turn)), 30) });
    const { port, hosts } = await link.listen(0, hello(1));
    expect(hosts).toEqual(["192.168.1.2"]);
    // One that says nothing useful doesn't end it.
    net.connect(port, "127.0.0.1").on("error", () => {}).destroy();
    const replies = await Promise.all([phone(port, size(3), "a", "bc"), phone(port, Buffer.concat([size(3), Buffer.from("xyz")]))]);
    expect(replies.map((reply) => reply.subarray(16).toString("latin1")).sort()).toEqual(["\0\0\0\x03cba", "\0\0\0\x03zyx"]);
    expect(replies.map((reply) => reply[0]).sort()).toEqual([1, 2]);
    await link.stop();
    expect((await phone(port, size(1), "a")).length).toBe(0);
  });

  it("refuses false sizes and hangs up on a phone when it stops", async () => {
    let heard = 0;
    link = createLink({ addresses, passOn: () => void heard++ });
    const { port } = await link.listen(0, hello(1));
    expect((await phone(port, Buffer.from([255, 255, 255, 255, 0]))).length).toBe(16);
    expect(heard).toBe(0);
    const waiting = phone(port, size(1), "a");
    await new Promise((done) => setTimeout(done, 100));
    expect(heard).toBe(1);
    await link.stop();
    expect((await waiting).length).toBe(16);
  });

  it("takes another port when its own is in use, and says when there is no network", async () => {
    const other = net.createServer().listen(0, "0.0.0.0");
    await new Promise((done) => other.once("listening", done));
    const taken = (other.address() as net.AddressInfo).port;
    link = createLink({ addresses, passOn: () => {} });
    expect((await link.listen(taken, hello(1))).port).not.toBe(taken);
    other.close();
    await expect(createLink({ addresses: () => [], passOn: () => {} }).listen(0, hello(1))).rejects.toThrow("isn't on a home network");
  });

  it("knows the home network from the internet", () => {
    expect(["192.168.1.4", "::ffff:10.0.0.2", "172.20.1.1", "127.0.0.1"].every(isNearby)).toBe(true);
    expect(["8.8.8.8", "172.32.0.1", "::ffff:100.64.0.1", "2001:db8::1", undefined].some(isNearby)).toBe(false);
    const v4 = (address: string) => [{ family: "IPv4", address }];
    expect(homeAddresses({ lo: v4("127.0.0.1"), vm: v4("172.17.0.1"), wifi: v4("192.168.1.7"), vpn: v4("100.70.1.1") })).toEqual(["192.168.1.7", "172.17.0.1"]);
  });
});
