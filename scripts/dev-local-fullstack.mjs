#!/usr/bin/env node
/**
 * Zero-cloud local fullstack development server for Team 1 & Team 2.
 * Serves the strict 25-file `dist/` bundle alongside the real Worker API v2
 * backed by Strict D1 SQLite (no `db.raw`, all 16 migrations applied) and an
 * automatic async outbox drainer (`drainAnalysisOutbox`).
 *
 * Usage:
 *   npm run dev:local
 *   PORT=8788 node scripts/dev-local-fullstack.mjs
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import worker from "../workers/life-code-api/src/index.js";
import { createStrictD1Database } from "../workers/life-code-api/src/test-harness.mjs";
import { drainAnalysisOutbox } from "../workers/life-code-api/src/jobs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const PORT = Number(process.env.PORT || 8788);
const HOST = process.env.HOST || "127.0.0.1";

if (!fs.existsSync(path.join(DIST_DIR, "index.html"))) {
  console.error("ERROR: dist/ not built yet. Run `npm run build:pages` or `npm run dev:local`.");
  process.exit(1);
}

const { env } = createStrictD1Database();
const queueTimer = setInterval(() => {
  drainAnalysisOutbox(env.LIFE_CODE_DB).catch((err) => {
    console.error("[local-outbox-drain]", err?.message || err);
  });
}, 150);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "transfer-encoding",
  "te",
  "trailer",
  "upgrade",
  "proxy-connection",
]);

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://${HOST}:${PORT}`);
    if (urlObj.pathname.startsWith("/api/") || urlObj.pathname === "/health") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const rawBody = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v !== undefined && !HOP_BY_HOP.has(k.toLowerCase())) {
          headers.set(k, Array.isArray(v) ? v.join(", ") : v);
        }
      }
      const workerReq = new Request(`http://${HOST}:${PORT}${req.url}`, {
        method: req.method,
        headers,
        body: ["GET", "HEAD"].includes(req.method) ? undefined : rawBody,
      });
      const workerRes = await worker.fetch(workerReq, env);
      const outHeaders = {};
      workerRes.headers.forEach((v, k) => {
        outHeaders[k] = v;
      });
      res.writeHead(workerRes.status, outHeaders);
      res.end(Buffer.from(await workerRes.arrayBuffer()));
      return;
    }

    const relPath = urlObj.pathname === "/" ? "index.html" : urlObj.pathname.replace(/^\/+/, "");
    const resolved = path.resolve(DIST_DIR, relPath);
    if (!resolved.startsWith(DIST_DIR) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    const ext = path.extname(resolved);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(resolved).pipe(res);
  } catch (err) {
    res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "LOCAL_SERVER_ERROR", detail: String(err?.message || err) }));
  }
});

server.listen(PORT, HOST, () => {
  console.log("==================================================================");
  console.log(" Life Code OS — Local Fullstack Dev Server (Strict D1 + API v2)  ");
  console.log("==================================================================");
  console.log(` Home UI       : http://${HOST}:${PORT}/`);
  console.log(` Report L1 UI  : http://${HOST}:${PORT}/bao-cao-life-code.html`);
  console.log(` API Health    : http://${HOST}:${PORT}/health`);
  console.log(` API v2 Methods: http://${HOST}:${PORT}/api/v2/methods`);
  console.log(" Mode          : LOCAL_STRICT_D1_IN_MEMORY (16 migrations, HOLD)  ");
  console.log(" Note          : Use synthetic/sample profiles only. Ctrl+C stops.");
  console.log("==================================================================");
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    clearInterval(queueTimer);
    server.close(() => process.exit(0));
  });
}
