// BE-10 / AF-22 contract suite for the 74 extended v2 operations (T1-11).
// Every operation is asserted for:
//   - unauthenticated normalization (401, or 200/503 on explicitly public surfaces)
//   - ops-credential normalization (403 for /admin/* and /operations/* without X-Ops-Token)
//   - authenticated success status + response body shape
//   - cross-user authorization (403 for non-owner / non-granted callers) where scoped
// The operation inventory mirrors docs/upgrade/backend-dev-2026-11-27/be10-schemas/OPENAPI_BE10_EXTENDED.json
// (74 typed ops; wave counts A:13 B:21 C:18 D:22; 6 commerce ops WAITING_PROVIDER).
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { createTestDatabase } from "../src/test-harness.mjs";

// ---------------------------------------------------------------------------
// Operation inventory — one row per extended operation, exactly mirroring the
// typed OpenAPI contract. `path` uses a syntactically valid dummy id so matrix
// probes reach the same normalization layer as real traffic.
// ---------------------------------------------------------------------------
const DUMMY_SUBJECT = "aaaaaaaa-bbbb-cccc-dddd";
const DUMMY_ID = "aaaaaaaa-bbbb-cccc-dddd";

const EXTENDED_OPS = [
  // Wave A — subject spine (13)
  { wave: "A", op: "catalog", method: "GET", path: "/catalog", access: "public" },
  { wave: "A", op: "getLifeDomains", method: "GET", path: "/lifetime/domains", access: "public" },
  { wave: "A", op: "methodDetail", method: "GET", path: "/methods/NUM23", access: "public" },
  { wave: "A", op: "subject", method: "GET", path: `/subjects/${DUMMY_SUBJECT}` },
  { wave: "A", op: "overview", method: "GET", path: `/subjects/${DUMMY_SUBJECT}/overview` },
  { wave: "A", op: "grants", method: "GET", path: `/subjects/${DUMMY_SUBJECT}/grants` },
  { wave: "A", op: "grant", method: "POST", path: `/subjects/${DUMMY_SUBJECT}/grants` },
  { wave: "A", op: "observations", method: "GET", path: `/subjects/${DUMMY_SUBJECT}/observations` },
  { wave: "A", op: "observation", method: "POST", path: `/subjects/${DUMMY_SUBJECT}/observations` },
  { wave: "A", op: "questionnaireResponse", method: "POST", path: `/subjects/${DUMMY_SUBJECT}/questionnaire-responses` },
  { wave: "A", op: "plans", method: "GET", path: `/subjects/${DUMMY_SUBJECT}/plans` },
  { wave: "A", op: "timeline", method: "GET", path: `/subjects/${DUMMY_SUBJECT}/timeline` },
  { wave: "A", op: "resolveHypotheses", method: "POST", path: `/subjects/${DUMMY_SUBJECT}/hypotheses/resolve` },
  // Wave B — analysis, reports, privacy (21)
  { wave: "B", op: "methodResult", method: "GET", path: `/results/${DUMMY_ID}` },
  { wave: "B", op: "jobStatus", method: "GET", path: `/jobs/${DUMMY_ID}` },
  { wave: "B", op: "compareRuns", method: "POST", path: "/analysis-runs/compare" },
  { wave: "B", op: "runTrace", method: "GET", path: `/analysis-runs/${DUMMY_ID}/trace` },
  { wave: "B", op: "runDependencies", method: "GET", path: `/analysis-runs/${DUMMY_ID}/dependencies` },
  { wave: "B", op: "claimProvenance", method: "GET", path: `/claims/${DUMMY_ID}/provenance` },
  { wave: "B", op: "createAnalysisBundle", method: "POST", path: "/analysis-bundles" },
  { wave: "B", op: "getAnalysisBundle", method: "GET", path: `/analysis-bundles/${DUMMY_ID}` },
  { wave: "B", op: "cancelAnalysisBundle", method: "POST", path: `/analysis-bundles/${DUMMY_ID}/cancel` },
  { wave: "B", op: "reports", method: "GET", path: `/subjects/${DUMMY_SUBJECT}/reports` },
  { wave: "B", op: "reportRevisions", method: "GET", path: `/reports/${DUMMY_ID}/revisions` },
  { wave: "B", op: "review", method: "POST", path: `/reports/${DUMMY_ID}/reviews` },
  { wave: "B", op: "reviewReportV2", method: "POST", path: `/reports/${DUMMY_ID}/review` },
  { wave: "B", op: "publish", method: "POST", path: `/reports/${DUMMY_ID}/publish` },
  { wave: "B", op: "withdrawReportV2", method: "POST", path: `/reports/${DUMMY_ID}/withdraw` },
  { wave: "B", op: "exportReport", method: "POST", path: `/reports/${DUMMY_ID}/exports` },
  { wave: "B", op: "downloadArtifact", method: "GET", path: `/artifacts/${DUMMY_ID}/download` },
  { wave: "B", op: "newDeletionV2", method: "POST", path: "/privacy/deletion-requests" },
  { wave: "B", op: "deletionStatusV2", method: "GET", path: `/privacy/deletion-requests/${DUMMY_ID}` },
  { wave: "B", op: "privacyExport", method: "POST", path: `/subjects/${DUMMY_SUBJECT}/data-exports` },
  { wave: "B", op: "syncOfflineBatch", method: "POST", path: `/subjects/${DUMMY_SUBJECT}/offline-batches` },
  // Wave C — method governance & symbolic compute (18)
  { wave: "C", op: "methodReleaseDraft", method: "POST", path: "/admin/method-releases", access: "ops" },
  { wave: "C", op: "operations", method: "GET", path: "/admin/operations", access: "ops" },
  { wave: "C", op: "quality", method: "GET", path: "/admin/quality", access: "ops" },
  { wave: "C", op: "freezeMethod", method: "POST", path: "/operations/method-releases/rel-test-01/freeze", access: "ops" },
  { wave: "C", op: "releaseImpact", method: "GET", path: "/operations/method-releases/rel-test-01/impact", access: "ops" },
  { wave: "C", op: "composeLifetime", method: "POST", path: "/lifetime/compose" },
  { wave: "C", op: "methodDependencies", method: "GET", path: "/methods/NUM23/dependencies" },
  { wave: "C", op: "previewMethod", method: "POST", path: "/methods/NUM23/preview" },
  { wave: "C", op: "methodTestVectors", method: "GET", path: "/methods/NUM23/test-vectors" },
  { wave: "C", op: "getMethodSourceConflicts", method: "GET", path: "/methods/NUM23/source-conflicts" },
  { wave: "C", op: "getMethodVersionHistory", method: "GET", path: "/methods/NUM23/versions" },
  { wave: "C", op: "compareNameVariants", method: "POST", path: "/names/compare" },
  { wave: "C", op: "computeBatCuc", method: "POST", path: "/numbers/bat-cuc" },
  { wave: "C", op: "getBatCucTable", method: "GET", path: "/numbers/bat-cuc/table" },
  { wave: "C", op: "compareNumberAssets", method: "POST", path: "/numbers/compare" },
  { wave: "C", op: "computeNumerologyFull", method: "POST", path: "/numbers/numerology-full" },
  { wave: "C", op: "computePsychomatrix", method: "POST", path: "/numbers/psychomatrix" },
  { wave: "C", op: "resonanceSummaryV2", method: "GET", path: `/subjects/${DUMMY_SUBJECT}/resonance/summary` },
  // Wave D — commerce, support, territory, academy (22)
  { wave: "D", op: "order", method: "POST", path: "/orders", access: "commerce" },
  { wave: "D", op: "orderStatus", method: "GET", path: "/orders/order000001", access: "commerce" },
  { wave: "D", op: "checkout", method: "POST", path: "/orders/order000001/checkout", access: "commerce" },
  { wave: "D", op: "requestRefund", method: "POST", path: "/orders/order000001/refund-requests", access: "commerce" },
  { wave: "D", op: "entitlements", method: "GET", path: "/entitlements", access: "commerce" },
  { wave: "D", op: "paymentWebhook", method: "POST", path: "/webhooks/payments/stripe", access: "webhook" },
  { wave: "D", op: "newAutomation", method: "POST", path: "/automations" },
  { wave: "D", op: "stopAutomation", method: "DELETE", path: `/automations/${DUMMY_ID}` },
  { wave: "D", op: "ticket", method: "POST", path: "/support/tickets" },
  { wave: "D", op: "ticketStatus", method: "GET", path: `/support/tickets/${DUMMY_ID}` },
  { wave: "D", op: "cases", method: "GET", path: "/practice/cases" },
  { wave: "D", op: "caseDetail", method: "GET", path: "/practice/cases/case00001" },
  { wave: "D", op: "courses", method: "GET", path: "/academy/courses" },
  { wave: "D", op: "assignment", method: "POST", path: "/academy/assignments" },
  { wave: "D", op: "verifyCertificate", method: "GET", path: "/certificates/cert000001" },
  { wave: "D", op: "organizationOverview", method: "GET", path: "/organizations/org000001/overview" },
  { wave: "D", op: "partner", method: "GET", path: "/partners/partner0001" },
  { wave: "D", op: "countryPackReview", method: "POST", path: "/admin/country-packs", access: "ops" },
  { wave: "D", op: "countryEligibility", method: "GET", path: "/country-packs/vn/eligibility" },
  { wave: "D", op: "getScopedProductEligibility", method: "GET", path: "/products/product001/eligibility" },
  { wave: "D", op: "createKnowledgeLegacyTransfer", method: "POST", path: "/legacy-transfers" },
  { wave: "D", op: "getTerritoryReleaseGates", method: "GET", path: "/territories/vn/release-gates" },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
async function session(env, name = "BE10") {
  const res = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    }),
    env
  );
  assert.equal(res.status, 200, `session/start for ${name}`);
  return res.json();
}

function auth(token) {
  return { Authorization: `Bearer ${token}`, "content-type": "application/json" };
}

function opsAuth(token) {
  return { ...auth(token), "X-Ops-Token": "test-ops-token" };
}

function api(env, method, path, { headers = {}, body } = {}) {
  const init = { method, headers };
  if (body !== undefined) init.body = typeof body === "string" ? body : JSON.stringify(body);
  return worker.fetch(new Request(`https://api.local/api/v2${path}`, init), env);
}

async function apiJson(env, method, path, opts = {}) {
  const res = await api(env, method, path, opts);
  return { status: res.status, body: await res.json(), res };
}

function assertProblemShape(body, status) {
  assert.equal(typeof body.type, "string", "problem type");
  assert.equal(typeof body.title, "string", "problem title");
  assert.equal(body.status, status, "problem status field matches http status");
  assert.equal(typeof body.detail, "string", "problem detail");
}

function coverageTracker(wave) {
  const expected = EXTENDED_OPS.filter((o) => o.wave === wave).map((o) => o.op);
  const covered = new Set();
  return {
    cover(op) {
      assert.ok(expected.includes(op), `op ${op} not in wave ${wave} inventory`);
      covered.add(op);
    },
    complete() {
      const missing = expected.filter((op) => !covered.has(op));
      assert.deepEqual(missing, [], `wave ${wave} operations missing contract assertions`);
    },
  };
}

/** Owner-scoped fixture: subject + analysis consent + profile version + completed run. */
async function subjectWithCompletedRun(env, h, { name = "Contract A", birthDate = "1990-01-01" } = {}) {
  const subRes = await api(env, "POST", "/subjects", { headers: h, body: {} });
  assert.equal(subRes.status, 201, "subject create");
  const sub = await subRes.json();
  const consent = await api(env, "POST", `/subjects/${sub.id}/consents`, {
    headers: h,
    body: { purpose: "analysis", granted: true },
  });
  assert.ok([200, 201].includes(consent.status), "consent grant");
  const pv = await api(env, "POST", `/subjects/${sub.id}/profile-versions`, {
    headers: h,
    body: { full_name: name, birth_date: birthDate },
  });
  assert.ok([200, 201].includes(pv.status), "profile version create");
  const runRes = await api(env, "POST", "/analysis-runs", {
    headers: { ...h, "X-Drain-Jobs": "1" },
    body: { subject_id: sub.id },
  });
  assert.equal(runRes.status, 201, "analysis run create+drain");
  const run = await runRes.json();
  assert.equal(run.status, "completed", "drained run completes");
  return { subject: sub, run };
}

async function reportForRun(env, h, runId) {
  const res = await api(env, "POST", "/reports", { headers: h, body: { analysis_run_id: runId } });
  assert.equal(res.status, 201, "report create");
  return res.json();
}

// ---------------------------------------------------------------------------
// Inventory integrity
// ---------------------------------------------------------------------------
test("BE-10 T1-11: inventory mirrors the typed contract — 74 ops, wave counts A13/B21/C18/D22", () => {
  assert.equal(EXTENDED_OPS.length, 74, "74 extended operations");
  const ids = EXTENDED_OPS.map((o) => `${o.method} ${o.op}`);
  assert.equal(new Set(ids).size, 74, "operation ids unique");
  const routeKeys = EXTENDED_OPS.map((o) => `${o.method} ${o.path}`);
  assert.equal(new Set(routeKeys).size, 74, "method+path pairs unique");
  const byWave = {};
  for (const o of EXTENDED_OPS) byWave[o.wave] = (byWave[o.wave] || 0) + 1;
  assert.deepEqual(byWave, { A: 13, B: 21, C: 18, D: 22 });
  const commerce = EXTENDED_OPS.filter((o) => o.access === "commerce" || o.access === "webhook");
  assert.equal(commerce.length, 6, "6 commerce ops in WAITING_PROVIDER state");
  const opsOnly = EXTENDED_OPS.filter((o) => o.access === "ops");
  assert.equal(opsOnly.length, 6, "6 ops-credential-gated operations");
});

// ---------------------------------------------------------------------------
// 401/403 normalization matrix across all 74 operations
// ---------------------------------------------------------------------------
test("BE-10 T1-11: unauthenticated normalization — public surfaces open, everything else 401", async () => {
  const { env } = createTestDatabase();
  const failures = [];
  for (const op of EXTENDED_OPS) {
    const init = { method: op.method };
    if (op.method === "POST" || op.method === "DELETE") {
      init.headers = { "content-type": "application/json" };
      if (op.method === "POST") init.body = "{}";
    }
    const res = await worker.fetch(new Request(`https://api.local/api/v2${op.path}`, init), env);
    if (op.access === "public") {
      if (res.status !== 200) failures.push(`${op.op}: public expected 200 got ${res.status}`);
    } else if (op.access === "webhook") {
      // Webhooks are intentionally unauthenticated but cannot execute without a provider.
      if (res.status !== 503) failures.push(`${op.op}: webhook expected 503 got ${res.status}`);
    } else {
      if (res.status !== 401) failures.push(`${op.op}: expected 401 got ${res.status}`);
      const body = await res.json().catch(() => null);
      if (body && body.status !== 401) failures.push(`${op.op}: problem body status mismatch`);
    }
  }
  assert.deepEqual(failures, [], "unauthenticated normalization mismatches");
});

test("BE-10 T1-11: ops-credential normalization — /admin/* and /operations/* reject plain user sessions with 403", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "NotOps");
  const h = auth(s.session_token);
  const failures = [];
  for (const op of EXTENDED_OPS.filter((o) => o.access === "ops")) {
    const res = await api(env, op.method, op.path, { headers: h, body: op.method === "POST" ? {} : undefined });
    if (res.status !== 403) failures.push(`${op.op}: expected 403 without ops token got ${res.status}`);
    const body = await res.json().catch(() => null);
    if (body) assertProblemShape(body, 403);
  }
  assert.deepEqual(failures, [], "ops normalization mismatches");
});

// ---------------------------------------------------------------------------
// Wave A — subject spine (13 ops)
// ---------------------------------------------------------------------------
test("BE-10 Wave A: subject spine contracts — status, body shape, owner authz", async () => {
  const { env } = createTestDatabase();
  const cover = coverageTracker("A");
  const owner = await session(env, "WaveAOwner");
  const other = await session(env, "WaveAOther");
  const h = auth(owner.session_token);
  const oh = auth(other.session_token);

  // catalog (public)
  const catalog = await apiJson(env, "GET", "/catalog");
  assert.equal(catalog.status, 200);
  assert.ok(Array.isArray(catalog.body.catalog), "catalog array");
  assert.ok(catalog.body.catalog.length >= 1, "catalog non-empty");
  assert.deepEqual(catalog.body.locales, ["vi", "en"]);
  assert.equal(typeof catalog.body.catalog[0].id, "string");
  cover.cover("catalog");

  // lifetime/domains (public)
  const domains = await apiJson(env, "GET", "/lifetime/domains");
  assert.equal(domains.status, 200);
  assert.ok(Array.isArray(domains.body.domains) && domains.body.domains.length >= 4);
  assert.equal(typeof domains.body.domains[0].id, "string");
  cover.cover("getLifeDomains");

  // methods/{methodId} (public)
  const detail = await apiJson(env, "GET", "/methods/NUM23");
  assert.equal(detail.status, 200);
  assert.equal(typeof detail.body.method, "object");
  assert.ok(["NUM23"].includes(detail.body.method.id || detail.body.method.method_id));
  const missing = await api(env, "GET", "/methods/NO_SUCH_METHOD");
  assert.equal(missing.status, 404, "unknown method 404");
  cover.cover("methodDetail");

  // fixture subject
  const subRes = await api(env, "POST", "/subjects", { headers: h, body: {} });
  const sub = await subRes.json();

  // subject detail
  const subGet = await apiJson(env, "GET", `/subjects/${sub.id}`, { headers: h });
  assert.equal(subGet.status, 200);
  for (const key of ["id", "tenant_id", "owner_user_id", "status", "created_at"]) {
    assert.ok(key in subGet.body, `subject body has ${key}`);
  }
  assert.equal((await api(env, "GET", `/subjects/${sub.id}`, { headers: oh })).status, 403, "foreign subject read 403");
  cover.cover("subject");

  // overview
  const overview = await apiJson(env, "GET", `/subjects/${sub.id}/overview`, { headers: h });
  assert.equal(overview.status, 200);
  assert.equal(overview.body.subject_id, sub.id);
  assert.equal(typeof overview.body.profile_versions, "number");
  assert.equal(typeof overview.body.analysis_runs, "number");
  assert.equal((await api(env, "GET", `/subjects/${sub.id}/overview`, { headers: oh })).status, 403);
  cover.cover("overview");

  // grants POST then GET
  const future = new Date(Date.now() + 3600e3).toISOString();
  const grantRes = await apiJson(env, "POST", `/subjects/${sub.id}/grants`, {
    headers: h,
    body: { user_id: other.user_id, resource: "report", action: "read", expires_at: future, purpose: "qa-review" },
  });
  assert.equal(grantRes.status, 201);
  assert.equal(typeof grantRes.body.id, "string");
  assert.equal(grantRes.body.expires_at, future);
  const grantNoExpiry = await api(env, "POST", `/subjects/${sub.id}/grants`, {
    headers: h,
    body: { user_id: other.user_id, resource: "report", action: "read" },
  });
  assert.equal(grantNoExpiry.status, 400, "grant without expires_at rejected");
  const grantForeign = await api(env, "POST", `/subjects/${sub.id}/grants`, {
    headers: oh,
    body: { user_id: other.user_id, resource: "report", action: "read", expires_at: future },
  });
  assert.equal(grantForeign.status, 403, "non-owner cannot grant");
  cover.cover("grant");

  const grants = await apiJson(env, "GET", `/subjects/${sub.id}/grants`, { headers: h });
  assert.equal(grants.status, 200);
  assert.ok(Array.isArray(grants.body.grants));
  assert.ok(grants.body.grants.some((g) => g.user_id === other.user_id && g.resource === "report"));
  assert.equal((await api(env, "GET", `/subjects/${sub.id}/grants`, { headers: oh })).status, 403);
  cover.cover("grants");

  // observations POST then GET
  const obsRes = await apiJson(env, "POST", `/subjects/${sub.id}/observations`, {
    headers: h,
    body: { kind: "note", payload: { text: "first observation" } },
  });
  assert.equal(obsRes.status, 201);
  assert.equal(typeof obsRes.body.id, "string");
  const obsNested = await api(env, "POST", `/subjects/${sub.id}/observations`, {
    headers: h,
    body: { kind: "note", payload: { nested: { deep: true } } },
  });
  assert.equal(obsNested.status, 400, "nested observation payload rejected");
  const obsForeign = await api(env, "POST", `/subjects/${sub.id}/observations`, {
    headers: oh,
    body: { kind: "note", payload: { text: "intruder" } },
  });
  assert.equal(obsForeign.status, 403, "foreign observation write 403");
  cover.cover("observation");

  const obsList = await apiJson(env, "GET", `/subjects/${sub.id}/observations`, { headers: h });
  assert.equal(obsList.status, 200);
  assert.ok(Array.isArray(obsList.body.observations));
  assert.ok(obsList.body.observations.some((o) => o.kind === "note" && o.payload?.text === "first observation"));
  assert.equal((await api(env, "GET", `/subjects/${sub.id}/observations`, { headers: oh })).status, 403);
  cover.cover("observations");

  // questionnaire-responses
  const qRes = await apiJson(env, "POST", `/subjects/${sub.id}/questionnaire-responses`, {
    headers: h,
    body: { instrument_id: "k17-screen", answers: { q1: 3, q2: "stable" } },
  });
  assert.equal(qRes.status, 201);
  assert.equal(typeof qRes.body.id, "string");
  const qForeign = await api(env, "POST", `/subjects/${sub.id}/questionnaire-responses`, {
    headers: oh,
    body: { answers: { q1: 1 } },
  });
  assert.equal(qForeign.status, 403);
  const qNested = await api(env, "POST", `/subjects/${sub.id}/questionnaire-responses`, {
    headers: h,
    body: { answers: { q1: { nested: true } } },
  });
  assert.equal(qNested.status, 400, "nested answers rejected");
  cover.cover("questionnaireResponse");

  // plans
  await api(env, "POST", `/subjects/${sub.id}/plans`, {
    headers: h,
    body: { title: "90-day plan", milestones: [{ title: "week 1" }] },
  });
  const plans = await apiJson(env, "GET", `/subjects/${sub.id}/plans`, { headers: h });
  assert.equal(plans.status, 200);
  assert.ok(Array.isArray(plans.body.plans));
  assert.equal((await api(env, "GET", `/subjects/${sub.id}/plans`, { headers: oh })).status, 403);
  cover.cover("plans");

  // timeline
  const timeline = await apiJson(env, "GET", `/subjects/${sub.id}/timeline`, { headers: h });
  assert.equal(timeline.status, 200);
  assert.equal(timeline.body.subject_id, sub.id);
  assert.ok(Array.isArray(timeline.body.events));
  assert.equal((await api(env, "GET", `/subjects/${sub.id}/timeline`, { headers: oh })).status, 403);
  cover.cover("timeline");

  // hypotheses/resolve — needs an existing hypothesis on the subject
  const hypRes = await api(env, "POST", `/subjects/${sub.id}/hypotheses`, {
    headers: h,
    body: { label: "birth time noon", birth_date: "1990-01-01", confidence: 0.5 },
  });
  assert.equal(hypRes.status, 201);
  const hyp = await hypRes.json();
  const resolve = await apiJson(env, "POST", `/subjects/${sub.id}/hypotheses/resolve`, {
    headers: h,
    body: { hypothesis_id: hyp.id, note: "confirmed by document" },
  });
  assert.equal(resolve.status, 200);
  assert.equal(resolve.body.resolved, hyp.id);
  assert.equal(resolve.body.status, "resolved");
  const resolveMissing = await api(env, "POST", `/subjects/${sub.id}/hypotheses/resolve`, {
    headers: h,
    body: {},
  });
  assert.equal(resolveMissing.status, 400, "hypothesis_id required");
  const resolveForeign = await api(env, "POST", `/subjects/${sub.id}/hypotheses/resolve`, {
    headers: oh,
    body: { hypothesis_id: hyp.id },
  });
  assert.equal(resolveForeign.status, 403, "only owner may resolve");
  cover.cover("resolveHypotheses");

  cover.complete();
});

// ---------------------------------------------------------------------------
// Wave B — analysis, reports, privacy (21 ops)
// ---------------------------------------------------------------------------
test("BE-10 Wave B: analysis/report/privacy contracts — status, body shape, subject authz", async () => {
  const { env, sqlite } = createTestDatabase();
  const cover = coverageTracker("B");
  const owner = await session(env, "WaveBOwner");
  const other = await session(env, "WaveBOther");
  const h = auth(owner.session_token);
  const oh = auth(other.session_token);

  const { subject: sub, run } = await subjectWithCompletedRun(env, h);
  const run2 = (
    await (
      await api(env, "POST", "/analysis-runs", {
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: { subject_id: sub.id },
      })
    ).json()
  );
  assert.equal(run2.status, "completed");

  // GET /results/{resultId}
  const results = await apiJson(env, "GET", `/results/${run.id}`, { headers: h });
  assert.equal(results.status, 200);
  assert.equal(results.body.id, run.id);
  assert.equal(results.body.status, "completed");
  assert.ok(results.body.results && typeof results.body.results === "object", "results envelope object");
  assert.equal((await api(env, "GET", `/results/${run.id}`, { headers: oh })).status, 403);
  cover.cover("methodResult");

  // GET /jobs/{jobId} — lookup by run id; lease internals must not leak
  const job = await apiJson(env, "GET", `/jobs/${run.id}`, { headers: h });
  assert.equal(job.status, 200);
  assert.equal(job.body.run_id, run.id);
  assert.equal(typeof job.body.status, "string");
  assert.ok(!("lease_owner" in job.body), "lease internals redacted");
  assert.ok(!("payload_json" in job.body), "payload internals redacted");
  assert.equal((await api(env, "GET", `/jobs/${run.id}`, { headers: oh })).status, 403);
  cover.cover("jobStatus");

  // POST /analysis-runs/compare — two runs of the same subject
  const cmp = await apiJson(env, "POST", "/analysis-runs/compare", {
    headers: h,
    body: { left_run_id: run.id, right_run_id: run2.id },
  });
  assert.equal(cmp.status, 200);
  assert.equal(typeof cmp.body.compare_id, "string");
  assert.ok(cmp.body.diff && typeof cmp.body.diff === "object");
  assert.equal(typeof cmp.body.diff.status_changed, "boolean");
  assert.ok(Array.isArray(cmp.body.diff.methods.left));
  assert.equal(typeof cmp.body.diff.claims.delta, "number");
  const cmpMissing = await api(env, "POST", "/analysis-runs/compare", { headers: h, body: {} });
  assert.equal(cmpMissing.status, 400, "compare requires both run ids");
  const cmpForeign = await api(env, "POST", "/analysis-runs/compare", {
    headers: oh,
    body: { left_run_id: run.id, right_run_id: run2.id },
  });
  assert.equal(cmpForeign.status, 403);
  cover.cover("compareRuns");

  // GET /analysis-runs/{runId}/trace
  const trace = await apiJson(env, "GET", `/analysis-runs/${run.id}/trace`, { headers: h });
  assert.equal(trace.status, 200);
  assert.equal(trace.body.run_id, run.id);
  assert.ok(Array.isArray(trace.body.trace) && trace.body.trace.length >= 1);
  assert.ok(trace.body.trace.every((t) => typeof t.event === "string" && typeof t.status === "string"));
  assert.equal((await api(env, "GET", `/analysis-runs/${run.id}/trace`, { headers: oh })).status, 403);
  cover.cover("runTrace");

  // GET /analysis-runs/{runId}/dependencies
  const deps = await apiJson(env, "GET", `/analysis-runs/${run.id}/dependencies`, { headers: h });
  assert.equal(deps.status, 200);
  assert.equal(deps.body.run_id, run.id);
  assert.ok(deps.body.dependencies?.profile_version_id, "profile version dependency recorded");
  assert.equal(deps.body.dependencies?.consent?.purpose, "analysis");
  assert.equal((await api(env, "GET", `/analysis-runs/${run.id}/dependencies`, { headers: oh })).status, 403);
  cover.cover("runDependencies");

  // GET /claims/{claimId}/provenance
  const claim = sqlite.prepare("SELECT id FROM claim_graph_entries WHERE run_id = ? LIMIT 1").get(run.id);
  assert.ok(claim?.id, "drained run writes claim graph entries");
  const prov = await apiJson(env, "GET", `/claims/${claim.id}/provenance`, { headers: h });
  assert.equal(prov.status, 200);
  assert.equal(prov.body.claim_id, claim.id);
  assert.ok(prov.body.claim && typeof prov.body.claim.statement === "string");
  assert.equal((await api(env, "GET", `/claims/${claim.id}/provenance`, { headers: oh })).status, 403);
  cover.cover("claimProvenance");

  // POST /analysis-bundles + GET + cancel
  const bundle = await apiJson(env, "POST", "/analysis-bundles", {
    headers: h,
    body: { subject_id: sub.id, run_ids: [run.id, run2.id] },
  });
  assert.equal(bundle.status, 202);
  assert.equal(bundle.body.status, "queued");
  assert.equal(bundle.body.run_count, 2);
  const bundleEmpty = await api(env, "POST", "/analysis-bundles", {
    headers: h,
    body: { subject_id: sub.id, run_ids: [] },
  });
  assert.equal(bundleEmpty.status, 400, "run_ids must contain 1–20 ids");
  const bundleForeign = await api(env, "POST", "/analysis-bundles", {
    headers: oh,
    body: { subject_id: sub.id, run_ids: [run.id] },
  });
  assert.equal(bundleForeign.status, 403);
  cover.cover("createAnalysisBundle");

  const bundleGet = await apiJson(env, "GET", `/analysis-bundles/${bundle.body.id}`, { headers: h });
  assert.equal(bundleGet.status, 200);
  assert.equal(bundleGet.body.id, bundle.body.id);
  assert.deepEqual(bundleGet.body.run_ids, [run.id, run2.id]);
  assert.equal((await api(env, "GET", `/analysis-bundles/${bundle.body.id}`, { headers: oh })).status, 403);
  cover.cover("getAnalysisBundle");

  const cancel = await apiJson(env, "POST", `/analysis-bundles/${bundle.body.id}/cancel`, { headers: h, body: {} });
  assert.equal(cancel.status, 200);
  assert.equal(cancel.body.status, "cancelled");
  const cancelAgain = await apiJson(env, "POST", `/analysis-bundles/${bundle.body.id}/cancel`, { headers: h, body: {} });
  assert.equal(cancelAgain.status, 200);
  assert.equal(cancelAgain.body.idempotent, true, "cancel is idempotent");
  cover.cover("cancelAnalysisBundle");

  // Report fixture
  const rep = await reportForRun(env, h, run.id);

  // GET /subjects/{subjectId}/reports
  const subReports = await apiJson(env, "GET", `/subjects/${sub.id}/reports`, { headers: h });
  assert.equal(subReports.status, 200);
  assert.ok(Array.isArray(subReports.body.reports));
  assert.ok(subReports.body.reports.some((r) => r.id === rep.id));
  assert.equal((await api(env, "GET", `/subjects/${sub.id}/reports`, { headers: oh })).status, 403);
  cover.cover("reports");

  // POST /reports/{reportId}/reviews — review note on the report
  const review = await apiJson(env, "POST", `/reports/${rep.id}/reviews`, {
    headers: h,
    body: { decision: "approve", notes: "contract review" },
  });
  assert.equal(review.status, 201);
  assert.equal(typeof review.body.id, "string");
  const reviewBadDecision = await api(env, "POST", `/reports/${rep.id}/reviews`, {
    headers: h,
    body: { decision: "sometimes" },
  });
  assert.equal(reviewBadDecision.status, 400, "decision enum enforced");
  const reviewForeign = await api(env, "POST", `/reports/${rep.id}/reviews`, { headers: oh, body: {} });
  assert.equal(reviewForeign.status, 403);
  cover.cover("review");

  // GET /reports/{reportId}/revisions
  const revisions = await apiJson(env, "GET", `/reports/${rep.id}/revisions`, { headers: h });
  assert.equal(revisions.status, 200);
  assert.equal(revisions.body.report_id, rep.id);
  assert.ok(Array.isArray(revisions.body.revisions) && revisions.body.revisions.length >= 1);
  assert.ok(revisions.body.revisions.some((r) => r.id === rep.id));
  assert.equal((await api(env, "GET", `/reports/${rep.id}/revisions`, { headers: oh })).status, 403);
  cover.cover("reportRevisions");

  // POST /reports/{reportId}/review — draft → in_review (owner only)
  const toReview = await apiJson(env, "POST", `/reports/${rep.id}/review`, { headers: h, body: {} });
  assert.equal(toReview.status, 200);
  assert.equal(toReview.body.status, "in_review");
  const reviewForeignOwner = await api(env, "POST", `/reports/${rep.id}/review`, { headers: oh, body: {} });
  assert.equal(reviewForeignOwner.status, 403, "non-owner cannot move to review");
  cover.cover("reviewReportV2");

  // POST /reports/{reportId}/exports — signed export contract (T1-10)
  const exportRes = await apiJson(env, "POST", `/reports/${rep.id}/exports`, {
    headers: h,
    body: { format: "markdown" },
  });
  assert.equal(exportRes.status, 201);
  assert.equal(exportRes.body.status, "ready");
  assert.equal(typeof exportRes.body.artifact_id, "string");
  assert.equal(typeof exportRes.body.token, "string");
  assert.ok(exportRes.body.token.startsWith("lce1."), "compact signed token");
  assert.equal(exportRes.body.ttl_seconds, 900, "15-minute bounded ttl");
  assert.equal(typeof exportRes.body.artifact_download_url, "string");
  assert.equal(typeof exportRes.body.export_download_url, "string");
  const exportBadFormat = await api(env, "POST", `/reports/${rep.id}/exports`, {
    headers: h,
    body: { format: "pdf" },
  });
  assert.equal(exportBadFormat.status, 400, "format enum enforced");
  const exportForeign = await api(env, "POST", `/reports/${rep.id}/exports`, { headers: oh, body: {} });
  assert.equal(exportForeign.status, 403);
  cover.cover("exportReport");

  // GET /artifacts/{artifactId}/download — authenticated owner stream
  const dl = await api(env, "GET", `/artifacts/${exportRes.body.artifact_id}/download`, { headers: h });
  assert.equal(dl.status, 200);
  assert.match(dl.headers.get("content-type") || "", /text\/markdown/);
  assert.match(dl.headers.get("content-disposition") || "", /attachment/);
  const dlBody = await dl.text();
  assert.ok(dlBody.length > 0, "artifact body streamed");
  assert.equal((await api(env, "GET", `/artifacts/${exportRes.body.artifact_id}/download`, { headers: oh })).status, 403);
  cover.cover("downloadArtifact");

  // POST /reports/{reportId}/publish — owner only
  const publishForeign = await api(env, "POST", `/reports/${rep.id}/publish`, { headers: oh, body: {} });
  assert.equal(publishForeign.status, 403, "non-owner cannot publish");
  const publish = await apiJson(env, "POST", `/reports/${rep.id}/publish`, { headers: h, body: {} });
  assert.equal(publish.status, 200);
  assert.equal(publish.body.status, "published");
  const publishAgain = await apiJson(env, "POST", `/reports/${rep.id}/publish`, { headers: h, body: {} });
  assert.equal(publishAgain.status, 200);
  assert.equal(publishAgain.body.idempotent, true, "publish idempotent");
  cover.cover("publish");

  // POST /reports/{reportId}/withdraw — owner only; revokes exports
  const withdrawForeign = await api(env, "POST", `/reports/${rep.id}/withdraw`, { headers: oh, body: {} });
  assert.equal(withdrawForeign.status, 403, "non-owner cannot withdraw");
  const withdraw = await apiJson(env, "POST", `/reports/${rep.id}/withdraw`, { headers: h, body: {} });
  assert.equal(withdraw.status, 200);
  assert.equal(withdraw.body.status, "withdrawn");
  cover.cover("withdrawReportV2");

  // Post-withdrawal invariants: lifecycle closed, artifact gone
  const exportAfterWithdraw = await api(env, "POST", `/reports/${rep.id}/exports`, { headers: h, body: {} });
  assert.equal(exportAfterWithdraw.status, 409, "withdrawn report cannot be exported");
  const dlAfterWithdraw = await api(env, "GET", `/artifacts/${exportRes.body.artifact_id}/download`, { headers: h });
  assert.equal(dlAfterWithdraw.status, 410, "withdrawn report artifact is gone");
  const reviewAfterWithdraw = await api(env, "POST", `/reports/${rep.id}/review`, { headers: h, body: {} });
  assert.equal(reviewAfterWithdraw.status, 409, "withdrawn report immutable");

  // POST /privacy/deletion-requests + GET (owner-only chain)
  const delReq = await apiJson(env, "POST", "/privacy/deletion-requests", {
    headers: h,
    body: { subject_id: sub.id },
  });
  assert.equal(delReq.status, 202);
  assert.equal(delReq.body.status, "pending");
  assert.equal(typeof delReq.body.id, "string");
  const delForeign = await api(env, "POST", "/privacy/deletion-requests", {
    headers: oh,
    body: { subject_id: sub.id },
  });
  assert.equal(delForeign.status, 403);
  cover.cover("newDeletionV2");

  const delStatus = await apiJson(env, "GET", `/privacy/deletion-requests/${delReq.body.id}`, { headers: h });
  assert.equal(delStatus.status, 200);
  assert.equal(delStatus.body.id, delReq.body.id);
  assert.equal(delStatus.body.subject_id, sub.id);
  assert.equal(typeof delStatus.body.status, "string");
  assert.equal((await api(env, "GET", `/privacy/deletion-requests/${delReq.body.id}`, { headers: oh })).status, 403);
  cover.cover("deletionStatusV2");

  // POST /subjects/{subjectId}/data-exports
  const dataExport = await apiJson(env, "POST", `/subjects/${sub.id}/data-exports`, {
    headers: h,
    body: { format: "json", reason: "contract test" },
  });
  assert.equal(dataExport.status, 202);
  assert.equal(dataExport.body.status, "queued");
  assert.equal(dataExport.body.subject_id, sub.id);
  const dataExportBad = await api(env, "POST", `/subjects/${sub.id}/data-exports`, {
    headers: h,
    body: { format: "exe" },
  });
  assert.equal(dataExportBad.status, 400, "format enum enforced");
  const dataExportForeign = await api(env, "POST", `/subjects/${sub.id}/data-exports`, { headers: oh, body: {} });
  assert.equal(dataExportForeign.status, 403);
  cover.cover("privacyExport");

  // POST /subjects/{subjectId}/offline-batches
  const offline = await apiJson(env, "POST", `/subjects/${sub.id}/offline-batches`, {
    headers: h,
    body: { items: [{ op: "note", text: "offline entry" }] },
  });
  assert.equal(offline.status, 202);
  assert.equal(offline.body.status, "accepted");
  assert.equal(offline.body.item_count, 1);
  const offlineBad = await api(env, "POST", `/subjects/${sub.id}/offline-batches`, {
    headers: h,
    body: { items: "not-an-array" },
  });
  assert.equal(offlineBad.status, 400);
  const offlineForeign = await api(env, "POST", `/subjects/${sub.id}/offline-batches`, {
    headers: oh,
    body: { items: [{ op: "x" }] },
  });
  assert.equal(offlineForeign.status, 403);
  cover.cover("syncOfflineBatch");

  cover.complete();
});

// ---------------------------------------------------------------------------
// Wave C — method governance & symbolic compute (18 ops)
// ---------------------------------------------------------------------------
test("BE-10 Wave C: governance/compute contracts — status, body shape, ops authz", async () => {
  const { env, sqlite } = createTestDatabase();
  const cover = coverageTracker("C");
  const owner = await session(env, "WaveCOwner");
  const h = auth(owner.session_token);
  const ops = opsAuth(owner.session_token);

  // POST /admin/method-releases — ops-only draft ack
  const release = await apiJson(env, "POST", "/admin/method-releases", {
    headers: ops,
    body: { method_id: "NUM23", note: "contract draft" },
  });
  assert.equal(release.status, 201);
  assert.equal(release.body.status, "draft");
  assert.equal(release.body.method_id, "NUM23");
  assert.equal(release.body.persisted, false, "honest non-persistence marker");
  const releaseUnknownMethod = await api(env, "POST", "/admin/method-releases", {
    headers: ops,
    body: { method_id: "NO_SUCH_METHOD" },
  });
  assert.equal(releaseUnknownMethod.status, 404);
  cover.cover("methodReleaseDraft");

  // GET /admin/operations — real sourced queue counts
  const operations = await apiJson(env, "GET", "/admin/operations", { headers: ops });
  assert.equal(operations.status, 200);
  assert.equal(typeof operations.body.queues.analysis_outbox.queued, "number");
  assert.equal(typeof operations.body.queues.analysis_outbox.leased, "number");
  assert.equal(typeof operations.body.queues.deletion_jobs_open, "number");
  const queuedRows = sqlite.prepare("SELECT COUNT(*) AS c FROM analysis_jobs_outbox WHERE status = 'queued'").get().c;
  assert.equal(operations.body.queues.analysis_outbox.queued, queuedRows, "queue count matches sourced query");
  cover.cover("operations");

  // GET /admin/quality — wire-required keys; counts are sourced, not static
  const quality = await apiJson(env, "GET", "/admin/quality", { headers: ops });
  assert.equal(quality.status, 200);
  for (const key of ["status", "open_findings", "release_status", "sources"]) {
    assert.ok(key in quality.body, `quality body has required key ${key}`);
  }
  assert.equal(typeof quality.body.sources.analysis_runs_failed, "number");
  assert.equal(typeof quality.body.sources.deletion_jobs_failed, "number");
  assert.equal(
    quality.body.open_findings,
    quality.body.sources.analysis_runs_failed + quality.body.sources.deletion_jobs_failed,
    "open_findings is the sum of sourced counts"
  );
  cover.cover("quality");

  // POST /operations/method-releases/{releaseId}/freeze — ack, ops-only
  const freeze = await apiJson(env, "POST", "/operations/method-releases/rel-contract-1/freeze", {
    headers: ops,
    body: { reason: "contract freeze" },
  });
  assert.equal(freeze.status, 200);
  assert.equal(freeze.body.release_id, "rel-contract-1");
  assert.equal(freeze.body.status, "frozen_ack");
  assert.equal(freeze.body.persisted, false);
  cover.cover("freezeMethod");

  // GET /operations/method-releases/{releaseId}/impact — withheld, NOT_CHECKED
  const impact = await apiJson(env, "GET", "/operations/method-releases/rel-contract-1/impact", { headers: ops });
  assert.equal(impact.status, 200);
  assert.equal(impact.body.estimate_status, "NOT_CHECKED");
  assert.equal(impact.body.impacted_subjects, null, "no fabricated impact counts");
  assert.equal(impact.body.impacted_reports, null);
  cover.cover("releaseImpact");

  // POST /lifetime/compose
  const compose = await apiJson(env, "POST", "/lifetime/compose", {
    headers: h,
    body: { full_name: "An Nguyen", birth_date: "1990-01-01" },
  });
  assert.equal(compose.status, 200);
  assert.deepEqual(compose.body.methods, ["NUM23", "BAT_CUC"]);
  assert.ok(compose.body.num23?.life_path != null, "num23 component present");
  assert.ok(compose.body.bat_cuc?.total_segments != null, "bat_cuc summary present");
  const composeBad = await api(env, "POST", "/lifetime/compose", {
    headers: h,
    body: { full_name: "An Nguyen", birth_date: "1990-02-30" },
  });
  assert.equal(composeBad.status, 400, "invalid real date rejected");
  cover.cover("composeLifetime");

  // GET /methods/{methodId}/dependencies
  const methodDeps = await apiJson(env, "GET", "/methods/NUM23/dependencies", { headers: h });
  assert.equal(methodDeps.status, 200);
  assert.equal(methodDeps.body.method_id, "NUM23");
  assert.ok(Array.isArray(methodDeps.body.dependencies));
  cover.cover("methodDependencies");

  // POST /methods/{methodId}/preview
  const preview = await apiJson(env, "POST", "/methods/NUM23/preview", {
    headers: h,
    body: { input: { full_name: "An Nguyen", birth_date: "1990-01-01" } },
  });
  assert.equal(preview.status, 200);
  assert.equal(preview.body.method_id, "NUM23");
  assert.ok(preview.body.preview && typeof preview.body.preview === "object");
  const previewNoInput = await api(env, "POST", "/methods/NUM23/preview", { headers: h, body: {} });
  assert.equal(previewNoInput.status, 400, "preview requires explicit input object");
  const preview404 = await api(env, "POST", "/methods/NO_SUCH/preview", {
    headers: h,
    body: { input: {} },
  });
  assert.equal(preview404.status, 404);
  cover.cover("previewMethod");

  // GET /methods/{methodId}/test-vectors
  const vectors = await apiJson(env, "GET", "/methods/NUM23/test-vectors", { headers: h });
  assert.equal(vectors.status, 200);
  assert.ok(Array.isArray(vectors.body.vectors) && vectors.body.vectors.length >= 1);
  cover.cover("methodTestVectors");

  // GET /methods/{method_id}/source-conflicts
  const conflicts = await apiJson(env, "GET", "/methods/NUM23/source-conflicts", { headers: h });
  assert.equal(conflicts.status, 200);
  assert.equal(conflicts.body.method_id, "NUM23");
  assert.ok(Array.isArray(conflicts.body.conflicts));
  cover.cover("getMethodSourceConflicts");

  // GET /methods/{method_id}/versions
  const versions = await apiJson(env, "GET", "/methods/NUM23/versions", { headers: h });
  assert.equal(versions.status, 200);
  assert.ok(Array.isArray(versions.body.versions) && versions.body.versions.length >= 1);
  assert.equal(versions.body.versions[0].id, "2026.2.0");
  assert.equal(versions.body.versions[0].status, "active");
  cover.cover("getMethodVersionHistory");

  // POST /names/compare
  const names = await apiJson(env, "POST", "/names/compare", {
    headers: h,
    body: { left: "An Nguyen", right: "An Tran", birth_date: "1990-05-15" },
  });
  assert.equal(names.status, 200);
  assert.equal(names.body.method_id, "NUM23");
  assert.equal(typeof names.body.same_destiny, "boolean");
  assert.ok(names.body.left?.destiny_expression != null);
  const namesBad = await api(env, "POST", "/names/compare", {
    headers: h,
    body: { left: "An Nguyen", right: "An Tran", birth_date: "not-a-date" },
  });
  assert.equal(namesBad.status, 400);
  cover.cover("compareNameVariants");

  // POST /numbers/bat-cuc
  const batCuc = await apiJson(env, "POST", "/numbers/bat-cuc", {
    headers: h,
    body: { digits: "19900101" },
  });
  assert.equal(batCuc.status, 200);
  assert.ok(batCuc.body.result && typeof batCuc.body.result === "object");
  const batCucBad = await api(env, "POST", "/numbers/bat-cuc", { headers: h, body: { digits: "" } });
  assert.equal(batCucBad.status, 400, "digits required");
  cover.cover("computeBatCuc");

  // GET /numbers/bat-cuc/table
  const table = await apiJson(env, "GET", "/numbers/bat-cuc/table", { headers: h });
  assert.equal(table.status, 200);
  assert.equal(table.body.table, "bat_cuc_8_stars");
  assert.ok(Array.isArray(table.body.stars) && table.body.stars.length === 8);
  cover.cover("getBatCucTable");

  // POST /numbers/compare
  const numCmp = await apiJson(env, "POST", "/numbers/compare", {
    headers: h,
    body: {
      left: { full_name: "An A", birth_date: "1990-01-01" },
      right: { full_name: "Binh B", birth_date: "1991-02-02" },
    },
  });
  assert.equal(numCmp.status, 200);
  assert.equal(numCmp.body.method_id, "NUM23");
  assert.equal(typeof numCmp.body.delta.life_path, "boolean");
  assert.ok(numCmp.body.left && numCmp.body.right);
  const numCmpBad = await api(env, "POST", "/numbers/compare", {
    headers: h,
    body: { left: { full_name: "An A" }, right: { full_name: "B", birth_date: "1990-01-01" } },
  });
  assert.equal(numCmpBad.status, 400);
  cover.cover("compareNumberAssets");

  // POST /numbers/numerology-full
  const numerology = await apiJson(env, "POST", "/numbers/numerology-full", {
    headers: h,
    body: { full_name: "An Nguyen", birth_date: "1990-01-01" },
  });
  assert.equal(numerology.status, 200);
  assert.ok(numerology.body.result && typeof numerology.body.result === "object");
  const numerologyBad = await api(env, "POST", "/numbers/numerology-full", {
    headers: h,
    body: { full_name: "", birth_date: "1990-01-01" },
  });
  assert.equal(numerologyBad.status, 400);
  cover.cover("computeNumerologyFull");

  // POST /numbers/psychomatrix — honest 501, no fabricated output
  const psycho = await apiJson(env, "POST", "/numbers/psychomatrix", { headers: h, body: {} });
  assert.equal(psycho.status, 501);
  assertProblemShape(psycho.body, 501);
  cover.cover("computePsychomatrix");

  // GET /subjects/{subjectId}/resonance/summary
  const subRes = await api(env, "POST", "/subjects", { headers: h, body: {} });
  const sub = await subRes.json();
  const resonance = await apiJson(env, "GET", `/subjects/${sub.id}/resonance/summary`, { headers: h });
  assert.equal(resonance.status, 200);
  assert.equal(resonance.body.subject_id, sub.id);
  assert.equal(resonance.body.resonance.status, "insufficient_data", "honest null instead of fabricated score");
  assert.equal(resonance.body.resonance.score, null);
  const other = await session(env, "WaveCOther");
  assert.equal(
    (await api(env, "GET", `/subjects/${sub.id}/resonance/summary`, { headers: auth(other.session_token) })).status,
    403
  );
  cover.cover("resonanceSummaryV2");

  cover.complete();
});

// ---------------------------------------------------------------------------
// Wave D — commerce, support, territory, academy (22 ops)
// ---------------------------------------------------------------------------
test("BE-10 Wave D: commerce/support/territory contracts — WAITING_PROVIDER + honest empty surfaces", async () => {
  const { env } = createTestDatabase();
  const cover = coverageTracker("D");
  const owner = await session(env, "WaveDOwner");
  const other = await session(env, "WaveDOther");
  const h = auth(owner.session_token);
  const oh = auth(other.session_token);
  const ops = opsAuth(owner.session_token);

  // 6 commerce ops — all WAITING_PROVIDER 503 with problem+json shape
  const commerceCases = [
    { op: "order", method: "POST", path: "/orders", body: {} },
    { op: "orderStatus", method: "GET", path: "/orders/order000001" },
    { op: "checkout", method: "POST", path: "/orders/order000001/checkout", body: {} },
    { op: "requestRefund", method: "POST", path: "/orders/order000001/refund-requests", body: {} },
    { op: "entitlements", method: "GET", path: "/entitlements" },
    { op: "paymentWebhook", method: "POST", path: "/webhooks/payments/stripe", body: {}, noAuth: true },
  ];
  for (const c of commerceCases) {
    const res = await api(env, c.method, c.path, {
      headers: c.noAuth ? { "content-type": "application/json" } : h,
      body: c.body,
    });
    assert.equal(res.status, 503, `${c.op} must be 503 WAITING_PROVIDER`);
    const body = await res.json();
    assertProblemShape(body, 503);
    assert.equal(body.provider_status, "WAITING_PROVIDER", `${c.op} provider_status`);
    cover.cover(c.op);
  }
  // Commerce rejects unexpected body keys even while waiting (fail-closed validation)
  const commerceBody = await api(env, "POST", "/orders", { headers: h, body: { unexpected: 1 } });
  assert.equal(commerceBody.status, 400, "commerce body validation still enforced");

  // POST /automations + DELETE (owner-scoped)
  const auto = await apiJson(env, "POST", "/automations", { headers: h, body: { name: "nudge" } });
  assert.equal(auto.status, 201);
  assert.equal(auto.body.status, "active");
  assert.equal(typeof auto.body.id, "string");
  cover.cover("newAutomation");

  const stopForeign = await api(env, "DELETE", `/automations/${auto.body.id}`, { headers: oh });
  assert.equal(stopForeign.status, 403, "non-owner cannot stop automation");
  const stop = await apiJson(env, "DELETE", `/automations/${auto.body.id}`, { headers: h });
  assert.equal(stop.status, 200);
  assert.equal(stop.body.status, "stopped");
  cover.cover("stopAutomation");

  // POST /support/tickets + GET (owner-scoped)
  const ticket = await apiJson(env, "POST", "/support/tickets", { headers: h, body: { subject: "need help" } });
  assert.equal(ticket.status, 201);
  assert.equal(ticket.body.status, "open");
  cover.cover("ticket");

  const ticketGet = await apiJson(env, "GET", `/support/tickets/${ticket.body.id}`, { headers: h });
  assert.equal(ticketGet.status, 200);
  assert.equal(ticketGet.body.subject, "need help");
  assert.equal((await api(env, "GET", `/support/tickets/${ticket.body.id}`, { headers: oh })).status, 403);
  cover.cover("ticketStatus");

  // Practice cases — catalog honestly empty; detail 404 when not seeded
  const cases = await apiJson(env, "GET", "/practice/cases", { headers: h });
  assert.equal(cases.status, 200);
  assert.ok(Array.isArray(cases.body.cases));
  assert.equal(cases.body.evidence, "NOT_CHECKED");
  cover.cover("cases");

  const caseDetail = await apiJson(env, "GET", "/practice/cases/case00001", { headers: h });
  assert.equal(caseDetail.status, 404, "unseeded case is an honest 404");
  assertProblemShape(caseDetail.body, 404);
  cover.cover("caseDetail");

  // Academy courses + assignments
  const courses = await apiJson(env, "GET", "/academy/courses", { headers: h });
  assert.equal(courses.status, 200);
  assert.ok(Array.isArray(courses.body.courses));
  assert.equal(courses.body.evidence, "NOT_CHECKED");
  cover.cover("courses");

  const assignment = await apiJson(env, "POST", "/academy/assignments", {
    headers: h,
    body: { course_id: "course01" },
  });
  assert.equal(assignment.status, 201);
  assert.equal(assignment.body.status, "assigned");
  assert.equal(assignment.body.requested_by, owner.user_id);
  cover.cover("assignment");

  // Certificate verify — honest not_issued
  const cert = await apiJson(env, "GET", "/certificates/cert000001", { headers: h });
  assert.equal(cert.status, 200);
  assert.equal(cert.body.valid, false);
  assert.equal(cert.body.reason, "not_issued");
  cover.cover("verifyCertificate");

  // Organization overview — unverified membership, no fabricated counts
  const org = await apiJson(env, "GET", "/organizations/org000001/overview", { headers: h });
  assert.equal(org.status, 200);
  assert.equal(org.body.membership, "unverified");
  assert.equal(org.body.members, null, "no fabricated member count");
  cover.cover("organizationOverview");

  // Partner — unknown status, unverified
  const partner = await apiJson(env, "GET", "/partners/partner0001", { headers: h });
  assert.equal(partner.status, 200);
  assert.equal(partner.body.status, "unknown");
  assert.equal(partner.body.membership, "unverified");
  cover.cover("partner");

  // POST /admin/country-packs — ops-only review ack
  const pack = await apiJson(env, "POST", "/admin/country-packs", {
    headers: ops,
    body: { country_id: "vn", note: "contract review" },
  });
  assert.equal(pack.status, 202);
  assert.equal(pack.body.status, "review");
  assert.equal(pack.body.persisted, false);
  cover.cover("countryPackReview");

  // GET /country-packs/{countryId}/eligibility — honest ineligible until binding exists
  const countryElig = await apiJson(env, "GET", "/country-packs/vn/eligibility", { headers: h });
  assert.equal(countryElig.status, 200);
  assert.equal(countryElig.body.eligible, false);
  assert.equal(countryElig.body.evidence, "NOT_CHECKED");
  cover.cover("countryEligibility");

  // GET /products/{product_id}/eligibility
  const productElig = await apiJson(env, "GET", "/products/product001/eligibility", { headers: h });
  assert.equal(productElig.status, 200);
  assert.equal(productElig.body.eligible, false);
  assert.equal(productElig.body.evidence, "NOT_CHECKED");
  cover.cover("getScopedProductEligibility");

  // POST /legacy-transfers — sealed intake
  const transfer = await apiJson(env, "POST", "/legacy-transfers", {
    headers: h,
    body: { payload: { source: "v1-archive", note: "contract" } },
  });
  assert.equal(transfer.status, 201);
  assert.equal(transfer.body.status, "received");
  assert.equal(typeof transfer.body.id, "string");
  const transferNested = await api(env, "POST", "/legacy-transfers", {
    headers: h,
    body: { payload: { nested: { deep: true } } },
  });
  assert.equal(transferNested.status, 400, "non-scalar payload rejected");
  cover.cover("createKnowledgeLegacyTransfer");

  // GET /territories/{territory_id}/release-gates
  const gates = await apiJson(env, "GET", "/territories/vn/release-gates", { headers: h });
  assert.equal(gates.status, 200);
  assert.ok(Array.isArray(gates.body.gates) && gates.body.gates.length >= 3);
  assert.ok(gates.body.gates.every((g) => g.status === "HOLD"));
  cover.cover("getTerritoryReleaseGates");

  cover.complete();
});

// ---------------------------------------------------------------------------
// Sourced (non-static) admin finding counts — the T1-11 anti-fabrication clause
// ---------------------------------------------------------------------------
test("BE-10 T1-11: /admin/quality findings move with real failure rows — no statically assigned numbers", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "QualityOwner");
  const h = auth(s.session_token);
  const ops = opsAuth(s.session_token);

  const before = await apiJson(env, "GET", "/admin/quality", { headers: ops });
  assert.equal(before.body.open_findings, 0, "clean database starts with zero findings");
  assert.equal(before.body.status, "ok");

  // Seed one real failed analysis run through the fixture path and flip it failed.
  const { run } = await subjectWithCompletedRun(env, h);
  sqlite.prepare("UPDATE analysis_runs SET status = 'failed' WHERE id = ?").run(run.id);

  const after = await apiJson(env, "GET", "/admin/quality", { headers: ops });
  assert.equal(after.body.sources.analysis_runs_failed, 1, "failed run counted from analysis_runs");
  assert.equal(after.body.open_findings, 1, "open findings tracks the sourced failure");
  assert.equal(after.body.status, "degraded", "quality degrades with real failures");

  const deletionCount = sqlite.prepare("SELECT COUNT(*) AS c FROM deletion_jobs WHERE status = 'failed'").get().c;
  assert.equal(after.body.sources.deletion_jobs_failed, deletionCount, "deletion failures sourced from deletion_jobs");

  // /admin/operations queue counts equally track the outbox table
  const operations = await apiJson(env, "GET", "/admin/operations", { headers: ops });
  const queued = sqlite.prepare("SELECT COUNT(*) AS c FROM analysis_jobs_outbox WHERE status = 'queued'").get().c;
  assert.equal(operations.body.queues.analysis_outbox.queued, queued);
});

// ---------------------------------------------------------------------------
// BE-06 scheduled consumer drains outbox (kept from the original suite)
// ---------------------------------------------------------------------------
test("BE-06 scheduled consumer drains outbox", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Cron");
  const h = auth(s.session_token);
  const subRes = await api(env, "POST", "/subjects", { headers: h, body: {} });
  const sub = await subRes.json();
  await api(env, "POST", `/subjects/${sub.id}/consents`, {
    headers: h,
    body: { purpose: "analysis", granted: true },
  });
  await api(env, "POST", `/subjects/${sub.id}/profile-versions`, {
    headers: h,
    body: { full_name: "Cron", birth_date: "1990-01-01" },
  });
  const queuedRes = await api(env, "POST", "/analysis-runs", {
    headers: h,
    body: { subject_id: sub.id, options: { cron: true } },
  });
  const queued = await queuedRes.json();
  assert.equal(queued.status, "queued");

  let done;
  const ctx = {
    waitUntil(p) {
      done = p;
    },
  };
  await worker.scheduled({ scheduledTime: Date.now() }, env, ctx);
  await done;
  const statusRes = await api(env, "GET", `/analysis-runs/${queued.id}`, { headers: h });
  const status = await statusRes.json();
  assert.equal(status.status, "completed");
});
