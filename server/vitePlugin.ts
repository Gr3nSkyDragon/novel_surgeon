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
        void answerLibrary({ method: req.method ?? "GET", url: req.url, body: () => readBody(req) }).then((reply) => {
          res.writeHead(reply.status, reply.headers);
          res.end(reply.body);
        });
      });
    },
  };
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}
