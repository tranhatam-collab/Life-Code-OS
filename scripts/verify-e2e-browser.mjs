#!/usr/bin/env node
/**
 * Repeatable full-stack browser E2E verification for Team 2 & QA.
 * Spins up an ephemeral local server (dist/ + live Strict-D1 Worker API v2 + async outbox drainer)
 * and verifies the public shell, onboarding, report, dashboard, account, privacy wipe, and 0-99 timeline.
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
  ".webmanifest": "application/manifest+json; charset=utf-8",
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

let injectNextCasConflict = false;

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, "http://127.0.0.1");
    if (
      injectNextCasConflict &&
      req.method === "POST" &&
      /^\/api\/v2\/subjects\/[a-zA-Z0-9_-]+\/profile-versions$/.test(urlObj.pathname)
    ) {
      injectNextCasConflict = false;
      res.writeHead(409, {
        "Content-Type": "application/problem+json; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "X-E2E-Injected": "true",
      });
      res.end(JSON.stringify({
        type: "about:blank",
        title: "Conflict",
        status: 409,
        detail: "injected E2E compare-and-swap conflict",
      }));
      return;
    }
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
const ALL_ENGINE_TARGETS = [
  { name: "chrome", type: chromium, opts: { channel: "chrome", headless: true }, fallbackOpts: { headless: true }, required: true },
  {
    name: "webkit",
    type: webkit,
    opts: { headless: true },
    fallbackOpts: cachedWebkit ? { executablePath: cachedWebkit, headless: true } : null,
    required: true,
  },
  { name: "firefox", type: firefox, opts: { headless: true }, required: false },
];
const requestedEngines = new Set(
  (process.env.E2E_BROWSERS || "chrome,webkit,firefox")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
);
const ENGINE_TARGETS = ALL_ENGINE_TARGETS.filter((target) => requestedEngines.has(target.name));
if (!ENGINE_TARGETS.length) throw new Error(`No valid E2E_BROWSERS selected: ${process.env.E2E_BROWSERS}`);

function trackPage(page, errors, failedReqs) {
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const location = msg.location() || {};
    // A CAS 409 on profile-versions is an intentional, fully handled recovery path in this
    // harness. Chromium still logs the HTTP status as a resource error even when fetch() catches it.
    if (/\b409 \(Conflict\)/.test(msg.text()) && String(location.url || "").includes("/profile-versions")) return;
    errors.push(`console: ${msg.text()}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && r.headers()["x-e2e-injected"] !== "true") failedReqs.push(`${r.status()} ${r.url()}`);
  });
}

async function overflowPx(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function assertFocusVisible(page, engName, pageName) {
  const focusInfo = await page.evaluate(() => {
    const el = document.querySelector(".lc-skip-link") || document.querySelector("a,button,input,select,textarea,[tabindex]");
    if (!el) return null;
    el.focus();
    const cs = getComputedStyle(el);
    return { outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, boxShadow: cs.boxShadow };
  });
  assert.ok(focusInfo, `[${engName}] no focusable element on ${pageName}`);
  const visible = (focusInfo.outlineStyle !== "none" && parseFloat(focusInfo.outlineWidth) > 0) || focusInfo.boxShadow !== "none";
  assert.ok(visible, `[${engName}] focus ring missing on ${pageName}: ${JSON.stringify(focusInfo)}`);
}

async function checkIndexViewports(browser, engName) {
  const rows = [];
  for (const [width, height] of [[320, 700], [390, 844], [768, 1024], [1440, 960]]) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const errors = [];
    const failedReqs = [];
    trackPage(page, errors, failedReqs);
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });

    const imgOk = await page.evaluate(() => {
      const img = document.querySelector(".instrument img");
      return Boolean(img && img.complete && img.naturalWidth > 0);
    });
    assert.equal(imgOk, true, `[${engName}] armillary.jpg failed to load at ${width}px`);

    const overflow = await overflowPx(page);
    assert.ok(overflow <= 1, `[${engName}] Horizontal overflow ${overflow}px on index.html at ${width}px`);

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
    await page.reload({ waitUntil: "networkidle" });
    assert.equal(await page.getAttribute("html", "lang"), "en", `[${engName}] index locale did not persist through lc_locale`);

    assert.equal(errors.length, 0, `[${engName}] Console/page errors on index at ${width}px: ${errors.join("; ")}`);
    assert.equal(failedReqs.length, 0, `[${engName}] Failed HTTP requests on index at ${width}px: ${failedReqs.join("; ")}`);
    rows.push({ viewport: `${width}x${height}`, overflow, errors: 0 });
    await context.close();
  }
  return rows;
}

async function checkPortedPagesMatrix(browser, engName) {
  const rows = [];
  const pages = [
    { route: "/bat-dau.html", key: "bat-dau", selector: "#onboardingForm" },
    { route: "/dashboard.html", key: "dashboard", selector: "#subjectList" },
    { route: "/account.html", key: "account", selector: "#sessionList" },
    { route: "/timeline-cuoc-doi.html", key: "timeline", selector: "#timelineForm" },
  ];
  for (const [width, height] of [[320, 700], [390, 844], [768, 1024], [1440, 960]]) {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const errors = [];
    const failedReqs = [];
    trackPage(page, errors, failedReqs);
    for (const item of pages) {
      await page.goto(`${baseUrl}${item.route}`, { waitUntil: "networkidle" });
      await page.waitForSelector(item.selector, { timeout: 5000 });
      assert.ok((await page.locator('[role="status"]').count()) >= 1, `[${engName}] ${item.key} has no role=status live region`);
      const overflow = await overflowPx(page);
      assert.ok(overflow <= 1, `[${engName}] Horizontal overflow ${overflow}px on ${item.key} at ${width}px`);
      if (width === 320) {
        await assertFocusVisible(page, engName, item.key);
        await page.click("#lcMenuToggle");
        assert.equal(await page.getAttribute("#lcMenuToggle", "aria-expanded"), "true");
        await page.keyboard.press("Escape");
        assert.equal(await page.getAttribute("#lcMenuToggle", "aria-expanded"), "false");
      }
      rows.push({ page: item.key, viewport: `${width}x${height}`, overflow });
    }
    assert.equal(errors.length, 0, `[${engName}] Console/page errors in ported page matrix at ${width}px: ${errors.join("; ")}`);
    assert.equal(failedReqs.length, 0, `[${engName}] Failed HTTP requests in ported page matrix at ${width}px: ${failedReqs.join("; ")}`);
    await context.close();
  }
  return rows;
}

async function createDisposableIndexedDb(page) {
  await page.evaluate(() => new Promise((resolve, reject) => {
    const req = indexedDB.open("lc-e2e-delete-probe", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("probe");
    req.onsuccess = () => {
      req.result.close();
      resolve(true);
    };
    req.onerror = () => reject(req.error);
  }));
}

async function checkReducedMotion(browser, engName) {
  const context = await browser.newContext({ viewport: { width: 320, height: 700 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  const errors = [];
  const failedReqs = [];
  trackPage(page, errors, failedReqs);
  await page.goto(`${baseUrl}/bat-dau.html`, { waitUntil: "networkidle" });
  const motionState = await page.evaluate(() => {
    const orb = document.querySelector(".lc-orb");
    const skip = document.querySelector(".lc-skip-link");
    return {
      media: matchMedia("(prefers-reduced-motion: reduce)").matches,
      scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
      orbAnimation: orb ? getComputedStyle(orb).animationDuration : "missing",
      skipTransition: skip ? getComputedStyle(skip).transitionDuration : "missing",
    };
  });
  assert.equal(motionState.media, true, `[${engName}] reduced-motion media feature not emulated`);
  assert.equal(motionState.scrollBehavior, "auto", `[${engName}] smooth scrolling not disabled under reduced motion`);
  assert.match(motionState.orbAnimation, /^0s/, `[${engName}] decorative orb animation still active under reduced motion`);
  assert.match(motionState.skipTransition, /^0s/, `[${engName}] skip-link transition still active under reduced motion`);
  assert.equal(errors.length, 0, `[${engName}] reduced-motion page errors: ${errors.join("; ")}`);
  assert.equal(failedReqs.length, 0, `[${engName}] reduced-motion failed requests: ${failedReqs.join("; ")}`);
  await context.close();
  return motionState;
}


async function checkZoomReflow(browser, engName) {
  // 160 CSS px is the strict layout analogue of a 320px-wide screen at 200% browser zoom.
  // WCAG 2.2 reflow requires no two-dimensional scrolling for text content at that scale.
  const context = await browser.newContext({ viewport: { width: 160, height: 700 } });
  const page = await context.newPage();
  const errors = [];
  const failedReqs = [];
  trackPage(page, errors, failedReqs);
  const rows = [];
  const pages = [
    ["/", "index"],
    ["/bat-dau.html", "bat-dau"],
    ["/bao-cao-life-code.html", "report"],
    ["/dashboard.html", "dashboard"],
    ["/account.html", "account"],
    ["/timeline-cuoc-doi.html", "timeline"],
  ];
  for (const [route, key] of pages) {
    await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle" });
    const overflow = await overflowPx(page);
    assert.ok(overflow <= 1, `[${engName}] zoom-reflow horizontal overflow ${overflow}px on ${key} at 160 CSS px`);
    rows.push({ page: key, viewport: "160x700", zoom_proxy: "320px at 200%", overflow });
  }
  assert.equal(errors.length, 0, `[${engName}] zoom-reflow console/page errors: ${errors.join("; ")}`);
  assert.equal(failedReqs.length, 0, `[${engName}] zoom-reflow failed requests: ${failedReqs.join("; ")}`);
  await context.close();
  return rows;
}

async function runAccountDeletionProbe(browser, engName) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  const failedReqs = [];
  trackPage(page, errors, failedReqs);

  await page.goto(`${baseUrl}/account.html`, { waitUntil: "networkidle" });
  assert.match((await page.textContent("#subjectPicker")) || "", /Chưa có phiên|no Life Code session/i);

  const subjectId = await page.evaluate(async () => {
    const V2 = window.LIFE_CODE_V2;
    await V2.ensureSession("E2E Deletion Probe");
    const res = await V2.apiFetch("/api/v2/subjects", { method: "POST", body: {}, operation: "e2e-delete-probe-subject" });
    localStorage.setItem(V2.STORAGE_KEYS.subjectId, res.data.id);
    return res.data.id;
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("#sessionList .flow-item", { timeout: 8000 });
  assert.ok((await page.locator(`#subjectPicker button[data-subject-id='${subjectId}']`).count()) >= 1, `[${engName}] account did not render deletion-probe subject`);

  await page.click("#openDeleteModal");
  assert.equal(await page.locator("#deleteModal").evaluate((el) => !el.hidden), true);
  await page.click("#confirmDelete");
  await page.waitForFunction(() => /Trạng thái backend|Backend status/.test(document.getElementById("deletionStatus")?.textContent || ""), null, { timeout: 10000 });
  assert.equal(await page.evaluate(() => localStorage.length), 0, `[${engName}] account deletion left localStorage residue`);
  assert.equal(await page.evaluate(() => sessionStorage.length), 0, `[${engName}] account deletion left sessionStorage residue`);
  const cacheKeys = await page.evaluate(async () => ("caches" in window ? caches.keys() : []));
  assert.equal(cacheKeys.length, 0, `[${engName}] account deletion left caches: ${cacheKeys.join(",")}`);
  assert.equal(errors.length, 0, `[${engName}] account deletion probe console/page errors: ${errors.join("; ")}`);
  assert.equal(failedReqs.length, 0, `[${engName}] account deletion probe failed requests: ${failedReqs.join("; ")}`);
  await context.close();
  return { subjectId, deletionJobTracked: true, localStorageCleared: true, cachesCleared: true };
}

async function runIntegratedFlow(browser, engName) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await context.newPage();
  const pageErrors = [];
  const failedReqs = [];
  const apiResponses = [];
  trackPage(page, pageErrors, failedReqs);
  page.on("dialog", (dialog) => dialog.accept().catch(() => {}));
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

  const flow = {};

  // 1) Real onboarding path: bat-dau.html collects consent and runs the shared API v2 flow.
  await page.goto(`${baseUrl}/bat-dau.html`, { waitUntil: "networkidle" });
  await page.click("#btnFillSample");
  await page.click("#submitOnboarding");
  await page.waitForURL(/bao-cao-life-code\.html/, { timeout: 30000 });
  await page.waitForSelector("#reportOutputWrap[style*='block']", { timeout: 20000 });
  flow.onboardingRedirected = true;
  flow.onboardingStoredSubject = await page.evaluate(() => Boolean(localStorage.getItem("lc_v2_subject_id") && localStorage.getItem("lc_v2_last_report_id")));
  assert.equal(flow.onboardingStoredSubject, true);

  // 2) Report structure, provenance, disagreement path, and persistent check-ins.
  const chaptersA = await page.locator("#reportStructuredArea details").count();
  assert.equal(chaptersA, 14, `[${engName}] expected 14 report chapters`);
  const methodCardsA = await page.locator("#synthesisCards .v2-method-card").count();
  assert.equal(methodCardsA, 6, `[${engName}] expected 6 synthesis method cards`);
  const timelineCellsA = await page.locator("#timelineHighlights .v2-year-cell").count();
  assert.ok(timelineCellsA >= 6, `[${engName}] expected at least 6 timeline highlight cells`);
  const hashA = await page.textContent("#provenanceHashText");
  assert.ok(/Provenance SHA-256:|SHA-256 bảo chứng:/.test(hashA) && !hashA.includes("verified"), `[${engName}] provenance metadata missing or overclaims verification`);
  assert.equal(await page.locator("#reportDisplayArea").evaluate((el) => getComputedStyle(el).display), "none");

  await page.click("#btnDisagree");
  assert.ok((await page.textContent("#feedbackNote")).includes("user_can_disagree"));

  await page.waitForFunction(() => document.querySelectorAll("#reportActionsList input[type='checkbox']").length >= 1, null, { timeout: 12000 });
  const actionCount = await page.locator("#reportActionsList input[type='checkbox']").count();
  assert.ok(actionCount >= 1 && actionCount <= 3, `[${engName}] expected 1..3 action checkboxes, found ${actionCount}`);
  const firstAction = page.locator("#reportActionsList input[type='checkbox']").first();
  await firstAction.click();
  await page.waitForFunction(() => document.querySelector("#reportActionsList input[type='checkbox']")?.checked === true, null, { timeout: 8000 });
  await page.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem("lc_v2_checkin_mirror") || "{}")).length >= 1, null, { timeout: 8000 });

  // Reload must restore both report and check-in progress rather than keeping the tick only in DOM.
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("#reportOutputWrap[style*='block']", { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector("#reportActionsList input[type='checkbox']")?.checked === true, null, { timeout: 12000 });
  flow.checkinPersistedAfterReload = true;

  // 3) A/B profile contrast and semantic diff. Inject one CAS conflict on the first
  // sample-B profile write so the user-visible 409 recovery dialog and retry path are exercised.
  await page.click("#btnSampleB");
  injectNextCasConflict = true;
  await page.click("#btnRunV2");
  await page.waitForFunction(() => document.getElementById("conflictModal")?.hidden === false, null, { timeout: 8000 });
  assert.match((await page.textContent("#conflictModal")) || "", /phiên khác|another tab|another session/i);
  await page.click("#btnReloadLatestSave");
  await page.waitForFunction(() => document.getElementById("conflictModal")?.hidden === true, null, { timeout: 5000 });
  await page.waitForSelector("#btnShowDiff[style*='inline-block']", { timeout: 25000 });
  const hashB = await page.textContent("#provenanceHashText");
  assert.notEqual(hashA, hashB, `[${engName}] sample A/B provenance hashes must differ`);

  await page.click("#btnShowDiff");
  await page.waitForSelector("#diffPanel[style*='block']", { timeout: 5000 });
  assert.ok((await page.textContent("#diffContent")).length > 20);
  assert.ok((await page.locator("#diffContent .diff-line-add").count()) >= 1, `[${engName}] semantic diff has no visible additions`);
  assert.ok((await page.locator("#diffContent .diff-line-del").count()) >= 1, `[${engName}] semantic diff has no visible removals`);
  flow.semanticDiffOk = true;

  const reportViewports = [];
  for (const [width, height] of [[320, 700], [390, 844], [768, 1024], [1440, 960]]) {
    await page.setViewportSize({ width, height });
    const overflow = await overflowPx(page);
    assert.ok(overflow <= 1, `[${engName}] Report overflow at ${width}px: ${overflow}px`);
    reportViewports.push({ viewport: `${width}x${height}`, overflow });
  }
  await page.setViewportSize({ width: 1440, height: 960 });
  flow.reportViewports = reportViewports;

  const printMeta = await page.textContent("#printMetaText");
  assert.ok(printMeta.includes("SHA-256:") && /Date:|Ngày lập:/.test(printMeta) && /Version:|Phiên bản:/.test(printMeta), `[${engName}] print metadata incomplete`);
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  assert.equal(await page.locator("#reportStructuredArea details:not([open])").count(), 0, `[${engName}] beforeprint did not expand all report chapters`);
  await page.emulateMedia({ media: "print" });
  const printCssState = await page.evaluate(() => ({
    intake: getComputedStyle(document.getElementById("v2IntakeCard")).display,
    printMeta: getComputedStyle(document.getElementById("printMeta")).display,
    outputBackground: getComputedStyle(document.getElementById("reportOutputWrap")).backgroundColor,
  }));
  assert.equal(printCssState.intake, "none", `[${engName}] print CSS still shows intake controls`);
  assert.equal(printCssState.printMeta, "block", `[${engName}] print metadata is not visible in print media`);
  await page.emulateMedia({ media: "screen" });
  if (engName === "chrome" && typeof page.pdf === "function") {
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    assert.ok(pdf.length > 10000, `[${engName}] generated report PDF is suspiciously small (${pdf.length} bytes)`);
    flow.printPdfBytes = pdf.length;
  }
  flow.printMetadataOk = true;
  flow.printCssOk = true;

  // Consented report snapshots should exist before revocation and then be wiped below.
  await page.waitForFunction(async () => {
    if (!("caches" in window)) return true;
    const keys = await caches.keys();
    return keys.some((key) => key.startsWith("lc-consented-reports"));
  }, null, { timeout: 8000 });
  flow.consentedReportCacheCreated = true;

  // The privacy-safe shell must remain usable offline, while API traffic stays network-only.
  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), null, { timeout: 10000 });
  await context.setOffline(true);
  await page.goto(`${baseUrl}/bat-dau.html`, { waitUntil: "domcontentloaded", timeout: 10000 });
  assert.equal(await page.locator("#onboardingForm").count(), 1, `[${engName}] offline shell did not restore bat-dau intake`);
  await context.setOffline(false);
  flow.offlineShellOk = true;

  // 4) Dashboard reads real subject/profile/report state and labels data coverage.
  await page.goto(`${baseUrl}/dashboard.html`, { waitUntil: "networkidle" });
  await page.waitForSelector("#subjectList .flow-item", { timeout: 12000 });
  const subjectRows = await page.locator("#subjectList .flow-item").count();
  assert.ok(subjectRows >= 1, `[${engName}] dashboard has no subject rows`);
  const dashboardText = await page.textContent("#subjectList");
  assert.match(dashboardText, /có giờ sinh|thiếu giờ sinh|strong|partial|insufficient/i);
  await page.waitForSelector("#subjectDetail .flow-item", { timeout: 8000 });
  assert.match(await page.textContent("#subjectDetail"), /Báo cáo gần nhất|Latest report/i);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const overflow = await overflowPx(page);
    assert.ok(overflow <= 1, `[${engName}] dashboard dynamic overflow ${overflow}px at ${width}px`);
  }
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.click("[data-locale-toggle]");
  assert.equal(await page.getAttribute("html", "lang"), "en");
  assert.match((await page.textContent("#refreshDashboard")) || "", /Refresh dashboard/i);
  await page.click("[data-locale-toggle]");
  assert.equal(await page.getAttribute("html", "lang"), "vi");
  flow.dashboardBilingualToggle = true;
  flow.dashboardSubjects = subjectRows;

  // 5) Account sessions, consent history, and deletion-modal keyboard behavior.
  await page.goto(`${baseUrl}/account.html`, { waitUntil: "networkidle" });
  await page.waitForSelector("#sessionList .flow-item", { timeout: 12000 });
  const sessionRows = await page.locator("#sessionList .flow-item").count();
  const consentRows = await page.locator("#consentList .flow-item").count();
  assert.ok(sessionRows >= 1, `[${engName}] account has no session rows`);
  assert.ok(consentRows >= 1, `[${engName}] account has no consent rows`);
  await page.click("#openDeleteModal");
  assert.equal(await page.locator("#deleteModal").evaluate((el) => !el.hidden), true);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#deleteModal").evaluate((el) => el.hidden), true);
  await page.click("[data-locale-toggle]");
  assert.equal(await page.getAttribute("html", "lang"), "en");
  assert.match((await page.textContent("#logoutAll")) || "", /Log out all devices/i);
  await page.click("[data-locale-toggle]");
  assert.equal(await page.getAttribute("html", "lang"), "vi");
  flow.accountBilingualToggle = true;
  flow.accountSessions = sessionRows;
  flow.accountConsentRows = consentRows;

  // 6) Interactive real timeline and in-memory calibration.
  await page.goto(`${baseUrl}/timeline-cuoc-doi.html`, { waitUntil: "networkidle" });
  assert.equal((await page.inputValue("#timelineName")).toUpperCase(), "LAN");
  await page.click("#timelineSubmit");
  await page.waitForSelector("#timelineResults:not([hidden])", { timeout: 25000 });
  assert.equal(await page.locator("#timelineChart path").count(), 3, `[${engName}] timeline must render exactly three SVG lines`);
  assert.ok((await page.locator("#yearDetail .flow-item").count()) >= 6, `[${engName}] year detail missing multi-system cards`);
  assert.equal(await page.locator("#windowGrid > section").count(), 3, `[${engName}] expected three convergence window columns`);

  await page.locator("#yearSlider").evaluate((el) => {
    el.value = "42";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.ok((await page.textContent("#yearDetail")).includes("42"));
  await page.locator("#timelineChart").focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.inputValue("#yearSlider"), "43");
  assert.equal(await page.getAttribute("#timelineChart", "aria-valuenow"), "43");

  const chartBox = await page.locator("#timelineChart").boundingBox();
  await page.locator("#timelineChart").click({ position: { x: chartBox.width * 0.72, y: chartBox.height * 0.58 } });
  const clickedAge = Number(await page.inputValue("#yearSlider"));
  assert.ok(clickedAge > 43, `[${engName}] SVG chart click did not select a later year`);
  assert.ok((await page.textContent("#yearDetail")).includes(String(clickedAge)));

  await page.fill("#eventYear", "2015");
  await page.selectOption("#eventCategory", "crisis");
  await page.fill("#eventLabel", "E2E calibration event");
  await page.click("#addEvent");
  assert.equal(await page.locator("#eventChips .event-chip").count(), 1);
  await page.click("#recalculateWithEvents");
  await page.waitForSelector("#calibrationResult .flow-item", { timeout: 25000 });
  const calibrationText = await page.textContent("#calibrationResult");
  assert.ok(calibrationText.includes("%") && calibrationText.includes("2015"), `[${engName}] calibration result incomplete`);
  flow.timelineCalibrationOk = true;

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 960 });
    const overflow = await overflowPx(page);
    assert.ok(overflow <= 1, `[${engName}] timeline dynamic overflow ${overflow}px at ${width}px`);
  }
  await page.setViewportSize({ width: 1440, height: 960 });

  await page.click("[data-locale-toggle]");
  assert.equal(await page.getAttribute("html", "lang"), "en");
  assert.match((await page.textContent("#timelineSubmit")) || "", /Calculate/i);
  flow.timelineBilingualToggle = true;

  // 7) Restore report, prove consent revocation wipes Web Storage, Cache Storage, and IndexedDB.
  await page.goto(`${baseUrl}/bao-cao-life-code.html`, { waitUntil: "networkidle" });
  await page.waitForSelector("#reportOutputWrap[style*='block']", { timeout: 15000 });
  await createDisposableIndexedDb(page);
  const cacheKeysBefore = await page.evaluate(async () => ("caches" in window ? caches.keys() : []));
  assert.ok(cacheKeysBefore.some((key) => key.startsWith("lc-consented-reports")), `[${engName}] consented report cache missing before revoke`);

  await page.click("#btnRevokeDelete");
  await page.waitForFunction(() => document.getElementById("reportOutputWrap").style.display === "none", { timeout: 10000 });
  assert.equal(await page.evaluate(() => localStorage.getItem("lc_session_token")), null);
  assert.equal(await page.evaluate(() => localStorage.length), 0);
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  const cacheKeysAfter = await page.evaluate(async () => ("caches" in window ? caches.keys() : []));
  assert.equal(cacheKeysAfter.length, 0, `[${engName}] caches remain after revoke/delete: ${cacheKeysAfter.join(",")}`);
  const indexedDbNames = await page.evaluate(async () => {
    if (!indexedDB.databases) return [];
    return (await indexedDB.databases()).map((db) => db.name).filter(Boolean);
  });
  assert.equal(indexedDbNames.includes("lc-e2e-delete-probe"), false, `[${engName}] IndexedDB probe survived deletion`);
  flow.revokeAndDeleteClearedState = true;

  assert.ok(apiResponses.length >= 8, `[${engName}] too few v2 API responses observed: ${apiResponses.length}`);
  assert.equal(apiResponses.every((r) => r.hasNosniff), true, `[${engName}] v2 response missing nosniff`);
  assert.equal(apiResponses.some((r) => r.hasPhantomGateHeader), false, `[${engName}] phantom gate header observed`);
  assert.equal(pageErrors.length, 0, `[${engName}] integrated flow console/page errors: ${pageErrors.join("; ")}`);
  assert.equal(failedReqs.length, 0, `[${engName}] integrated flow failed HTTP requests: ${failedReqs.join("; ")}`);

  flow.apiCallsCount = apiResponses.length;
  flow.chaptersA = chaptersA;
  flow.methodCardsA = methodCardsA;
  flow.timelineCellsA = timelineCellsA;
  flow.profileA_vs_B_distinct = true;
  flow.errors = 0;
  await context.close();
  return flow;
}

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

    try {
      const viewports = await checkIndexViewports(browser, eng.name);
      const portedPages = await checkPortedPagesMatrix(browser, eng.name);
      const reducedMotion = await checkReducedMotion(browser, eng.name);
      const zoomReflow = await checkZoomReflow(browser, eng.name);
      const accountDeletionProbe = await runAccountDeletionProbe(browser, eng.name);
      const integratedFlow = await runIntegratedFlow(browser, eng.name);
      report.engines[eng.name] = {
        status: "PASS",
        viewports,
        ported_pages: portedPages,
        reduced_motion: reducedMotion,
        zoom_reflow: zoomReflow,
        account_deletion_probe: accountDeletionProbe,
        integrated_flow: integratedFlow,
        report_viewports: integratedFlow.reportViewports,
      };
    } finally {
      await browser.close();
    }
  }

  console.log(JSON.stringify({ ok: true, report }, null, 2));
} finally {
  clearInterval(queueTimer);
  server.close();
}
