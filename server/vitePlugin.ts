import type { IncomingMessage } from "node:http";
import type { Plugin } from "vite";
import { answerLibrary } from "./library.ts";

/** Serves the books folder to the desk while developing (npm run dev and npm run desktop). */
export function novelSurgeonLibrary(): Plugin {
  return {
    name: "novel-surgeon-library",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith("/api/library")) {
          next();
          return;
        }
        if (fromAnotherSite(req)) {
          res.writeHead(403, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Only the desk itself may change the books folder." }));
          return;
        }
        void answerLibrary({ method: req.method ?? "GET", url: req.url, body: () => readBody(req) }).then((reply) => {
          res.writeHead(reply.status, reply.headers);
          res.end(reply.body);
        });
      });
    },
  };
}

/**
 * A page on any website open in the same browser can send this server requests
 * that change things, though it never sees the answers. The browser says where
 * each one came from; a tool outside a browser sends neither header.
 */
export function fromAnotherSite({ method, headers }: Pick<IncomingMessage, "method" | "headers">): boolean {
  if (method === "GET" || method === "HEAD") return false;
  const site = headers["sec-fetch-site"];
  if (site && site !== "same-origin" && site !== "none") return true;
  return headers.origin !== undefined && headers.origin !== `http://${headers.host}`;
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}
