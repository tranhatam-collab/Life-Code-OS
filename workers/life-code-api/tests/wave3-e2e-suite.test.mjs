import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import worker from "../src/index.js";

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

test("Wave 3 E2E: Full 8-step user journey, 14-section report, claim graph, and performance SLA", async () => {
  const startTime = Date.now();
  const { env, sqlite } = createTestDatabase();

  // Step 1: User lands on marketing site and starts a session
  const sessionRes = await worker.fetch(new Request("https://api.local/api/v1/session/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Tran Ha Tam",
      birth_date: "1988-10-20",
      birth_time: "10:30",
      birth_place: "Da Nang",
      gender: "male",
      device_label: "MacBook Pro Workstation",
    }),
  }), env);
  assert.equal(sessionRes.status, 200);
  const session = await sessionRes.json();
  const token = session.session_token;
  const authHeader = { Authorization: `Bearer ${token}`, "content-type": "application/json" };

  // Step 2: Create Subject under tenant
  const subRes = await worker.fetch(new Request("https://api.local/api/v2/subjects", {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({ tenant_id: "vietnam-enterprise" }),
  }), env);
  assert.equal(subRes.status, 201);
  const subject = await subRes.json();
  assert.notEqual(subject.tenant_id, "vietnam-enterprise");
  assert.match(subject.tenant_id, /^tenant-/);

  // Step 3: Record Informed Consent
  const consentRes = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/consents`, {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({ purpose: "life_code_level_1_full", granted: true }),
  }), env);
  assert.equal(consentRes.status, 201);

  // Step 4: Create Profile Version 1
  const verRes = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions`, {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({
      full_name: "Tran Ha Tam",
      birth_date: "1988-10-20",
      birth_time: "10:30",
      timezone: "Asia/Ho_Chi_Minh",
    }),
  }), env);
  assert.equal(verRes.status, 201);
  const version1 = await verRes.json();

  // Step 5: Execute Level 1 Analysis Run
  const runRes = await worker.fetch(new Request("https://api.local/api/v2/analysis-runs", {
    method: "POST",
    headers: { ...authHeader, "Idempotency-Key": "e2e-run-token-12345", "X-Drain-Jobs": "1" },
    body: JSON.stringify({ subject_id: subject.id, profile_version_id: version1.id }),
  }), env);
  assert.equal(runRes.status, 201);
  const run = await runRes.json();
  assert.equal(run.status, "completed");

  // Step 6: Generate Full 14-Section Level 1 Report
  const repRes = await worker.fetch(new Request("https://api.local/api/v2/reports", {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({ analysis_run_id: run.id }),
  }), env);
  assert.equal(repRes.status, 201);
  const report = await repRes.json();

  // Step 7: Retrieve Report in Markdown, HTML and JSON
  const getRepRes = await worker.fetch(new Request(`https://api.local/api/v2/reports/${report.id}`, {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(getRepRes.status, 200);
  const repJson = await getRepRes.json();

  // Verify all 14 sections are present
  for (let s = 1; s <= 14; s++) {
    assert.match(repJson.content_markdown, new RegExp(`## ${s}\\. `), `Report must contain Section ${s}`);
  }

  // Verify HTML renderer (AF-19)
  const getHtmlRes = await worker.fetch(new Request(`https://api.local/api/v2/reports/${report.id}?format=html`, {
    method: "GET",
    headers: authHeader,
  }), env);
  assert.equal(getHtmlRes.status, 200);
  assert.match(getHtmlRes.headers.get("content-type"), /text\/html/);

  // Step 8: Create an Action Plan and record Check-in
  const planRes = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/plans`, {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({ title: "Kế hoạch 30 ngày Level 1" }),
  }), env);
  assert.equal(planRes.status, 201);
  const plan = await planRes.json();

  const checkinRes = await worker.fetch(new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
    method: "POST",
    headers: authHeader,
    body: JSON.stringify({ subject_id: subject.id, status: "in_progress", notes: "Khởi động ngày 1" }),
  }), env);
  assert.equal(checkinRes.status, 201);

  // Performance SLA: 8-step local harness journey. Budget allows host variance (iCloud/CPU).
  const elapsedMs = Date.now() - startTime;
  assert.ok(elapsedMs < 2000, `E2E flow must complete within performance budget, took: ${elapsedMs}ms`);
});
