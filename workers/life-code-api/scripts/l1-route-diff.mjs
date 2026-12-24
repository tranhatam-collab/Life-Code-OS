#!/usr/bin/env node
/**
 * BE-01: Diff 25 OpenAPI L1 operations vs v2-router route handlers.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const runtimeRoot = path.resolve(__dirname, "../../..");
// Prefer planning repo OpenAPI if present via env; else embedded snapshot of 25 ops.
const OPENAPI_CANDIDATES = [
  path.resolve(runtimeRoot, "../../docs/upgrade/2026-10-30-r3/backend/OPENAPI_L1_COMPLETE_SLICE.json"),
  path.resolve(runtimeRoot, "../docs/upgrade/2026-10-30-r3/backend/OPENAPI_L1_COMPLETE_SLICE.json"),
];

const ROUTER = path.resolve(__dirname, "../src/v2-router.mjs");

const FALLBACK_OPS = [
  ["health", "get", "/health"],
  ["methods", "get", "/methods"],
  ["login", "get", "/auth/login"],
  ["authCallback", "get", "/auth/callback"],
  ["logout", "post", "/auth/logout"],
  ["subjects", "get", "/subjects"],
  ["createSubject", "post", "/subjects"],
  ["newProfileVersion", "post", "/subjects/{subjectId}/profile-versions"],
  ["profileVersion", "get", "/subjects/{subjectId}/profile-versions/{versionId}"],
  ["newHypothesis", "post", "/subjects/{subjectId}/hypotheses"],
  ["listHypotheses", "get", "/subjects/{subjectId}/hypotheses"],
  ["consents", "get", "/subjects/{subjectId}/consents"],
  ["consentDecision", "post", "/subjects/{subjectId}/consents"],
  ["revokeGrant", "delete", "/grants/{grantId}"],
  ["createPlan", "post", "/subjects/{subjectId}/plans"],
  ["checkin", "post", "/actions/{actionId}/check-ins"],
  ["analyze", "post", "/analysis-runs"],
  ["analysisStatus", "get", "/analysis-runs/{runId}"],
  ["cancelAnalysis", "post", "/analysis-runs/{runId}/cancel"],
  ["analysisResults", "get", "/analysis-runs/{runId}/results"],
  ["createReport", "post", "/reports"],
  ["report", "get", "/reports/{reportId}"],
  ["deleteSubject", "post", "/subjects/{subjectId}/deletion-jobs"],
  ["deletionStatus", "get", "/deletion-jobs/{jobId}"],
  ["reportDiff", "get", "/reports/{reportId}/diff/{previousId}"],
];

function loadOps() {
  for (const p of OPENAPI_CANDIDATES) {
    if (fs.existsSync(p)) {
      const o = JSON.parse(fs.readFileSync(p, "utf8"));
      const ops = [];
      for (const [routePath, methods] of Object.entries(o.paths || {})) {
        for (const [m, spec] of Object.entries(methods)) {
          if (spec?.operationId) ops.push([spec.operationId, m, routePath]);
        }
      }
      return { source: p, ops };
    }
  }
  return { source: "fallback", ops: FALLBACK_OPS };
}

const routerSrc = fs.readFileSync(ROUTER, "utf8");
const { source, ops } = loadOps();

const rows = ops.map(([id, method, p]) => {
  const needles = [
    p.replace(/\{[^}]+\}/g, ""),
    p.split("/").filter(Boolean)[0],
  ].filter(Boolean);
  const present = needles.some((n) => routerSrc.includes(n)) || routerSrc.includes(id);
  return { operation_id: id, method, path: p, in_router: present };
});

const missing = rows.filter((r) => !r.in_router);
const report = {
  generated_at: new Date().toISOString(),
  openapi_source: source,
  total: rows.length,
  present: rows.filter((r) => r.in_router).length,
  missing: missing.map((m) => m.operation_id),
  rows,
};

const outDir = path.resolve(__dirname, "../tests/receipts");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "L1_ROUTE_DIFF.json");
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ ok: missing.length === 0, ...report, outPath }, null, 2));
process.exit(missing.length === 0 ? 0 : 1);
