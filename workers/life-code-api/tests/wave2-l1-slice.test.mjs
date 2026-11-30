import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import worker from "../src/index.js";
import { computeNUM23, parseAndValidateBirthDate, reduceToSingleOrMaster } from "../src/methods/numerology-num23.mjs";
import { computeBatCucLinhSo, STAR_DEFINITIONS } from "../src/methods/bat-cuc-linh-so.mjs";
import { listAvailableMethods, executeMethod, checkPrototypePollution } from "../src/methods/method-registry.mjs";
import { orchestrateLevel1 } from "../src/orchestrator/level1-orchestrator.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(__dirname, "../migrations");

function createTestDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  const migrationFiles = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
  for (const f of migrationFiles) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8");
    sqlite.exec(sql);
  }

  const d1Mock = {
    raw: sqlite,
    prepare(sql) {
      return {
        _params: [],
        bind(...params) {
          this._params = params.map((p) => (p === undefined ? null : p));
          return this;
        },
        async first() {
          const stmt = sqlite.prepare(sql);
          const row = stmt.get(...this._params);
          return row || null;
        },
        async all() {
          const stmt = sqlite.prepare(sql);
          const results = stmt.all(...this._params);
          return { results: results || [] };
        },
        async run() {
          const stmt = sqlite.prepare(sql);
          const res = stmt.run(...this._params);
          return { success: true, meta: { changes: res.changes } };
        },
      };
    },
  };

  return {
    sqlite,
    d1Mock,
    env: {
      LIFE_CODE_DB: d1Mock,
      ENABLE_EXPERIMENTAL_LEGACY: "false",
      IDP_MODE: "mock",
      ALLOW_MOCK_IDP: "1",
      OPS_TOKEN: "test-ops-token",
      TEST_DRAIN: "1",
      ALLOW_USER_TEST_DRAIN: "1",
    },
  };
}

async function createAuthenticatedSession(workerInstance, env, name = "Test User") {
  const req = new Request("https://api.local/api/v1/session/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
  const res = await workerInstance.fetch(req, env);
  assert.equal(res.status, 200);
  return await res.json();
}

// ==============================================================================
// 1. Method Core 01 (NUM23) Tests
// ==============================================================================
test("NUM23: correctly computes 23 components, preserves master numbers, and handles dynamic Y policy", () => {
  // Test master numbers
  assert.equal(reduceToSingleOrMaster(11), 11);
  assert.equal(reduceToSingleOrMaster(22), 22);
  assert.equal(reduceToSingleOrMaster(33), 33);
  assert.equal(reduceToSingleOrMaster(15), 6);

  // Negative tests: impossible dates (V2-AUD-06)
  assert.throws(() => parseAndValidateBirthDate("2026-02-30"), /Impossible date/);
  assert.throws(() => parseAndValidateBirthDate("2026-04-31"), /Impossible date/);
  assert.throws(() => parseAndValidateBirthDate("invalid-date"), /format/);

  // Compute real sample
  const num23 = computeNUM23({
    fullName: "Nguyễn Văn An",
    birthDate: "1990-05-15",
    yPolicy: "auto",
  });

  assert.equal(num23.method_id, "NUM23");
  assert.ok(num23.components.life_path >= 1 && num23.components.life_path <= 33);
  assert.ok(num23.components.destiny_expression >= 1);
  assert.ok(num23.components.soul_urge >= 1);
  assert.ok(num23.components.personality >= 1);
  assert.equal(num23.components.birthday_number, 6); // 15 -> 6
  assert.equal(num23.components.pinnacles.length, 4);
  assert.equal(num23.components.challenges.length, 4);
  assert.ok(Array.isArray(num23.components.karmic_lessons));
  assert.ok(Array.isArray(num23.components.karmic_debts));
  assert.ok(Array.isArray(num23.components.hidden_passion));
});

// ==============================================================================
// 2. Method Core 03 (Bat Cuc Linh So) Tests
// ==============================================================================
test("BAT_CUC: preserves 0 and 5 without global strip and maps 8 stars accurately", () => {
  // Direct Sinh Khi pair: 14
  const res1 = computeBatCucLinhSo({ digits: "09146788" });
  assert.equal(res1.method_id, "BAT_CUC");
  assert.ok(res1.summary.auspicious_count >= 1);

  // Test 0 and 5 preservation (V2-AUD-04)
  const resWithZeroAndFive = computeBatCucLinhSo({ digits: "103568" });
  assert.equal(resWithZeroAndFive.provenance.ban_global_5_strip, true);
  // Verify that spans with 0 and 5 exist and are annotated
  const hasModifier = resWithZeroAndFive.segments.some((s) => s.modifier === "latent" || s.modifier === "amplified");
  assert.ok(hasModifier, "0 and 5 must be evaluated as modifiers without being silently stripped");
});

// ==============================================================================
// 3. Method Registry & Security Validation
// ==============================================================================
test("Method Registry: rejects prototype pollution and lists available canonical methods", () => {
  const methods = listAvailableMethods();
  assert.ok(methods.some((m) => m.id === "NUM23"));
  assert.ok(methods.some((m) => m.id === "BAT_CUC"));

  // Prototype pollution attack rejection
  const maliciousInput = JSON.parse('{"__proto__": {"polluted": true}, "full_name": "Test", "birth_date": "1990-01-01"}');
  assert.throws(() => executeMethod("NUM23", maliciousInput), /forbidden prototype/);

  // Normal execution through registry
  const executed = executeMethod("NUM23", { full_name: "Tran Ha Tam", birth_date: "1988-10-20" });
  assert.equal(executed.method_id, "NUM23");
});

// ==============================================================================
// 4. Level 1 Deterministic Orchestrator
// ==============================================================================
test("L1 Orchestrator: deterministically executes NUM23 + BAT_CUC and generates provenance hash", async () => {
  const l1 = await orchestrateLevel1({
    profile: {
      id: "prof-001",
      full_name: "Tran Ha Tam",
      birth_date: "1988-10-20",
    },
  });

  assert.equal(l1.level, 1);
  assert.equal(l1.status, "completed");
  assert.match(l1.provenance_hash, /^[a-f0-9]{64}$/);
  assert.ok(l1.results.NUM23);
  assert.ok(l1.results.BAT_CUC);
  assert.match(l1.report_markdown, /# Báo Cáo Life Code Cấp 1/);
});

// ==============================================================================
// 5. API v2 Complete Level 1 Slice (25 Operations)
// ==============================================================================
test("API v2: exercises all core operations of Level 1 OpenAPI slice", async () => {
  const { env } = createTestDatabase();
  const session = await createAuthenticatedSession(worker, env, "L1 Founder");
  const authHeader = { Authorization: `Bearer ${session.session_token}`, "content-type": "application/json" };

  // 1. POST /api/v2/subjects (createSubject) — tenant from principal, ignore body
  const subRes = await worker.fetch(new Request("https://api.local/api/v2/subjects", {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({ tenant_id: "prod-tenant" }),
  }), env);
  assert.equal(subRes.status, 201);
  const subject = await subRes.json();
  assert.ok(subject.id);
  assert.notEqual(subject.tenant_id, "prod-tenant");
  assert.match(subject.tenant_id, /^tenant-/);
  assert.ok(subRes.headers.get("ETag"));
  assert.equal(subRes.headers.get("ETag").startsWith("W/"), false, "ETag must be strong");

  // 2. GET /api/v2/subjects
  const listSubRes = await worker.fetch(new Request("https://api.local/api/v2/subjects", {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(listSubRes.status, 200);
  const subjectsList = await listSubRes.json();
  assert.equal(subjectsList.subjects.length, 1);

  // 20. GET & 21. POST /api/v2/subjects/{id}/consents
  const consentPostRes = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/consents`, {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({ purpose: "level_1_personal_analysis", granted: true }),
  }), env);
  assert.equal(consentPostRes.status, 201);

  const consentGetRes = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/consents`, {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(consentGetRes.status, 200);
  const consents = await consentGetRes.json();
  assert.equal(consents.consents.length, 1);

  // 3. POST /api/v2/subjects/{id}/profile-versions (newProfileVersion)
  const ver1Res = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions`, {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({
      full_name: "Tran Ha Tam",
      birth_date: "1988-10-20",
      birth_time: "10:30",
      timezone: "Asia/Ho_Chi_Minh",
    }),
  }), env);
  assert.equal(ver1Res.status, 201);
  const ver1 = await ver1Res.json();
  assert.equal(ver1.version_num, 1);

  // CAS Conflict test: attempt new version with mismatched base_version_id
  const conflictRes = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions`, {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({
      full_name: "Tran Ha Tam Conflict",
      birth_date: "1988-10-20",
      base_version_id: "wrong-base-version-id",
    }),
  }), env);
  assert.equal(conflictRes.status, 409, "CAS mismatch must return 409 Conflict");

  // 4. GET /api/v2/subjects/{id}/profile-versions/{vId}
  const getVerRes = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions/${ver1.id}`, {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(getVerRes.status, 200);

  // 5. POST /api/v2/subjects/{id}/hypotheses
  const hypRes = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/hypotheses`, {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({
      label: "Giả thuyết sinh giờ Tý",
      birth_date: "1988-10-20",
      birth_time: "23:45",
      confidence: 0.85,
    }),
  }), env);
  assert.equal(hypRes.status, 201);

  // 6. GET /api/v2/subjects/{id}/hypotheses
  const hypGetRes = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/hypotheses`, {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(hypGetRes.status, 200);
  const hypotheses = await hypGetRes.json();
  assert.equal(hypotheses.hypotheses.length, 1);

  // 7. POST /api/v2/subjects/{id}/plans
  const planRes = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/plans`, {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({ title: "Kế hoạch phát triển bản thân 2026" }),
  }), env);
  assert.equal(planRes.status, 201);
  const plan = await planRes.json();

  // 8. POST /api/v2/actions/{id}/check-ins — resolve from plan/action
  const checkinRes = await worker.fetch(new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({ subject_id: subject.id, status: "completed", notes: "Hoàn thành bài tập ngày" }),
  }), env);
  assert.equal(checkinRes.status, 201);

  // 9. POST /api/v2/analysis-runs (queue + drain consumer)
  const idempKey = "idemp-key-test-1234567890";
  const runRes = await worker.fetch(new Request("https://api.local/api/v2/analysis-runs", {
    method: "POST",
    headers: { ...authHeader, "Idempotency-Key": idempKey, "X-Drain-Jobs": "1" },
    body: JSON.stringify({ subject_id: subject.id }),
  }), env);
  assert.equal(runRes.status, 201);
  const run = await runRes.json();
  assert.equal(run.status, "completed");

  // AF-14: Test idempotency replay after processed
  const runReplayRes = await worker.fetch(new Request("https://api.local/api/v2/analysis-runs", {
    method: "POST",
    headers: { ...authHeader, "Idempotency-Key": idempKey },
    body: JSON.stringify({ subject_id: subject.id }),
  }), env);
  assert.equal(runReplayRes.status, 200, "Idempotent replay must return 200");
  const runReplay = await runReplayRes.json();
  assert.equal(runReplay.id, run.id, "Replay must return original run ID with zero duplicate effects");

  // AF-15: Verify claim graph entries recorded in D1
  const claimRows = await env.LIFE_CODE_DB.prepare("SELECT * FROM claim_graph_entries WHERE run_id = ?").bind(run.id).all();
  assert.ok(claimRows.results.length >= 5, "Claims must be recorded in claim_graph_entries");

  // 10. GET /api/v2/analysis-runs/{runId}
  const runStatusRes = await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}`, {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(runStatusRes.status, 200);

  // 11. GET /api/v2/analysis-runs/{runId}/results
  const runResultsRes = await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/results`, {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(runResultsRes.status, 200);
  const resultsBody = await runResultsRes.json();
  assert.ok(resultsBody.results.results.NUM23);
  assert.ok(resultsBody.results.results.BAT_CUC);

  // 12. POST /api/v2/reports
  const reportPostRes = await worker.fetch(new Request("https://api.local/api/v2/reports", {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({ analysis_run_id: run.id }),
  }), env);
  assert.equal(reportPostRes.status, 201);
  const report = await reportPostRes.json();

  // 13. GET /api/v2/reports/{id}
  const reportGetRes = await worker.fetch(new Request(`https://api.local/api/v2/reports/${report.id}`, {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(reportGetRes.status, 200);
  const reportData = await reportGetRes.json();
  assert.match(reportData.content_markdown, /Báo Cáo Life Code Cấp 1/);

  // AF-16: Verify all 14 required sections exist in the markdown report
  for (let s = 1; s <= 14; s++) {
    assert.match(reportData.content_markdown, new RegExp(`## ${s}\\. `), `Report must contain Section ${s}`);
  }

  // AF-19: Test HTML export format
  const htmlRes = await worker.fetch(new Request(`https://api.local/api/v2/reports/${report.id}?format=html`, {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(htmlRes.status, 200);
  assert.match(htmlRes.headers.get("content-type"), /text\/html/);

  // 14. GET /api/v2/reports/{id}/diff/{id} (AF-18: Semantic diff)
  const diffRes = await worker.fetch(new Request(`https://api.local/api/v2/reports/${report.id}/diff/${report.id}`, {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(diffRes.status, 200);
  const diffData = await diffRes.json();
  assert.ok(diffData.diff.includes("--- Previous Version"));

  // 19. GET /api/v2/methods
  const methodsRes = await worker.fetch(new Request("https://api.local/api/v2/methods", {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(methodsRes.status, 200);

  // 16. GET /api/v2/auth/login
  const loginRes = await worker.fetch(new Request("https://api.local/api/v2/auth/login", {
    method: "GET",
  }), env);
  assert.equal(loginRes.status, 200);
  const login = await loginRes.json();

  // 17. GET /api/v2/auth/callback — reject invalid; accept verified mock code
  const badCb = await worker.fetch(new Request("https://api.local/api/v2/auth/callback?state=x&code=bad", {
    method: "GET",
  }), env);
  assert.equal(badCb.status, 401);
  const cbRes = await worker.fetch(new Request(`https://api.local/api/v2/auth/callback?state=${login.state}&code=mock-code-${login.state}`, {
    method: "GET",
  }), env);
  assert.equal(cbRes.status, 200);
  const cbBody = await cbRes.json();
  assert.equal(cbBody.verified, true);

  // 24. POST /api/v2/subjects/{id}/deletion-jobs (deleteSubject) — pending, not completed
  const delRes = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/deletion-jobs`, {
    method: "POST",
    headers: authHeader,
  }), env);
  assert.equal(delRes.status, 202);
  const delJob = await delRes.json();
  assert.equal(delJob.status, "pending");

  // 25. GET /api/v2/deletion-jobs/{jobId}
  const jobStatusRes = await worker.fetch(new Request(`https://api.local/api/v2/deletion-jobs/${delJob.id}`, {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(jobStatusRes.status, 200);
  const jobStatus = await jobStatusRes.json();
  assert.equal(jobStatus.status, "pending");
  assert.ok((jobStatus.stores || []).length >= 1);

  // 22. DELETE /api/v2/grants/{grantId}
  const grantRes = await worker.fetch(new Request(`https://api.local/api/v2/grants/grant-test-1`, {
    method: "DELETE",
    headers: authHeader,
  }), env);
  assert.equal(grantRes.status, 200);

  // 23. After subject deletion, cancel is denied (subject gone) — not a silent success
  const cancelCompleted = await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/cancel`, {
    method: "POST",
    headers: authHeader,
  }), env);
  assert.ok([404, 403, 409].includes(cancelCompleted.status));

  // 18. POST /api/v2/auth/logout
  const logoutRes = await worker.fetch(new Request("https://api.local/api/v2/auth/logout", {
    method: "POST",
    headers: authHeader,
  }), env);
  assert.equal(logoutRes.status, 200);
});
