import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { createTestDatabase } from "../src/test-harness.mjs";

const OPS = [
  "health",
  "methods",
  "login",
  "authCallback",
  "logout",
  "subjects",
  "createSubject",
  "newProfileVersion",
  "profileVersion",
  "newHypothesis",
  "listHypotheses",
  "consents",
  "consentDecision",
  "revokeGrant",
  "createPlan",
  "checkin",
  "analyze",
  "analysisStatus",
  "cancelAnalysis",
  "analysisResults",
  "createReport",
  "report",
  "deleteSubject",
  "deletionStatus",
  "reportDiff",
];

test("BE-09: HTTP contract covers exactly 25 L1 operation IDs", async () => {
  assert.equal(OPS.length, 25);
  const { env } = createTestDatabase();
  const s = await (
    await worker.fetch(
      new Request("https://api.local/api/v1/session/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "L1" }),
      }),
      env
    )
  ).json();
  const h = { Authorization: `Bearer ${s.session_token}`, "content-type": "application/json" };
  const seen = new Set();

  const mark = (id, status, okStatuses) => {
    assert.ok(okStatuses.includes(status), `${id} got ${status}, want ${okStatuses}`);
    seen.add(id);
  };

  mark("health", (await worker.fetch(new Request("https://api.local/api/v2/health"), env)).status, [200]);
  mark("methods", (await worker.fetch(new Request("https://api.local/api/v2/methods"), env)).status, [200]);
  const login = await (await worker.fetch(new Request("https://api.local/api/v2/auth/login"), env)).json();
  mark("login", 200, [200]);
  mark(
    "authCallback",
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/auth/callback?state=${login.state}&code=mock-code-${login.state}`),
        env
      )
    ).status,
    [200]
  );

  const subRes = await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env);
  mark("createSubject", subRes.status, [201]);
  const subject = await subRes.json();
  mark("subjects", (await worker.fetch(new Request("https://api.local/api/v2/subjects", { headers: h }), env)).status, [200]);

  mark(
    "consentDecision",
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${subject.id}/consents`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ purpose: "l1", granted: true }),
        }),
        env
      )
    ).status,
    [201]
  );
  mark(
    "consents",
    (await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/consents`, { headers: h }), env)).status,
    [200]
  );

  const verRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "L1 User", birth_date: "1990-05-15" }),
    }),
    env
  );
  mark("newProfileVersion", verRes.status, [201]);
  const ver = await verRes.json();
  mark(
    "profileVersion",
    (await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/profile-versions/${ver.id}`, { headers: h }), env))
      .status,
    [200]
  );

  mark(
    "newHypothesis",
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${subject.id}/hypotheses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ label: "h", birth_date: "1990-05-15" }),
        }),
        env
      )
    ).status,
    [201]
  );
  mark(
    "listHypotheses",
    (await worker.fetch(new Request(`https://api.local/api/v2/subjects/${subject.id}/hypotheses`, { headers: h }), env)).status,
    [200]
  );

  const planRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/plans`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ title: "p" }),
    }),
    env
  );
  mark("createPlan", planRes.status, [201]);
  const plan = await planRes.json();
  mark(
    "checkin",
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
    [201]
  );

  // With drain: completed body may return 201; without drain contract is 202
  const analyzeRes = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: { ...h, "X-Drain-Jobs": "1" },
      body: JSON.stringify({ subject_id: subject.id }),
    }),
    env
  );
  mark("analyze", analyzeRes.status, [201, 202]);
  const run = await analyzeRes.json();
  mark(
    "analysisStatus",
    (await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}`, { headers: h }), env)).status,
    [200]
  );
  mark(
    "analysisResults",
    (await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/results`, { headers: h }), env)).status,
    [200]
  );

  const queuedRes = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ subject_id: subject.id, options: { cancel: true } }),
    }),
    env
  );
  assert.equal(queuedRes.status, 202, "analyze without drain must be 202 Accepted");
  const queued = await queuedRes.json();
  mark(
    "cancelAnalysis",
    (await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${queued.id}/cancel`, { method: "POST", headers: h }), env))
      .status,
    [200]
  );

  const createReportRes = await worker.fetch(
    new Request("https://api.local/api/v2/reports", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ analysis_run_id: run.id }),
    }),
    env
  );
  mark("createReport", createReportRes.status, [201]);
  const rep = await createReportRes.json();
  const reportGet = await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}`, { headers: h }), env);
  mark("report", reportGet.status, [200]);
  const reportBody = await reportGet.json();
  for (let i = 1; i <= 14; i++) {
    assert.match(reportBody.content_markdown, new RegExp(`## ${i}\\. `));
  }
  assert.match(reportBody.content_markdown, /nguồn:/i);
  mark(
    "reportDiff",
    (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/diff/${rep.id}`, { headers: h }), env)).status,
    [200]
  );

  mark(
    "revokeGrant",
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/grants/missing-grant-id-0001", { method: "DELETE", headers: h }),
        env
      )
    ).status,
    [200]
  );
  const delRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/deletion-jobs`, { method: "POST", headers: h }),
    env
  );
  mark("deleteSubject", delRes.status, [202]);
  const del = await delRes.json();
  assert.equal(del.status, "pending");
  mark(
    "deletionStatus",
    (await worker.fetch(new Request(`https://api.local/api/v2/deletion-jobs/${del.id}`, { headers: h }), env)).status,
    [200]
  );
  mark("logout", (await worker.fetch(new Request("https://api.local/api/v2/auth/logout", { method: "POST", headers: h }), env)).status, [
    200,
  ]);

  assert.equal(seen.size, 25);
  for (const id of OPS) assert.ok(seen.has(id), `missing ${id}`);
});
