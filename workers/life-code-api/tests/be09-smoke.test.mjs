import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { createTestDatabase, createLegacyThenUpgradeDatabase } from "../src/test-harness.mjs";

const L1_OPS = [
  ["GET", "/api/v2/health"],
  ["GET", "/api/v2/methods"],
  ["GET", "/api/v2/auth/login"],
];

async function session(env) {
  const res = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Smoke" }),
    }),
    env
  );
  return res.json();
}

test("BE-09: smoke 25 L1 operations on isolated Worker/D1 + migration paths", async () => {
  const timings = [];
  const { env } = createTestDatabase();
  const s = await session(env);
  const h = { Authorization: `Bearer ${s.session_token}`, "content-type": "application/json" };

  async function timed(label, fn) {
    const t0 = Date.now();
    const out = await fn();
    timings.push({ label, ms: Date.now() - t0 });
    return out;
  }

  await timed("health", async () => {
    const r = await worker.fetch(new Request("https://api.local/api/v2/health"), env);
    assert.equal(r.status, 200);
  });
  await timed("methods", async () => {
    assert.equal((await worker.fetch(new Request("https://api.local/api/v2/methods"), env)).status, 200);
  });
  const login = await timed("login", async () => {
    const r = await worker.fetch(new Request("https://api.local/api/v2/auth/login"), env);
    assert.equal(r.status, 200);
    return r.json();
  });
  await timed("authCallback", async () => {
    const r = await worker.fetch(
      new Request(`https://api.local/api/v2/auth/callback?state=${login.state}&code=mock-code-${login.state}`),
      env
    );
    assert.equal(r.status, 200);
  });

  const subject = await timed("createSubject", async () => {
    const r = await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env);
    assert.equal(r.status, 201);
    return r.json();
  });
  await timed("subjects", async () => {
    assert.equal((await worker.fetch(new Request("https://api.local/api/v2/subjects", { headers: h }), env)).status, 200);
  });
  await timed("consentDecision", async () => {
    assert.equal(
      (
        await worker.fetch(
          new Request(`https://api.local/api/v2/subjects/${subject.id}/consents`, {
            method: "POST",
            headers: h,
            body: JSON.stringify({ purpose: "analysis", granted: true }),
          }),
          env
        )
      ).status,
      201
    );
  });
  await timed("consents", async () => {
    assert.equal(
      (await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/consents`, { headers: h }), env)).status,
      200
    );
  });
  const ver = await timed("newProfileVersion", async () => {
    const r = await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "Smoke User", birth_date: "1991-02-03" }),
      }),
      env
    );
    assert.equal(r.status, 201);
    return r.json();
  });
  await timed("profileVersion", async () => {
    assert.equal(
      (
        await worker.fetch(
          new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions/${ver.id}`, { headers: h }),
          env
        )
      ).status,
      200
    );
  });
  await timed("newHypothesis", async () => {
    assert.equal(
      (
        await worker.fetch(
          new Request(`https://api.local/api/v2/subjects/${subject.id}/hypotheses`, {
            method: "POST",
            headers: h,
            body: JSON.stringify({ label: "h", birth_date: "1991-02-03" }),
          }),
          env
        )
      ).status,
      201
    );
  });
  await timed("listHypotheses", async () => {
    assert.equal(
      (await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/hypotheses`, { headers: h }), env)).status,
      200
    );
  });
  const plan = await timed("createPlan", async () => {
    const r = await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${subject.id}/plans`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ title: "p", milestones: ["a", "b", "c", "d"] }),
      }),
      env
    );
    assert.equal(r.status, 201);
    const body = await r.json();
    assert.equal(body.milestones.length, 3);
    return body;
  });
  await timed("checkin", async () => {
    assert.equal(
      (
        await worker.fetch(
          new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
            method: "POST",
            headers: h,
            body: JSON.stringify({ status: "completed" }),
          }),
          env
        )
      ).status,
      201
    );
  });
  const run = await timed("analyze+drain", async () => {
    const r = await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: subject.id }),
      }),
      env
    );
    assert.equal(r.status, 201);
    return r.json();
  });
  await timed("analysisStatus", async () => {
    assert.equal(
      (await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}`, { headers: h }), env)).status,
      200
    );
  });
  await timed("analysisResults", async () => {
    assert.equal(
      (await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/results`, { headers: h }), env)).status,
      200
    );
  });
  const queued = await timed("analyzeQueued", async () => {
    const r = await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: subject.id, options: { smoke_cancel: true } }),
      }),
      env
    );
    assert.equal(r.status, 202);
    const body = await r.json();
    assert.equal(body.status, "queued");
    return body;
  });
  await timed("cancelAnalysis", async () => {
    assert.equal(
      (
        await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${queued.id}/cancel`, { method: "POST", headers: h }), env)
      ).status,
      200
    );
  });
  const rep = await timed("createReport", async () => {
    const r = await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    );
    assert.equal(r.status, 201);
    return r.json();
  });
  await timed("report", async () => {
    assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}`, { headers: h }), env)).status, 200);
  });
  await timed("reportDiff", async () => {
    assert.equal(
      (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/diff/${rep.id}`, { headers: h }), env)).status,
      200
    );
  });
  await timed("revokeGrant", async () => {
    assert.equal(
      (await worker.fetch(new Request("https://api.local/api/v2/grants/smoke-grant", { method: "DELETE", headers: h }), env)).status,
      200
    );
  });
  const del = await timed("deleteSubject", async () => {
    const r = await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${subject.id}/deletion-jobs`, { method: "POST", headers: h }),
      env
    );
    assert.equal(r.status, 202);
    const body = await r.json();
    assert.equal(body.status, "pending");
    return body;
  });
  await timed("deletionStatus", async () => {
    assert.equal(
      (await worker.fetch(new Request(`https://api.local/api/v2/deletion-jobs/${del.id}`, { headers: h }), env)).status,
      200
    );
  });
  await timed("logout", async () => {
    assert.equal(
      (await worker.fetch(new Request("https://api.local/api/v2/auth/logout", { method: "POST", headers: h }), env)).status,
      200
    );
  });

  const ms = timings.map((t) => t.ms).sort((a, b) => a - b);
  const p50 = ms[Math.floor(ms.length * 0.5)];
  const p95 = ms[Math.floor(ms.length * 0.95)];
  assert.ok(timings.length >= 20, "smoke covered major L1 ops");
  // Local SLA sample — not staging proof
  assert.ok(p95 < 500, `local p95 ${p95}ms`);

  // Migration rehearsal paths
  const legacy = createLegacyThenUpgradeDatabase();
  assert.ok(legacy.upgrade.length >= 3);

  console.log(
    JSON.stringify({
      be09: "DONE_LOCAL",
      release_status: "HOLD",
      sample_size: timings.length,
      p50_ms: p50,
      p95_ms: p95,
      note: "Worker/D1 isolated SQLite only; staging/IdP/D1 provider NOT_CHECKED",
    })
  );
  void L1_OPS;
});
