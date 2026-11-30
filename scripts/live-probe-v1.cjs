#!/usr/bin/env node
"use strict";

/**
 * Machine-only live probe (no secrets / MONITOR_KEY / deploy).
 * Exit 0 when public site + API health gates pass.
 */

const SITE = process.env.LC_SITE_BASE || "https://lifecode.iai.one";
const API = process.env.LC_API_BASE || "https://life-code-api.tranhatam.workers.dev";

const SITE_PATHS = [
  "/",
  "/bat-dau",
  "/dashboard",
  "/account",
  "/monitor",
  "/engine-lab",
  "/gioi-thieu",
  "/robots.txt",
  "/sitemap.xml",
];

async function probe(url, { method = "GET", expect = [200], body } = {}) {
  const res = await fetch(url, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body,
  });
  const ok = expect.includes(res.status);
  return { url, method, status: res.status, ok, expect };
}

async function run() {
  const checks = [];

  for (const path of SITE_PATHS) {
    checks.push(await probe(`${SITE}${path}`));
  }

  checks.push(await probe(`${API}/health`, { expect: [200] }));
  checks.push(
    await probe(`${API}/api/v1/lci`, {
      method: "POST",
      expect: [200],
      body: JSON.stringify({ layers: [{ score: 70, weight: 1, confidence: 0.8 }] }),
    })
  );
  // Ops routes require MONITOR_KEY — machine gate only asserts auth wall exists.
  checks.push(await probe(`${API}/api/v1/ops/summary`, { expect: [401] }));
  checks.push(
    await probe(`${API}/api/v1/ops/alert-check`, {
      method: "POST",
      expect: [401],
      body: "{}",
    })
  );

  let failed = 0;
  for (const c of checks) {
    const mark = c.ok ? "PASS" : "FAIL";
    if (!c.ok) failed += 1;
    console.log(`${mark} ${c.method} ${c.status} ${c.url} (expect ${c.expect.join("|")})`);
  }

  if (failed > 0) {
    console.error(`live probe failed: ${failed}/${checks.length}`);
    process.exit(1);
  }

  console.log(`live probe passed: ${checks.length}/${checks.length}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
