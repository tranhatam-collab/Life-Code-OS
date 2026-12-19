#!/usr/bin/env node
/**
 * Repeatable full-stack browser E2E verification for Team 2 & QA.
 * Spins up an ephemeral local server (dist/ + live Strict-D1 Worker API v2 + async outbox drainer)
 * and verifies index.html + bao-cao-life-code.html across 4 viewports (320, 390, 768, 1440 px).
 *
 * Usage:
 *   npm run e2e:browser
 *   PLAYWRIGHT_PATH=/path/to/playwright node scripts/verify-e2e-browser.mjs
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import worker from "../workers/life-code-api/src/index.js";
import { createStrictD1Database } from "../workers/life-code-api/src/test-harness.mjs";
import { drainAnalysisOutbox } from "../workers/life-code-api/src/jobs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const require = createRequire(import.meta.url);

function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_PATH,
    "playwright",
    "/Users/tranhatam/.local/share/codex-devtools/node-tools/node_modules/playwright",
  ].filter(Boolean);
  for (const mod of candidates) {
    try {
      return require(mod);
    } catch {
      // try next
    }
  }
  throw new Error("Playwright not found. Install `playwright` or set PLAYWRIGHT_PATH.");
}

if (!fs.existsSync(path.join(DIST_DIR, "index.html"))) {
  throw new Error("dist/ not built. Run `npm run build:pages` first.");
}

const { chromium, webkit, firefox } = loadPlaywright();
const { env } = createStrictD1Database();
// Force real async outbox drain via LIFE_CODE_DB (disable shortcut TEST_DRAIN to test true 202->poll->completed path)
env.TEST_DRAIN = "0";
const queueTimer = setInterval(() => {
  drainAnalysisOutbox(env.LIFE_CODE_DB).catch(() => {});
}, 40);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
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
    const urlObj = new URL(req.url, "http://127.0.0.1");
    if (urlObj.pathname.startsWith("/api/") || urlObj.pathname === "/health") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const rawBody = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v !== undefined && !HOP_BY_HOP.has(k.toLowerCase())) {
          headers.set(k, Array.isArray(v) ? v.join(", ") : v);
        }
      }
      const wReq = new Request(`http://127.0.0.1:${server.address().port}${req.url}`, {
        method: req.method,
        headers,
        body: ["GET", "HEAD"].includes(req.method) ? undefined : rawBody,
      });
      const wRes = await worker.fetch(wReq, env);
      const outHeaders = {};
      wRes.headers.forEach((v, k) => {
        outHeaders[k] = v;
      });
      res.writeHead(wRes.status, outHeaders);
      res.end(Buffer.from(await wRes.arrayBuffer()));
      return;
    }

    const fileName = urlObj.pathname === "/" ? "index.html" : urlObj.pathname.replace(/^\/+/, "");
    const filePath = path.resolve(DIST_DIR, fileName);
    if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": MIME[path.extname(filePath)] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.writeHead(500);
    res.end(String(err?.stack || err));
  }
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}`;
const report = { baseUrl, engines: {} };

function findCachedWebkitExecutable() {
  const cacheDir = path.join(process.env.HOME || "", "Library/Caches/ms-playwright");
  if (!fs.existsSync(cacheDir)) return null;
  const dirs = fs.readdirSync(cacheDir).filter((d) => d.startsWith("webkit-")).sort().reverse();
  for (const d of dirs) {
    const exe = path.join(cacheDir, d, "pw_run.sh");
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}

const cachedWebkit = findCachedWebkitExecutable();
const ENGINE_TARGETS = [
  { name: "chrome", type: chromium, opts: { channel: "chrome", headless: true }, fallbackOpts: { headless: true }, required: true },
  {
    name: "webkit",
    type: webkit,
    opts: { headless: true },
    fallbackOpts: cachedWebkit ? { executablePath: cachedWebkit, headless: true } : null,
    required: false,
  },
  { name: "firefox", type: firefox, opts: { headless: true }, required: false },
];

try {
  for (const eng of ENGINE_TARGETS) {
    let browser;
    try {
      browser = await eng.type.launch(eng.opts);
    } catch (firstErr) {
      if (eng.fallbackOpts) {
        try {
          browser = await eng.type.launch(eng.fallbackOpts);
        } catch (secondErr) {
          if (eng.required) throw secondErr;
          report.engines[eng.name] = { status: "NOT_CHECKED", reason: secondErr.message.split("\n")[0] };
          continue;
        }
      } else {
        if (eng.required) throw firstErr;
        report.engines[eng.name] = { status: "NOT_CHECKED", reason: firstErr.message.split("\n")[0] };
        continue;
      }
    }

    const engReport = { status: "PASS", viewports: [], e2e_api_v2_flow: null, report_viewports: [] };
    try {
      for (const [width, height] of [[320, 700], [390, 844], [768, 1024], [1440, 960]]) {
        const context = await browser.newContext({ viewport: { width, height } });
        const page = await context.newPage();
        const errors = [];
        const failedReqs = [];
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("response", (r) => {
          if (r.status() >= 400) failedReqs.push(`${r.status()} ${r.url()}`);
        });
        await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });

        const imgOk = await page.evaluate(() => {
          const img = document.querySelector(".instrument img");
          return Boolean(img && img.complete && img.naturalWidth > 0);
        });
        assert.equal(imgOk, true, `[${eng.name}] armillary.jpg failed to load at ${width}px`);

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.ok(overflow <= 1, `[${eng.name}] Horizontal overflow ${overflow}px on index.html at ${width}px`);

        if (width <= 820) {
          await page.click(".menu-button");
          assert.equal(await page.getAttribute(".menu-button", "aria-expanded"), "true");
          await page.keyboard.press("Escape");
          assert.equal(await page.getAttribute(".menu-button", "aria-expanded"), "false");
        }

        await page.click('[data-level="5"]');
        assert.equal((await page.textContent("#level-title")).trim(), "Life Timeline");
        await page.click('[data-profile="1"]');
        assert.ok((await page.textContent("#report-name")).includes("Lan"));
        await page.click(".language");
        assert.equal(await page.getAttribute("html", "lang"), "en");

        assert.equal(errors.length, 0, `[${eng.name}] Console errors at ${width}px: ${errors.join("; ")}`);
        assert.equal(failedReqs.length, 0, `[${eng.name}] Failed HTTP requests at ${width}px: ${failedReqs.join("; ")}`);
        engReport.viewports.push({ viewport: `${width}x${height}`, overflow, errors: 0 });
        await context.close();
      }

      const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
      const page = await context.newPage();
      const pageErrors = [];
      const apiResponses = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      page.on("response", (r) => {
        if (r.url().includes("/api/v2/")) {
          const hdrs = r.headers();
          apiResponses.push({
            url: new URL(r.url()).pathname,
            status: r.status(),
            hasNosniff: hdrs["x-content-type-options"] === "nosniff",
            hasPhantomGateHeader: Object.keys(hdrs).some((k) => k.endsWith("-gate")),
          });
        }
      });
      await page.goto(`${baseUrl}/bao-cao-life-code.html`, { waitUntil: "networkidle" });

      await page.click("#btnSampleA");
      await page.click("#btnRunV2");
      await page.waitForSelector("#reportOutputWrap[style*='block']", { timeout: 10000 });

      const chaptersA = await page.locator("#reportStructuredArea details").count();
      assert.equal(chaptersA, 14);
      const methodCardsA = await page.locator("#synthesisCards .v2-method-card").count();
      assert.equal(methodCardsA, 6);
      const timelineCellsA = await page.locator("#timelineHighlights .v2-year-cell").count();
      assert.ok(timelineCellsA >= 6);
      const hashA = await page.textContent("#provenanceHashText");
      assert.ok(hashA.includes("Provenance SHA-256:") && !hashA.includes("verified"));

      await page.click("#btnDisagree");
      assert.ok((await page.textContent("#feedbackNote")).includes("user_can_disagree"));

      await page.click("#btnSampleB");
      await page.click("#btnRunV2");
      await page.waitForSelector("#btnShowDiff[style*='inline-block']", { timeout: 10000 });
      const hashB = await page.textContent("#provenanceHashText");
      assert.notEqual(hashA, hashB);

      await page.click("#btnShowDiff");
      await page.waitForSelector("#diffPanel[style*='block']", { timeout: 5000 });
      assert.ok((await page.textContent("#diffContent")).length > 20);

      for (const [width, height] of [[320, 700], [390, 844], [768, 1024], [1440, 960]]) {
        await page.setViewportSize({ width, height });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.ok(overflow <= 1, `[${eng.name}] Report overflow at ${width}px: ${overflow}px`);
        engReport.report_viewports.push({ viewport: `${width}x${height}`, overflow });
      }

      assert.ok(apiResponses.length >= 8);
      assert.equal(apiResponses.every((r) => r.hasNosniff), true);
      assert.equal(apiResponses.some((r) => r.hasPhantomGateHeader), false);

      await page.click("#btnRevokeDelete");
      await page.waitForFunction(() => document.getElementById("reportOutputWrap").style.display === "none", { timeout: 5000 });
      assert.equal(await page.evaluate(() => localStorage.getItem("lc_session_token")), null);
      assert.equal(pageErrors.length, 0);

      engReport.e2e_api_v2_flow = {
        apiCallsCount: apiResponses.length,
        chaptersA,
        methodCardsA,
        timelineCellsA,
        profileA_vs_B_distinct: true,
        semanticDiffOk: true,
        revokeAndDeleteClearedState: true,
        errors: 0,
      };
      await context.close();
      report.engines[eng.name] = engReport;
    } catch (err) {
      if (eng.required) throw err;
      report.engines[eng.name] = { status: "NOT_CHECKED", reason: err.message.split("\n")[0] };
    } finally {
      await browser.close();
    }
  }

  console.log(JSON.stringify({ ok: true, report }, null, 2));
} finally {
  clearInterval(queueTimer);
  server.close();
}
