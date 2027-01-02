import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { findServer } from "./grammar.ts";
import { answerLibrary } from "./library.ts";

const asked: { url: string; body: string }[] = [];
let away = "";
const server = http.createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += String(chunk);
  asked.push({ url: req.url!, body });
  if (away) return res.writeHead(307, { Location: away }).end();
  if (req.url === "/v2/languages") return res.end(JSON.stringify([{ name: "English (US)", code: "en", longCode: "en-US" }]));
  res.end(JSON.stringify({ matches: [] }));
});
let port = 0;
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as { port: number }).port;
});
afterAll(() => server.close());

const send = async (method: string, act: string, body?: object) => {
  const reply = await answerLibrary({ method, url: `/api/library/grammar/${act}`, body: async () => JSON.stringify(body ?? {}) });
  return { status: reply.status, body: JSON.parse(String(reply.body)) };
};

it("asks LanguageTool on this computer", async () => {
  expect(await send("GET", `status?port=${port}`)).toEqual({ status: 200, body: { up: true, languages: [{ name: "English (US)", code: "en-US" }], ours: false, trouble: "" } });
  expect(await send("POST", "check", { port, language: "en-US", data: '{"annotation":[{"text":"Hi."}]}', host: "elsewhere.example" })).toEqual({ status: 200, body: { matches: [] } });
  expect(Object.fromEntries(new URLSearchParams(asked.at(-1)!.body))).toEqual({ language: "en-US", data: '{"annotation":[{"text":"Hi."}]}' });
});

it("never lets the words go anywhere else", async () => {
  for (const bad of ["80@example.com", "example.com:80", "", 0, 70000, "1/../"]) expect((await send("POST", "check", { port: bad, data: "x" })).status).toBe(400);
  let followed = false;
  const other = http.createServer((_, res) => ((followed = true), res.end("{}")));
  await new Promise<void>((resolve) => other.listen(0, "127.0.0.1", resolve));
  away = `http://localhost:${(other.address() as { port: number }).port}/v2/check`;
  expect((await send("POST", "check", { port, data: "x" })).status).toBe(502);
  expect(followed).toBe(false);
  away = "";
  other.close();
});

it("finds the server in the folder picked, and says when there is none", async () => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "grammar-"));
  expect((await send("POST", "start", { folder, port: 1 })).body.error).toContain("isn’t in that folder");
  await fs.mkdir(path.join(folder, "LanguageTool-6.6"));
  const jar = path.join(folder, "LanguageTool-6.6", "languagetool-server.jar");
  await fs.writeFile(jar, "");
  expect(await findServer(folder)).toBe(jar);
  expect(await findServer("relative")).toBeNull();
  await fs.rm(folder, { recursive: true });
});
