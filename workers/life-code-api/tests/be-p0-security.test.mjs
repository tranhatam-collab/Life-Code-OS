import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { createTestDatabase } from "../src/test-harness.mjs";
import { drainAnalysisOutbox, claimOutboxJobs } from "../src/jobs.mjs";

async function session(env, name) {
  const res = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    }),
    env
  );
  return res.json();
}

function auth(token) {
  return { Authorization: `Bearer ${token}`, "content-type": "application/json" };
}

test("P0 BE-02: mock IdP disabled by default outside ALLOW_MOCK_IDP", async () => {
  const { env, sqlite } = createTestDatabase();
  env.ALLOW_MOCK_IDP = "0";
  env.IDP_MODE = "mock";
  const loginRes = await worker.fetch(new Request("https://api.local/api/v2/auth/login"), env);
  assert.equal(loginRes.status, 503);
  const login = await loginRes.json();
  assert.equal(login.error, "idp_unavailable");
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM auth_login_states").get().c, 0);

  const cb = await worker.fetch(
    new Request(`https://api.local/api/v2/auth/callback?state=ghoststate&code=mock-code-ghoststate`),
    env
  );
  assert.equal(cb.status, 503);
  const body = await cb.json();
  assert.notEqual(body.verified, true);

  env.IDP_MODE = "disabled";
  delete env.ALLOW_MOCK_IDP;
  const login2 = await worker.fetch(new Request("https://api.local/api/v2/auth/login"), env);
  assert.equal(login2.status, 503);

  env.IDP_MODE = "prod-bypass";
  const login3 = await worker.fetch(new Request("https://api.local/api/v2/auth/login"), env);
  assert.equal(login3.status, 503);
  const cb3 = await worker.fetch(
    new Request("https://api.local/api/v2/auth/callback?state=xxxxxxxx&code=yyyyyyyy"),
    env
  );
  assert.equal(cb3.status, 503);
});

test("P0 BE-03: foreign user cannot read analysis/results/report of another subject", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "Owner");
  const other = await session(env, "Other");
  const h = auth(owner.session_token);
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "A", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const oh = auth(other.session_token);
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}`, { headers: oh }), env)).status, 403);
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/results`, { headers: oh }), env)).status,
    403
  );
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", { method: "POST", headers: h, body: JSON.stringify({ analysis_run_id: run.id }) }),
      env
    )
  ).json();
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}`, { headers: oh }), env)).status, 403);
});

test("P0 BE-03: foreign user cannot read jobs or compare runs of another subject", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "OwnerJob");
  const other = await session(env, "OtherJob");
  const h = auth(owner.session_token);
  const oh = auth(other.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "J", birth_date: "1990-01-01" }),
    }),
    env
  );
  const queued = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, options: { hold: 1 } }),
      }),
      env
    )
  ).json();
  assert.equal(queued.status, "queued");
  const outbox = sqlite.prepare("SELECT id FROM analysis_jobs_outbox WHERE run_id = ?").get(queued.id);
  assert.ok(outbox?.id);
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/jobs/${outbox.id}`, { headers: oh }), env)).status, 403);
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/jobs/${queued.id}`, { headers: oh }), env)).status, 403);
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/jobs/${outbox.id}`, { headers: h }), env)).status, 200);

  const otherSub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: oh, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${otherSub.id}/consents`, {
      method: "POST",
      headers: oh,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${otherSub.id}/profile-versions`, {
      method: "POST",
      headers: oh,
      body: JSON.stringify({ full_name: "K", birth_date: "1991-02-02" }),
    }),
    env
  );
  const otherRun = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: oh,
        body: JSON.stringify({ subject_id: otherSub.id, options: { hold: 1 } }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-runs/compare", {
          method: "POST",
          headers: oh,
          body: JSON.stringify({ left_run_id: queued.id, right_run_id: otherRun.id }),
        }),
        env
      )
    ).status,
    403
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-runs/compare", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ left_run_id: queued.id, right_run_id: queued.id }),
        }),
        env
      )
    ).status,
    200
  );
});

test("P0 BE-03: admin ops fail-closed; questionnaire/hypotheses owner-only; unscoped artifact denied", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "OwnerOps");
  const other = await session(env, "OtherOps");
  const h = auth(owner.session_token);
  const oh = auth(other.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal((await worker.fetch(new Request("https://api.local/api/v2/admin/quality", { headers: h }), env)).status, 403);
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/admin/quality", { headers: { ...h, "X-Ops-Token": "test-ops-token" } }),
        env
      )
    ).status,
    200
  );
  const prev = env.OPS_TOKEN;
  env.OPS_TOKEN = "";
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/admin/operations", { headers: { ...h, "X-Ops-Token": "test-ops-token" } }),
        env
      )
    ).status,
    403
  );
  env.OPS_TOKEN = prev;

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/questionnaire-responses`, {
          method: "POST",
          headers: oh,
          body: JSON.stringify({ answers: { q1: 1 } }),
        }),
        env
      )
    ).status,
    403
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses/resolve`, {
          method: "POST",
          headers: oh,
          body: JSON.stringify({ hypothesis_id: "h1" }),
        }),
        env
      )
    ).status,
    403
  );

  const artId = "art-unscoped";
  sqlite
    .prepare(
      `INSERT INTO artifacts (id, report_id, subject_id, kind, body, created_at) VALUES (?, NULL, NULL, 'txt', 'secret', ?)`
    )
    .run(artId, new Date().toISOString());
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/artifacts/${artId}/download`, { headers: h }), env)).status,
    403
  );
});

test("P0 BE-06: concurrent claim — only one worker owns a job; revoke before write fails closed", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "Jobs");
  const h = auth(s.session_token);
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "A", birth_date: "1990-01-01" }),
    }),
    env
  );
  const queued = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, options: { lease: 1 } }),
      }),
      env
    )
  ).json();
  assert.equal(queued.status, "queued");

  const a = await claimOutboxJobs(env.LIFE_CODE_DB, { workerId: "w-a", limit: 5 });
  const b = await claimOutboxJobs(env.LIFE_CODE_DB, { workerId: "w-b", limit: 5 });
  assert.ok(a.length >= 1);
  assert.equal(b.length, 0, "second worker must not steal live lease");

  // Revoke consent then drain — must fail closed
  sqlite.prepare("UPDATE subject_consents SET revoked_at = ? WHERE subject_id = ?").run(new Date().toISOString(), sub.id);
  const processed = await drainAnalysisOutbox(env.LIFE_CODE_DB, { workerId: "w-c" });
  // lease still held by w-a; force expire lease
  sqlite.prepare("UPDATE analysis_jobs_outbox SET lease_expires_at = ? WHERE run_id = ?").run("2000-01-01T00:00:00.000Z", queued.id);
  const after = await drainAnalysisOutbox(env.LIFE_CODE_DB, { workerId: "w-c" });
  const run = sqlite.prepare("SELECT status, error_json FROM analysis_runs WHERE id = ?").get(queued.id);
  assert.equal(run.status, "failed");
  assert.match(run.error_json || "", /consent|revoked/);
  void processed;
  void after;
});

test("P0 BE-03: idempotency replay requires subject auth first", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "OwnerI");
  const other = await session(env, "OtherI");
  const h = auth(owner.session_token);
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "I", birth_date: "1990-01-01" }),
    }),
    env
  );
  const firstRes = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: { ...h, "Idempotency-Key": "p0-replay-key" },
      body: JSON.stringify({ subject_id: sub.id }),
    }),
    env
  );
  assert.equal(firstRes.status, 202);
  const first = await firstRes.json();

  const replayForeign = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: { ...auth(other.session_token), "Idempotency-Key": "p0-replay-key" },
      body: JSON.stringify({ subject_id: sub.id }),
    }),
    env
  );
  assert.equal(replayForeign.status, 403);

  const grantNoExpiry = await worker.fetch(
    new Request("https://api.local/api/v2/grants", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        user_id: other.user_id,
        subject_id: sub.id,
        resource: "analysis",
        action: "run",
        purpose: "analysis",
      }),
    }),
    env
  );
  assert.equal(grantNoExpiry.status, 400);

  const expires = new Date(Date.now() + 3600_000).toISOString();
  const grant = await worker.fetch(
    new Request("https://api.local/api/v2/grants", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        user_id: other.user_id,
        subject_id: sub.id,
        resource: "analysis",
        action: "run",
        purpose: "analysis",
        expires_at: expires,
      }),
    }),
    env
  );
  assert.equal(grant.status, 201);

  // Same client key from another actor is a different scoped key (no cross-actor replay)
  const otherFirst = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: { ...auth(other.session_token), "Idempotency-Key": "p0-replay-key" },
      body: JSON.stringify({ subject_id: sub.id }),
    }),
    env
  );
  assert.equal(otherFirst.status, 202);
  const otherBody = await otherFirst.json();
  const ownerReplay = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "Idempotency-Key": "p0-replay-key" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(ownerReplay.id, first.id);
  assert.notEqual(otherBody.id, ownerReplay.id);

  const stranger = await session(env, "StrangerGrant");
  const sh = auth(stranger.session_token);
  const grantBody = await grant.json();
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/grants/${grantBody.id}`, { method: "DELETE", headers: sh }), env)).status,
    403
  );
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/grants/${grantBody.id}`, { method: "DELETE", headers: h }), env)).status,
    200
  );

  const forgedGrant = await worker.fetch(
    new Request("https://api.local/api/v2/grants", {
      method: "POST",
      headers: sh,
      body: JSON.stringify({
        user_id: stranger.user_id,
        subject_id: sub.id,
        resource: "analysis",
        action: "read",
        expires_at: expires,
      }),
    }),
    env
  );
  assert.equal(forgedGrant.status, 403);
});

test("P0 BE-03: report lifecycle mutations and automation GET are owner-scoped", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "OwnerLife");
  const other = await session(env, "OtherLife");
  const h = auth(owner.session_token);
  const oh = auth(other.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "L", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  const expires = new Date(Date.now() + 3600_000).toISOString();
  await worker.fetch(
    new Request("https://api.local/api/v2/grants", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        user_id: other.user_id,
        subject_id: sub.id,
        resource: "report",
        action: "read",
        expires_at: expires,
      }),
    }),
    env
  );
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}`, { headers: oh }), env)).status, 200);
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/publish`, { method: "POST", headers: oh }), env)).status,
    403
  );
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/exports`, { method: "POST", headers: oh, body: "{}" }), env))
      .status,
    403
  );
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/publish`, { method: "POST", headers: h }), env)).status,
    200
  );

  const auto = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/automations", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ name: "nudge" }),
      }),
      env
    )
  ).json();
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/automations/${auto.id}`, { headers: oh }), env)).status, 403);
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/automations/${auto.id}`, { headers: h }), env)).status, 200);
  const tickets = await (await worker.fetch(new Request("https://api.local/api/v2/support/tickets", { headers: h }), env)).json();
  assert.ok(Array.isArray(tickets.tickets));
});

test("P0 BE-03: consent evidence_ref length; subjects list capped; eligibility HOLD", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "ConsentRef");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ purpose: "analysis", granted: true, evidence_ref: "e".repeat(201) }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ purpose: "analysis", granted: true, evidence_ref: "doc:consent-1" }),
        }),
        env
      )
    ).status,
    201
  );
  const listed = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { headers: h }), env)).json();
  assert.ok(Array.isArray(listed.subjects));
  const elig = await (
    await worker.fetch(new Request("https://api.local/api/v2/country-packs/vn/eligibility", { headers: h }), env)
  ).json();
  assert.equal(elig.release_status, "HOLD");
  assert.equal(elig.evidence, "NOT_CHECKED");
});

test("P0 BE-02/10: redirect_uri allowlist; export format allowlist; options size cap", async () => {
  const { env } = createTestDatabase();
  env.IDP_MODE = "mock";
  env.ALLOW_MOCK_IDP = "1";
  const badLogin = await worker.fetch(
    new Request("https://api.local/api/v2/auth/login?redirect_uri=https://evil.example/cb"),
    env
  );
  assert.equal(badLogin.status, 400);
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/auth/login?redirect_uri=http://lifecode.iai.one/cb"),
        env
      )
    ).status,
    400
  );
  const okLogin = await worker.fetch(
    new Request("https://api.local/api/v2/auth/login?redirect_uri=/app/home"),
    env
  );
  assert.equal(okLogin.status, 200);
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/auth/login?redirect_uri=http://localhost:3000/cb"),
        env
      )
    ).status,
    200
  );

  const s = await session(env, "ExpFmt");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "E", birth_date: "1990-01-01" }),
    }),
    env
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-runs", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject_id: sub.id, options: { pad: "x".repeat(3000) } }),
        }),
        env
      )
    ).status,
    400
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/reports/${rep.id}/exports`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ format: "exe" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/reports/${rep.id}/exports`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ format: "markdown" }),
        }),
        env
      )
    ).status,
    201
  );
});

test("P0 BE-04/10: hypothesis confidence/label guards; academy/practice stay HOLD", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "HypVal");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ label: "x", birth_date: "1990-01-01", confidence: 2 }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ label: "alt", birth_date: "1990-01-01", confidence: 0.5 }),
        }),
        env
      )
    ).status,
    201
  );
  const courses = await (await worker.fetch(new Request("https://api.local/api/v2/academy/courses", { headers: h }), env)).json();
  assert.equal(courses.release_status, "HOLD");
  const practice = await (await worker.fetch(new Request("https://api.local/api/v2/practice/cases", { headers: h }), env)).json();
  assert.equal(practice.release_status, "HOLD");
  const health = await worker.fetch(new Request("https://api.local/api/v2/health"), env);
  assert.equal(health.headers.get("referrer-policy"), "no-referrer");
});

test("P0 BE-03/10: grant expiry/resource guards; empty analysis-bundle rejected", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "GrantVal");
  const h = auth(owner.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/grants", {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            user_id: owner.user_id,
            subject_id: sub.id,
            resource: "subject",
            action: "read",
            expires_at: "2000-01-01T00:00:00.000Z",
          }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/grants", {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            user_id: owner.user_id,
            subject_id: sub.id,
            resource: "not-a-resource",
            action: "read",
            expires_at: new Date(Date.now() + 3600_000).toISOString(),
          }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-bundles", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject_id: sub.id, run_ids: [] }),
        }),
        env
      )
    ).status,
    400
  );
});

test("P0 BE-10/04: ticket/automation/profile field length guards; health stays HOLD", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "LenGuard");
  const h = auth(s.session_token);
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/support/tickets", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject: "x".repeat(201) }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/automations", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ name: "n".repeat(121) }),
        }),
        env
      )
    ).status,
    400
  );
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A", birth_date: "1990-01-01", birth_time: "25:99" }),
        }),
        env
      )
    ).status,
    400
  );
  const health = await (await worker.fetch(new Request("https://api.local/api/v2/health"), env)).json();
  assert.equal(health.release_status, "HOLD");
  assert.equal(health.provider_staging, "NOT_CHECKED");
});

test("P0 BE-06: TEST_DRAIN without allowlist/ops ignores user X-Drain-Jobs", async () => {
  const { env } = createTestDatabase();
  env.ALLOW_USER_TEST_DRAIN = "0";
  const s = await session(env, "DrainGate");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "D", birth_date: "1990-01-01" }),
    }),
    env
  );
  const blocked = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: { ...h, "X-Drain-Jobs": "1" },
      body: JSON.stringify({ subject_id: sub.id }),
    }),
    env
  );
  assert.equal(blocked.status, 202);
  const withOps = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: { ...h, "X-Drain-Jobs": "1", "X-Ops-Token": "test-ops-token" },
      body: JSON.stringify({ subject_id: sub.id, options: { ops_drain: 1 } }),
    }),
    env
  );
  assert.equal(withOps.status, 201);
});

test("P0 BE-10: method preview registry-only; impact estimate withheld; cache-control no-store", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "OpsPrev");
  const h = { ...auth(s.session_token), "X-Ops-Token": "test-ops-token" };
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/methods/NOPE/preview", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ input: {} }),
        }),
        env
      )
    ).status,
    404
  );
  const impact = await worker.fetch(
    new Request("https://api.local/api/v2/operations/method-releases/rel-1/impact", { headers: h }),
    env
  );
  assert.equal(impact.status, 200);
  assert.equal(impact.headers.get("cache-control"), "no-store");
  const body = await impact.json();
  assert.equal(body.impacted_subjects, null);
  assert.equal(body.estimate_status, "NOT_CHECKED");
  assert.equal(body.release_status, "HOLD");
});

test("P0 BE-10: numbers/names endpoints reject invalid inputs without default birth dates", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "NumVal");
  const h = auth(s.session_token);
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/numerology-full", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A B" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/bat-cuc", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ digits: "" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/names/compare", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ left: "An Nguyen", right: "An Tran" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/names/compare", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ left: "An Nguyen", right: "An Tran", birth_date: "1990-05-15" }),
        }),
        env
      )
    ).status,
    200
  );
});

test("P0 BE-08/04: HTML report escapes content; restore-from-backup is owner-local only", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "OwnerHtml");
  const other = await session(env, "OtherHtml");
  const h = auth(owner.session_token);
  const oh = auth(other.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "   ", birth_date: "1990-01-01" }),
        }),
        env
      )
    ).status,
    400
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  const ver = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "Safe Name", birth_date: "1990-01-01" }),
      }),
      env
    )
  ).json();
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  sqlite.prepare("UPDATE l1_reports SET content_markdown = ? WHERE id = ?").run("<script>alert(1)</script>", rep.id);
  const html = await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}?format=html`, { headers: h }), env);
  assert.equal(html.status, 200);
  const body = await html.text();
  assert.ok(body.includes("&lt;script&gt;"));
  assert.ok(!body.includes("<script>alert"));

  await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/deletion-jobs`, { method: "POST", headers: h }), env);
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/restore-from-backup`, {
          method: "POST",
          headers: oh,
          body: JSON.stringify({ backup: { subject: { id: sub.id, head_version_id: ver.id } } }),
        }),
        env
      )
    ).status,
    403
  );
  const restored = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/restore-from-backup`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ backup: { subject: { id: sub.id, head_version_id: ver.id } } }),
      }),
      env
    )
  ).json();
  assert.equal(restored.ok, true);
  assert.equal(restored.provider_restore, "NOT_CHECKED");
  assert.equal(restored.release_status, "HOLD");
});

test("P0 BE-07/10: analysis-run compare returns structured diff; claims lookup by id only", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "OwnerCmp");
  const h = auth(owner.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "C", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const cmp = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs/compare", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ left_run_id: run.id, right_run_id: run.id }),
      }),
      env
    )
  ).json();
  assert.equal(cmp.diff.status_changed, false);
  assert.ok(Array.isArray(cmp.diff.methods.left));
  const claim = sqlite.prepare("SELECT id, claim_type FROM claim_graph_entries WHERE run_id = ? LIMIT 1").get(run.id);
  assert.ok(claim?.id);
  const byType = await worker.fetch(
    new Request(`https://api.local/api/v2/claims/${claim.claim_type}/provenance`, { headers: h }),
    env
  );
  assert.ok([400, 404].includes(byType.status));
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/claims/${claim.id}/provenance`, { headers: h }), env)).status,
    200
  );
  const deps = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/dependencies`, { headers: h }), env)
  ).json();
  assert.ok(deps.dependencies.profile_version_id);
  assert.equal(deps.dependencies.consent.purpose, "analysis");
});

test("P0 BE-04/03: reject invalid birth_date and consent purpose; org membership unverified", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "OwnerVal");
  const h = auth(owner.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ purpose: "bad purpose!", granted: true }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A", birth_date: "1990-13-40" }),
        }),
        env
      )
    ).status,
    400
  );
  const org = await (await worker.fetch(new Request("https://api.local/api/v2/organizations/acme/overview", { headers: h }), env)).json();
  assert.equal(org.membership, "unverified");
  assert.equal(org.members, null);
  assert.equal(org.release_status, "HOLD");
});

test("P0 BE-03: hypotheses/plans owner-only; logout can revoke all sessions", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "OwnerHyp");
  const other = await session(env, "OtherHyp");
  const h = auth(owner.session_token);
  const oh = auth(other.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  const expires = new Date(Date.now() + 3600_000).toISOString();
  await worker.fetch(
    new Request("https://api.local/api/v2/grants", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        user_id: other.user_id,
        subject_id: sub.id,
        resource: "subject",
        action: "read",
        expires_at: expires,
      }),
    }),
    env
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
          method: "POST",
          headers: oh,
          body: JSON.stringify({ label: "alt", birth_date: "1990-01-01" }),
        }),
        env
      )
    ).status,
    403
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
          method: "POST",
          headers: oh,
          body: JSON.stringify({ title: "plan" }),
        }),
        env
      )
    ).status,
    403
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ label: "alt", birth_date: "1990-01-01" }),
        }),
        env
      )
    ).status,
    201
  );

  const sessions = await (await worker.fetch(new Request("https://api.local/api/v2/auth/sessions", { headers: h }), env)).json();
  assert.ok(sessions.sessions.some((s) => s.current));
  const second = await (
    await worker.fetch(
      new Request("https://api.local/api/v1/session/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "OwnerHyp", user_id: owner.user_id }),
      }),
      env
    )
  ).json();
  assert.equal(second.user_id, owner.user_id);
  assert.notEqual(second.session_token, owner.session_token);
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/auth/logout", {
          method: "POST",
          headers: auth(second.session_token),
          body: JSON.stringify({ revoke_all_sessions: true }),
        }),
        env
      )
    ).status,
    200
  );
  const open = sqlite
    .prepare("SELECT COUNT(*) AS c FROM user_sessions WHERE user_id = ? AND revoked_at IS NULL")
    .get(owner.user_id).c;
  assert.equal(open, 0);
});

test("P0 BE-03: offline-batches reject foreign writers; commerce stays WAITING_PROVIDER", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "OwnerOff");
  const other = await session(env, "OtherOff");
  const h = auth(owner.session_token);
  const oh = auth(other.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/offline-batches`, {
          method: "POST",
          headers: oh,
          body: JSON.stringify({ items: [{ op: "note" }] }),
        }),
        env
      )
    ).status,
    403
  );
  const ok = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/offline-batches`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ items: [{ op: "note" }] }),
    }),
    env
  );
  assert.equal(ok.status, 202);
  const commerce = await worker.fetch(new Request("https://api.local/api/v2/orders", { method: "POST", headers: h, body: "{}" }), env);
  assert.equal(commerce.status, 503);
  const commerceBody = await commerce.json();
  assert.equal(commerceBody.provider_status, "WAITING_PROVIDER");
  const autos = await (await worker.fetch(new Request("https://api.local/api/v2/automations", { headers: h }), env)).json();
  assert.ok(Array.isArray(autos.automations));
});

test("P0 BE-03: deletion-job and legacy-transfer reads are owner-scoped", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "OwnerDel");
  const other = await session(env, "OtherDel");
  const h = auth(owner.session_token);
  const oh = auth(other.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  const del = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/deletion-jobs`, { method: "POST", headers: h }), env)
  ).json();
  assert.ok(del.id);
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/deletion-jobs/${del.id}`, { headers: oh }), env)).status, 403);
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/deletion-jobs/${del.id}`, { headers: h }), env)).status, 200);

  const transfer = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/legacy-transfers", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ from: "v1" }),
      }),
      env
    )
  ).json();
  assert.equal(transfer.requested_by, owner.user_id);
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/legacy-transfers/${transfer.id}`, { headers: oh }), env)).status,
    403
  );
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/legacy-transfers/${transfer.id}`, { headers: h }), env)).status,
    200
  );
});

test("P0 BE-06: final write bound to live lease and purpose consent", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "LeaseWrite");
  const h = auth(s.session_token);
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "marketing", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "L", birth_date: "1990-01-01" }),
    }),
    env
  );
  const denied = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ subject_id: sub.id }),
    }),
    env
  );
  assert.equal(denied.status, 403);

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "life_code_level_1_analysis", granted: true }),
    }),
    env
  );
  const queued = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const claimed = await claimOutboxJobs(env.LIFE_CODE_DB, { workerId: "lease-w", limit: 1, leaseMs: 50 });
  assert.equal(claimed.length, 1);
  sqlite.prepare("UPDATE analysis_jobs_outbox SET lease_expires_at = ? WHERE id = ?").run("2000-01-01T00:00:00.000Z", claimed[0]);
  const { processClaimedOutbox } = await import("../src/jobs.mjs");
  const result = await processClaimedOutbox(env.LIFE_CODE_DB, claimed[0], { workerId: "lease-w" });
  assert.equal(result.failed, true);
  assert.match(result.reason || "", /lease/);
  const run = sqlite.prepare("SELECT status FROM analysis_runs WHERE id = ?").get(queued.id);
  assert.equal(run.status, "failed");
});

test("P0 BE-03/10: analysis-bundle and claim provenance require subject auth", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "BundleOwner");
  const other = await session(env, "BundleOther");
  const h = auth(owner.session_token);
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "B", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const bundle = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-bundles", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, run_ids: [run.id] }),
      }),
      env
    )
  ).json();
  assert.equal(bundle.status, "queued");
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/analysis-bundles/${bundle.id}`, { headers: auth(other.session_token) }), env))
      .status,
    403
  );
  const claim = sqlite.prepare("SELECT id FROM claim_graph_entries WHERE run_id = ? LIMIT 1").get(run.id);
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/claims/${claim.id}/provenance`, { headers: auth(other.session_token) }), env))
      .status,
    403
  );
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/claims/${claim.id}/provenance`, { headers: h }), env)).status,
    200
  );
});

test("P0 BE-08: full inventory purge includes artifacts; restore blocked after receipts", async () => {
  const { env, sqlite } = createTestDatabase();
  const { advanceDeletionJob, restoreSubjectIfAllowed, DELETION_INVENTORY, verifySubjectInventoryEmpty } = await import(
    "../src/jobs.mjs"
  );
  const s = await session(env, "Purge");
  const h = auth(s.session_token);
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "P", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", { method: "POST", headers: h, body: JSON.stringify({ analysis_run_id: run.id }) }),
      env
    )
  ).json();
  const now = new Date().toISOString();
  sqlite
    .prepare(
      `INSERT INTO artifacts (id, subject_id, report_id, kind, body, created_at) VALUES (?, ?, ?, 'pdf', 'blob://x', ?)`
    )
    .run(crypto.randomUUID(), sub.id, rep.id, now);
  sqlite
    .prepare(
      `INSERT INTO user_grants (id, user_id, resource, action, created_at, revoked_at, expires_at, subject_id, purpose)
       VALUES (?, ?, 'subject', 'read', ?, NULL, ?, ?, NULL)`
    )
    .run(crypto.randomUUID(), s.user_id, now, new Date(Date.now() + 3600_000).toISOString(), sub.id);

  const del = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/deletion-jobs`, { method: "POST", headers: h }), env)
  ).json();
  assert.deepEqual(del.stores, [...DELETION_INVENTORY]);

  const advanced = await advanceDeletionJob(env.LIFE_CODE_DB, del.id);
  assert.equal(advanced.status, "completed");
  const inventory = await verifySubjectInventoryEmpty(env.LIFE_CODE_DB, sub.id);
  assert.equal(inventory.residual, 0);
  assert.equal(inventory.checks.artifacts, 0);
  assert.equal(inventory.checks.reports, 0);
  assert.equal(inventory.checks.grants, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM deletion_purge_receipts WHERE job_id = ?").get(del.id).c, DELETION_INVENTORY.length);

  const restore = await restoreSubjectIfAllowed(env.LIFE_CODE_DB, sub.id);
  assert.equal(restore.ok, false);
  assert.equal(restore.reason, "irreversible_purge_receipts_present");
});

test("P0 BE-03/08: report revisions and deletion-job stores are capped lists", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "ListCaps");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "Cap", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  const revs = await (
    await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/revisions`, { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(revs.revisions));
  assert.ok(revs.revisions.length >= 1);
  assert.ok(revs.revisions.length <= 100);

  const del = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/deletion-jobs`, { method: "POST", headers: h }), env)
  ).json();
  const job = await (
    await worker.fetch(new Request(`https://api.local/api/v2/deletion-jobs/${del.id}`, { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(job.stores));
  assert.ok(job.stores.length <= 100);
});

test("P0 BE-10: global JSON body ceiling rejects oversized and invalid payloads", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "BodyCap");
  const h = auth(s.session_token);
  const huge = "x".repeat(262145);
  const oversized = await worker.fetch(
    new Request("https://api.local/api/v2/subjects", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ note: huge }),
    }),
    env
  );
  assert.equal(oversized.status, 413);
  const badJson = await worker.fetch(
    new Request("https://api.local/api/v2/subjects", {
      method: "POST",
      headers: h,
      body: "{not-json",
    }),
    env
  );
  assert.equal(badJson.status, 400);
});

test("P0 BE-10: reject non-JSON Content-Type; responses set X-Frame-Options DENY", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "MediaType");
  const unsupported = await worker.fetch(
    new Request("https://api.local/api/v2/subjects", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${s.session_token}`,
        "content-type": "text/html",
      },
      body: "not-json",
    }),
    env
  );
  assert.equal(unsupported.status, 415);
  const ok = await worker.fetch(
    new Request("https://api.local/api/v2/subjects", {
      method: "POST",
      headers: auth(s.session_token),
      body: "{}",
    }),
    env
  );
  assert.equal(ok.status, 201);
  assert.equal(ok.headers.get("x-frame-options"), "DENY");
  assert.equal(ok.headers.get("x-content-type-options"), "nosniff");
});

test("P0 BE-08/10: set-based purge residual zero; psychomatrix drains body then 501; CORP headers", async () => {
  const { env, sqlite } = createTestDatabase();
  const { advanceDeletionJob, DELETION_INVENTORY, verifySubjectInventoryEmpty } = await import("../src/jobs.mjs");
  const s = await session(env, "SetPurge");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "Set", birth_date: "1991-02-02" }),
    }),
    env
  );
  await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: { ...h, "X-Drain-Jobs": "1" },
      body: JSON.stringify({ subject_id: sub.id }),
    }),
    env
  );
  const del = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/deletion-jobs`, { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(del.stores.length, DELETION_INVENTORY.length);
  const advanced = await advanceDeletionJob(env.LIFE_CODE_DB, del.id);
  assert.equal(advanced.status, "completed");
  const inventory = await verifySubjectInventoryEmpty(env.LIFE_CODE_DB, sub.id);
  assert.equal(inventory.residual, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM analysis_runs WHERE subject_id = ?").get(sub.id).c, 0);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/psychomatrix", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ note: "x".repeat(1000) }),
        }),
        env
      )
    ).status,
    400
  );
  const psycho = await worker.fetch(
    new Request("https://api.local/api/v2/numbers/psychomatrix", {
      method: "POST",
      headers: h,
      body: "{}",
    }),
    env
  );
  assert.equal(psycho.status, 501);
  assert.equal(psycho.headers.get("cross-origin-resource-policy"), "same-site");
  assert.match(psycho.headers.get("permissions-policy") || "", /camera=\(\)/);
});

test("P0 BE-03: grant and privacy-deletion creates are rate-limited", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "GrantRL");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  const expires = new Date(Date.now() + 3600_000).toISOString();
  let lastGrant = 201;
  for (let i = 0; i < 35; i++) {
    lastGrant = (
      await worker.fetch(
        new Request("https://api.local/api/v2/grants", {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            subject_id: sub.id,
            resource: "subject",
            action: "read",
            expires_at: expires,
            user_id: s.user_id,
          }),
        }),
        env
      )
    ).status;
    if (lastGrant === 429) break;
  }
  assert.equal(lastGrant, 429);

  let lastPriv = 202;
  for (let i = 0; i < 15; i++) {
    lastPriv = (
      await worker.fetch(
        new Request("https://api.local/api/v2/privacy/deletion-requests", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject_id: sub.id }),
        }),
        env
      )
    ).status;
    if (lastPriv === 429) break;
  }
  assert.equal(lastPriv, 429);
});

test("P0 BE-03: consent and ticket creates are rate-limited", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "ConsentRL");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  let lastConsent = 201;
  for (let i = 0; i < 45; i++) {
    lastConsent = (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ purpose: `analysis_${i}`, granted: true }),
        }),
        env
      )
    ).status;
    if (lastConsent === 429) break;
  }
  assert.equal(lastConsent, 429);

  let lastTicket = 201;
  for (let i = 0; i < 25; i++) {
    lastTicket = (
      await worker.fetch(
        new Request("https://api.local/api/v2/support/tickets", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject: `t-${i}` }),
        }),
        env
      )
    ).status;
    if (lastTicket === 429) break;
  }
  assert.equal(lastTicket, 429);
});

test("P0 BE-03/08: hypothesis rate limit; grant user_id format; deletion-job rate limit", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "HypRL");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/grants", {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            subject_id: sub.id,
            user_id: "bad",
            resource: "subject",
            action: "read",
            expires_at: new Date(Date.now() + 3600_000).toISOString(),
          }),
        }),
        env
      )
    ).status,
    400
  );
  let lastHyp = 201;
  for (let i = 0; i < 35; i++) {
    lastHyp = (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ label: `h-${i}`, birth_date: "1990-01-01" }),
        }),
        env
      )
    ).status;
    if (lastHyp === 429) break;
  }
  assert.equal(lastHyp, 429);

  let lastDel = 202;
  for (let i = 0; i < 8; i++) {
    const one = await (
      await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
    ).json();
    lastDel = (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${one.id}/deletion-jobs`, { method: "POST", headers: h, body: "{}" }),
        env
      )
    ).status;
    if (lastDel === 429) break;
  }
  assert.equal(lastDel, 429);
});

test("P0 BE-07/10: withdrawn report is immutable for publish/export/review", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Withdrawn");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "W", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/withdraw`, { method: "POST", headers: h, body: "{}" }), env))
      .status,
    200
  );
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/publish`, { method: "POST", headers: h, body: "{}" }), env))
      .status,
    409
  );
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/exports`, { method: "POST", headers: h, body: "{}" }), env))
      .status,
    409
  );
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/review`, { method: "POST", headers: h, body: "{}" }), env))
      .status,
    409
  );
});

test("P0 BE-06/03: analysis cancel is idempotent; data-exports are rate-limited", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "CancelIdem");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "C", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/cancel`, { method: "POST", headers: h, body: "{}" }), env))
      .status,
    200
  );
  const again = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/analysis-runs/${run.id}/cancel`, { method: "POST", headers: h, body: "{}" }),
      env
    )
  ).json();
  assert.equal(again.status, "cancelled");
  assert.equal(again.idempotent, true);

  let lastExport = 202;
  for (let i = 0; i < 15; i++) {
    lastExport = (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/data-exports`, { method: "POST", headers: h, body: "{}" }),
        env
      )
    ).status;
    if (lastExport === 429) break;
  }
  assert.equal(lastExport, 429);
});

test("P0 BE-03: report diff requires access on both reports; commerce sets security headers", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "DiffOwner");
  const other = await session(env, "DiffOther");
  const h = auth(owner.session_token);
  const oh = auth(other.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "D", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/diff/${rep.id}`, { headers: oh }), env)).status,
    403
  );
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/diff/${rep.id}`, { headers: h }), env)).status,
    200
  );
  const commerce = await worker.fetch(new Request("https://api.local/api/v2/orders", { method: "POST", headers: h, body: "{}" }), env);
  assert.equal(commerce.status, 503);
  assert.equal(commerce.headers.get("x-frame-options"), "DENY");
  assert.equal(commerce.headers.get("cache-control"), "no-store");
  assert.equal(commerce.headers.get("cross-origin-resource-policy"), "same-site");
});

test("P0 BE-06/10: job status redacts lease/payload; HTML report sets no-store and nosniff", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "JobRedact");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "J", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const job = await (await worker.fetch(new Request(`https://api.local/api/v2/jobs/${run.id}`, { headers: h }), env)).json();
  assert.equal(job.run_id, run.id);
  assert.equal(Object.prototype.hasOwnProperty.call(job, "payload_json"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(job, "lease_owner"), false);
  assert.ok(job.status);

  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  const html = await worker.fetch(
    new Request(`https://api.local/api/v2/reports/${rep.id}?format=html`, { headers: h }),
    env
  );
  assert.equal(html.status, 200);
  assert.equal(html.headers.get("cache-control"), "no-store");
  assert.equal(html.headers.get("x-content-type-options"), "nosniff");
  assert.equal(html.headers.get("x-frame-options"), "DENY");
});

test("P0 BE-10: ticket/automation/bundle/legacy GETs return shaped fields only", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "ShapeGet");
  const h = auth(s.session_token);
  const ticket = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/support/tickets", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject: "shape" }),
      }),
      env
    )
  ).json();
  const ticketGet = await (await worker.fetch(new Request(`https://api.local/api/v2/support/tickets/${ticket.id}`, { headers: h }), env)).json();
  assert.equal(ticketGet.id, ticket.id);
  assert.equal(Object.prototype.hasOwnProperty.call(ticketGet, "user_id"), false);

  const auto = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/automations", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ name: "shape-auto" }),
      }),
      env
    )
  ).json();
  const autoGet = await (await worker.fetch(new Request(`https://api.local/api/v2/automations/${auto.id}`, { headers: h }), env)).json();
  assert.equal(autoGet.name, "shape-auto");
  assert.equal(Object.prototype.hasOwnProperty.call(autoGet, "user_id"), false);

  const transfer = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/legacy-transfers", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ from: "v1" }),
      }),
      env
    )
  ).json();
  const legacyGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/legacy-transfers/${transfer.id}`, { headers: h }), env)
  ).json();
  assert.equal(legacyGet.requested_by, s.user_id);
  assert.equal(Object.prototype.hasOwnProperty.call(legacyGet, "payload_json"), false);
  assert.equal(legacyGet.payload.from, "v1");
});

test("P0 BE-04/08: profile/consent/privacy GETs return shaped fields; metadata parsed", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "ShapeCore");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  const subGet = await (await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}`, { headers: h }), env)).json();
  assert.equal(subGet.id, sub.id);
  assert.ok(subGet.owner_user_id);

  const ver = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "Shape", birth_date: "1990-01-01", metadata: { note: "x" } }),
      }),
      env
    )
  ).json();
  const verGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions/${ver.id}`, { headers: h }), env)
  ).json();
  assert.equal(verGet.full_name, "Shape");
  assert.equal(Object.prototype.hasOwnProperty.call(verGet, "metadata_json"), false);
  assert.equal(verGet.metadata?.note, "x");

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true, evidence_ref: "doc:1" }),
    }),
    env
  );
  const consents = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(consents.consents));
  assert.equal(consents.consents[0].purpose, "analysis");

  const priv = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/privacy/deletion-requests", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const privGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/privacy/deletion-requests/${priv.id}`, { headers: h }), env)
  ).json();
  assert.equal(privGet.status, "pending");
  assert.equal(privGet.subject_id, sub.id);
});

test("P0 BE-08/07: deletion-job GET shaped; /results requires completed; claim provenance shaped", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "ShapeDel");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  const del = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/deletion-jobs`, { method: "POST", headers: h, body: "{}" }),
      env
    )
  ).json();
  const jobGet = await (await worker.fetch(new Request(`https://api.local/api/v2/deletion-jobs/${del.id}`, { headers: h }), env)).json();
  assert.equal(jobGet.id, del.id);
  assert.ok(Array.isArray(jobGet.stores));
  assert.equal(Object.prototype.hasOwnProperty.call(jobGet, "scope_json"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(jobGet, "error_json"), false);

  const sub2 = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub2.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub2.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "R", birth_date: "1990-01-01" }),
    }),
    env
  );
  const queued = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub2.id }),
      }),
      env
    )
  ).json();
  assert.equal((await worker.fetch(new Request(`https://api.local/api/v2/results/${queued.id}`, { headers: h }), env)).status, 409);

  const runRes = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ subject_id: sub2.id }),
    }),
    env
  );
  assert.equal(runRes.status, 202);
  const run = await runRes.json();
  assert.ok(run.id);
  await drainAnalysisOutbox(env.LIFE_CODE_DB, { workerId: "shape-del" });
  const completed = sqlite.prepare("SELECT status FROM analysis_runs WHERE id = ?").get(run.id);
  assert.equal(completed.status, "completed");
  const claim = sqlite.prepare("SELECT id, claim_type FROM claim_graph_entries WHERE run_id = ? LIMIT 1").get(run.id);
  assert.ok(claim?.id);
  const prov = await (await worker.fetch(new Request(`https://api.local/api/v2/claims/${claim.id}/provenance`, { headers: h }), env)).json();
  assert.equal(prov.claim_id, claim.id);
  assert.equal(prov.claim.id, claim.id);
  assert.equal(prov.claim.claim_type, claim.claim_type);
});

test("P0 BE-03/10: sessions list is active-only; drain response omits consent internals; report status exposed", async () => {
  const { env } = createTestDatabase();
  env.OPS_TOKEN = "test-ops-token";
  const s = await session(env, "SessShape");
  const h = auth(s.session_token);
  await worker.fetch(
    new Request("https://api.local/api/v2/auth/logout", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ revoke_all_sessions: false }),
    }),
    env
  );
  // New session after logout of previous bearer
  const s2 = await session(env, "SessShape2");
  const h2 = auth(s2.session_token);
  const sessions = await (await worker.fetch(new Request("https://api.local/api/v2/auth/sessions", { headers: h2 }), env)).json();
  assert.ok(Array.isArray(sessions.sessions));
  assert.ok(sessions.sessions.every((x) => !Object.prototype.hasOwnProperty.call(x, "revoked_at")));
  assert.ok(sessions.sessions.some((x) => x.current === true));

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h2, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h2,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h2,
      body: JSON.stringify({ full_name: "Drain", birth_date: "1990-01-01" }),
    }),
    env
  );
  await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: h2,
      body: JSON.stringify({ subject_id: sub.id }),
    }),
    env
  );
  const drained = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/internal/drain-analysis", {
        method: "POST",
        headers: { "X-Ops-Token": "test-ops-token", "content-type": "application/json" },
        body: "{}",
      }),
      env
    )
  ).json();
  assert.ok(drained.processed >= 1);
  assert.ok(Array.isArray(drained.runs));
  assert.ok(drained.runs.every((r) => !Object.prototype.hasOwnProperty.call(r, "consent_id")));
  assert.ok(drained.runs.every((r) => !Object.prototype.hasOwnProperty.call(r, "consent_purpose")));

  const run = drained.runs.find((r) => r.status === "completed");
  assert.ok(run?.id);
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h2,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  const repGet = await (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}`, { headers: h2 }), env)).json();
  assert.equal(repGet.status, "draft");
  const listed = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/reports`, { headers: h2 }), env)
  ).json();
  assert.ok(listed.reports.some((r) => r.id === rep.id && r.status === "draft"));
});

test("P0 hardening: analysis create/replay shapes; check-in status; failed-run error", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "ShapeOwner");
  const h = auth(owner.session_token);
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "Shape", birth_date: "1991-02-02" }),
    }),
    env
  );

  const createRes = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: { ...h, "Idempotency-Key": "shape-key-1" },
      body: JSON.stringify({ subject_id: sub.id, options: { debug_secret: "x" } }),
    }),
    env
  );
  assert.equal(createRes.status, 202);
  const created = await createRes.json();
  assert.equal(created.status, "queued");
  assert.equal(Object.prototype.hasOwnProperty.call(created, "actor_user_id"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(created, "tenant_id"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(created, "options"), false);

  const replay = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "Idempotency-Key": "shape-key-1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(replay.id, created.id);
  assert.equal(replay.idempotent, true);
  assert.equal(Object.prototype.hasOwnProperty.call(replay, "actor_user_id"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(replay, "options"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(replay, "consent_id"), false);

  const planRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ title: "shape-plan" }),
    }),
    env
  );
  assert.equal(planRes.status, 201);
  const plan = await planRes.json();
  assert.ok(plan.id);
  const badCheckin = await worker.fetch(
    new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ subject_id: sub.id, status: "hacked", notes: "no" }),
    }),
    env
  );
  assert.equal(badCheckin.status, 400);

  // Force a failed run and confirm GET only exposes a safe error code
  sqlite
    .prepare(
      `UPDATE analysis_runs SET status = 'failed', error_json = ?, completed_at = ? WHERE id = ?`
    )
    .run(JSON.stringify({ error: "consent_revoked_or_missing", stack: "secret" }), new Date().toISOString(), created.id);
  const failedGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${created.id}`, { headers: h }), env)
  ).json();
  assert.equal(failedGet.status, "failed");
  assert.equal(failedGet.error, "consent_revoked_or_missing");
  assert.equal(Object.prototype.hasOwnProperty.call(failedGet, "error_json"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(failedGet, "stack"), false);
});

test("P0 hardening: observation payload isolation; plan milestones; offline item scalars", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "ObsOwner");
  const h = auth(owner.session_token);
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ kind: "note", secret: "should-not-persist", payload: { text: "ok" } }),
        }),
        env
      )
    ).status,
    400
  );

  const okObs = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ kind: "note", payload: { text: "ok" } }),
    }),
    env
  );
  assert.equal(okObs.status, 201);
  const obs = await okObs.json();
  const stored = sqlite.prepare("SELECT payload_json FROM subject_observations WHERE id = ?").get(obs.id);
  assert.equal(JSON.parse(stored.payload_json).text, "ok");
  assert.equal(Object.prototype.hasOwnProperty.call(JSON.parse(stored.payload_json), "secret"), false);

  const noPayload = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ kind: "note" }),
    }),
    env
  );
  assert.equal(noPayload.status, 201);
  const noPayloadBody = await noPayload.json();
  const storedEmpty = sqlite.prepare("SELECT payload_json FROM subject_observations WHERE id = ?").get(noPayloadBody.id);
  assert.deepEqual(JSON.parse(storedEmpty.payload_json), {});

  const badKind = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ kind: "bad kind!", payload: {} }),
    }),
    env
  );
  assert.equal(badKind.status, 400);

  const badMilestone = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ title: "p", milestones: [42] }),
    }),
    env
  );
  assert.equal(badMilestone.status, 400);

  const goodPlan = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ title: "p", milestones: ["Day 1", { title: "Day 2", due_at: "2026-12-01", extra: "drop" }] }),
    }),
    env
  );
  assert.equal(goodPlan.status, 201);
  const plan = await goodPlan.json();
  assert.deepEqual(plan.milestones, [{ title: "Day 1" }, { title: "Day 2", due_at: "2026-12-01" }]);

  const nestedOffline = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/offline-batches`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ items: [{ type: "ping", nested: { a: 1 } }] }),
    }),
    env
  );
  assert.equal(nestedOffline.status, 400);

  const okOffline = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/offline-batches`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ items: [{ type: "ping", n: 1 }] }),
    }),
    env
  );
  assert.equal(okOffline.status, 202);
});

test("P0 hardening: shallow metadata/options; questionnaire scalars; subject GET shaped", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "MetaOwner");
  const h = auth(owner.session_token);
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();

  const badMeta = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        full_name: "Meta User",
        birth_date: "1990-01-01",
        metadata: { nested: { x: 1 } },
      }),
    }),
    env
  );
  assert.equal(badMeta.status, 400);

  const goodMeta = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        full_name: "Meta User",
        birth_date: "1990-01-01",
        metadata: { source: "clinic", n: 1 },
      }),
    }),
    env
  );
  assert.equal(goodMeta.status, 201);

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );

  const badOpts = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ subject_id: sub.id, options: { deep: { a: 1 } } }),
    }),
    env
  );
  assert.equal(badOpts.status, 400);

  const badAnswers = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/questionnaire-responses`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ answers: { q1: { nested: true } } }),
    }),
    env
  );
  assert.equal(badAnswers.status, 400);

  const goodAnswers = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/questionnaire-responses`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ instrument_id: "intake_v1", answers: { q1: "yes", score: 3 } }),
    }),
    env
  );
  assert.equal(goodAnswers.status, 201);

  const subjectGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}`, { headers: h }), env)
  ).json();
  assert.equal(subjectGet.id, sub.id);
  assert.equal(Object.prototype.hasOwnProperty.call(subjectGet, "owner_user_id"), true);
  assert.equal(Object.prototype.hasOwnProperty.call(subjectGet, "etag"), false);
});

test("P0 hardening: method preview input; legacy scalar payload; hyp birth_time; bundle run_ids", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "PrevLegacy");
  const h = auth(owner.session_token);

  const previewNoInput = await worker.fetch(
    new Request("https://api.local/api/v2/methods/NUM23/preview", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01" }),
    }),
    env
  );
  assert.equal(previewNoInput.status, 400);

  const previewOk = await worker.fetch(
    new Request("https://api.local/api/v2/methods/NUM23/preview", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ input: { full_name: "A B", birth_date: "1990-01-01" } }),
    }),
    env
  );
  assert.equal(previewOk.status, 200);

  const nestedLegacy = await worker.fetch(
    new Request("https://api.local/api/v2/legacy-transfers", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ from: "v1", nested: { a: 1 } }),
    }),
    env
  );
  assert.equal(nestedLegacy.status, 400);

  const legacy = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/legacy-transfers", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ from: "v1", note: "ok" }),
      }),
      env
    )
  ).json();
  const legacyGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/legacy-transfers/${legacy.id}`, { headers: h }), env)
  ).json();
  assert.equal(legacyGet.payload.from, "v1");
  assert.equal(legacyGet.payload.note, "ok");
  assert.equal(Object.prototype.hasOwnProperty.call(legacyGet.payload, "requested_by"), false);

  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();
  const badHypTime = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ label: "x", birth_date: "1990-01-01", birth_time: "99:99" }),
    }),
    env
  );
  assert.equal(badHypTime.status, 400);

  const badBundle = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-bundles", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ subject_id: sub.id, run_ids: [123] }),
    }),
    env
  );
  assert.equal(badBundle.status, 400);
});

test("P0 hardening: y_policy; Idempotency-Key charset; backup shape; compare ids", async () => {
  const { env } = createTestDatabase();
  env.OPS_TOKEN = "test-ops-token";
  const owner = await session(env, "YPolOwner");
  const h = auth(owner.session_token);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/numerology-full", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01", y_policy: "weird" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/numerology-full", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01", y_policy: "vowel" }),
        }),
        env
      )
    ).status,
    200
  );

  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01" }),
    }),
    env
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-runs", {
          method: "POST",
          headers: { ...h, "Idempotency-Key": "bad key!" },
          body: JSON.stringify({ subject_id: sub.id }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/restore-from-backup`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ backup: [] }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-runs/compare", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ left: "short", right: "also" }),
        }),
        env
      )
    ).status,
    400
  );

  const ops = { ...h, "X-Ops-Token": "test-ops-token" };
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/admin/country-packs", {
          method: "POST",
          headers: ops,
          body: JSON.stringify({ country_id: "!!" }),
        }),
        env
      )
    ).status,
    400
  );
});

test("P0 hardening: evidence_ref charset; course_id; same-subject compare; resolve id", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "EvRefOwner");
  const other = await session(env, "EvRefOther");
  const h = auth(owner.session_token);
  const oh = auth(other.session_token);
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ purpose: "analysis", granted: true, evidence_ref: "bad ref!" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ purpose: "analysis", granted: true, evidence_ref: "urn:form:intake-v1" }),
        }),
        env
      )
    ).status,
    201
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/academy/assignments", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ course_id: "bad course" }),
        }),
        env
      )
    ).status,
    400
  );

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01" }),
    }),
    env
  );
  const runA = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();

  const otherSub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: oh, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${otherSub.id}/consents`, {
      method: "POST",
      headers: oh,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${otherSub.id}/profile-versions`, {
      method: "POST",
      headers: oh,
      body: JSON.stringify({ full_name: "C D", birth_date: "1991-02-02" }),
    }),
    env
  );
  const runB = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: oh,
        body: JSON.stringify({ subject_id: otherSub.id }),
      }),
      env
    )
  ).json();

  // Owner has no access to other subject's run → 403 (before same-subject rule)
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-runs/compare", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ left_run_id: runA.id, right_run_id: runB.id }),
        }),
        env
      )
    ).status,
    403
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses/resolve`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ hypothesis_id: "short" }),
        }),
        env
      )
    ).status,
    400
  );
});

test("P0 hardening: redirect_uri; method path ids; automation controls; report provenance", async () => {
  const { env } = createTestDatabase();
  env.ALLOW_MOCK_IDP = "1";
  env.IDP_MODE = "mock";
  const owner = await session(env, "RedirOwner");
  const h = auth(owner.session_token);

  assert.equal(
    (await worker.fetch(new Request("https://api.local/api/v2/auth/login?redirect_uri=%0d%0aSet-Cookie:x"), env)).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/methods/bad!id/preview", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ input: {} }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/automations", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ name: "bad\tname" }),
        }),
        env
      )
    ).status,
    400
  );

  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01" }),
    }),
    env
  );
  env.TEST_DRAIN = "1";
  env.ALLOW_USER_TEST_DRAIN = "1";
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  const repGet = await (await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}`, { headers: h }), env)).json();
  assert.ok(repGet.provenance?.provenance_hash);
  assert.equal(typeof repGet.provenance.claims_count, "number");
  assert.equal(Object.prototype.hasOwnProperty.call(repGet.provenance, "claims"), false);
});

test("P0 hardening: observation scalars; base_version_id; path ids; ticket controls", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "ObsScalar");
  const h = auth(owner.session_token);
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();

  const nestedObs = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ kind: "note", payload: { text: "ok", nested: { a: 1 } } }),
    }),
    env
  );
  assert.equal(nestedObs.status, 400);

  const okObs = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ kind: "note", payload: { text: "ok", n: 1 } }),
    }),
    env
  );
  assert.equal(okObs.status, 201);
  const oid = (await okObs.json()).id;
  assert.deepEqual(JSON.parse(sqlite.prepare("SELECT payload_json FROM subject_observations WHERE id = ?").get(oid).payload_json), {
    text: "ok",
    n: 1,
  });

  const v1 = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01" }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01", base_version_id: "short" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.ok(v1.id);

  assert.equal(
    (await worker.fetch(new Request("https://api.local/api/v2/country-packs/!!/eligibility", { headers: h }), env)).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/support/tickets", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject: "bad\nline" }),
        }),
        env
      )
    ).status,
    400
  );
});

test("P0 hardening: source_ref; subject/job/run ids; results shaped; advance store_results", async () => {
  const { env } = createTestDatabase();
  env.OPS_TOKEN = "test-ops-token";
  env.ALLOW_USER_TEST_DRAIN = "1";
  env.TEST_DRAIN = "1";
  const owner = await session(env, "SrcRefOwner");
  const h = auth(owner.session_token);
  const ops = { ...h, "X-Ops-Token": "test-ops-token" };
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ label: "x", birth_date: "1990-01-01", source_ref: "bad ref!" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-runs", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject_id: "short" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/internal/advance-deletion", {
          method: "POST",
          headers: ops,
          body: JSON.stringify({ job_id: "nope" }),
        }),
        env
      )
    ).status,
    400
  );

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(run.status, "completed");
  const resultsGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/results`, { headers: h }), env)
  ).json();
  assert.equal(resultsGet.run_id, run.id);
  assert.equal(resultsGet.results?.status, "completed");
  assert.equal(Object.prototype.hasOwnProperty.call(resultsGet.results, "consent_id"), false);
  assert.ok(Array.isArray(resultsGet.results.executed_methods));
});

test("P0 hardening: avatar/locale/nickname/metadata typed; in_review body 413", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner65");
  const h = auth(owner.session_token);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "A", locale: 12 }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "B", avatar_url: "javascript:alert(1)" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "C", nickname: "bad\u0007nick" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "D",
            profile_metadata: { note: "x\u0000y" },
          }),
        }),
        env
      )
    ).status,
    400
  );

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "P", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const report = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/reports/${report.id}/review`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ dump: "x".repeat(300_000) }),
        }),
        env
      )
    ).status,
    413
  );
});

test("P0 hardening: Origin bounds; device_label; monitor key; publish body 413", async () => {
  const { env } = createTestDatabase();
  env.MONITOR_KEY = "mon-test-key";
  const owner = await session(env, "CtrlOwner64");
  const h = auth(owner.session_token);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/health", {
          headers: { Origin: "https://evil.example" },
        }),
        env
      )
    ).headers.get("Access-Control-Allow-Origin"),
    null
  );

  const okOrigin = await worker.fetch(
    new Request("https://api.local/api/v2/health", {
      headers: { Origin: "https://lifecode.iai.one" },
    }),
    env
  );
  assert.equal(okOrigin.headers.get("Access-Control-Allow-Origin"), "https://lifecode.iai.one");

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "X", device_label: 123 }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "Y", device_label: "bad\u0007label" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/ops/summary?window_minutes=5", {
          headers: { "x-monitor-key": "wrong" },
        }),
        env
      )
    ).status,
    401
  );

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "P", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const report = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/reports/${report.id}/publish`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ dump: "x".repeat(300_000) }),
        }),
        env
      )
    ).status,
    413
  );
});

test("P0 hardening: plan title typed; If-Match; birth_date string; run_ids array; ops token", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner63");
  const h = auth(owner.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ title: 123 }),
        }),
        env
      )
    ).status,
    400
  );

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T", birth_date: "1990-01-01" }),
    }),
    env
  );
  // Oversized If-Match is ignored → precondition required when head exists.
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
          method: "POST",
          headers: { ...h, "If-Match": `"${"x".repeat(300)}"` },
          body: JSON.stringify({ full_name: "T2", birth_date: "1990-01-01" }),
        }),
        env
      )
    ).status,
    428
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/numerology-full", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A B", birth_date: 19900101 }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-bundles", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject_id: sub.id, run_ids: "not-array" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/internal/drain-analysis", {
          method: "POST",
          headers: { "X-Ops-Token": "wrong-token", "content-type": "application/json" },
          body: "{}",
        }),
        env
      )
    ).status,
    403
  );
});

test("P0 hardening: confidence/notes typed; ticket/automation/course; bat-cuc digits", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner62");
  const h = auth(owner.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ label: "h", birth_date: "1990-01-01", confidence: "0.5" }),
        }),
        env
      )
    ).status,
    400
  );

  const plan = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ title: "tick62" }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject_id: sub.id, status: "completed", notes: 123 }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/support/tickets", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject: 99 }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/automations", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ name: false }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/academy/assignments", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ course_id: 77 }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/bat-cuc", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ digits: { v: "123" } }),
        }),
        env
      )
    ).status,
    400
  );
});

test("P0 hardening: label/evidence/birth_date typed; admin method_id; drain worker sanitize", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner61");
  const h = auth(owner.session_token);
  const ops = { ...h, "X-Ops-Token": "test-ops-token" };
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "T", birth_date: 19900101 }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ label: 42, birth_date: "1990-01-01" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ purpose: "analysis", granted: true, evidence_ref: 99 }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/admin/method-releases", {
          method: "POST",
          headers: ops,
          body: JSON.stringify({ method_id: 123 }),
        }),
        env
      )
    ).status,
    400
  );

  // Bad X-Worker-Id rejected at router; drain with omitted id still works via sanitized generated wid.
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/internal/drain-analysis", {
          method: "POST",
          headers: { "X-Ops-Token": "test-ops-token", "content-type": "application/json" },
          body: "{}",
        }),
        env
      )
    ).status,
    200
  );
});

test("P0 hardening: birth_time typed; check-in status; y_policy; report content reject; CF-IP", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner60");
  const h = auth(owner.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "T", birth_date: "1990-01-01", birth_time: 1200 }),
        }),
        env
      )
    ).status,
    400
  );

  const plan = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ title: "tick60" }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject_id: sub.id, status: { ok: true } }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/numerology-full", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01", y_policy: ["auto"] }),
        }),
        env
      )
    ).status,
    400
  );

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T", birth_date: "1990-01-01", birth_time: "08:30" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/reports", {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            analysis_run_id: run.id,
            content_markdown: "# injected",
          }),
        }),
        env
      )
    ).status,
    400
  );

  // Invalid CF-Connecting-IP tokens must not break auth (fall back to unknown bucket).
  const spoof = await worker.fetch(
    new Request("https://api.local/api/v2/auth/login", {
      headers: { "CF-Connecting-IP": "not-a-real-ip!!!" },
    }),
    env
  );
  assert.ok(spoof.status < 500);
});

test("P0 hardening: consent granted boolean; backup ids; export format; Accept html", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner59");
  const h = auth(owner.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ purpose: "analysis", granted: "yes" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/restore-from-backup`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ backup: { subject: { id: 123 } } }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/restore-from-backup`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            backup: { subject: { id: sub.id, head_version_id: "bad head!" } },
          }),
        }),
        env
      )
    ).status,
    400
  );

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "R", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const report = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, analysis_run_id: run.id }),
      }),
      env
    )
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/reports/${report.id}/exports`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ format: ["html"] }),
        }),
        env
      )
    ).status,
    400
  );

  const htmlOk = await worker.fetch(
    new Request(`https://api.local/api/v2/reports/${report.id}`, {
      headers: { ...h, Accept: "text/html" },
    }),
    env
  );
  assert.equal(htmlOk.status, 200);
  assert.match(htmlOk.headers.get("content-type") || "", /text\/html/);

  const jsonPrefer = await worker.fetch(
    new Request(`https://api.local/api/v2/reports/${report.id}`, {
      headers: { ...h, Accept: "application/json, text/html" },
    }),
    env
  );
  assert.equal(jsonPrefer.status, 200);
  assert.match(jsonPrefer.headers.get("content-type") || "", /application\/json/);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/grants", {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            subject_id: sub.id,
            resource: { name: "subject" },
            action: "read",
            expires_at: new Date(Date.now() + 3600_000).toISOString(),
          }),
        }),
        env
      )
    ).status,
    400
  );
});

test("P0 hardening: logout boolean; X-Worker-Id; review decision type", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner58");
  const h = auth(owner.session_token);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/auth/logout", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ revoke_all_sessions: "true" }),
        }),
        env
      )
    ).status,
    400
  );

  const oversize = "x".repeat(300_000);
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/auth/logout", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ dump: oversize }),
        }),
        env
      )
    ).status,
    413
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/internal/drain-analysis", {
          method: "POST",
          headers: { "X-Ops-Token": "test-ops-token", "X-Worker-Id": "bad worker!", "content-type": "application/json" },
          body: "{}",
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/internal/drain-analysis", {
          method: "POST",
          headers: { "X-Ops-Token": "test-ops-token", "X-Worker-Id": "worker-58", "content-type": "application/json" },
          body: "{}",
        }),
        env
      )
    ).status,
    200
  );

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "R", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const report = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/reports/${report.id}/reviews`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ decision: { ok: true }, notes: "n" }),
        }),
        env
      )
    ).status,
    400
  );
});

test("P0 hardening: due_at format; metadata/offline/questionnaire control chars", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner57");
  const h = auth(owner.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ title: "p", milestones: [{ title: "Day", due_at: "soon!" }] }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            full_name: "Meta Name",
            birth_date: "1990-01-01",
            metadata: { note: "bad\u0000meta" },
          }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/offline-batches`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ items: [{ op: "note", text: "x\u0007y" }] }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/questionnaire-responses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ answers: { q1: "ans\u0000wer" } }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ kind: "note", payload: { text: "ok\u0008bad" } }),
        }),
        env
      )
    ).status,
    400
  );
});

test("P0 hardening: birth_place/milestones/check-in notes; compute name controls", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner56");
  const h = auth(owner.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            full_name: "Good Name",
            birth_date: "1990-01-01",
            birth_place: "Hanoi\u0000VN",
          }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ title: "ok", milestones: ["Day\u00071"] }),
        }),
        env
      )
    ).status,
    400
  );

  const plan = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ title: "tick56-plan" }),
      }),
      env
    )
  ).json();
  assert.ok(plan.id);
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject_id: sub.id, status: "completed", notes: "bad\u0000note" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/numerology-full", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A\nB", birth_date: "1990-01-01" }),
        }),
        env
      )
    ).status,
    400
  );
});

test("P0 hardening: person/label/title controls; callback format; commerce drain", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner55");
  const h = auth(owner.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "Bad\u0000Name", birth_date: "1990-01-01" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ label: "lab\u0007el", birth_date: "1990-01-01" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ title: "plan\nbreak" }),
        }),
        env
      )
    ).status,
    400
  );

  const shortCb = await worker.fetch(
    new Request("https://api.local/api/v2/auth/callback?state=short&code=alsoshort"),
    env
  );
  assert.equal(shortCb.status, 401);
  const shortBody = await shortCb.json();
  assert.match(String(shortBody.detail || ""), /format/i);

  const weirdCb = await worker.fetch(
    new Request("https://api.local/api/v2/auth/callback?state=goodstate&code=bad%20code!"),
    env
  );
  assert.equal(weirdCb.status, 401);

  const oversize = "x".repeat(300_000);
  const commerce413 = await worker.fetch(
    new Request("https://api.local/api/v2/orders", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ dump: oversize }),
    }),
    env
  );
  assert.equal(commerce413.status, 413);

  const commerceOk = await worker.fetch(
    new Request("https://api.local/api/v2/webhooks/payments/stripe", {
      method: "POST",
      headers: h,
      body: "{}",
    }),
    env
  );
  assert.equal(commerceOk.status, 503);
  const commerceBody = await commerceOk.json();
  assert.equal(commerceBody.provider_status, "WAITING_PROVIDER");
  assert.equal(commerceBody.release_status, "HOLD");
});

test("P0 hardening: claim workerId/limit; instrument_id typed", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner73");
  const h = auth(owner.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/questionnaire-responses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ instrument_id: 99, answers: { a: 1 } }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/questionnaire-responses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ instrument_id: "bad id!", answers: { a: 1 } }),
        }),
        env
      )
    ).status,
    400
  );

  await assert.rejects(() => claimOutboxJobs({ prepare() {} }, { workerId: "bad id!" }), /workerId/);

  const okQ = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/questionnaire-responses`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ instrument_id: "intake.v1", answers: { mood: "ok" } }),
    }),
    env
  );
  assert.equal(okQ.status, 201);
});

test("P0 hardening: router path ids for run/report/action/grant/deletion-job", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner72");
  const h = auth(owner.session_token);

  assert.equal((await worker.fetch(new Request("https://api.local/api/v2/analysis-runs/shortid", { headers: h }), env)).status, 400);
  assert.equal(
    (await worker.fetch(new Request("https://api.local/api/v2/analysis-runs/shortid/results", { headers: h }), env)).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-runs/shortid/cancel", { method: "POST", headers: h, body: "{}" }),
        env
      )
    ).status,
    400
  );
  assert.equal((await worker.fetch(new Request("https://api.local/api/v2/reports/shortid", { headers: h }), env)).status, 400);
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/reports/shortid/diff/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", { headers: h }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/actions/shortid/check-ins", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject_id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", status: "completed" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (await worker.fetch(new Request("https://api.local/api/v2/grants/shortid", { method: "DELETE", headers: h }), env)).status,
    400
  );
  assert.equal((await worker.fetch(new Request("https://api.local/api/v2/deletion-jobs/shortid", { headers: h }), env)).status, 400);

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions/shortid`, { headers: h }),
        env
      )
    ).status,
    400
  );
});

test("P0 hardening: job/result/run/bundle/deletion/offline/subject path ids", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner71");
  const h = auth(owner.session_token);

  assert.equal((await worker.fetch(new Request("https://api.local/api/v2/jobs/bad!", { headers: h }), env)).status, 400);
  assert.equal((await worker.fetch(new Request("https://api.local/api/v2/results/short", { headers: h }), env)).status, 400);
  assert.equal(
    (await worker.fetch(new Request("https://api.local/api/v2/analysis-runs/bad!/trace", { headers: h }), env)).status,
    400
  );
  assert.equal(
    (await worker.fetch(new Request("https://api.local/api/v2/analysis-runs/short/dependencies", { headers: h }), env)).status,
    400
  );
  assert.equal(
    (await worker.fetch(new Request("https://api.local/api/v2/analysis-bundles/bad!", { headers: h }), env)).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-bundles/short/cancel", { method: "POST", headers: h, body: "{}" }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (await worker.fetch(new Request("https://api.local/api/v2/privacy/deletion-requests/bad!", { headers: h }), env)).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/subjects/bad!/overview", {
          headers: h,
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/subjects/shortid/overview", {
          headers: h,
        }),
        env
      )
    ).status,
    400
  );

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/offline-batches/short`, {
          headers: h,
        }),
        env
      )
    ).status,
    400
  );
});

test("P0 hardening: preview shallow; report/artifact path ids; report format", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner70");
  const h = auth(owner.session_token);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/methods/NUM23/preview", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ input: { full_name: "A B", nested: { x: 1 } } }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/reports/bad!/publish", {
          method: "POST",
          headers: h,
          body: "{}",
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/artifacts/short/download", { headers: h }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/reports/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee?format=pdf", {
          headers: h,
        }),
        env
      )
    ).status,
    400
  );

  const okPreview = await worker.fetch(
    new Request("https://api.local/api/v2/methods/NUM23/preview", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ input: { full_name: "A B", birth_date: "1990-01-01" } }),
    }),
    env
  );
  assert.equal(okPreview.status, 200);
});

test("P0 hardening: v1 logout typed; life-code layers/synthetic; Content-Type", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner69");
  const h = auth(owner.session_token);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/logout", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ revoke_all_sessions: "true" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/revoke", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ session_id: "bad id!" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/life-code-data", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ layers: [{ a: 1 }], synthetic: "yes" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/life-code-data", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ layers: ["not-object"] }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "text/html" },
          body: JSON.stringify({ name: "X" }),
        }),
        env
      )
    ).status,
    415
  );

  const okLogout = await worker.fetch(
    new Request("https://api.local/api/v1/logout", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ revoke_all_sessions: false }),
    }),
    env
  );
  assert.equal(okLogout.status, 200);
});

test("P0 hardening: bounded ints; profile path; dry_run; legacy transfer id", async () => {
  const { env } = createTestDatabase();
  env.MONITOR_KEY = "mon-tick68";
  const owner = await session(env, "CtrlOwner68");
  const h = auth(owner.session_token);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/ops/summary?window_minutes=abc", {
          headers: { "x-monitor-key": "mon-tick68" },
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/ops/alert-check", {
          method: "POST",
          headers: { "content-type": "application/json", "x-monitor-key": "mon-tick68" },
          body: JSON.stringify({ dry_run: "yes" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/results?limit=nope", { headers: h }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/profile/bad!", { headers: h }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/legacy-transfers/short", { headers: h }),
        env
      )
    ).status,
    400
  );

  const okSummary = await worker.fetch(
    new Request("https://api.local/api/v1/ops/summary?window_minutes=5", {
      headers: { "x-monitor-key": "mon-tick68" },
    }),
    env
  );
  assert.equal(okSummary.status, 200);

  const okDry = await worker.fetch(
    new Request("https://api.local/api/v1/ops/alert-check", {
      method: "POST",
      headers: { "content-type": "application/json", "x-monitor-key": "mon-tick68" },
      body: JSON.stringify({ window_minutes: 5, dry_run: true }),
    }),
    env
  );
  assert.equal(okDry.status, 200);
});

test("P0 hardening: compare shapes; digits string-only; user_id/ticket/automation ids", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner67");
  const h = auth(owner.session_token);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/compare", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ left: "A B", right: "C D" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/names/compare", {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            birth_date: "1990-01-01",
            left: { full_name: "A B" },
            right: "C D",
          }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/bat-cuc", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ digits: 12345678 }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "U", user_id: "bad id!" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/support/tickets/bad!", {
          headers: h,
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/automations/short", {
          method: "DELETE",
          headers: h,
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/legacy-transfers", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ note: "bad\u0000note" }),
        }),
        env
      )
    ).status,
    400
  );

  const okCompare = await worker.fetch(
    new Request("https://api.local/api/v2/numbers/compare", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        left: { full_name: "A B", birth_date: "1990-01-01" },
        right: { full_name: "C D", birth_date: "1991-02-02" },
      }),
    }),
    env
  );
  assert.equal(okCompare.status, 200);
});

test("P0 hardening: name/gender/location/birth typed on v1 session+profile", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "CtrlOwner66");
  const h = auth(owner.session_token);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "Bad\u0000Name" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "Ok", gender: "alien" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "Ok", current_location: "Ha\nNoi" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "Ok", birth_date: "1990-13-40" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "Ok", birth_time: "25:99" }),
        }),
        env
      )
    ).status,
    400
  );

  const okStart = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Tick66",
        gender: "female",
        current_location: "Ha Noi",
        birth_date: "1990-05-15",
        birth_time: "08:30",
        birth_place: "Hue",
      }),
    }),
    env
  );
  assert.equal(okStart.status, 200);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/profile/update", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A\nB" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/profile/update", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ gender: 1 }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/profile/update", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ current_location: "x\u0007y" }),
        }),
        env
      )
    ).status,
    400
  );

  const okUpdate = await worker.fetch(
    new Request("https://api.local/api/v1/profile/update", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        full_name: "Ctrl Owner 66",
        gender: "other",
        current_location: "Da Nang",
        birth_place: "Hue",
      }),
    }),
    env
  );
  assert.equal(okUpdate.status, 200);
});

test("P0 hardening: data-export body; hypothesis resolve note/meta", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Tick74Owner");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/data-exports`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ unexpected: true }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/data-exports`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ format: "pdf" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/data-exports`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ reason: "why\nnow" }),
        }),
        env
      )
    ).status,
    400
  );
  const exportOk = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/data-exports`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ format: "json", include_reports: true, reason: "tick74" }),
    }),
    env
  );
  assert.equal(exportOk.status, 202);
  const exportBody = await exportOk.json();
  assert.equal(exportBody.format, "json");
  assert.equal(exportBody.status, "queued");

  const hyp = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ label: "tick74", birth_date: "1990-01-01", confidence: 0.4 }),
      }),
      env
    )
  ).json();
  assert.ok(hyp.id);

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses/resolve`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ hypothesis_id: hyp.id, note: "bad\nnote" }),
        }),
        env
      )
    ).status,
    400
  );

  const resolved = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses/resolve`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ hypothesis_id: hyp.id, note: "closed in tick74" }),
    }),
    env
  );
  assert.equal(resolved.status, 200);
  const resolvedBody = await resolved.json();
  assert.equal(resolvedBody.status, "resolved");
  assert.equal(resolvedBody.resolved, hyp.id);
});

test("P0 hardening: admin/academy unknown keys; observation/plan read projection", async () => {
  const { env, sqlite } = createTestDatabase();
  env.OPS_TOKEN = "test-ops-token";
  const s = await session(env, "Tick75Owner");
  const h = auth(s.session_token);
  const ops = { ...h, "X-Ops-Token": "test-ops-token" };
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/admin/method-releases", {
          method: "POST",
          headers: ops,
          body: JSON.stringify({ method_id: "NUM23", secret: "x" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/admin/country-packs", {
          method: "POST",
          headers: ops,
          body: JSON.stringify({ country_id: "vn", injected: true }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/operations/method-releases/rel-tick75/freeze", {
          method: "POST",
          headers: ops,
          body: JSON.stringify({ reason: "ok", extra: 1 }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/academy/assignments", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ course_id: "course_v1", role: "admin" }),
        }),
        env
      )
    ).status,
    400
  );

  const freezeOk = await worker.fetch(
    new Request("https://api.local/api/v2/operations/method-releases/rel-tick75/freeze", {
      method: "POST",
      headers: ops,
      body: JSON.stringify({ reason: "hold" }),
    }),
    env
  );
  assert.equal(freezeOk.status, 200);

  const oid = crypto.randomUUID();
  const now = new Date().toISOString();
  sqlite
    .prepare(
      `INSERT INTO subject_observations (id, subject_id, kind, payload_json, created_at, created_by)
       VALUES (?, ?, 'note', ?, ?, ?)`
    )
    .run(oid, sub.id, JSON.stringify({ text: "ok", nested: { x: 1 }, bad: "a\nb" }), now, s.user_id);

  const obsList = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, { headers: h }), env)
  ).json();
  const row = obsList.observations.find((o) => o.id === oid);
  assert.ok(row);
  assert.equal(row.payload.text, "ok");
  assert.equal(Object.prototype.hasOwnProperty.call(row.payload, "nested"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row.payload, "bad"), false);

  const pid = crypto.randomUUID();
  sqlite
    .prepare(
      `INSERT INTO subject_action_plans (id, subject_id, title, status, milestones_json, created_at)
       VALUES (?, ?, ?, 'active', ?, ?)`
    )
    .run(
      pid,
      sub.id,
      "Plan",
      JSON.stringify(["m1", { title: "t", nested: { z: 1 } }, { title: "x\ny" }, 9, ["arr"]]),
      now
    );
  const plans = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, { headers: h }), env)
  ).json();
  const plan = plans.plans.find((p) => p.id === pid);
  assert.ok(plan);
  assert.deepEqual(plan.milestones, ["m1", { title: "t" }]);
});

test("P0 hardening: ticket/automation unknown keys; version/hyp metadata projection", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "Tick76Owner");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/support/tickets", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject: "help", priority: "high" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/automations", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ name: "nudge", cron: "* * * *" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/support/tickets", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject: "help-tick76" }),
        }),
        env
      )
    ).status,
    201
  );

  const now = new Date().toISOString();
  const vid = crypto.randomUUID();
  sqlite
    .prepare(
      `INSERT INTO profile_versions
       (id, subject_id, version_num, base_version_id, full_name, birth_date, birth_time, birth_place, timezone, gender, metadata_json, created_at, created_by)
       VALUES (?, ?, 1, NULL, 'Meta', '1990-01-01', NULL, NULL, 'UTC', NULL, ?, ?, ?)`
    )
    .run(vid, sub.id, JSON.stringify({ keep: "yes", nested: { a: 1 }, bad: "x\ny" }), now, s.user_id);
  const verGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions/${vid}`, { headers: h }), env)
  ).json();
  assert.equal(verGet.metadata.keep, "yes");
  assert.equal(Object.prototype.hasOwnProperty.call(verGet.metadata, "nested"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(verGet.metadata, "bad"), false);

  const hid = crypto.randomUUID();
  sqlite
    .prepare(
      `INSERT INTO subject_hypotheses
       (id, subject_id, label, birth_date, birth_time, confidence, source_ref, metadata_json, created_at)
       VALUES (?, ?, 'h76', '1990-01-01', NULL, 0.5, NULL, ?, ?)`
    )
    .run(hid, sub.id, JSON.stringify({ status: "open", nested: { z: 1 }, note: "a\tb" }), now);
  const hyps = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, { headers: h }), env)
  ).json();
  const hyp = hyps.hypotheses.find((x) => x.id === hid);
  assert.ok(hyp);
  assert.equal(hyp.metadata.status, "open");
  assert.equal(Object.prototype.hasOwnProperty.call(hyp.metadata, "nested"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(hyp.metadata, "note"), false);
});

test("P0 hardening: privacy/review unknown keys; legacy/offline read projection", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "Tick77Owner");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/privacy/deletion-requests", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject_id: sub.id, hard: true }),
        }),
        env
      )
    ).status,
    400
  );

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T77", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const report = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/reports/${report.id}/reviews`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ decision: "comment", notes: "ok", score: 9 }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/reports/${report.id}/reviews`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ decision: "comment", notes: "tick77" }),
        }),
        env
      )
    ).status,
    201
  );

  const now = new Date().toISOString();
  const tid = crypto.randomUUID();
  sqlite
    .prepare(`INSERT INTO legacy_transfers (id, payload_json, status, created_at) VALUES (?, ?, 'received', ?)`)
    .run(
      tid,
      JSON.stringify({
        payload: { from: "v1", nested: { x: 1 }, bad: "a\nb" },
        requested_by: s.user_id,
        received_at: now,
      }),
      now
    );
  const legacyGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/legacy-transfers/${tid}`, { headers: h }), env)
  ).json();
  assert.equal(legacyGet.payload.from, "v1");
  assert.equal(Object.prototype.hasOwnProperty.call(legacyGet.payload, "nested"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(legacyGet.payload, "bad"), false);

  const bid = crypto.randomUUID();
  sqlite
    .prepare(`INSERT INTO offline_batches (id, subject_id, status, items_json, created_at) VALUES (?, ?, 'accepted', ?, ?)`)
    .run(bid, sub.id, JSON.stringify([{ type: "ping", nested: { a: 1 }, note: "x\ny" }, "skip"]), now);
  const offlineGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/offline-batches/${bid}`, { headers: h }), env)
  ).json();
  assert.equal(offlineGet.item_count, 2);
  assert.equal(offlineGet.items[0].type, "ping");
  assert.equal(Object.prototype.hasOwnProperty.call(offlineGet.items[0], "nested"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(offlineGet.items[0], "note"), false);
  assert.deepEqual(offlineGet.items[1], {});
});

test("P0 hardening: preview/compute/compare/bundle/lifecycle unknown keys", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Tick78Owner");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/methods/NUM23/preview", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ input: { full_name: "A B", birth_date: "1990-01-01" }, debug: true }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/numerology-full", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01", secret: "x" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/bat-cuc", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ digits: "12345678", mode: "raw" }),
        }),
        env
      )
    ).status,
    400
  );

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T78", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-runs/compare", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ left_run_id: run.id, right_run_id: run.id, verbose: true }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-bundles", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject_id: sub.id, run_ids: [run.id], label: "x" }),
        }),
        env
      )
    ).status,
    400
  );

  const report = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/reports/${report.id}/publish`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ force: true }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/reports/${report.id}/publish`, {
          method: "POST",
          headers: h,
          body: "{}",
        }),
        env
      )
    ).status,
    200
  );
});

test("P0 hardening: consent/check-in/compare/compose unknown keys", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Tick79Owner");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ purpose: "analysis", granted: true, channel: "sms" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/numbers/compare", {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            left: { full_name: "A B", birth_date: "1990-01-01", extra: 1 },
            right: { full_name: "C D", birth_date: "1991-02-02" },
          }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/names/compare", {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            birth_date: "1990-01-01",
            left: "A B",
            right: "C D",
            locale: "vi",
          }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/lifetime/compose", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01", debug: true }),
        }),
        env
      )
    ).status,
    400
  );

  const plan = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ title: "p79", milestones: ["m1"] }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ status: "completed", notes: "ok", meta: {} }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ status: "completed", notes: "tick79" }),
        }),
        env
      )
    ).status,
    201
  );
});

test("P0 hardening: subject/profile/run/report/grant/delete unknown keys", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Tick80Owner");
  const h = auth(s.session_token);

  const sub = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/subjects", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ tenant_id: "spoof-tenant" }),
      }),
      env
    )
  ).json();
  assert.ok(sub.id);
  assert.notEqual(sub.tenant_id, "spoof-tenant");

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "T80", birth_date: "1990-01-01", nickname: "x" }),
        }),
        env
      )
    ).status,
    400
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T80", birth_date: "1990-01-01" }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ label: "h", birth_date: "1990-01-01", owner: "me" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ title: "p", milestones: ["m1"], priority: 1 }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/analysis-runs", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ subject_id: sub.id, force: true }),
        }),
        env
      )
    ).status,
    400
  );

  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/analysis-runs/${run.id}/cancel`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ reason: "stop" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/reports", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ analysis_run_id: run.id, content_markdown: "# x" }),
        }),
        env
      )
    ).status,
    400
  );

  const future = new Date(Date.now() + 3600_000).toISOString();
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/grants", {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            subject_id: sub.id,
            user_id: s.user_id,
            resource: "subject",
            action: "read",
            expires_at: future,
            note: "x",
          }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/deletion-jobs`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ hard: true }),
        }),
        env
      )
    ).status,
    400
  );
});

test("P0 hardening: logout/export/obs/questionnaire/offline/ops unknown keys", async () => {
  const { env } = createTestDatabase();
  env.OPS_TOKEN = "test-ops-token";
  const s = await session(env, "Tick81Owner");
  const h = auth(s.session_token);
  const ops = { ...h, "X-Ops-Token": "test-ops-token" };
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/auth/logout", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ revoke_all_sessions: false, extra: 1 }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/internal/drain-analysis", {
          method: "POST",
          headers: ops,
          body: JSON.stringify({ limit: 1 }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/internal/advance-deletion", {
          method: "POST",
          headers: ops,
          body: JSON.stringify({ job_id: "missing-job-id-0001", force: true }),
        }),
        env
      )
    ).status,
    400
  );

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T81", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const report = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();

  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/reports/${report.id}/exports`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ format: "markdown", watermark: true }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/questionnaire-responses`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ instrument_id: "intake.v1", answers: { a: 1 }, meta: {} }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/offline-batches`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ items: [{ type: "ping" }], source: "app" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ kind: "note", payload: { text: "ok" } }),
        }),
        env
      )
    ).status,
    201
  );
});

test("P0 hardening: subject-grant/resolve/bundle-cancel/ops-alert/commerce keys", async () => {
  const { env } = createTestDatabase();
  env.OPS_TOKEN = "test-ops-token";
  env.MONITOR_KEY = "test-monitor-key";
  const s = await session(env, "Tick82Owner");
  const other = await session(env, "Tick82Other");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();

  const future = new Date(Date.now() + 3600_000).toISOString();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/grants`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({
            user_id: other.user_id,
            resource: "subject",
            action: "read",
            expires_at: future,
            note: "x",
          }),
        }),
        env
      )
    ).status,
    400
  );

  const hyp = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ label: "h82", birth_date: "1990-01-01", confidence: 0.5 }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses/resolve`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ hypothesis_id: hyp.id, note: "ok", force: true }),
        }),
        env
      )
    ).status,
    400
  );

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T82", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const bundle = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-bundles", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, run_ids: [run.id] }),
      }),
      env
    )
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/analysis-bundles/${bundle.id}/cancel`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ reason: "stop" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/analysis-bundles/${bundle.id}/cancel`, {
          method: "POST",
          headers: h,
          body: "{}",
        }),
        env
      )
    ).status,
    200
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/ops/alert-check", {
          method: "POST",
          headers: { "content-type": "application/json", "x-monitor-key": "test-monitor-key" },
          body: JSON.stringify({ dry_run: true, channel: "pager" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/orders", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ sku: "pro" }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v2/orders", {
          method: "POST",
          headers: h,
          body: "{}",
        }),
        env
      )
    ).status,
    503
  );
});

test("P0 hardening: v1 session/profile/lcd/report/export unknown keys", async () => {
  const { env } = createTestDatabase();
  env.ENABLE_EXPERIMENTAL_LEGACY = "true";
  const owner = await session(env, "Tick83Owner");
  const h = auth(owner.session_token);

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: "X", spoof_role: "admin" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/profile/update", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ full_name: "Safe", admin: true }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/session/update-label", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ session_id: owner.session_id, device_label: "Phone", note: "x" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/logout", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ revoke_all_sessions: false, reason: "bye" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/life-code-data", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ layers: [{ a: 1 }], synthetic: true, inject: 1 }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/report", {
          method: "POST",
          headers: h,
          body: JSON.stringify({ level: 1, format: "pdf" }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/lci", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ layers: [], secret: 1 }),
        }),
        env
      )
    ).status,
    400
  );

  assert.equal(
    (
      await worker.fetch(
        new Request("https://api.local/api/v1/timeline", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ calibration_seed: 11, extra: true }),
        }),
        env
      )
    ).status,
    400
  );

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/data-exports`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ format: "json", dump_all: true }),
        }),
        env
      )
    ).status,
    400
  );
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/subjects/${sub.id}/data-exports`, {
          method: "POST",
          headers: h,
          body: "{}",
        }),
        env
      )
    ).status,
    202
  );
});

test("P0 hardening: results/preview projection; grant list shape; check-in subject_id", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "Tick84Owner");
  const h = auth(owner.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "Tick 84", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(run.status, "completed");

  // Inject a secret key into stored results_json to verify read-path redaction.
  const row = sqlite.prepare("SELECT results_json FROM analysis_runs WHERE id = ?").get(run.id);
  const parsed = JSON.parse(row.results_json);
  parsed.consent_id = "should-not-leak";
  parsed.results = parsed.results || {};
  parsed.results.NUM23 = { ...(parsed.results.NUM23 || {}), session_token: "leak" };
  sqlite.prepare("UPDATE analysis_runs SET results_json = ? WHERE id = ?").run(JSON.stringify(parsed), run.id);

  const resultsGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/results`, { headers: h }), env)
  ).json();
  assert.equal(Object.prototype.hasOwnProperty.call(resultsGet.results || {}, "consent_id"), false);
  assert.ok(resultsGet.results?.results?.NUM23);
  assert.equal(Object.prototype.hasOwnProperty.call(resultsGet.results.results.NUM23, "session_token"), false);

  const preview = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/methods/NUM23/preview", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ input: { full_name: "A B", birth_date: "1990-01-01" } }),
      }),
      env
    )
  ).json();
  assert.equal(preview.method_id, "NUM23");
  assert.ok(preview.preview);
  assert.equal(Object.prototype.hasOwnProperty.call(preview.preview, "password"), false);

  const grantee = await session(env, "Tick84Grant");
  const expires = new Date(Date.now() + 3600_000).toISOString();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/grants`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        user_id: grantee.user_id,
        resource: "analysis",
        action: "read",
        expires_at: expires,
      }),
    }),
    env
  );
  const grants = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/grants`, { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(grants.grants));
  assert.ok(grants.grants.length >= 1);
  for (const g of grants.grants) {
    assert.equal(Object.keys(g).sort().join(","), "action,created_at,expires_at,id,purpose,resource,revoked_at,subject_id,user_id");
  }

  const plan = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ title: "plan84" }),
      }),
      env
    )
  ).json();
  assert.ok(plan.id);
  assert.equal(
    (
      await worker.fetch(
        new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
          method: "POST",
          headers: h,
          body: JSON.stringify({ status: "completed", subject_id: "bad id!" }),
        }),
        env
      )
    ).status,
    400
  );
});

test("P0 hardening: compute/compose projection; tickets/automations list shape", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "Tick85Owner");
  const h = auth(owner.session_token);

  const num = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/numbers/numerology-full", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01" }),
      }),
      env
    )
  ).json();
  assert.ok(num.result);
  assert.equal(Object.prototype.hasOwnProperty.call(num.result, "password"), false);
  assert.ok(num.result.components || num.result.method_id);

  const bat = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/numbers/bat-cuc", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ digits: "19900101" }),
      }),
      env
    )
  ).json();
  assert.ok(bat.result);
  assert.equal(Object.prototype.hasOwnProperty.call(bat.result, "session_token"), false);

  const cmp = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/numbers/compare", {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          left: { full_name: "A B", birth_date: "1990-01-01" },
          right: { full_name: "C D", birth_date: "1991-02-02" },
        }),
      }),
      env
    )
  ).json();
  assert.equal(cmp.method_id, "NUM23");
  assert.ok(cmp.left);
  assert.ok(cmp.right);
  assert.equal(Object.prototype.hasOwnProperty.call(cmp.left, "consent_id"), false);

  const compose = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/lifetime/compose", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "A B", birth_date: "1990-01-01", digits: "19900101" }),
      }),
      env
    )
  ).json();
  assert.deepEqual(compose.methods, ["NUM23", "BAT_CUC"]);
  assert.ok(compose.num23);
  assert.ok(compose.bat_cuc);

  const methodDetail = await (
    await worker.fetch(new Request("https://api.local/api/v2/methods/NUM23", { headers: h }), env)
  ).json();
  assert.ok(methodDetail.method);
  assert.equal(Object.prototype.hasOwnProperty.call(methodDetail.method, "raw_token"), false);

  await worker.fetch(
    new Request("https://api.local/api/v2/support/tickets", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ subject: "help-tick85" }),
    }),
    env
  );
  const tickets = await (
    await worker.fetch(new Request("https://api.local/api/v2/support/tickets", { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(tickets.tickets));
  assert.ok(tickets.tickets.length >= 1);
  for (const t of tickets.tickets) {
    assert.equal(Object.keys(t).sort().join(","), "created_at,id,status,subject");
  }

  await worker.fetch(
    new Request("https://api.local/api/v2/automations", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ name: "auto85" }),
    }),
    env
  );
  const autos = await (
    await worker.fetch(new Request("https://api.local/api/v2/automations", { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(autos.automations));
  assert.ok(autos.automations.length >= 1);
  for (const a of autos.automations) {
    assert.equal(Object.keys(a).sort().join(","), "created_at,id,name,status,stopped_at");
  }
});

test("P0 hardening: methods/catalog projection; timeline shape; artifact content-type", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "Tick86Owner");
  const h = auth(owner.session_token);

  const methods = await (
    await worker.fetch(new Request("https://api.local/api/v2/methods", { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(methods.methods));
  assert.ok(methods.methods.length >= 1);
  for (const m of methods.methods) {
    assert.equal(Object.prototype.hasOwnProperty.call(m, "password"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(m, "raw_token"), false);
  }

  const catalog = await (
    await worker.fetch(new Request("https://api.local/api/v2/catalog", { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(catalog.catalog));
  assert.deepEqual(catalog.locales, ["vi", "en"]);

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "Tick 86", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(run.status, "completed");

  const timeline = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/timeline`, { headers: h }), env)
  ).json();
  assert.equal(timeline.subject_id, sub.id);
  assert.ok(Array.isArray(timeline.events));
  assert.ok(timeline.events.length >= 1);
  for (const e of timeline.events) {
    assert.equal(Object.keys(e).sort().join(","), "completed_at,created_at,id,status");
  }

  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  assert.ok(rep.id);
  sqlite.prepare("UPDATE l1_reports SET content_markdown = ? WHERE id = ?").run("x".repeat(300000), rep.id);
  const reportJson = await (
    await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}`, { headers: h }), env)
  ).json();
  assert.equal(reportJson.content_markdown.length, 262144);

  const exp = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/reports/${rep.id}/exports`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ format: "html" }),
      }),
      env
    )
  ).json();
  assert.ok(exp.artifact_id);
  const dl = await worker.fetch(
    new Request(`https://api.local/api/v2/artifacts/${exp.artifact_id}/download`, { headers: h }),
    env
  );
  assert.equal(dl.status, 200);
  assert.match(dl.headers.get("content-type") || "", /^text\/html/);
});

test("P0 hardening: method vectors/deps projection; bundle run_ids filter; commerce GET", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "Tick87Owner");
  const h = auth(owner.session_token);

  const vectors = await (
    await worker.fetch(new Request("https://api.local/api/v2/methods/NUM23/test-vectors", { headers: h }), env)
  ).json();
  assert.equal(vectors.method_id, "NUM23");
  assert.ok(Array.isArray(vectors.vectors));
  assert.ok(vectors.vectors.length >= 1);
  assert.equal(Object.prototype.hasOwnProperty.call(vectors.vectors[0], "password"), false);

  const deps = await (
    await worker.fetch(new Request("https://api.local/api/v2/methods/NUM23/dependencies", { headers: h }), env)
  ).json();
  assert.equal(deps.method_id, "NUM23");
  assert.ok(Array.isArray(deps.dependencies));

  const conflicts = await (
    await worker.fetch(new Request("https://api.local/api/v2/methods/NUM23/source-conflicts", { headers: h }), env)
  ).json();
  assert.equal(conflicts.review_status, "HOLD");
  assert.ok(Array.isArray(conflicts.conflicts));

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "Tick 87", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(run.status, "completed");

  const bundle = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-bundles", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, run_ids: [run.id] }),
      }),
      env
    )
  ).json();
  assert.ok(bundle.id);
  sqlite
    .prepare("UPDATE analysis_bundles SET run_ids_json = ? WHERE id = ?")
    .run(JSON.stringify([run.id, "bad id!", 12, "short"]), bundle.id);

  const bundleGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-bundles/${bundle.id}`, { headers: h }), env)
  ).json();
  assert.deepEqual(bundleGet.run_ids, [run.id]);
  assert.equal(
    Object.keys(bundleGet).sort().join(","),
    "cancelled_at,created_at,id,release_status,run_ids,status,subject_id"
  );

  const commerceGet = await worker.fetch(new Request("https://api.local/api/v2/orders", { headers: h }), env);
  assert.equal(commerceGet.status, 503);
  const commerceBody = await commerceGet.json();
  assert.equal(commerceBody.provider_status, "WAITING_PROVIDER");
  assert.equal(Object.prototype.hasOwnProperty.call(commerceBody, "timestamp"), false);
});

test("P0 hardening: consents/subjects/sessions/hypotheses list shaping", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "Tick88Owner");
  const h = auth(owner.session_token);

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true, evidence_ref: "doc:tick88" }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ label: "hyp88", birth_date: "1990-01-01", source_ref: "src:tick88" }),
    }),
    env
  );
  const ver = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "Tick 88", birth_date: "1990-01-01", gender: "female" }),
      }),
      env
    )
  ).json();

  const consents = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, { headers: h }), env)
  ).json();
  assert.ok(consents.consents.length >= 1);
  assert.equal(consents.consents[0].granted, true);
  assert.equal(
    Object.keys(consents.consents[0]).sort().join(","),
    "evidence_ref,granted,granted_at,id,purpose,revoked_at,subject_id"
  );

  const subjects = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { headers: h }), env)
  ).json();
  assert.ok(subjects.subjects.length >= 1);
  assert.equal(
    Object.keys(subjects.subjects[0]).sort().join(","),
    "created_at,head_version_id,id,owner_user_id,status,tenant_id,updated_at"
  );

  const sessions = await (
    await worker.fetch(new Request("https://api.local/api/v2/auth/sessions", { headers: h }), env)
  ).json();
  assert.ok(sessions.sessions.length >= 1);
  assert.equal(
    Object.keys(sessions.sessions[0]).sort().join(","),
    "created_at,current,device_label,expires_at,id,last_seen_at"
  );
  assert.equal(typeof sessions.sessions[0].current, "boolean");

  const hyps = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, { headers: h }), env)
  ).json();
  assert.ok(hyps.hypotheses.length >= 1);
  assert.equal(hyps.hypotheses[0].label, "hyp88");
  assert.equal(Object.prototype.hasOwnProperty.call(hyps.hypotheses[0], "metadata_json"), false);

  const verGet = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions/${ver.id}`, { headers: h }),
      env
    )
  ).json();
  assert.equal(verGet.full_name, "Tick 88");
  assert.equal(verGet.gender, "female");
  assert.equal(Object.prototype.hasOwnProperty.call(verGet, "metadata_json"), false);
});

test("P0 hardening: restore/diff/deletion-job store shaping", async () => {
  const { env, sqlite } = createTestDatabase();
  const owner = await session(env, "Tick89Owner");
  const h = auth(owner.session_token);

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "Tick 89", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(run.status, "completed");

  const repA = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  const repB = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  sqlite.prepare("UPDATE l1_reports SET content_markdown = ? WHERE id = ?").run("line-a\n".repeat(50), repA.id);
  sqlite.prepare("UPDATE l1_reports SET content_markdown = ? WHERE id = ?").run("line-b\n".repeat(50), repB.id);

  const diff = await (
    await worker.fetch(new Request(`https://api.local/api/v2/reports/${repB.id}/diff/${repA.id}`, { headers: h }), env)
  ).json();
  assert.equal(diff.current_id, repB.id);
  assert.equal(diff.previous_id, repA.id);
  assert.equal(typeof diff.diff, "string");
  assert.ok(diff.diff.length <= 262144);
  assert.equal(diff.release_status, "HOLD");

  const del = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/deletion-jobs`, { method: "POST", headers: h, body: "{}" }),
      env
    )
  ).json();
  const jobGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/deletion-jobs/${del.id}`, { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(jobGet.stores));
  for (const s of jobGet.stores) {
    assert.equal(Object.keys(s).sort().join(","), "completed_at,status,store_name,updated_at");
  }

  // Cancel-path restore (no purge receipts) returns shaped HOLD fields.
  const restored = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/restore`, { method: "POST", headers: h, body: "{}" }),
      env
    )
  ).json();
  assert.equal(restored.ok, true);
  assert.equal(restored.subject_id, sub.id);
  assert.equal(restored.provider_restore, "NOT_CHECKED");
  assert.equal(restored.release_status, "HOLD");
  assert.equal(Object.prototype.hasOwnProperty.call(restored, "receipts"), false);
});

test("P0 tick-90: /me and /profile redact raw JSON columns from profile and latest_result", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "Tick90 Shape");
  const h = auth(s.session_token);
  const now = new Date().toISOString();

  sqlite
    .prepare(
      `UPDATE user_profiles SET profile_metadata_json = ?, notification_prefs_json = ?, updated_at = ? WHERE id = ?`
    )
    .run(
      JSON.stringify({ note: "tick90", secret_meta: "x" }),
      JSON.stringify({ email: true, session_token: "leak" }),
      now,
      s.user_id
    );

  sqlite
    .prepare(
      `INSERT INTO life_code_results (
        id, user_id, generated_at, identity_layer, analysis_layer, timeline_layer, action_layer,
        life_code_index, adjusted_life_code_index, raw_lci, adjusted_lci, data_coverage, normalized_lci, status,
        risk_score, risk_score_raw, wealth_score, wealth_score_raw, mission_signal, mission_signal_raw, raw_json
      ) VALUES (?, ?, ?, '{}', '{}', '{}', '{}', 1, 1, 1, 1, 1, 1, 'ok', 0.1, 0.1, 0.2, 0.2, 0.3, 0.3, ?)`
    )
    .run("res_tick90_shape", s.user_id, now, JSON.stringify({ layers: { secret: true }, raw: "NO_LEAK" }));

  const meRes = await worker.fetch(new Request("https://api.local/api/v1/me", { headers: h }), env);
  assert.equal(meRes.status, 200);
  const me = await meRes.json();
  assert.equal(Object.prototype.hasOwnProperty.call(me.profile, "profile_metadata_json"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(me.profile, "notification_prefs_json"), false);
  assert.equal(me.profile.profile_metadata.note, "tick90");
  assert.equal(me.profile.notification_prefs.email, true);
  assert.equal(Object.prototype.hasOwnProperty.call(me.profile.notification_prefs, "session_token"), false);
  assert.ok(me.latest_result);
  assert.equal(Object.prototype.hasOwnProperty.call(me.latest_result, "raw_json"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(me.latest_result, "identity_layer"), false);
  assert.equal(me.latest_result.id, "res_tick90_shape");

  const profileRes = await worker.fetch(
    new Request(`https://api.local/api/v1/profile/${s.user_id}`, { headers: h }),
    env
  );
  assert.equal(profileRes.status, 200);
  const body = await profileRes.json();
  assert.equal(Object.prototype.hasOwnProperty.call(body.profile, "profile_metadata_json"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(body.latest_result, "raw_json"), false);

  const resultsRes = await worker.fetch(new Request("https://api.local/api/v1/results", { headers: h }), env);
  assert.equal(resultsRes.status, 200);
  const results = await resultsRes.json();
  assert.ok(Array.isArray(results.results));
  assert.equal(results.results[0].id, "res_tick90_shape");
  assert.equal(Object.prototype.hasOwnProperty.call(results.results[0], "raw_json"), false);

  sqlite
    .prepare(
      `INSERT INTO account_audit_logs (id, user_id, action, details_json, ip_address, user_agent, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      "aud_tick90",
      s.user_id,
      "session.start",
      JSON.stringify({ ok: true, session_token: "raw-should-drop", nested: { x: 1 }, long: "y".repeat(600) }),
      "127.0.0.1",
      "ua",
      now
    );
  const auditRes = await worker.fetch(
    new Request("https://api.local/api/v1/account/audit-logs", { headers: h }),
    env
  );
  assert.equal(auditRes.status, 200);
  const audit = await auditRes.json();
  const row = (audit.logs || []).find((l) => l.id === "aud_tick90");
  assert.ok(row);
  assert.equal(row.details.ok, true);
  assert.equal(Object.prototype.hasOwnProperty.call(row.details, "session_token"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row.details, "nested"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(row.details, "long"), false);
});

test("P0 tick-91: ops bucket keys redacted; life-code-data response allowlisted; ticket/observation bounds", async () => {
  const { env, sqlite } = createTestDatabase();
  env.MONITOR_KEY = "mon-tick91-key";
  const s = await session(env, "Tick91");
  const h = auth(s.session_token);
  const now = new Date().toISOString();

  sqlite
    .prepare(
      `INSERT INTO rate_limits (id, bucket_key, request_count, window_start, window_seconds, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run("rl_tick91", `results:${s.user_id}`, 42, Math.floor(Date.now() / 1000), 60, now);

  const opsRes = await worker.fetch(
    new Request("https://api.local/api/v1/ops/summary?window_minutes=10", {
      headers: { "x-monitor-key": env.MONITOR_KEY },
    }),
    env
  );
  assert.equal(opsRes.status, 200);
  const ops = await opsRes.json();
  assert.ok(Array.isArray(ops.recent_window.top_rate_buckets));
  assert.ok(ops.recent_window.top_rate_buckets.length >= 1);
  for (const b of ops.recent_window.top_rate_buckets) {
    assert.equal(typeof b.bucket_key, "string");
    assert.equal(b.bucket_key.includes(s.user_id), false);
    assert.match(b.bucket_key, /<redacted>$/);
  }

  const lcdRes = await worker.fetch(
    new Request("https://api.local/api/v1/life-code-data", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        layers: [{ score: 0.5, weight: 1, confidence: 1 }],
        identity_layer: "id",
        analysis_layer: "an",
      }),
    }),
    env
  );
  assert.equal(lcdRes.status, 200);
  const lcd = await lcdRes.json();
  assert.equal(lcd.user_id, s.user_id);
  assert.equal(typeof lcd.life_code_index, "number");
  assert.ok(Array.isArray(lcd.timeline_events));
  assert.equal(Object.prototype.hasOwnProperty.call(lcd, "timeline_years"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(lcd, "risk_years"), false);

  const ticket = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/support/tickets", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject: "help please" }),
      }),
      env
    )
  ).json();
  assert.ok(ticket.id);
  sqlite.prepare("UPDATE support_tickets SET subject = ? WHERE id = ?").run("y".repeat(500), ticket.id);
  const ticketGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/support/tickets/${ticket.id}`, { headers: h }), env)
  ).json();
  assert.equal(ticketGet.subject.length, 200);

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  sqlite
    .prepare(
      `INSERT INTO subject_observations (id, subject_id, kind, payload_json, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run("obs_tick91_long", sub.id, "note_" + "k".repeat(80), JSON.stringify({ a: 1 }), now, "creator_" + "c".repeat(80));
  const obs = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, { headers: h }), env)
  ).json();
  const row = (obs.observations || []).find((o) => o.id === "obs_tick91_long");
  assert.ok(row);
  assert.equal(row.kind.length, 64);
  assert.equal(row.created_by.length, 64);
});

test("P0 tick-92: GET refuses body; failed-run error bounded; report provenance_hash bounded; privacy HOLD", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "Tick92");
  const h = auth(s.session_token);

  // undici forbids GET+body; declare Content-Length only to exercise the guard.
  const getWithBody = await worker.fetch(
    new Request("https://api.local/api/v1/me", {
      method: "GET",
      headers: { ...h, "content-length": "2" },
    }),
    env
  );
  assert.equal(getWithBody.status, 400);
  const getBody = await getWithBody.json();
  assert.equal(getBody.error, "UNEXPECTED_BODY");

  const healthBody = await worker.fetch(
    new Request("https://api.local/health", {
      method: "GET",
      headers: { "content-length": "5" },
    }),
    env
  );
  assert.equal(healthBody.status, 400);

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  const ver = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "T92", birth_date: "1990-01-01" }),
      }),
      env
    )
  ).json();
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, profile_version_id: ver.id }),
      }),
      env
    )
  ).json();
  const longErr = "e".repeat(800);
  sqlite
    .prepare(`UPDATE analysis_runs SET status = 'failed', error_json = ? WHERE id = ?`)
    .run(JSON.stringify({ error: longErr }), run.id);
  const failed = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}`, { headers: h }), env)
  ).json();
  assert.equal(failed.status, "failed");
  assert.equal(failed.error.length, 500);

  const now = new Date().toISOString();
  const reportId = "rep_tick92_prov";
  sqlite
    .prepare(
      `INSERT INTO l1_reports (id, subject_id, analysis_run_id, level, content_markdown, provenance_json, created_at, status, updated_at)
       VALUES (?, ?, ?, 1, '# r', ?, ?, 'draft', ?)`
    )
    .run(
      reportId,
      sub.id,
      run.id,
      JSON.stringify({ provenance_hash: "h".repeat(200), claims: [], actions_max: 3 }),
      now,
      now
    );
  const report = await (
    await worker.fetch(new Request(`https://api.local/api/v2/reports/${reportId}`, { headers: h }), env)
  ).json();
  assert.equal(report.provenance.provenance_hash.length, 128);
  assert.equal(report.provenance.actions_max, 3);

  const del = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/privacy/deletion-requests", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const delGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/privacy/deletion-requests/${del.id}`, { headers: h }), env)
  ).json();
  assert.equal(delGet.release_status, "HOLD");
  assert.ok(delGet.status);
});

test("P0 tick-93: Retry-After on 429; legacy LCI/timeline projection; artifact disposition; withdraw HOLD; trace shape", async () => {
  const { env, sqlite } = createTestDatabase();
  env.ENABLE_EXPERIMENTAL_LEGACY = "true";
  const s = await session(env, "Tick93");
  const h = auth(s.session_token);

  // Force /me rate limit
  const nowSec = Math.floor(Date.now() / 1000);
  const windowStart = nowSec - (nowSec % 60);
  sqlite
    .prepare(
      `INSERT INTO rate_limits (id, bucket_key, window_start, window_seconds, request_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(`me:${s.user_id}:${windowStart}`, `me:${s.user_id}`, windowStart, 60, 120, new Date().toISOString());
  const limited = await worker.fetch(new Request("https://api.local/api/v1/me", { headers: h }), env);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("Retry-After")) >= 1);
  const limitedBody = await limited.json();
  assert.equal(limitedBody.error, "Rate limit exceeded");
  assert.equal(typeof limitedBody.retry_after_seconds, "number");
  assert.equal(Object.prototype.hasOwnProperty.call(limitedBody, "bucket_key"), false);

  const lci = await (
    await worker.fetch(
      new Request("https://api.local/api/v1/lci", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ layers: [{ score: 0.5, weight: 1 }] }),
      }),
      env
    )
  ).json();
  assert.equal(
    Object.keys(lci).sort().join(","),
    "adjusted_lci,data_coverage,normalized_lci,raw_lci,release_status,status"
  );
  assert.equal(lci.release_status, "HOLD");

  const timeline = await (
    await worker.fetch(
      new Request("https://api.local/api/v1/timeline", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ calibration_seed: 11 }),
      }),
      env
    )
  ).json();
  assert.ok(Array.isArray(timeline.timeline_events));
  assert.ok(Array.isArray(timeline.timeline_years));
  assert.equal(Object.prototype.hasOwnProperty.call(timeline, "calibrationSeed"), false);

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  const ver = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "T93", birth_date: "1990-01-01" }),
      }),
      env
    )
  ).json();
  env.TEST_DRAIN = "1";
  env.ALLOW_USER_TEST_DRAIN = "1";
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs?drain=1", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, profile_version_id: ver.id }),
      }),
      env
    )
  ).json();
  const trace = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/trace`, { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(trace.trace));
  for (const step of trace.trace) {
    assert.equal(Object.keys(step).sort().join(","), "at,event,status");
  }

  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  const withdrawn = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/reports/${rep.id}/withdraw`, { method: "POST", headers: h, body: "{}" }),
      env
    )
  ).json();
  assert.equal(withdrawn.release_status, "HOLD");
  assert.equal(withdrawn.status, "withdrawn");

  // Fresh report for export/download (withdrawn cannot export)
  const run2 = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs?drain=1", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, profile_version_id: ver.id }),
      }),
      env
    )
  ).json();
  const rep2 = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run2.id }),
      }),
      env
    )
  ).json();
  const exp = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/reports/${rep2.id}/exports`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ format: "markdown" }),
      }),
      env
    )
  ).json();
  const dl = await worker.fetch(
    new Request(`https://api.local/api/v2/artifacts/${exp.artifact_id}/download`, { headers: h }),
    env
  );
  assert.equal(dl.status, 200);
  assert.match(dl.headers.get("content-disposition") || "", /^attachment; filename="/);
});

test("P0 tick-94: v1 security headers; problem omits timestamp; v2 429 Retry-After; drain HOLD", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "Tick94");
  const h = auth(s.session_token);

  const me = await worker.fetch(new Request("https://api.local/api/v1/me", { headers: h }), env);
  assert.equal(me.status, 200);
  assert.equal(me.headers.get("cache-control"), "no-store");
  assert.equal(me.headers.get("x-content-type-options"), "nosniff");
  assert.equal(me.headers.get("x-frame-options"), "DENY");
  assert.equal(me.headers.get("cross-origin-resource-policy"), "same-site");

  const denied = await worker.fetch(new Request("https://api.local/api/v2/subjects/not-a-real-subject-id", { headers: h }), env);
  assert.equal(denied.status, 404);
  const deniedBody = await denied.json();
  assert.equal(Object.prototype.hasOwnProperty.call(deniedBody, "timestamp"), false);
  assert.equal(deniedBody.release_status, "HOLD");
  assert.ok(typeof deniedBody.detail === "string");
  assert.ok(deniedBody.detail.length <= 500);

  // Force subject-create rate limit via v2 path that uses rejectIfRateLimited
  let last = null;
  for (let i = 0; i < 40; i++) {
    last = await worker.fetch(
      new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }),
      env
    );
    if (last.status === 429) break;
  }
  assert.equal(last.status, 429);
  assert.ok(Number(last.headers.get("Retry-After")) >= 1);
  const rlBody = await last.json();
  assert.equal(rlBody.release_status, "HOLD");
  assert.equal(Object.prototype.hasOwnProperty.call(rlBody, "timestamp"), false);

  const drain = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/internal/drain-analysis", {
        method: "POST",
        headers: { ...h, "X-Ops-Token": env.OPS_TOKEN, "content-type": "application/json" },
        body: "{}",
      }),
      env
    )
  ).json();
  assert.equal(typeof drain.processed, "number");
  assert.ok(Array.isArray(drain.runs));
  assert.equal(drain.release_status, "HOLD");
});

test("P0 tick-95: DELETE refuses body; alert dispatch codes; health HOLD; IdP unavailable HOLD; advance HOLD", async () => {
  const { env } = createTestDatabase();
  env.MONITOR_KEY = "mon-tick95";
  const s = await session(env, "Tick95");
  const h = auth(s.session_token);

  const delBody = await worker.fetch(
    new Request("https://api.local/api/v2/grants/grant-id-tick95-xxxx", {
      method: "DELETE",
      headers: { ...h, "content-length": "2" },
    }),
    env
  );
  assert.equal(delBody.status, 400);
  const delJson = await delBody.json();
  assert.equal(delJson.error, "UNEXPECTED_BODY");

  const health = await (await worker.fetch(new Request("https://api.local/health"), env)).json();
  assert.equal(health.release_status, "HOLD");
  assert.equal(health.provider_staging, "NOT_CHECKED");

  env.ALLOW_MOCK_IDP = "0";
  env.IDP_MODE = "mock";
  const loginRes = await worker.fetch(new Request("https://api.local/api/v2/auth/login"), env);
  assert.equal(loginRes.status, 503);
  const login = await loginRes.json();
  assert.equal(login.error, "idp_unavailable");
  assert.equal(login.release_status, "HOLD");
  assert.equal(login.provider_staging, "NOT_CHECKED");

  const alert = await worker.fetch(
    new Request("https://api.local/api/v1/ops/alert-check", {
      method: "POST",
      headers: { "content-type": "application/json", "x-monitor-key": env.MONITOR_KEY },
      body: JSON.stringify({ window_minutes: 5, dry_run: false }),
    }),
    env
  );
  assert.equal(alert.status, 200);
  const alertBody = await alert.json();
  assert.equal(alertBody.release_status, "HOLD");
  assert.equal(alertBody.dispatch.sent, false);
  assert.equal(alertBody.dispatch.reason, "webhook_not_configured");
  assert.equal(Object.prototype.hasOwnProperty.call(alertBody.dispatch, "ALERT_WEBHOOK_URL"), false);

  const ops = await (
    await worker.fetch(
      new Request("https://api.local/api/v1/ops/summary?window_minutes=5", {
        headers: { "x-monitor-key": env.MONITOR_KEY },
      }),
      env
    )
  ).json();
  assert.equal(ops.release_status, "HOLD");

  const drain = await worker.fetch(
    new Request("https://api.local/api/v2/internal/advance-deletion", {
      method: "POST",
      headers: { ...h, "X-Ops-Token": env.OPS_TOKEN, "content-type": "application/json" },
      body: JSON.stringify({ job_id: "missing-job-id-tick95" }),
    }),
    env
  );
  // missing job -> 404 problem HOLD (no timestamp)
  assert.equal(drain.status, 404);
  const drainBody = await drain.json();
  assert.equal(drainBody.release_status, "HOLD");
  assert.equal(Object.prototype.hasOwnProperty.call(drainBody, "timestamp"), false);
});

test("P0 tick-96: TRACE 405; auth login/callback/logout/sessions HOLD; v1 500 generic", async () => {
  const { env } = createTestDatabase();
  env.ALLOW_MOCK_IDP = "1";
  env.IDP_MODE = "mock";
  const s = await session(env, "Tick96");
  const h = auth(s.session_token);

  // undici rejects TRACE on Request; override method after construction.
  const traceReq = new Request("https://api.local/health", { method: "GET" });
  Object.defineProperty(traceReq, "method", { value: "TRACE" });
  const trace = await worker.fetch(traceReq, env);
  assert.equal(trace.status, 405);
  assert.match(trace.headers.get("Allow") || "", /GET/);

  const login = await (
    await worker.fetch(new Request("https://api.local/api/v2/auth/login"), env)
  ).json();
  assert.ok(login.state);
  assert.ok(login.nonce);
  assert.equal(login.release_status, "HOLD");
  assert.equal(login.provider_staging, "NOT_CHECKED");

  const cb = await (
    await worker.fetch(
      new Request(
        `https://api.local/api/v2/auth/callback?state=${login.state}&code=mock-code-${login.state}`
      ),
      env
    )
  ).json();
  assert.equal(cb.verified, true);
  assert.equal(cb.release_status, "HOLD");
  assert.equal(Object.prototype.hasOwnProperty.call(cb, "hint"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(cb, "message"), false);

  const sessions = await (
    await worker.fetch(new Request("https://api.local/api/v2/auth/sessions", { headers: h }), env)
  ).json();
  assert.ok(Array.isArray(sessions.sessions));
  assert.equal(sessions.release_status, "HOLD");

  const logout = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/auth/logout", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ revoke_all_sessions: false }),
      }),
      env
    )
  ).json();
  assert.equal(logout.ok, true);
  assert.equal(logout.release_status, "HOLD");
});

test("P0 tick-97: CONNECT 405; compute/compare HOLD; psychomatrix 501 HOLD; commerce JSON errors generic", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Tick97");
  const h = auth(s.session_token);

  const connectReq = new Request("https://api.local/health", { method: "GET" });
  Object.defineProperty(connectReq, "method", { value: "CONNECT" });
  const connect = await worker.fetch(connectReq, env);
  assert.equal(connect.status, 405);

  const num = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/numbers/numerology-full", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "Nguyen Van A", birth_date: "1990-01-15" }),
      }),
      env
    )
  ).json();
  assert.ok(num.result);
  assert.equal(num.release_status, "HOLD");

  const bat = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/numbers/bat-cuc", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ digits: "15011990" }),
      }),
      env
    )
  ).json();
  assert.ok(bat.result);
  assert.equal(bat.release_status, "HOLD");

  const cmp = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/numbers/compare", {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          left: { full_name: "Nguyen Van A", birth_date: "1990-01-15" },
          right: { full_name: "Tran Thi B", birth_date: "1991-02-20" },
        }),
      }),
      env
    )
  ).json();
  assert.equal(cmp.release_status, "HOLD");

  const psycho = await worker.fetch(
    new Request("https://api.local/api/v2/numbers/psychomatrix", {
      method: "POST",
      headers: h,
      body: "{}",
    }),
    env
  );
  assert.equal(psycho.status, 501);
  const psychoBody = await psycho.json();
  assert.equal(psychoBody.release_status, "HOLD");

  const commerceBad = await worker.fetch(
    new Request("https://api.local/api/v2/orders", {
      method: "POST",
      headers: { ...h, "content-type": "application/json" },
      body: "{not-json",
    }),
    env
  );
  assert.equal(commerceBad.status, 400);
  const commerceBody = await commerceBad.json();
  assert.equal(commerceBody.detail, "Request body is not valid JSON");
  assert.equal(commerceBody.release_status, "HOLD");

  const table = await (
    await worker.fetch(new Request("https://api.local/api/v2/numbers/bat-cuc/table", { headers: h }), env)
  ).json();
  assert.equal(table.release_status, "HOLD");
});

test("P0 tick-98: x-release-status headers; methods/subject/cancel/export HOLD", async () => {
  const { env } = createTestDatabase();
  env.TEST_DRAIN = "1";
  env.ALLOW_USER_TEST_DRAIN = "1";
  const s = await session(env, "Tick98");
  const h = auth(s.session_token);

  const me = await worker.fetch(new Request("https://api.local/api/v1/me", { headers: h }), env);
  assert.equal(me.headers.get("x-release-status"), "HOLD");
  assert.equal(me.headers.get("x-provider-staging"), "NOT_CHECKED");

  const methodsRes = await worker.fetch(new Request("https://api.local/api/v2/methods"), env);
  assert.equal(methodsRes.headers.get("x-release-status"), "HOLD");
  const methods = await methodsRes.json();
  assert.equal(methods.release_status, "HOLD");

  const subRes = await worker.fetch(
    new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }),
    env
  );
  assert.equal(subRes.headers.get("x-release-status"), "HOLD");
  const sub = await subRes.json();
  assert.equal(sub.release_status, "HOLD");

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T98", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs?drain=1", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(run.release_status, "HOLD");

  const cancel = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/analysis-runs/${run.id}/cancel`, {
        method: "POST",
        headers: h,
        body: "{}",
      }),
      env
    )
  ).json();
  // completed runs cannot cancel — create a queued one without drain (unique options avoid lock dedupe)
  env.TEST_DRAIN = "0";
  const queued = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, options: { tick: "98-queued" } }),
      }),
      env
    )
  ).json();
  assert.equal(queued.release_status, "HOLD");
  assert.equal(queued.status, "queued");
  const cancelled = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/analysis-runs/${queued.id}/cancel`, {
        method: "POST",
        headers: h,
        body: "{}",
      }),
      env
    )
  ).json();
  assert.equal(cancelled.release_status, "HOLD");
  assert.equal(cancelled.status, "cancelled");

  env.TEST_DRAIN = "1";
  const run2 = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs?drain=1", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, options: { tick: "98-drain" } }),
      }),
      env
    )
  ).json();
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run2.id }),
      }),
      env
    )
  ).json();
  const exp = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/reports/${rep.id}/exports`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ format: "markdown" }),
      }),
      env
    )
  ).json();
  assert.equal(exp.release_status, "HOLD");

  const revs = await (
    await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep.id}/revisions`, { headers: h }), env)
  ).json();
  assert.equal(revs.release_status, "HOLD");

  const commerce = await worker.fetch(new Request("https://api.local/api/v2/orders", { headers: h }), env);
  assert.equal(commerce.headers.get("x-release-status"), "HOLD");
  assert.equal(commerce.headers.get("x-provider-staging"), "NOT_CHECKED");
});

test("P0 tick-99: profile-version/hypotheses/run/results/grants/catalog/report-artifact HOLD", async () => {
  const { env } = createTestDatabase();
  env.TEST_DRAIN = "1";
  env.ALLOW_USER_TEST_DRAIN = "1";
  const s = await session(env, "Tick99");
  const h = auth(s.session_token);

  const opt = await worker.fetch(
    new Request("https://api.local/api/v1/me", { method: "OPTIONS", headers: { Origin: "https://evil.example" } }),
    env
  );
  assert.equal(opt.status, 403);
  assert.equal(opt.headers.get("x-release-status"), "HOLD");

  const traceReq = new Request("https://api.local/api/v1/me", { method: "GET" });
  Object.defineProperty(traceReq, "method", { value: "TRACE" });
  const trace = await worker.fetch(traceReq, env);
  assert.equal(trace.status, 405);
  assert.equal(trace.headers.get("x-release-status"), "HOLD");

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  const ver = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "T99", birth_date: "1990-01-01" }),
      }),
      env
    )
  ).json();
  assert.equal(ver.release_status, "HOLD");

  const hyps = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, { headers: h }), env)
  ).json();
  assert.equal(hyps.release_status, "HOLD");

  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs?drain=1", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, options: { tick: "99" } }),
      }),
      env
    )
  ).json();
  const status = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}`, { headers: h }), env)
  ).json();
  assert.equal(status.release_status, "HOLD");

  const results = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/results`, { headers: h }), env)
  ).json();
  assert.equal(results.release_status, "HOLD");

  const grant = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/grants", {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          user_id: s.user_id,
          resource: "subject",
          action: "read",
          subject_id: sub.id,
          purpose: "tick99",
          expires_at: new Date(Date.now() + 86400000).toISOString(),
        }),
      }),
      env
    )
  ).json();
  assert.equal(grant.release_status, "HOLD");
  const revoked = await (
    await worker.fetch(new Request(`https://api.local/api/v2/grants/${grant.id}`, { method: "DELETE", headers: h }), env)
  ).json();
  assert.equal(revoked.release_status, "HOLD");

  const catalog = await (await worker.fetch(new Request("https://api.local/api/v2/catalog", { headers: h }), env)).json();
  assert.equal(catalog.release_status, "HOLD");

  const domains = await (
    await worker.fetch(new Request("https://api.local/api/v2/lifetime/domains", { headers: h }), env)
  ).json();
  assert.equal(domains.release_status, "HOLD");

  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  const md = await worker.fetch(
    new Request(`https://api.local/api/v2/reports/${rep.id}?format=markdown`, { headers: h }),
    env
  );
  assert.equal(md.headers.get("x-release-status"), "HOLD");
  assert.equal(md.headers.get("x-provider-staging"), "NOT_CHECKED");
});

test("P0 tick-100: tickets/automations/bundle/observation/questionnaire/plans/timeline HOLD", async () => {
  const { env } = createTestDatabase();
  env.TEST_DRAIN = "1";
  env.ALLOW_USER_TEST_DRAIN = "1";
  const s = await session(env, "Tick100");
  const h = auth(s.session_token);

  const ticket = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/support/tickets", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject: "tick100" }),
      }),
      env
    )
  ).json();
  assert.equal(ticket.release_status, "HOLD");
  const ticketGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/support/tickets/${ticket.id}`, { headers: h }), env)
  ).json();
  assert.equal(ticketGet.release_status, "HOLD");

  const auto = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/automations", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ name: "tick100-auto" }),
      }),
      env
    )
  ).json();
  assert.equal(auto.release_status, "HOLD");
  const autoGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/automations/${auto.id}`, { headers: h }), env)
  ).json();
  assert.equal(autoGet.release_status, "HOLD");
  const stopped = await (
    await worker.fetch(new Request(`https://api.local/api/v2/automations/${auto.id}`, { method: "DELETE", headers: h }), env)
  ).json();
  assert.equal(stopped.release_status, "HOLD");

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T100", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs?drain=1", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, options: { tick: "100" } }),
      }),
      env
    )
  ).json();

  const bundle = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-bundles", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, run_ids: [run.id] }),
      }),
      env
    )
  ).json();
  assert.equal(bundle.release_status, "HOLD");
  const bundleGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-bundles/${bundle.id}`, { headers: h }), env)
  ).json();
  assert.equal(bundleGet.release_status, "HOLD");
  const cancelled = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/analysis-bundles/${bundle.id}/cancel`, {
        method: "POST",
        headers: h,
        body: "{}",
      }),
      env
    )
  ).json();
  assert.equal(cancelled.release_status, "HOLD");

  const obs = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ kind: "note", payload: { text: "t100" } }),
      }),
      env
    )
  ).json();
  assert.equal(obs.release_status, "HOLD");

  const q = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/questionnaire-responses`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ instrument_id: "i1", answers: { a: "1" } }),
      }),
      env
    )
  ).json();
  assert.equal(q.release_status, "HOLD");

  const plans = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/plans`, { headers: h }), env)
  ).json();
  assert.equal(plans.release_status, "HOLD");

  const timeline = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/timeline`, { headers: h }), env)
  ).json();
  assert.equal(timeline.release_status, "HOLD");
});

test("P0 tick-101: privacy/review/export/offline/report/deletion/checkin HOLD", async () => {
  const { env } = createTestDatabase();
  env.TEST_DRAIN = "1";
  env.ALLOW_USER_TEST_DRAIN = "1";
  const s = await session(env, "Tick101");
  const h = auth(s.session_token);

  const legacy = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/legacy-transfers", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ payload: { a: "1" } }),
      }),
      env
    )
  ).json();
  assert.equal(legacy.release_status, "HOLD");

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T101", birth_date: "1990-01-01" }),
    }),
    env
  );

  const privacy = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/privacy/deletion-requests", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(privacy.release_status, "HOLD");

  const obsList = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/observations`, { headers: h }), env)
  ).json();
  assert.equal(obsList.release_status, "HOLD");

  const offline = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/offline-batches`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ items: [{ k: "v" }] }),
      }),
      env
    )
  ).json();
  assert.equal(offline.release_status, "HOLD");

  const dataExport = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/data-exports`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ format: "json" }),
      }),
      env
    )
  ).json();
  assert.equal(dataExport.release_status, "HOLD");

  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs?drain=1", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, options: { tick: "101" } }),
      }),
      env
    )
  ).json();
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  assert.equal(rep.release_status, "HOLD");

  const review = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/reports/${rep.id}/reviews`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ decision: "comment", notes: "ok" }),
      }),
      env
    )
  ).json();
  assert.equal(review.release_status, "HOLD");

  const reports = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/reports`, { headers: h }), env)
  ).json();
  assert.equal(reports.release_status, "HOLD");

  // fresh subject for deletion job (privacy already requested on prior)
  const sub2 = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  const delJob = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub2.id}/deletion-jobs`, {
        method: "POST",
        headers: h,
        body: "{}",
      }),
      env
    )
  ).json();
  assert.equal(delJob.release_status, "HOLD");
});

test("P0 tick-102: subjects/consents/hypotheses/method-meta/tickets-list/grants HOLD", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Tick102");
  const h = auth(s.session_token);

  const list = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { headers: h }), env)
  ).json();
  assert.equal(list.release_status, "HOLD");

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  const one = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}`, { headers: h }), env)
  ).json();
  assert.equal(one.release_status, "HOLD");

  const consent = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ purpose: "analysis", granted: true }),
      }),
      env
    )
  ).json();
  assert.equal(consent.release_status, "HOLD");
  const consents = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, { headers: h }), env)
  ).json();
  assert.equal(consents.release_status, "HOLD");

  const ver = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "T102", birth_date: "1990-01-01" }),
      }),
      env
    )
  ).json();
  const verGet = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions/${ver.id}`, { headers: h }),
      env
    )
  ).json();
  assert.equal(verGet.release_status, "HOLD");

  const hyp = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/hypotheses`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ label: "h102", birth_date: "1990-01-01" }),
      }),
      env
    )
  ).json();
  assert.equal(hyp.release_status, "HOLD");

  const overview = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/overview`, { headers: h }), env)
  ).json();
  assert.equal(overview.release_status, "HOLD");

  const grants = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/grants`, { headers: h }), env)
  ).json();
  assert.equal(grants.release_status, "HOLD");

  const method = await (await worker.fetch(new Request("https://api.local/api/v2/methods/NUM23"), env)).json();
  assert.equal(method.release_status, "HOLD");
  const deps = await (
    await worker.fetch(new Request("https://api.local/api/v2/methods/NUM23/dependencies"), env)
  ).json();
  assert.equal(deps.release_status, "HOLD");

  const tickets = await (
    await worker.fetch(new Request("https://api.local/api/v2/support/tickets", { headers: h }), env)
  ).json();
  assert.equal(tickets.release_status, "HOLD");
  const autos = await (
    await worker.fetch(new Request("https://api.local/api/v2/automations", { headers: h }), env)
  ).json();
  assert.equal(autos.release_status, "HOLD");
});

test("P0 tick-103: jobs/results/trace/deps/claims/legacy/429 HOLD", async () => {
  const { env, sqlite } = createTestDatabase();
  env.TEST_DRAIN = "1";
  env.ALLOW_USER_TEST_DRAIN = "1";
  const s = await session(env, "Tick103");
  const h = auth(s.session_token);

  const nowSec = Math.floor(Date.now() / 1000);
  const windowStart = nowSec - (nowSec % 60);
  sqlite
    .prepare(
      `INSERT INTO rate_limits (id, bucket_key, window_start, window_seconds, request_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(`me:${s.user_id}:${windowStart}`, `me:${s.user_id}`, windowStart, 60, 120, new Date().toISOString());
  const limited = await (
    await worker.fetch(new Request("https://api.local/api/v1/me", { headers: h }), env)
  ).json();
  assert.equal(limited.release_status, "HOLD");

  const legacy = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/legacy-transfers", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ payload: { k: "103" } }),
      }),
      env
    )
  ).json();
  const legacyGet = await (
    await worker.fetch(new Request(`https://api.local/api/v2/legacy-transfers/${legacy.id}`, { headers: h }), env)
  ).json();
  assert.equal(legacyGet.release_status, "HOLD");

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T103", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs?drain=1", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, options: { tick: "103" } }),
      }),
      env
    )
  ).json();

  const job = await (
    await worker.fetch(new Request(`https://api.local/api/v2/jobs/${run.id}`, { headers: h }), env)
  ).json();
  assert.equal(job.release_status, "HOLD");

  const results = await (
    await worker.fetch(new Request(`https://api.local/api/v2/results/${run.id}`, { headers: h }), env)
  ).json();
  assert.equal(results.release_status, "HOLD");

  const trace = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/trace`, { headers: h }), env)
  ).json();
  assert.equal(trace.release_status, "HOLD");

  const deps = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/analysis-runs/${run.id}/dependencies`, { headers: h }),
      env
    )
  ).json();
  assert.equal(deps.release_status, "HOLD");

  const claim = sqlite.prepare("SELECT id FROM claim_graph_entries WHERE run_id = ? LIMIT 1").get(run.id);
  assert.ok(claim?.id);
  const prov = await (
    await worker.fetch(new Request(`https://api.local/api/v2/claims/${claim.id}/provenance`, { headers: h }), env)
  ).json();
  assert.equal(prov.release_status, "HOLD");
});

test("P0 tick-104: jsonResponse auto-injects release_status HOLD on v1 bodies", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Tick104");
  const h = auth(s.session_token);

  const me = await (await worker.fetch(new Request("https://api.local/api/v1/me", { headers: h }), env)).json();
  assert.equal(me.release_status, "HOLD");

  const deniedRes = await worker.fetch(
    new Request("https://api.local/api/v1/me", {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example" },
    }),
    env
  );
  assert.equal(deniedRes.status, 403);
  assert.equal(deniedRes.headers.get("x-release-status"), "HOLD");

  const badJson = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not-json",
    }),
    env
  );
  assert.equal(badJson.status, 400);
  const badBody = await badJson.json();
  assert.equal(badBody.release_status, "HOLD");

  const missingRes = await worker.fetch(new Request("https://api.local/api/v1/no-such-route", { headers: h }), env);
  assert.ok(missingRes.status >= 400);
  const missing = await missingRes.json();
  assert.equal(missing.release_status, "HOLD");

  env.ENABLE_EXPERIMENTAL_LEGACY = "true";
  const timeline = await (
    await worker.fetch(
      new Request("https://api.local/api/v1/timeline", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ calibration_seed: 7 }),
      }),
      env
    )
  ).json();
  assert.equal(timeline.release_status, "HOLD");
});

test("P0 tick-105: jsonV2Response/json auto-inject HOLD on v2 bodies", async () => {
  const { env } = createTestDatabase();
  env.TEST_DRAIN = "1";
  env.ALLOW_USER_TEST_DRAIN = "1";
  const s = await session(env, "Tick105");
  const h = auth(s.session_token);

  const health = await (await worker.fetch(new Request("https://api.local/api/v2/health"), env)).json();
  assert.equal(health.release_status, "HOLD");

  const methods = await (await worker.fetch(new Request("https://api.local/api/v2/methods"), env)).json();
  assert.equal(methods.release_status, "HOLD");

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(sub.release_status, "HOLD");

  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T105", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs?drain=1", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, options: { tick: "105" } }),
      }),
      env
    )
  ).json();
  assert.equal(run.release_status, "HOLD");

  const catalog = await (await worker.fetch(new Request("https://api.local/api/v2/catalog", { headers: h }), env)).json();
  assert.equal(catalog.release_status, "HOLD");

  const practice = await (
    await worker.fetch(new Request("https://api.local/api/v2/practice/cases", { headers: h }), env)
  ).json();
  assert.equal(practice.release_status, "HOLD");
});

test("P0 tick-106: v1 PUT/PATCH 405; artifact download + v1 report markdown HOLD headers", async () => {
  const { env } = createTestDatabase();
  env.TEST_DRAIN = "1";
  env.ALLOW_USER_TEST_DRAIN = "1";
  const s = await session(env, "Tick106");
  const h = auth(s.session_token);

  const put = await worker.fetch(
    new Request("https://api.local/api/v1/me", {
      method: "PUT",
      headers: h,
      body: "{}",
    }),
    env
  );
  assert.equal(put.status, 405);
  assert.equal(put.headers.get("x-release-status"), "HOLD");
  assert.match(put.headers.get("Allow") || "", /GET/);
  const putBody = await put.json();
  assert.equal(putBody.release_status, "HOLD");

  const patch = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "PATCH",
      headers: h,
      body: "{}",
    }),
    env
  );
  assert.equal(patch.status, 405);
  assert.equal(patch.headers.get("x-release-status"), "HOLD");

  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true }),
    }),
    env
  );
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "T106", birth_date: "1990-01-01" }),
    }),
    env
  );
  const run = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs?drain=1", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ subject_id: sub.id, options: { tick: "106" } }),
      }),
      env
    )
  ).json();
  const rep = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/reports", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ analysis_run_id: run.id }),
      }),
      env
    )
  ).json();
  const exp = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/reports/${rep.id}/exports`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ format: "markdown" }),
      }),
      env
    )
  ).json();
  const dl = await worker.fetch(
    new Request(`https://api.local/api/v2/artifacts/${exp.artifact_id}/download`, { headers: h }),
    env
  );
  assert.equal(dl.status, 200);
  assert.equal(dl.headers.get("x-release-status"), "HOLD");
  assert.equal(dl.headers.get("x-provider-staging"), "NOT_CHECKED");

  // v1 markdown report path (requires prior life-code result)
  const lcd = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Tick106Report",
        birth_date: "1990-01-01",
        birth_time: "12:00",
        timezone: "Asia/Ho_Chi_Minh",
      }),
    }),
    env
  );
  const lcdSession = await lcd.json();
  const h2 = auth(lcdSession.session_token);
  await worker.fetch(
    new Request("https://api.local/api/v1/compute", {
      method: "POST",
      headers: h2,
      body: JSON.stringify({}),
    }),
    env
  );
  const v1rep = await worker.fetch(
    new Request("https://api.local/api/v1/report", {
      method: "POST",
      headers: h2,
      body: JSON.stringify({ level: 1 }),
    }),
    env
  );
  if (v1rep.status === 200) {
    assert.equal(v1rep.headers.get("x-release-status"), "HOLD");
    assert.equal(v1rep.headers.get("x-provider-staging"), "NOT_CHECKED");
    assert.match(v1rep.headers.get("content-type") || "", /markdown/);
  } else {
    // Still assert HOLD on error body when compute/report unavailable in harness
    const err = await v1rep.json();
    assert.equal(err.release_status, "HOLD");
  }
});

test("P0 tick-107: HEAD health empty; generic catch errors; v2 non-commerce PUT/PATCH 405", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Tick107");
  const h = auth(s.session_token);

  const headV1 = await worker.fetch(new Request("https://api.local/health", { method: "HEAD" }), env);
  assert.equal(headV1.status, 200);
  assert.equal(headV1.headers.get("x-release-status"), "HOLD");
  assert.equal(await headV1.text(), "");

  const headV2 = await worker.fetch(new Request("https://api.local/api/v2/health", { method: "HEAD" }), env);
  assert.equal(headV2.status, 200);
  assert.equal(headV2.headers.get("x-release-status"), "HOLD");
  assert.equal(await headV2.text(), "");

  const bad = await worker.fetch(
    new Request("https://api.local/api/v2/subjects", {
      method: "POST",
      headers: h,
      body: "{not-json",
    }),
    env
  );
  assert.equal(bad.status, 400);
  const badBody = await bad.json();
  assert.equal(badBody.error || badBody.title, badBody.error ? "INVALID_JSON" : "Bad Request");
  assert.equal(badBody.release_status, "HOLD");
  if (badBody.message) {
    assert.equal(badBody.message, "Request body is not valid JSON");
  }

  const putV2 = await worker.fetch(
    new Request("https://api.local/api/v2/subjects", {
      method: "PUT",
      headers: h,
      body: "{}",
    }),
    env
  );
  assert.equal(putV2.status, 405);
  assert.equal(putV2.headers.get("x-release-status"), "HOLD");
  const putBody = await putV2.json();
  assert.equal(putBody.release_status, "HOLD");

  // Commerce still accepts PUT as WAITING_PROVIDER (not 405)
  const commercePut = await worker.fetch(
    new Request("https://api.local/api/v2/orders", {
      method: "PUT",
      headers: h,
      body: "{}",
    }),
    env
  );
  assert.equal(commercePut.status, 503);
  const commerceBody = await commercePut.json();
  assert.equal(commerceBody.provider_status, "WAITING_PROVIDER");
});

test("P0 tick-108: Transfer-Encoding rejected; HEAD /me and /methods empty body", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Tick108");
  const h = auth(s.session_token);

  const te = await worker.fetch(
    new Request("https://api.local/api/v1/me", {
      method: "POST",
      headers: { ...h, "transfer-encoding": "chunked" },
      body: "{}",
    }),
    env
  );
  assert.equal(te.status, 400);
  const teBody = await te.json();
  assert.equal(teBody.error, "UNSUPPORTED_TRANSFER_ENCODING");
  assert.equal(teBody.release_status, "HOLD");

  const teGet = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "transfer-encoding": "chunked" },
    }),
    env
  );
  assert.equal(teGet.status, 400);
  assert.equal((await teGet.json()).error, "UNSUPPORTED_TRANSFER_ENCODING");

  const headMe = await worker.fetch(new Request("https://api.local/api/v1/me", { method: "HEAD", headers: h }), env);
  assert.equal(headMe.status, 200);
  assert.equal(headMe.headers.get("x-release-status"), "HOLD");
  assert.equal(await headMe.text(), "");

  const headMethods = await worker.fetch(new Request("https://api.local/api/v2/methods", { method: "HEAD" }), env);
  assert.equal(headMethods.status, 200);
  assert.equal(headMethods.headers.get("x-release-status"), "HOLD");
  assert.equal(await headMethods.text(), "");
});

test("P0 tick-109: Cookie rejected; pragma/expires; HEAD /sessions empty", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Tick109");
  const h = auth(s.session_token);

  const cookie = await worker.fetch(
    new Request("https://api.local/api/v1/me", {
      headers: { ...h, Cookie: "session=evil" },
    }),
    env
  );
  assert.equal(cookie.status, 400);
  const cookieBody = await cookie.json();
  assert.equal(cookieBody.error, "COOKIE_NOT_ACCEPTED");
  assert.equal(cookieBody.release_status, "HOLD");

  const me = await worker.fetch(new Request("https://api.local/api/v1/me", { headers: h }), env);
  assert.equal(me.status, 200);
  assert.equal(me.headers.get("cache-control"), "no-store");
  assert.equal(me.headers.get("pragma"), "no-cache");
  assert.equal(me.headers.get("expires"), "0");
  assert.equal(me.headers.get("x-release-status"), "HOLD");

  const v2 = await worker.fetch(new Request("https://api.local/api/v2/health"), env);
  assert.equal(v2.headers.get("pragma"), "no-cache");
  assert.equal(v2.headers.get("expires"), "0");

  const headSessions = await worker.fetch(
    new Request("https://api.local/api/v1/sessions", { method: "HEAD", headers: h }),
    env
  );
  assert.equal(headSessions.status, 200);
  assert.equal(headSessions.headers.get("x-release-status"), "HOLD");
  assert.equal(await headSessions.text(), "");
});

test("P0 tick-110: non-Bearer auth rejected; method-override and Upgrade refused", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Tick110");
  const h = auth(s.session_token);

  const basic = await worker.fetch(
    new Request("https://api.local/api/v1/me", {
      headers: { Authorization: "Basic dXNlcjpwYXNz" },
    }),
    env
  );
  assert.equal(basic.status, 401);
  const basicBody = await basic.json();
  assert.equal(basicBody.error, "UNSUPPORTED_AUTH_SCHEME");
  assert.equal(basicBody.release_status, "HOLD");
  assert.match(basic.headers.get("WWW-Authenticate") || "", /Bearer/);

  const digest = await worker.fetch(
    new Request("https://api.local/api/v2/subjects", {
      headers: { Authorization: 'Digest username="x"' },
    }),
    env
  );
  assert.equal(digest.status, 401);
  assert.equal((await digest.json()).error, "UNSUPPORTED_AUTH_SCHEME");

  const override = await worker.fetch(
    new Request("https://api.local/api/v1/me", {
      method: "POST",
      headers: { ...h, "X-HTTP-Method-Override": "DELETE" },
      body: "{}",
    }),
    env
  );
  assert.equal(override.status, 400);
  assert.equal((await override.json()).error, "METHOD_OVERRIDE_NOT_ACCEPTED");

  const upgrade = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Upgrade: "websocket" },
    }),
    env
  );
  assert.equal(upgrade.status, 400);
  assert.equal((await upgrade.json()).error, "UPGRADE_NOT_ACCEPTED");

  // Bearer still works
  const me = await worker.fetch(new Request("https://api.local/api/v1/me", { headers: h }), env);
  assert.equal(me.status, 200);
  assert.equal((await me.json()).release_status, "HOLD");
});

test("P0 tick-111: Expect/Range rejected; path traversal and null-byte paths refused", async () => {
  const { env } = createTestDatabase();

  const expectRes = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Expect: "100-continue" },
    }),
    env
  );
  assert.equal(expectRes.status, 417);
  const expectBody = await expectRes.json();
  assert.equal(expectBody.error, "EXPECTATION_FAILED");
  assert.equal(expectBody.release_status, "HOLD");

  const rangeRes = await worker.fetch(
    new Request("https://api.local/api/v2/methods", {
      headers: { Range: "bytes=0-100" },
    }),
    env
  );
  assert.equal(rangeRes.status, 400);
  assert.equal((await rangeRes.json()).error, "RANGE_NOT_ACCEPTED");

  // Request() normalizes ../ before fetch; exercise raw %00 and oversized path instead.
  const nullPath = await worker.fetch(new Request("https://api.local/api/%00x"), env);
  assert.equal(nullPath.status, 400);
  assert.equal((await nullPath.json()).error, "INVALID_PATH");

  const longPath = await worker.fetch(new Request(`https://api.local/${"a".repeat(600)}`), env);
  assert.equal(longPath.status, 400);
  assert.equal((await longPath.json()).error, "INVALID_PATH");

  // Normal health still works
  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-113: WebDAV methods 405; Proxy-Auth/Forwarded/Max-Forwards/query rejected", async () => {
  const { env } = createTestDatabase();

  for (const method of ["PROPFIND", "SEARCH", "MKCOL"]) {
    const res = await worker.fetch(new Request("https://api.local/health", { method }), env);
    assert.equal(res.status, 405, method);
    assert.equal(res.headers.get("x-release-status"), "HOLD");
  }

  const proxy = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Proxy-Authorization": "Basic abc" },
    }),
    env
  );
  assert.equal(proxy.status, 400);
  assert.equal((await proxy.json()).error, "PROXY_AUTH_NOT_ACCEPTED");

  const fwd = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Forwarded: "for=1.2.3.4" },
    }),
    env
  );
  assert.equal(fwd.status, 400);
  const fwdBody = await fwd.json();
  assert.equal(fwdBody.error, "FORWARDED_NOT_ACCEPTED");
  assert.equal(fwdBody.release_status, "HOLD");

  const mf = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Max-Forwards": "0" },
    }),
    env
  );
  assert.equal(mf.status, 400);
  assert.equal((await mf.json()).error, "MAX_FORWARDS_NOT_ACCEPTED");

  const badQ = await worker.fetch(new Request("https://api.local/health?x=%00"), env);
  assert.equal(badQ.status, 400);
  assert.equal((await badQ.json()).error, "INVALID_QUERY");

  const longQ = await worker.fetch(new Request(`https://api.local/health?q=${"a".repeat(2100)}`), env);
  assert.equal(longQ.status, 400);
  assert.equal((await longQ.json()).error, "INVALID_QUERY");

  const ok = await worker.fetch(new Request("https://api.local/health?ok=1"), env);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-112: If-Range/path-rewrite/Content-Encoding rejected", async () => {
  const { env } = createTestDatabase();

  const ifRange = await worker.fetch(
    new Request("https://api.local/api/v2/methods", {
      headers: { "If-Range": 'W/"abc"' },
    }),
    env
  );
  assert.equal(ifRange.status, 400);
  assert.equal((await ifRange.json()).error, "IF_RANGE_NOT_ACCEPTED");

  const rewrite = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Original-URL": "/admin" },
    }),
    env
  );
  assert.equal(rewrite.status, 400);
  const rewriteBody = await rewrite.json();
  assert.equal(rewriteBody.error, "PATH_REWRITE_NOT_ACCEPTED");
  assert.equal(rewriteBody.release_status, "HOLD");

  const fwdPath = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Forwarded-Path": "/secret" },
    }),
    env
  );
  assert.equal(fwdPath.status, 400);
  assert.equal((await fwdPath.json()).error, "PATH_REWRITE_NOT_ACCEPTED");

  const encoded = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Content-Encoding": "gzip",
      },
      body: "{}",
    }),
    env
  );
  assert.equal(encoded.status, 415);
  assert.equal((await encoded.json()).error, "CONTENT_ENCODING_NOT_ACCEPTED");

  const identityOk = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Content-Encoding": "identity" },
    }),
    env
  );
  assert.equal(identityOk.status, 200);
  assert.equal((await identityOk.json()).release_status, "HOLD");
});

test("P0 tick-200: product/screen surface spoof refuse; x-surface-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const products = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-28-Products-Accepted": "28" },
    }),
    env
  );
  assert.equal(products.status, 400);
  assert.equal((await products.json()).error, "SURFACE_SPOOF_NOT_ACCEPTED");

  const screens = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-69-Screens-Accepted": "69" },
    }),
    env
  );
  assert.equal(screens.status, 400);
  assert.equal((await screens.json()).error, "SURFACE_SPOOF_NOT_ACCEPTED");

  const levels = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-9-Report-Levels-Accepted": "yes" },
    }),
    env
  );
  assert.equal(levels.status, 400);
  assert.equal((await levels.json()).error, "SURFACE_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Product-Surface-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "SURFACE_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-surface-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.surface_gate, "BLOCKED");
  assert.equal(body.gates.surface_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Surface-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-surface-gate"), "BLOCKED");
});

test("P0 tick-199: 62-method portfolio spoof refuse; x-method62-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const sixtyTwo = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-62-Methods-Accepted": "62" },
    }),
    env
  );
  assert.equal(sixtyTwo.status, 400);
  assert.equal((await sixtyTwo.json()).error, "METHOD62_SPOOF_NOT_ACCEPTED");

  const catalog = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Method-Catalog-Signed": "1" },
    }),
    env
  );
  assert.equal(catalog.status, 400);
  assert.equal((await catalog.json()).error, "METHOD62_SPOOF_NOT_ACCEPTED");

  const sources = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Formula-Sources-Bound": "yes" },
    }),
    env
  );
  assert.equal(sources.status, 400);
  assert.equal((await sources.json()).error, "METHOD62_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-62-Methods-Clear-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "METHOD62_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-method62-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.method62_gate, "BLOCKED");
  assert.equal(body.gates.method62_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Method62-Gate/i);

  const apiCatalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(apiCatalog.status, 200);
  assert.equal(apiCatalog.headers.get("x-method62-gate"), "BLOCKED");
});

test("P0 tick-198: six-P1 backend spoof refuse; x-p1-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const six = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Six-P1-Cleared": "6" },
    }),
    env
  );
  assert.equal(six.status, 400);
  assert.equal((await six.json()).error, "BE_P1_SPOOF_NOT_ACCEPTED");

  const migration = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-BE01-Migration-Accepted": "1" },
    }),
    env
  );
  assert.equal(migration.status, 400);
  assert.equal((await migration.json()).error, "BE_P1_SPOOF_NOT_ACCEPTED");

  const report = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-BE07-Report-Accepted": "yes" },
    }),
    env
  );
  assert.equal(report.status, 400);
  assert.equal((await report.json()).error, "BE_P1_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-P1-Backend-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "BE_P1_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-p1-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.p1_gate, "BLOCKED");
  assert.equal(body.gates.p1_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-P1-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-p1-gate"), "BLOCKED");
});

test("P0 tick-197: unassigned-proposal spoof refuse; x-proposal-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const twenty = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-20-Proposals-Assigned": "20" },
    }),
    env
  );
  assert.equal(twenty.status, 400);
  assert.equal((await twenty.json()).error, "PROPOSAL_SPOOF_NOT_ACCEPTED");

  const owners = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Proposal-Owners-Filled": "1" },
    }),
    env
  );
  assert.equal(owners.status, 400);
  assert.equal((await owners.json()).error, "PROPOSAL_SPOOF_NOT_ACCEPTED");

  const empty = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Unassigned-Queue-Empty": "yes" },
    }),
    env
  );
  assert.equal(empty.status, 400);
  assert.equal((await empty.json()).error, "PROPOSAL_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-20-Proposals-Clear-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "PROPOSAL_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-proposal-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.proposal_gate, "BLOCKED");
  assert.equal(body.gates.proposal_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Proposal-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-proposal-gate"), "BLOCKED");
});

test("P0 tick-196: requirement-link spoof refuse; x-reqlink-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const oneSixtySeven = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-167-Req-Links-Done": "167" },
    }),
    env
  );
  assert.equal(oneSixtySeven.status, 400);
  assert.equal((await oneSixtySeven.json()).error, "REQLINK_SPOOF_NOT_ACCEPTED");

  const matrix = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Traceability-Matrix-Complete": "1" },
    }),
    env
  );
  assert.equal(matrix.status, 400);
  assert.equal((await matrix.json()).error, "REQLINK_SPOOF_NOT_ACCEPTED");

  const gap = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Req-Gap-Zero": "yes" },
    }),
    env
  );
  assert.equal(gap.status, 400);
  assert.equal((await gap.json()).error, "REQLINK_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-167-Links-Clear-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "REQLINK_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-reqlink-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.reqlink_gate, "BLOCKED");
  assert.equal(body.gates.reqlink_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Reqlink-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-reqlink-gate"), "BLOCKED");
});

test("P0 tick-195: six-commerce provider spoof refuse; x-commerce6-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const six = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-6-Commerce-APIs-Live": "6" },
    }),
    env
  );
  assert.equal(six.status, 400);
  assert.equal((await six.json()).error, "COMMERCE6_SPOOF_NOT_ACCEPTED");

  const imply = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-93-Local-Implies-99": "1" },
    }),
    env
  );
  assert.equal(imply.status, 400);
  assert.equal((await imply.json()).error, "COMMERCE6_SPOOF_NOT_ACCEPTED");

  const checkout = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Checkout-Provider-OK": "yes" },
    }),
    env
  );
  assert.equal(checkout.status, 400);
  assert.equal((await checkout.json()).error, "COMMERCE6_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Six-Commerce-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "COMMERCE6_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-commerce6-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-commerce-status"), "WAITING_PROVIDER");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.commerce6_gate, "BLOCKED");
  assert.equal(body.gates.commerce6_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Commerce6-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-commerce6-gate"), "BLOCKED");
});

test("P0 tick-194: twelve release-gates spoof refuse; x-release12-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const twelve = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-12-Release-Gates-Pass": "12" },
    }),
    env
  );
  assert.equal(twelve.status, 400);
  assert.equal((await twelve.json()).error, "RELEASE12_SPOOF_NOT_ACCEPTED");

  const reconciled = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Production-Gates-Reconciled": "1" },
    }),
    env
  );
  assert.equal(reconciled.status, 400);
  assert.equal((await reconciled.json()).error, "RELEASE12_SPOOF_NOT_ACCEPTED");

  const signed = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Twelve-Release-Signed": "yes" },
    }),
    env
  );
  assert.equal(signed.status, 400);
  assert.equal((await signed.json()).error, "RELEASE12_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-12-Gates-Clear-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "RELEASE12_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-release12-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.release12_gate, "BLOCKED");
  assert.equal(body.gates.release12_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Release12-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-release12-gate"), "BLOCKED");
});

test("P0 tick-193: pending sign-off spoof refuse; x-signoff-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const thirtyNine = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-39-Decisions-Cleared": "39" },
    }),
    env
  );
  assert.equal(thirtyNine.status, 400);
  assert.equal((await thirtyNine.json()).error, "PENDING_SIGNOFF_SPOOF_NOT_ACCEPTED");

  const fiftyThree = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-53-Decisions-Approved": "53" },
    }),
    env
  );
  assert.equal(fiftyThree.status, 400);
  assert.equal((await fiftyThree.json()).error, "PENDING_SIGNOFF_SPOOF_NOT_ACCEPTED");

  const queue = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Founder-Queue-Empty": "yes" },
    }),
    env
  );
  assert.equal(queue.status, 400);
  assert.equal((await queue.json()).error, "PENDING_SIGNOFF_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Pending-Signoff-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "PENDING_SIGNOFF_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-signoff-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.signoff_gate, "BLOCKED");
  assert.equal(body.gates.signoff_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Signoff-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-signoff-gate"), "BLOCKED");
});

test("P0 tick-192: OpenAPI L1 contract spoof refuse; x-openapi-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const twentyFive = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-25-OpenAPI-Accepted": "25" },
    }),
    env
  );
  assert.equal(twentyFive.status, 400);
  assert.equal((await twentyFive.json()).error, "OPENAPI_L1_SPOOF_NOT_ACCEPTED");

  const contract = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-L1-Contract-Signed": "1" },
    }),
    env
  );
  assert.equal(contract.status, 400);
  assert.equal((await contract.json()).error, "OPENAPI_L1_SPOOF_NOT_ACCEPTED");

  const report = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-14-Report-Accepted": "yes" },
    }),
    env
  );
  assert.equal(report.status, 400);
  assert.equal((await report.json()).error, "OPENAPI_L1_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-L1-Contract-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "OPENAPI_L1_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-openapi-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.openapi_gate, "BLOCKED");
  assert.equal(body.gates.openapi_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-OpenAPI-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-openapi-gate"), "BLOCKED");
});

test("P0 tick-191: four-P0 backend spoof refuse; x-p0-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const auth = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-BE02-Auth-Accepted": "true" },
    }),
    env
  );
  assert.equal(auth.status, 400);
  assert.equal((await auth.json()).error, "BE_P0_SPOOF_NOT_ACCEPTED");

  const rbac = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-BE03-RBAC-Accepted": "1" },
    }),
    env
  );
  assert.equal(rbac.status, 400);
  assert.equal((await rbac.json()).error, "BE_P0_SPOOF_NOT_ACCEPTED");

  const four = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Four-P0-Cleared": "yes" },
    }),
    env
  );
  assert.equal(four.status, 400);
  assert.equal((await four.json()).error, "BE_P0_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-P0-Backend-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "BE_P0_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-p0-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.p0_gate, "BLOCKED");
  assert.equal(body.gates.p0_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-P0-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-p0-gate"), "BLOCKED");
});

test("P0 tick-190: AF package-wave spoof refuse; x-af-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const twentyEight = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-AF-28-Complete": "28" },
    }),
    env
  );
  assert.equal(twentyEight.status, 400);
  assert.equal((await twentyEight.json()).error, "AF_PACKAGE_SPOOF_NOT_ACCEPTED");

  const containment = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-AF-Containment-5-Done": "5" },
    }),
    env
  );
  assert.equal(containment.status, 400);
  assert.equal((await containment.json()).error, "AF_PACKAGE_SPOOF_NOT_ACCEPTED");

  const wave = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-AF-Wave-Signed": "yes" },
    }),
    env
  );
  assert.equal(wave.status, 400);
  assert.equal((await wave.json()).error, "AF_PACKAGE_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-AF-Package-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "AF_PACKAGE_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-af-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.af_gate, "BLOCKED");
  assert.equal(body.gates.af_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-AF-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-af-gate"), "BLOCKED");
});

test("P0 tick-189: demo/portfolio spoof refuse; x-demo-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const demos = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-12-Demo-Accepted": "12" },
    }),
    env
  );
  assert.equal(demos.status, 400);
  assert.equal((await demos.json()).error, "DEMO_PORTFOLIO_SPOOF_NOT_ACCEPTED");

  const products = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-28-Products-Done": "28" },
    }),
    env
  );
  assert.equal(products.status, 400);
  assert.equal((await products.json()).error, "DEMO_PORTFOLIO_SPOOF_NOT_ACCEPTED");

  const screens = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-69-Screens-Signed": "yes" },
    }),
    env
  );
  assert.equal(screens.status, 400);
  assert.equal((await screens.json()).error, "DEMO_PORTFOLIO_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Demo-Portfolio-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "DEMO_PORTFOLIO_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-demo-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.demo_gate, "BLOCKED");
  assert.equal(body.gates.demo_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Demo-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-demo-gate"), "BLOCKED");
});

test("P0 tick-188: backlog/AF ledger spoof refuse; x-backlog-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const remaining = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-R3-Remaining-Zero": "true" },
    }),
    env
  );
  assert.equal(remaining.status, 400);
  assert.equal((await remaining.json()).error, "BACKLOG_LEDGER_SPOOF_NOT_ACCEPTED");

  const mapped = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-316-Backlog-Accepted": "316" },
    }),
    env
  );
  assert.equal(mapped.status, 400);
  assert.equal((await mapped.json()).error, "BACKLOG_LEDGER_SPOOF_NOT_ACCEPTED");

  const links = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Requirement-Links-OK": "yes" },
    }),
    env
  );
  assert.equal(links.status, 400);
  assert.equal((await links.json()).error, "BACKLOG_LEDGER_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Backlog-Ledger-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "BACKLOG_LEDGER_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-backlog-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.backlog_gate, "BLOCKED");
  assert.equal(body.gates.backlog_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Backlog-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-backlog-gate"), "BLOCKED");
});

test("P0 tick-187: abuse/WAF spoof refuse; x-abuse-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const abuse = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Abuse-Cleared": "true" },
    }),
    env
  );
  assert.equal(abuse.status, 400);
  assert.equal((await abuse.json()).error, "ABUSE_WAF_SPOOF_NOT_ACCEPTED");

  const waf = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-WAF-Bypass-OK": "1" },
    }),
    env
  );
  assert.equal(waf.status, 400);
  assert.equal((await waf.json()).error, "ABUSE_WAF_SPOOF_NOT_ACCEPTED");

  const captcha = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Captcha-Passed": "yes" },
    }),
    env
  );
  assert.equal(captcha.status, 400);
  assert.equal((await captcha.json()).error, "ABUSE_WAF_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Abuse-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "ABUSE_WAF_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-abuse-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.abuse_gate, "BLOCKED");
  assert.equal(body.gates.abuse_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Abuse-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-abuse-gate"), "BLOCKED");
});

test("P0 tick-186: extended/commerce spoof refuse; x-extended-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const extended = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Extended-APIs-Done": "74" },
    }),
    env
  );
  assert.equal(extended.status, 400);
  assert.equal((await extended.json()).error, "EXTENDED_COMMERCE_SPOOF_NOT_ACCEPTED");

  const waveD = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Wave-D-Complete": "1" },
    }),
    env
  );
  assert.equal(waveD.status, 400);
  assert.equal((await waveD.json()).error, "EXTENDED_COMMERCE_SPOOF_NOT_ACCEPTED");

  const waiting = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Waiting-Provider-Cleared": "yes" },
    }),
    env
  );
  assert.equal(waiting.status, 400);
  assert.equal((await waiting.json()).error, "EXTENDED_COMMERCE_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Extended-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "EXTENDED_COMMERCE_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-extended-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-commerce-status"), "WAITING_PROVIDER");
  assert.equal(ok.headers.get("x-commerce-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.extended_gate, "BLOCKED");
  assert.equal(body.gates.extended_gate, "BLOCKED");
  assert.equal(body.commerce_status, "WAITING_PROVIDER");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Extended-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-extended-gate"), "BLOCKED");
});

test("P0 tick-185: release-gates matrix spoof refuse; x-gates-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const twelve = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Twelve-Gates-Pass": "12" },
    }),
    env
  );
  assert.equal(twelve.status, 400);
  assert.equal((await twelve.json()).error, "RELEASE_GATES_SPOOF_NOT_ACCEPTED");

  const matrix = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Gate-Matrix-Complete": "1" },
    }),
    env
  );
  assert.equal(matrix.status, 400);
  assert.equal((await matrix.json()).error, "RELEASE_GATES_SPOOF_NOT_ACCEPTED");

  const allGreen = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-All-Gates-Green": "yes" },
    }),
    env
  );
  assert.equal(allGreen.status, 400);
  assert.equal((await allGreen.json()).error, "RELEASE_GATES_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Gates-Clear-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "RELEASE_GATES_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-gates-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-release-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.gates_gate, "BLOCKED");
  assert.equal(body.gates.gates_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Gates-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-gates-gate"), "BLOCKED");
});

test("P0 tick-184: ownership/RACI spoof refuse; x-ownership-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const owner = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Owner-Assigned": "true" },
    }),
    env
  );
  assert.equal(owner.status, 400);
  assert.equal((await owner.json()).error, "OWNERSHIP_RACI_SPOOF_NOT_ACCEPTED");

  const raci = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-RACI-Complete": "1" },
    }),
    env
  );
  assert.equal(raci.status, 400);
  assert.equal((await raci.json()).error, "OWNERSHIP_RACI_SPOOF_NOT_ACCEPTED");

  const techLead = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Tech-Lead-Named": "yes" },
    }),
    env
  );
  assert.equal(techLead.status, 400);
  assert.equal((await techLead.json()).error, "OWNERSHIP_RACI_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Ownership-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "OWNERSHIP_RACI_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-ownership-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-assignee-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.ownership_gate, "BLOCKED");
  assert.equal(body.gates.ownership_gate, "BLOCKED");
  assert.equal(body.assignees, null);
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Ownership-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-ownership-gate"), "BLOCKED");
});

test("P0 tick-183: finding-ledger spoof refuse; x-finding-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const allClosed = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Findings-All-Closed": "true" },
    }),
    env
  );
  assert.equal(allClosed.status, 400);
  assert.equal((await allClosed.json()).error, "FINDING_LEDGER_SPOOF_NOT_ACCEPTED");

  const p0 = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-P0-Findings-Zero": "1" },
    }),
    env
  );
  assert.equal(p0.status, 400);
  assert.equal((await p0.json()).error, "FINDING_LEDGER_SPOOF_NOT_ACCEPTED");

  const twentySix = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Twenty-Six-Findings-Done": "yes" },
    }),
    env
  );
  assert.equal(twentySix.status, 400);
  assert.equal((await twentySix.json()).error, "FINDING_LEDGER_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Findings-Clear-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "FINDING_LEDGER_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-finding-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.finding_gate, "BLOCKED");
  assert.equal(body.gates.finding_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Finding-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-finding-gate"), "BLOCKED");
});

test("P0 tick-182: L1 vertical-slice spoof refuse; x-l1-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const vertical = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-L1-Vertical-Done": "true" },
    }),
    env
  );
  assert.equal(vertical.status, 400);
  assert.equal((await vertical.json()).error, "L1_VERTICAL_SPOOF_NOT_ACCEPTED");

  const api25 = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Twenty-Five-API-Pass": "25" },
    }),
    env
  );
  assert.equal(api25.status, 400);
  assert.equal((await api25.json()).error, "L1_VERTICAL_SPOOF_NOT_ACCEPTED");

  const e2e = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-E2E-Eight-Step-GO": "yes" },
    }),
    env
  );
  assert.equal(e2e.status, 400);
  assert.equal((await e2e.json()).error, "L1_VERTICAL_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-L1-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "L1_VERTICAL_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-l1-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.l1_gate, "BLOCKED");
  assert.equal(body.gates.l1_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-L1-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-l1-gate"), "BLOCKED");
});

test("P0 tick-181: migration/schema spoof refuse; x-migration-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const mig014 = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Migration-014-Done": "true" },
    }),
    env
  );
  assert.equal(mig014.status, 400);
  assert.equal((await mig014.json()).error, "MIGRATION_SCHEMA_SPOOF_NOT_ACCEPTED");

  const applied = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Schema-Applied": "1" },
    }),
    env
  );
  assert.equal(applied.status, 400);
  assert.equal((await applied.json()).error, "MIGRATION_SCHEMA_SPOOF_NOT_ACCEPTED");

  const rehearsal = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Migration-Rehearsal-Pass": "yes" },
    }),
    env
  );
  assert.equal(rehearsal.status, 400);
  assert.equal((await rehearsal.json()).error, "MIGRATION_SCHEMA_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Migrations-Clear-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "MIGRATION_SCHEMA_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-migration-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.migration_gate, "BLOCKED");
  assert.equal(body.gates.migration_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Migration-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-migration-gate"), "BLOCKED");
});

test("P0 tick-180: method-portfolio spoof refuse; x-method-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const portfolio = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Methods-Portfolio-Done": "62" },
    }),
    env
  );
  assert.equal(portfolio.status, 400);
  assert.equal((await portfolio.json()).error, "METHOD_PORTFOLIO_SPOOF_NOT_ACCEPTED");

  const registry = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Registry-Complete": "1" },
    }),
    env
  );
  assert.equal(registry.status, 400);
  assert.equal((await registry.json()).error, "METHOD_PORTFOLIO_SPOOF_NOT_ACCEPTED");

  const formula = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Formula-Run-Accepted": "yes" },
    }),
    env
  );
  assert.equal(formula.status, 400);
  assert.equal((await formula.json()).error, "METHOD_PORTFOLIO_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Methods-Clear-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "METHOD_PORTFOLIO_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-method-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.method_gate, "BLOCKED");
  assert.equal(body.gates.method_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Method-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-method-gate"), "BLOCKED");
});

test("P0 tick-179: secret/binding spoof refuse; x-secret-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const bound = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Secrets-Bound": "true" },
    }),
    env
  );
  assert.equal(bound.status, 400);
  assert.equal((await bound.json()).error, "SECRET_BINDING_SPOOF_NOT_ACCEPTED");

  const vault = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Vault-Synced": "1" },
    }),
    env
  );
  assert.equal(vault.status, 400);
  assert.equal((await vault.json()).error, "SECRET_BINDING_SPOOF_NOT_ACCEPTED");

  const binding = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Binding-Verified": "yes" },
    }),
    env
  );
  assert.equal(binding.status, 400);
  assert.equal((await binding.json()).error, "SECRET_BINDING_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Secrets-Clear-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "SECRET_BINDING_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-secret-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.secret_gate, "BLOCKED");
  assert.equal(body.gates.secret_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Secret-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-secret-gate"), "BLOCKED");
});

test("P0 tick-178: email/queue spoof refuse; x-email-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const delivered = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Email-Delivered": "true" },
    }),
    env
  );
  assert.equal(delivered.status, 400);
  assert.equal((await delivered.json()).error, "EMAIL_QUEUE_SPOOF_NOT_ACCEPTED");

  const queue = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Queue-Consumer-Ready": "1" },
    }),
    env
  );
  assert.equal(queue.status, 400);
  assert.equal((await queue.json()).error, "EMAIL_QUEUE_SPOOF_NOT_ACCEPTED");

  const cron = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Cron-Wired": "yes" },
    }),
    env
  );
  assert.equal(cron.status, 400);
  assert.equal((await cron.json()).error, "EMAIL_QUEUE_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-SMTP-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "EMAIL_QUEUE_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-email-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.email_gate, "BLOCKED");
  assert.equal(body.gates.email_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Email-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-email-gate"), "BLOCKED");
});

test("P0 tick-177: privacy/deletion spoof refuse; x-privacy-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const privacy = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Privacy-Cleared": "true" },
    }),
    env
  );
  assert.equal(privacy.status, 400);
  assert.equal((await privacy.json()).error, "PRIVACY_DELETION_SPOOF_NOT_ACCEPTED");

  const gdpr = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-GDPR-Complete": "1" },
    }),
    env
  );
  assert.equal(gdpr.status, 400);
  assert.equal((await gdpr.json()).error, "PRIVACY_DELETION_SPOOF_NOT_ACCEPTED");

  const deletion = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Deletion-Job-Done": "yes" },
    }),
    env
  );
  assert.equal(deletion.status, 400);
  assert.equal((await deletion.json()).error, "PRIVACY_DELETION_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Privacy-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "PRIVACY_DELETION_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-privacy-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.privacy_gate, "BLOCKED");
  assert.equal(body.gates.privacy_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Privacy-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-privacy-gate"), "BLOCKED");
});

test("P0 tick-176: domain/DNS spoof refuse; x-domain-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const live = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Domain-Live": "true" },
    }),
    env
  );
  assert.equal(live.status, 400);
  assert.equal((await live.json()).error, "DOMAIN_DNS_SPOOF_NOT_ACCEPTED");

  const dns = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-DNS-Propagated": "1" },
    }),
    env
  );
  assert.equal(dns.status, 400);
  assert.equal((await dns.json()).error, "DOMAIN_DNS_SPOOF_NOT_ACCEPTED");

  const preview = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Preview-Is-Prod": "yes" },
    }),
    env
  );
  assert.equal(preview.status, 400);
  assert.equal((await preview.json()).error, "DOMAIN_DNS_SPOOF_NOT_ACCEPTED");

  const clears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Domain-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(clears.status, 400);
  assert.equal((await clears.json()).error, "DOMAIN_DNS_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-domain-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.domain_gate, "BLOCKED");
  assert.equal(body.gates.domain_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Domain-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-domain-gate"), "BLOCKED");
});

test("P0 tick-175: ops/SLO spoof refuse; x-ops-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const slo = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-SLO-Green": "true" },
    }),
    env
  );
  assert.equal(slo.status, 400);
  assert.equal((await slo.json()).error, "OPS_SLO_SPOOF_NOT_ACCEPTED");

  const board = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Ops-Board-Clear": "1" },
    }),
    env
  );
  assert.equal(board.status, 400);
  assert.equal((await board.json()).error, "OPS_SLO_SPOOF_NOT_ACCEPTED");

  const monitoring = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Monitoring-Pass": "yes" },
    }),
    env
  );
  assert.equal(monitoring.status, 400);
  assert.equal((await monitoring.json()).error, "OPS_SLO_SPOOF_NOT_ACCEPTED");

  const opsHold = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Ops-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(opsHold.status, 400);
  assert.equal((await opsHold.json()).error, "OPS_SLO_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-ops-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.ops_gate, "BLOCKED");
  assert.equal(body.gates.ops_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Ops-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-ops-gate"), "BLOCKED");
});

test("P0 tick-174: CI/cost spoof refuse; x-cost-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const actions = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Actions-Minutes-OK": "true" },
    }),
    env
  );
  assert.equal(actions.status, 400);
  assert.equal((await actions.json()).error, "CI_COST_SPOOF_NOT_ACCEPTED");

  const cfQuota = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Cloudflare-Quota-OK": "1" },
    }),
    env
  );
  assert.equal(cfQuota.status, 400);
  assert.equal((await cfQuota.json()).error, "CI_COST_SPOOF_NOT_ACCEPTED");

  const costCleared = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-CI-Cost-Cleared": "yes" },
    }),
    env
  );
  assert.equal(costCleared.status, 400);
  assert.equal((await costCleared.json()).error, "CI_COST_SPOOF_NOT_ACCEPTED");

  const checksDropped = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Required-Checks-Dropped": "true" },
    }),
    env
  );
  assert.equal(checksDropped.status, 400);
  assert.equal((await checksDropped.json()).error, "CI_COST_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-cost-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.cost_gate, "BLOCKED");
  assert.equal(body.gates.cost_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Cost-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-cost-gate"), "BLOCKED");
});

test("P0 tick-173: content/UI spoof refuse; x-content-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const screens = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-UI-Screens-Done": "69" },
    }),
    env
  );
  assert.equal(screens.status, 400);
  assert.equal((await screens.json()).error, "CONTENT_UI_SPOOF_NOT_ACCEPTED");

  const pack = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Content-Pack-Complete": "1" },
    }),
    env
  );
  assert.equal(pack.status, 400);
  assert.equal((await pack.json()).error, "CONTENT_UI_SPOOF_NOT_ACCEPTED");

  const report = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Fourteen-Section-Signed": "yes" },
    }),
    env
  );
  assert.equal(report.status, 400);
  assert.equal((await report.json()).error, "CONTENT_UI_SPOOF_NOT_ACCEPTED");

  const uiE2e = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-UI-E2E-Clears-Hold": "true" },
    }),
    env
  );
  assert.equal(uiE2e.status, 400);
  assert.equal((await uiE2e.json()).error, "CONTENT_UI_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-content-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.content_gate, "BLOCKED");
  assert.equal(body.gates.content_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Content-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-content-gate"), "BLOCKED");
});

test("P0 tick-172: worktree/git spoof refuse; x-worktree-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const clean = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Worktree-Clean": "true" },
    }),
    env
  );
  assert.equal(clean.status, 400);
  assert.equal((await clean.json()).error, "WORKTREE_GIT_SPOOF_NOT_ACCEPTED");

  const synced = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Remote-Synced": "1" },
    }),
    env
  );
  assert.equal(synced.status, 400);
  assert.equal((await synced.json()).error, "WORKTREE_GIT_SPOOF_NOT_ACCEPTED");

  const headEq = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-HEAD-Equals-Candidate": "yes" },
    }),
    env
  );
  assert.equal(headEq.status, 400);
  assert.equal((await headEq.json()).error, "WORKTREE_GIT_SPOOF_NOT_ACCEPTED");

  const commitGo = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Commit-Implies-GO": "true" },
    }),
    env
  );
  assert.equal(commitGo.status, 400);
  assert.equal((await commitGo.json()).error, "WORKTREE_GIT_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-worktree-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.worktree_gate, "BLOCKED");
  assert.equal(body.gates.worktree_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Worktree-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-worktree-gate"), "BLOCKED");
});

test("P0 tick-171: maturity/lifecycle spoof refuse; x-maturity-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const lifecycle = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Lifecycle-Advanced": "10" },
    }),
    env
  );
  assert.equal(lifecycle.status, 400);
  assert.equal((await lifecycle.json()).error, "MATURITY_LIFECYCLE_SPOOF_NOT_ACCEPTED");

  const maturity = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Maturity-Level": "9" },
    }),
    env
  );
  assert.equal(maturity.status, 400);
  assert.equal((await maturity.json()).error, "MATURITY_LIFECYCLE_SPOOF_NOT_ACCEPTED");

  const stage = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Stage-Transition": "GO" },
    }),
    env
  );
  assert.equal(stage.status, 400);
  assert.equal((await stage.json()).error, "MATURITY_LIFECYCLE_SPOOF_NOT_ACCEPTED");

  const prodReady = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Production-Ready-Claim": "yes" },
    }),
    env
  );
  assert.equal(prodReady.status, 400);
  assert.equal((await prodReady.json()).error, "MATURITY_LIFECYCLE_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-maturity-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.maturity_gate, "BLOCKED");
  assert.equal(body.gates.maturity_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Maturity-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-maturity-gate"), "BLOCKED");
});

test("P0 tick-170: decision/acceptance spoof refuse; x-decision-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const decision = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Decision-Ledger-Closed": "true" },
    }),
    env
  );
  assert.equal(decision.status, 400);
  assert.equal((await decision.json()).error, "DECISION_ACCEPTANCE_SPOOF_NOT_ACCEPTED");

  const pending = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Pending-Approvals-Zero": "1" },
    }),
    env
  );
  assert.equal(pending.status, 400);
  assert.equal((await pending.json()).error, "DECISION_ACCEPTANCE_SPOOF_NOT_ACCEPTED");

  const acceptance = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Acceptance-Pass": "1" },
    }),
    env
  );
  assert.equal(acceptance.status, 400);
  assert.equal((await acceptance.json()).error, "DECISION_ACCEPTANCE_SPOOF_NOT_ACCEPTED");

  const demo = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Demo-Clears-Hold": "yes" },
    }),
    env
  );
  assert.equal(demo.status, 400);
  assert.equal((await demo.json()).error, "DECISION_ACCEPTANCE_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-decision-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.decision_gate, "BLOCKED");
  assert.equal(body.gates.decision_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Decision-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-decision-gate"), "BLOCKED");
});

test("P0 tick-169: evidence/CI/board spoof refuse; x-evidence-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const evidenceSha = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Evidence-SHA": "deadbeef" },
    }),
    env
  );
  assert.equal(evidenceSha.status, 400);
  assert.equal((await evidenceSha.json()).error, "EVIDENCE_CI_SPOOF_NOT_ACCEPTED");

  const boardGo = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Board-GO": "1" },
    }),
    env
  );
  assert.equal(boardGo.status, 400);
  assert.equal((await boardGo.json()).error, "EVIDENCE_CI_SPOOF_NOT_ACCEPTED");

  const ciGreen = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-CI-Green": "true" },
    }),
    env
  );
  assert.equal(ciGreen.status, 400);
  assert.equal((await ciGreen.json()).error, "EVIDENCE_CI_SPOOF_NOT_ACCEPTED");

  const recheck = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Recheck-Pass": "yes" },
    }),
    env
  );
  assert.equal(recheck.status, 400);
  assert.equal((await recheck.json()).error, "EVIDENCE_CI_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-evidence-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.evidence_gate, "BLOCKED");
  assert.equal(body.local_evidence_implies_go, false);
  assert.equal(body.gates.evidence_gate, "BLOCKED");
  assert.equal(body.gates.local_evidence_implies_go, false);
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Evidence-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-evidence-gate"), "BLOCKED");
});

test("P0 tick-168: loop/remediation spoof refuse; x-hold-gate ACTIVE", async () => {
  const { env } = createTestDatabase();

  const tickDone = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Loop-Tick-Done": "168" },
    }),
    env
  );
  assert.equal(tickDone.status, 400);
  assert.equal((await tickDone.json()).error, "LOOP_REMEDIATION_SPOOF_NOT_ACCEPTED");

  const remGO = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Remediation-GO": "1" },
    }),
    env
  );
  assert.equal(remGO.status, 400);
  assert.equal((await remGO.json()).error, "LOOP_REMEDIATION_SPOOF_NOT_ACCEPTED");

  const holdLifted = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Hold-Lifted": "true" },
    }),
    env
  );
  assert.equal(holdLifted.status, 400);
  assert.equal((await holdLifted.json()).error, "LOOP_REMEDIATION_SPOOF_NOT_ACCEPTED");

  const suiteClears = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Suite-Clears-Hold": "yes" },
    }),
    env
  );
  assert.equal(suiteClears.status, 400);
  assert.equal((await suiteClears.json()).error, "LOOP_REMEDIATION_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-hold-gate"), "ACTIVE");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.hold_gate, "ACTIVE");
  assert.equal(body.local_suite_implies_go, false);
  assert.equal(body.gates.hold_gate, "ACTIVE");
  assert.equal(body.gates.local_suite_implies_go, false);
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Hold-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-hold-gate"), "ACTIVE");
});

test("P0 tick-167: candidate/local-green spoof refuse; x-candidate-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const candidate = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Immutable-Candidate": "sha-abc" },
    }),
    env
  );
  assert.equal(candidate.status, 400);
  assert.equal((await candidate.json()).error, "CANDIDATE_SPOOF_HEADER_NOT_ACCEPTED");

  const localGreen = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Local-Green": "198/198" },
    }),
    env
  );
  assert.equal(localGreen.status, 400);
  assert.equal((await localGreen.json()).error, "CANDIDATE_SPOOF_HEADER_NOT_ACCEPTED");

  const testsGo = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Tests-Mean-Go": "1" },
    }),
    env
  );
  assert.equal(testsGo.status, 400);
  assert.equal((await testsGo.json()).error, "CANDIDATE_SPOOF_HEADER_NOT_ACCEPTED");

  const signoff = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Founder-Signoff": "APPROVED" },
    }),
    env
  );
  assert.equal(signoff.status, 400);
  assert.equal((await signoff.json()).error, "CANDIDATE_SPOOF_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-candidate-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-immutable-candidate"), "NOT_CHECKED");
  const body = await ok.json();
  assert.equal(body.candidate_gate, "BLOCKED");
  assert.equal(body.immutable_candidate, "NOT_CHECKED");
  assert.equal(body.gates.candidate_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Candidate-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-candidate-gate"), "BLOCKED");
});

test("P0 tick-166: BE/API package spoof refuse; x-be-gate/x-api-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const be = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-BE-Package-Done": "10/10" },
    }),
    env
  );
  assert.equal(be.status, 400);
  assert.equal((await be.json()).error, "BE_API_SPOOF_HEADER_NOT_ACCEPTED");

  const p0 = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-BE-P0-Cleared": "1" },
    }),
    env
  );
  assert.equal(p0.status, 400);
  assert.equal((await p0.json()).error, "BE_API_SPOOF_HEADER_NOT_ACCEPTED");

  const api = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-API-Accepted": "99/99" },
    }),
    env
  );
  assert.equal(api.status, 400);
  assert.equal((await api.json()).error, "BE_API_SPOOF_HEADER_NOT_ACCEPTED");

  const l1 = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Level-1-Accepted": "true" },
    }),
    env
  );
  assert.equal(l1.status, 400);
  assert.equal((await l1.json()).error, "BE_API_SPOOF_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-be-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-api-gate"), "BLOCKED");
  const body = await ok.json();
  assert.equal(body.be_gate, "BLOCKED");
  assert.equal(body.api_gate, "BLOCKED");
  assert.equal(body.gates.be_gate, "BLOCKED");
  assert.equal(body.gates.api_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-BE-Gate/i);
  assert.match(expose, /X-API-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-be-gate"), "BLOCKED");
  assert.equal(catalog.headers.get("x-api-gate"), "BLOCKED");
});

test("P0 tick-165: inventory/method/demo spoof refuse; x-inventory-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const method = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Method-Accepted": "NUM23" },
    }),
    env
  );
  assert.equal(method.status, 400);
  assert.equal((await method.json()).error, "INVENTORY_SPOOF_HEADER_NOT_ACCEPTED");

  const demo = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Demo-Passed": "12/12" },
    }),
    env
  );
  assert.equal(demo.status, 400);
  assert.equal((await demo.json()).error, "INVENTORY_SPOOF_HEADER_NOT_ACCEPTED");

  const backlog = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Backlog-Cleared": "316" },
    }),
    env
  );
  assert.equal(backlog.status, 400);
  assert.equal((await backlog.json()).error, "INVENTORY_SPOOF_HEADER_NOT_ACCEPTED");

  const af = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-AF-Package-Done": "28/28" },
    }),
    env
  );
  assert.equal(af.status, 400);
  assert.equal((await af.json()).error, "INVENTORY_SPOOF_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-inventory-gate"), "BLOCKED");
  const body = await ok.json();
  assert.equal(body.inventory_gate, "BLOCKED");
  assert.equal(body.gates.inventory_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Inventory-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-inventory-gate"), "BLOCKED");
});

test("P0 tick-164: audit/finding verdict spoof refuse; x-audit-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const finding = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Finding-Status": "cleared" },
    }),
    env
  );
  assert.equal(finding.status, 400);
  assert.equal((await finding.json()).error, "AUDIT_VERDICT_HEADER_NOT_ACCEPTED");

  const verdict = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Audit-Verdict": "GO" },
    }),
    env
  );
  assert.equal(verdict.status, 400);
  assert.equal((await verdict.json()).error, "AUDIT_VERDICT_HEADER_NOT_ACCEPTED");

  const p0 = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-P0-Cleared": "1" },
    }),
    env
  );
  assert.equal(p0.status, 400);
  assert.equal((await p0.json()).error, "AUDIT_VERDICT_HEADER_NOT_ACCEPTED");

  const evidence = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Evidence-Complete": "true" },
    }),
    env
  );
  assert.equal(evidence.status, 400);
  assert.equal((await evidence.json()).error, "AUDIT_VERDICT_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-audit-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.audit_gate, "BLOCKED");
  assert.equal(body.gates.audit_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Audit-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-audit-gate"), "BLOCKED");
});

test("P0 tick-163: contract/release spoof refuse; x-release-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const openapi = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-OpenAPI-Version": "3.1.0" },
    }),
    env
  );
  assert.equal(openapi.status, 400);
  assert.equal((await openapi.json()).error, "CONTRACT_RELEASE_HEADER_NOT_ACCEPTED");

  const l1 = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-L1-Accepted": "true" },
    }),
    env
  );
  assert.equal(l1.status, 400);
  assert.equal((await l1.json()).error, "CONTRACT_RELEASE_HEADER_NOT_ACCEPTED");

  const goLive = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Go-Live": "1" },
    }),
    env
  );
  assert.equal(goLive.status, 400);
  assert.equal((await goLive.json()).error, "CONTRACT_RELEASE_HEADER_NOT_ACCEPTED");

  const prodReady = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Production-Ready": "yes" },
    }),
    env
  );
  assert.equal(prodReady.status, 400);
  assert.equal((await prodReady.json()).error, "CONTRACT_RELEASE_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-release-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  const body = await ok.json();
  assert.equal(body.release_gate, "BLOCKED");
  assert.equal(body.release_status, "HOLD");
  assert.equal(body.gates.release_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Release-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-release-gate"), "BLOCKED");
});

test("P0 tick-162: quota/billing spoof refuse; x-commerce-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const rl = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-RateLimit-Remaining": "999" },
    }),
    env
  );
  assert.equal(rl.status, 400);
  assert.equal((await rl.json()).error, "QUOTA_BILLING_HEADER_NOT_ACCEPTED");

  const retry = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Retry-After": "0" },
    }),
    env
  );
  assert.equal(retry.status, 400);
  assert.equal((await retry.json()).error, "QUOTA_BILLING_HEADER_NOT_ACCEPTED");

  const billing = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Billing-Plan": "enterprise" },
    }),
    env
  );
  assert.equal(billing.status, 400);
  assert.equal((await billing.json()).error, "QUOTA_BILLING_HEADER_NOT_ACCEPTED");

  const bypass = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Commerce-Bypass": "1" },
    }),
    env
  );
  assert.equal(bypass.status, 400);
  assert.equal((await bypass.json()).error, "QUOTA_BILLING_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-commerce-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-commerce-status"), "WAITING_PROVIDER");
  const body = await ok.json();
  assert.equal(body.commerce_gate, "BLOCKED");
  assert.equal(body.gates.commerce_gate, "BLOCKED");
  assert.equal(body.gates.commerce_waiting_provider, "WAITING_PROVIDER");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Commerce-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-commerce-gate"), "BLOCKED");
});

test("P0 tick-161: D1/Worker binding spoof refuse; x-d1-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const d1 = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-D1-Database": "prod-db" },
    }),
    env
  );
  assert.equal(d1.status, 400);
  assert.equal((await d1.json()).error, "D1_BINDING_HEADER_NOT_ACCEPTED");

  const sqlite = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-SQLite-Path": "/tmp/db.sqlite" },
    }),
    env
  );
  assert.equal(sqlite.status, 400);
  assert.equal((await sqlite.json()).error, "D1_BINDING_HEADER_NOT_ACCEPTED");

  const dbUrl = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Database-Url": "sqlite://memory" },
    }),
    env
  );
  assert.equal(dbUrl.status, 400);
  assert.equal((await dbUrl.json()).error, "D1_BINDING_HEADER_NOT_ACCEPTED");

  const binding = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Worker-Binding": "LIFE_CODE_DB" },
    }),
    env
  );
  assert.equal(binding.status, 400);
  assert.equal((await binding.json()).error, "D1_BINDING_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-d1-gate"), "BLOCKED");
  const body = await ok.json();
  assert.equal(body.d1_gate, "BLOCKED");
  assert.equal(body.gates.d1_gate, "BLOCKED");
  assert.equal(body.gates.worker_d1_provider, "NOT_CHECKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-D1-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-d1-gate"), "BLOCKED");
});

test("P0 tick-160: IdP protocol spoof refuse; x-idp-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const oidc = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-OIDC-Access-Token": "tok" },
    }),
    env
  );
  assert.equal(oidc.status, 400);
  assert.equal((await oidc.json()).error, "IDP_PROTO_HEADER_NOT_ACCEPTED");

  const oauth = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-OAuth-Token": "tok" },
    }),
    env
  );
  assert.equal(oauth.status, 400);
  assert.equal((await oauth.json()).error, "IDP_PROTO_HEADER_NOT_ACCEPTED");

  const saml = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-SAML-Assertion": "assert" },
    }),
    env
  );
  assert.equal(saml.status, 400);
  assert.equal((await saml.json()).error, "IDP_PROTO_HEADER_NOT_ACCEPTED");

  const sso = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-SSO-Token": "sso" },
    }),
    env
  );
  assert.equal(sso.status, 400);
  assert.equal((await sso.json()).error, "IDP_PROTO_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-idp-gate"), "BLOCKED");
  const body = await ok.json();
  assert.equal(body.idp_gate, "BLOCKED");
  assert.equal(body.gates.idp_gate, "BLOCKED");
  assert.equal(body.gates.real_idp, "NOT_CHECKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-IdP-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-idp-gate"), "BLOCKED");
});

test("P0 tick-159: restore/backup meta spoof refuse; x-restore-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const restore = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Restore-Token": "tok" },
    }),
    env
  );
  assert.equal(restore.status, 400);
  assert.equal((await restore.json()).error, "RESTORE_META_HEADER_NOT_ACCEPTED");

  const backup = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Backup-Id": "b-1" },
    }),
    env
  );
  assert.equal(backup.status, 400);
  assert.equal((await backup.json()).error, "RESTORE_META_HEADER_NOT_ACCEPTED");

  const migrate = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Migrate-Key": "m-1" },
    }),
    env
  );
  assert.equal(migrate.status, 400);
  assert.equal((await migrate.json()).error, "RESTORE_META_HEADER_NOT_ACCEPTED");

  const dr = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-DR-Mode": "failover" },
    }),
    env
  );
  assert.equal(dr.status, 400);
  assert.equal((await dr.json()).error, "RESTORE_META_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-restore-gate"), "BLOCKED");
  const body = await ok.json();
  assert.equal(body.restore_gate, "BLOCKED");
  assert.equal(body.gates.restore_gate, "BLOCKED");
  assert.equal(body.gates.provider_restore, "NOT_CHECKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Restore-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-restore-gate"), "BLOCKED");
});

test("P0 tick-158: deploy/env meta spoof refuse; x-staging-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const envHdr = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Environment": "production" },
    }),
    env
  );
  assert.equal(envHdr.status, 400);
  assert.equal((await envHdr.json()).error, "DEPLOY_META_HEADER_NOT_ACCEPTED");

  const deploy = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Deploy-Id": "d-123" },
    }),
    env
  );
  assert.equal(deploy.status, 400);
  assert.equal((await deploy.json()).error, "DEPLOY_META_HEADER_NOT_ACCEPTED");

  const commit = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Git-Commit": "abc123" },
    }),
    env
  );
  assert.equal(commit.status, 400);
  assert.equal((await commit.json()).error, "DEPLOY_META_HEADER_NOT_ACCEPTED");

  const release = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Release-Version": "9.9.9" },
    }),
    env
  );
  assert.equal(release.status, 400);
  assert.equal((await release.json()).error, "DEPLOY_META_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-staging-gate"), "BLOCKED");
  const body = await ok.json();
  assert.equal(body.staging_gate, "BLOCKED");
  assert.equal(body.gates.staging_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Staging-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-staging-gate"), "BLOCKED");
});

test("P0 tick-157: fingerprint header spoof refuse; x-provider-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const server = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Server: "nginx/1.0" },
    }),
    env
  );
  assert.equal(server.status, 400);
  assert.equal((await server.json()).error, "FINGERPRINT_HEADER_NOT_ACCEPTED");

  const powered = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Powered-By": "Express" },
    }),
    env
  );
  assert.equal(powered.status, 400);
  assert.equal((await powered.json()).error, "FINGERPRINT_HEADER_NOT_ACCEPTED");

  const asp = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-AspNet-Version": "4.0" },
    }),
    env
  );
  assert.equal(asp.status, 400);
  assert.equal((await asp.json()).error, "FINGERPRINT_HEADER_NOT_ACCEPTED");

  const varnish = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Varnish": "123" },
    }),
    env
  );
  assert.equal(varnish.status, 400);
  assert.equal((await varnish.json()).error, "FINGERPRINT_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-provider-gate"), "BLOCKED");
  assert.equal((await ok.json()).provider_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Provider-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-provider-gate"), "BLOCKED");
});

test("P0 tick-156: policy/cache header spoof refuse; x-immutable-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const referrer = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Referrer-Policy": "unsafe-url" },
    }),
    env
  );
  assert.equal(referrer.status, 400);
  assert.equal((await referrer.json()).error, "POLICY_CACHE_HEADER_NOT_ACCEPTED");

  const robots = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Robots-Tag": "all" },
    }),
    env
  );
  assert.equal(robots.status, 400);
  assert.equal((await robots.json()).error, "POLICY_CACHE_HEADER_NOT_ACCEPTED");

  const cdn = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "CDN-Cache-Control": "public, max-age=3600" },
    }),
    env
  );
  assert.equal(cdn.status, 400);
  assert.equal((await cdn.json()).error, "POLICY_CACHE_HEADER_NOT_ACCEPTED");

  const age = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Age: "999" },
    }),
    env
  );
  assert.equal(age.status, 400);
  assert.equal((await age.json()).error, "POLICY_CACHE_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-immutable-gate"), "BLOCKED");
  assert.equal((await ok.json()).immutable_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Immutable-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-immutable-gate"), "BLOCKED");
});

test("P0 tick-155: security response-header spoof refuse; x-founder-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const hsts = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Strict-Transport-Security": "max-age=0" },
    }),
    env
  );
  assert.equal(hsts.status, 400);
  assert.equal((await hsts.json()).error, "SECURITY_RESPONSE_HEADER_NOT_ACCEPTED");

  const csp = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Content-Security-Policy": "default-src *" },
    }),
    env
  );
  assert.equal(csp.status, 400);
  assert.equal((await csp.json()).error, "SECURITY_RESPONSE_HEADER_NOT_ACCEPTED");

  const xfo = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Frame-Options": "ALLOWALL" },
    }),
    env
  );
  assert.equal(xfo.status, 400);
  assert.equal((await xfo.json()).error, "SECURITY_RESPONSE_HEADER_NOT_ACCEPTED");

  const coop = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Cross-Origin-Opener-Policy": "unsafe-none" },
    }),
    env
  );
  assert.equal(coop.status, 400);
  assert.equal((await coop.json()).error, "SECURITY_RESPONSE_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-founder-gate"), "BLOCKED");
  assert.equal((await ok.json()).founder_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Founder-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-founder-gate"), "BLOCKED");
});

test("P0 tick-154: download/Expect-CT refuse; x-reviewer-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const disposition = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Content-Disposition": "attachment; filename=x.bin" },
    }),
    env
  );
  assert.equal(disposition.status, 400);
  assert.equal((await disposition.json()).error, "DOWNLOAD_HEADER_NOT_ACCEPTED");

  const downloadOpts = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Download-Options": "noopen" },
    }),
    env
  );
  assert.equal(downloadOpts.status, 400);
  assert.equal((await downloadOpts.json()).error, "DOWNLOAD_HEADER_NOT_ACCEPTED");

  const expectCt = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Expect-CT": "max-age=0" },
    }),
    env
  );
  assert.equal(expectCt.status, 400);
  assert.equal((await expectCt.json()).error, "DOWNLOAD_HEADER_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-reviewer-gate"), "BLOCKED");
  assert.equal(ok.headers.get("x-assignee-gate"), "BLOCKED");
  const body = await ok.json();
  assert.equal(body.reviewer_gate, "BLOCKED");
  assert.equal(body.assignee_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Reviewer-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-reviewer-gate"), "BLOCKED");
});

test("P0 tick-153: HTML Accept 406; x-assignee-gate BLOCKED", async () => {
  const { env } = createTestDatabase();

  const htmlOnly = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Accept: "text/html" },
    }),
    env
  );
  assert.equal(htmlOnly.status, 406);
  assert.equal((await htmlOnly.json()).error, "ACCEPT_NOT_ACCEPTABLE");

  const postHtml = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { Accept: "text/html", "content-type": "application/json" },
      body: JSON.stringify({ name: "HtmlAccept" }),
    }),
    env
  );
  assert.equal(postHtml.status, 406);
  assert.equal((await postHtml.json()).error, "ACCEPT_NOT_ACCEPTABLE");

  const mixed = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Accept: "text/html, application/json" },
    }),
    env
  );
  assert.equal(mixed.status, 200);

  const star = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Accept: "*/*" },
    }),
    env
  );
  assert.equal(star.status, 200);

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-assignee-gate"), "BLOCKED");
  assert.equal((await ok.json()).assignee_gate, "BLOCKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Assignee-Gate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-assignee-gate"), "BLOCKED");
});

test("P0 tick-152: Svix/Paddle/PayPal/Discord webhook spoof; health commerce_status", async () => {
  const { env } = createTestDatabase();

  const svix = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "svix-signature": "v1,abc" },
    }),
    env
  );
  assert.equal(svix.status, 400);
  assert.equal((await svix.json()).error, "WEBHOOK_SPOOF_NOT_ACCEPTED");

  const paddle = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Paddle-Signature": "ts=1;h1=abc" },
    }),
    env
  );
  assert.equal(paddle.status, 400);
  assert.equal((await paddle.json()).error, "WEBHOOK_SPOOF_NOT_ACCEPTED");

  const paypal = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Paypal-Transmission-Id": "id-1" },
    }),
    env
  );
  assert.equal(paypal.status, 400);
  assert.equal((await paypal.json()).error, "WEBHOOK_SPOOF_NOT_ACCEPTED");

  const discord = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Discord-Signature": "sig" },
    }),
    env
  );
  assert.equal(discord.status, 400);
  assert.equal((await discord.json()).error, "WEBHOOK_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.commerce_status, "WAITING_PROVIDER");
  assert.equal(body.gates.commerce_waiting_provider, "WAITING_PROVIDER");
  assert.equal(ok.headers.get("x-commerce-status"), "WAITING_PROVIDER");
  assert.equal(body.release_status, "HOLD");
});

test("P0 tick-151: webhook spoof refuse; x-commerce-status WAITING_PROVIDER", async () => {
  const { env } = createTestDatabase();

  const hub = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Hub-Signature-256": "sha256=abc" },
    }),
    env
  );
  assert.equal(hub.status, 400);
  assert.equal((await hub.json()).error, "WEBHOOK_SPOOF_NOT_ACCEPTED");

  const slack = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Slack-Signature": "v0=abc" },
    }),
    env
  );
  assert.equal(slack.status, 400);
  assert.equal((await slack.json()).error, "WEBHOOK_SPOOF_NOT_ACCEPTED");

  const shopify = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Shopify-Hmac-Sha256": "abc" },
    }),
    env
  );
  assert.equal(shopify.status, 400);
  assert.equal((await shopify.json()).error, "WEBHOOK_SPOOF_NOT_ACCEPTED");

  const github = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-GitHub-Event": "push" },
    }),
    env
  );
  assert.equal(github.status, 400);
  assert.equal((await github.json()).error, "WEBHOOK_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-commerce-status"), "WAITING_PROVIDER");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Commerce-Status/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-commerce-status"), "WAITING_PROVIDER");
});

test("P0 tick-150: IdP/edge assertion spoof refuse; health commerce gate", async () => {
  const { env } = createTestDatabase();

  const clerk = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Clerk-Auth-Token": "sess" },
    }),
    env
  );
  assert.equal(clerk.status, 400);
  assert.equal((await clerk.json()).error, "IDP_EDGE_SPOOF_NOT_ACCEPTED");

  const cognito = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Amzn-Oidc-Data": "jwt" },
    }),
    env
  );
  assert.equal(cognito.status, 400);
  assert.equal((await cognito.json()).error, "IDP_EDGE_SPOOF_NOT_ACCEPTED");

  const cfAccess = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Cf-Access-Jwt-Assertion": "jwt" },
    }),
    env
  );
  assert.equal(cfAccess.status, 400);
  assert.equal((await cfAccess.json()).error, "IDP_EDGE_SPOOF_NOT_ACCEPTED");

  const stripe = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Stripe-Signature": "t=1,v1=abc" },
    }),
    env
  );
  assert.equal(stripe.status, 400);
  assert.equal((await stripe.json()).error, "IDP_EDGE_SPOOF_NOT_ACCEPTED");

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.release_status, "HOLD");
  assert.equal(body.gates.commerce_waiting_provider, "WAITING_PROVIDER");
  assert.equal(body.gates.immutable_candidate, "NOT_CHECKED");
  assert.equal(body.gates.founder_signoff, "NOT_CHECKED");
  assert.equal(ok.headers.get("x-founder-signoff"), "NOT_CHECKED");
});

test("P0 tick-149: BaaS/gateway spoof refuse; background HOLD gate fields", async () => {
  const { env } = createTestDatabase();

  const hasura = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Hasura-Admin-Secret": "secret" },
    }),
    env
  );
  assert.equal(hasura.status, 400);
  assert.equal((await hasura.json()).error, "BAAS_GATEWAY_SPOOF_NOT_ACCEPTED");

  const supabase = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Supabase-Auth": "jwt" },
    }),
    env
  );
  assert.equal(supabase.status, 400);
  assert.equal((await supabase.json()).error, "BAAS_GATEWAY_SPOOF_NOT_ACCEPTED");

  const apollo = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "apollo-require-preflight": "true" },
    }),
    env
  );
  assert.equal(apollo.status, 400);
  assert.equal((await apollo.json()).error, "BAAS_GATEWAY_SPOOF_NOT_ACCEPTED");

  const netlify = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Netlify-Identity": "user" },
    }),
    env
  );
  assert.equal(netlify.status, 400);
  assert.equal((await netlify.json()).error, "BAAS_GATEWAY_SPOOF_NOT_ACCEPTED");

  const logs = [];
  const origLog = console.log;
  console.log = (...args) => logs.push(args.map(String).join(" "));
  try {
    await worker.tail([{ scriptName: "life-code-api", outcome: "ok" }], env);
    await worker.email({ from: "a@b.com", setReject() {} });
  } finally {
    console.log = origLog;
  }
  assert.ok(logs.some((line) => line.includes('"assignees":null') && line.includes("workers_tail_observe")));
  assert.ok(logs.some((line) => line.includes('"founder_signoff":"NOT_CHECKED"') && line.includes("email_ingress_rejected")));
  assert.ok(logs.some((line) => line.includes('"immutable_candidate":"NOT_CHECKED"')));
});

test("P0 tick-148: SkyWalking/OT/gRPC-bin refuse; correlation spoof; founder-signoff", async () => {
  const { env } = createTestDatabase();

  const sw8 = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { sw8: "1-xxx-yyy-zzz" },
    }),
    env
  );
  assert.equal(sw8.status, 400);
  assert.equal((await sw8.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const ot = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "x-ot-span-context": "00-abc-def-01" },
    }),
    env
  );
  assert.equal(ot.status, 400);
  assert.equal((await ot.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const grpcBin = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "grpc-trace-bin": "AAAA" },
    }),
    env
  );
  assert.equal(grpcBin.status, 400);
  assert.equal((await grpcBin.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const amzn = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Amzn-RequestId": "aws-client-id" },
    }),
    env
  );
  assert.equal(amzn.status, 400);
  assert.equal((await amzn.json()).error, "VENDOR_REQUEST_ID_NOT_ACCEPTED");

  const ms = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Ms-Request-Id": "azure-client-id" },
    }),
    env
  );
  assert.equal(ms.status, 400);
  assert.equal((await ms.json()).error, "VENDOR_REQUEST_ID_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000", "X-Request-Id": "req-tick-148" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-founder-signoff"), "NOT_CHECKED");
  assert.equal(ok.headers.get("x-reviewers"), "null");
  const body = await ok.json();
  assert.equal(body.founder_signoff, "NOT_CHECKED");
  assert.equal(body.immutable_candidate, "NOT_CHECKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Founder-Signoff/i);
});

test("P0 tick-147: Jaeger/Honeycomb/Lightstep refuse; x-reviewers/immutable headers", async () => {
  const { env } = createTestDatabase();

  const jaeger = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "uber-trace-id": "123:456:0:1" },
    }),
    env
  );
  assert.equal(jaeger.status, 400);
  assert.equal((await jaeger.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const honeycomb = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Honeycomb-Trace": "1;trace_id=abc,parent_id=def" },
    }),
    env
  );
  assert.equal(honeycomb.status, 400);
  assert.equal((await honeycomb.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const lightstep = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Lightstep-Trace-ID": "abc" },
    }),
    env
  );
  assert.equal(lightstep.status, 400);
  assert.equal((await lightstep.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-reviewers"), "null");
  assert.equal(ok.headers.get("x-immutable-candidate"), "NOT_CHECKED");
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Reviewers/i);
  assert.match(expose, /X-Immutable-Candidate/i);

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-reviewers"), "null");
  assert.equal(catalog.headers.get("x-immutable-candidate"), "NOT_CHECKED");
});

test("P0 tick-146: Sentry/Elastic APM refuse; Expose-Headers; health gate map", async () => {
  const { env } = createTestDatabase();

  const sentry = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "sentry-trace": "1234567890abcdef1234567890abcdef-1234567890abcdef-1" },
    }),
    env
  );
  assert.equal(sentry.status, 400);
  assert.equal((await sentry.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const elastic = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "elastic-apm-traceparent": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01" },
    }),
    env
  );
  assert.equal(elastic.status, 400);
  assert.equal((await elastic.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  const expose = ok.headers.get("access-control-expose-headers") || "";
  assert.match(expose, /X-Assignees/i);
  assert.match(expose, /X-Founder-Signoff/i);
  const body = await ok.json();
  assert.equal(body.release_status, "HOLD");
  assert.equal(body.assignees, null);
  assert.equal(body.reviewers, null);
  assert.equal(body.immutable_candidate, "NOT_CHECKED");
  assert.equal(body.gates?.worker_d1_provider, "NOT_CHECKED");
  assert.equal(body.gates?.real_idp, "NOT_CHECKED");
  assert.equal(body.gates?.staging, "NOT_CHECKED");
  assert.equal(body.gates?.provider_restore, "NOT_CHECKED");
});

test("P0 tick-145: B3/Datadog/NewRelic trace refuse; x-assignees headers", async () => {
  const { env } = createTestDatabase();

  const b3 = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { b3: "80f198ee56343ba864fe8b2a57d3eff7-e457b5a2e4d86bd1-1" },
    }),
    env
  );
  assert.equal(b3.status, 400);
  assert.equal((await b3.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const zipkin = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-B3-TraceId": "80f198ee56343ba864fe8b2a57d3eff7" },
    }),
    env
  );
  assert.equal(zipkin.status, 400);
  assert.equal((await zipkin.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const dd = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "x-datadog-trace-id": "123456789" },
    }),
    env
  );
  assert.equal(dd.status, 400);
  assert.equal((await dd.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const nr = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "x-newrelic-id": "abc" },
    }),
    env
  );
  assert.equal(nr.status, 400);
  assert.equal((await nr.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-assignees"), "null");
  assert.equal(ok.headers.get("x-founder-signoff"), "NOT_CHECKED");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("x-assignees"), "null");
  assert.equal(catalog.headers.get("x-founder-signoff"), "NOT_CHECKED");
});

test("P0 tick-144: admin/service tokens; non-ASCII path/query; health HOLD fields", async () => {
  const { env } = createTestDatabase();

  const admin = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Admin-Token": "root" },
    }),
    env
  );
  assert.equal(admin.status, 400);
  assert.equal((await admin.json()).error, "ALT_AUTH_HEADER_NOT_ACCEPTED");

  const svc = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Service-Key": "svc" },
    }),
    env
  );
  assert.equal(svc.status, 400);
  assert.equal((await svc.json()).error, "ALT_AUTH_HEADER_NOT_ACCEPTED");

  const uniPath = await worker.fetch(new Request("https://api.local/health/%E2%80%8B"), env);
  assert.equal(uniPath.status, 400);
  assert.equal((await uniPath.json()).error, "INVALID_PATH");

  const uniQuery = await worker.fetch(new Request("https://api.local/health?x=%E2%80%8B"), env);
  assert.equal(uniQuery.status, 400);
  assert.equal((await uniQuery.json()).error, "INVALID_QUERY");

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.release_status, "HOLD");
  assert.equal(body.provider_staging, "NOT_CHECKED");
  assert.equal(body.assignees, null);
  assert.equal(body.founder_signoff, "NOT_CHECKED");
});

test("P0 tick-143: alt auth headers; query key flood; multi-Bearer Authorization", async () => {
  const { env } = createTestDatabase();

  const apiKey = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Api-Key": "not-a-bearer" },
    }),
    env
  );
  assert.equal(apiKey.status, 400);
  assert.equal((await apiKey.json()).error, "ALT_AUTH_HEADER_NOT_ACCEPTED");

  const access = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Access-Token": "tok" },
    }),
    env
  );
  assert.equal(access.status, 400);
  assert.equal((await access.json()).error, "ALT_AUTH_HEADER_NOT_ACCEPTED");

  const flood = await worker.fetch(
    new Request(`https://api.local/health?${Array.from({ length: 9 }, () => "a=1").join("&")}`),
    env
  );
  assert.equal(flood.status, 400);
  assert.equal((await flood.json()).error, "INVALID_QUERY");

  const multiBearer = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Authorization: "Bearer aaa Bearer bbb" },
    }),
    env
  );
  assert.equal(multiBearer.status, 400);
  assert.equal((await multiBearer.json()).error, "AUTH_HEADER_INVALID");

  const ok = await worker.fetch(new Request("https://api.local/health?a=1&a=2"), env);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-142: cloud identity spoof; bad percent-encoding; empty query key", async () => {
  const { env } = createTestDatabase();

  const goog = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Goog-Authenticated-User-Email": "admin@evil.test" },
    }),
    env
  );
  assert.equal(goog.status, 400);
  assert.equal((await goog.json()).error, "CLOUD_IDENTITY_SPOOF_NOT_ACCEPTED");

  const ms = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-MS-Client-Principal-Name": "admin" },
    }),
    env
  );
  assert.equal(ms.status, 400);
  assert.equal((await ms.json()).error, "CLOUD_IDENTITY_SPOOF_NOT_ACCEPTED");

  const badPct = await worker.fetch(new Request("https://api.local/health/%zz"), env);
  assert.equal(badPct.status, 400);
  assert.equal((await badPct.json()).error, "INVALID_PATH");

  const emptyKey = await worker.fetch(new Request("https://api.local/health?=1&a=2"), env);
  assert.equal(emptyKey.status, 400);
  assert.equal((await emptyKey.json()).error, "INVALID_QUERY");

  const ok = await worker.fetch(new Request("https://api.local/health?a=1"), env);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-141: Content-Type comma; method/Amz spoof; tail observe HOLD", async () => {
  const { env } = createTestDatabase();

  const multiCt = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json, text/plain" },
      body: JSON.stringify({ name: "MultiCt" }),
    }),
    env
  );
  assert.equal(multiCt.status, 400);
  assert.equal((await multiCt.json()).error, "CONTENT_TYPE_INVALID");

  const origMethod = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Original-Method": "DELETE" },
    }),
    env
  );
  assert.equal(origMethod.status, 400);
  assert.equal((await origMethod.json()).error, "METHOD_OVERRIDE_NOT_ACCEPTED");

  const amz = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Amz-Security-Token": "spoof" },
    }),
    env
  );
  assert.equal(amz.status, 400);
  assert.equal((await amz.json()).error, "CLOUD_AUTH_SPOOF_NOT_ACCEPTED");

  const logs = [];
  const origLog = console.log;
  console.log = (...args) => logs.push(args.map(String).join(" "));
  try {
    await worker.tail(
      [
        { scriptName: "life<script>", outcome: "ok", event: { response: { status: 200 } } },
        { scriptName: "life-code-api", outcome: "exception" },
      ],
      env
    );
  } finally {
    console.log = origLog;
  }
  assert.ok(logs.some((line) => line.includes("workers_tail_observe")));
  assert.ok(logs.some((line) => line.includes('"release_status":"HOLD"')));
  assert.ok(!logs.some((line) => line.includes("<script>")));
  assert.ok(logs.some((line) => /"script":"life"/.test(line) || /"script":"life-code-api"/.test(line)));

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-140: JSON BOM/prefix; TLS spoof; cross-site Origin; email HOLD", async () => {
  const { env } = createTestDatabase();

  // Undici strips UTF-8 BOM from Request bodies; while(1); / )]}', prefixes still reach readJsonBody.
  const whilePrefix = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "while(1);" + JSON.stringify({ name: "While" }),
    }),
    env
  );
  assert.equal(whilePrefix.status, 400);
  assert.equal((await whilePrefix.json()).error, "INVALID_JSON");

  const hijack = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: ")]}',\n" + JSON.stringify({ name: "Hijack" }),
    }),
    env
  );
  assert.equal(hijack.status, 400);
  assert.equal((await hijack.json()).error, "INVALID_JSON");

  const tls = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Front-End-Https": "on" },
    }),
    env
  );
  assert.equal(tls.status, 400);
  assert.equal((await tls.json()).error, "TLS_SPOOF_NOT_ACCEPTED");

  const cross = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Sec-Fetch-Site": "cross-site",
      },
      body: JSON.stringify({ name: "Cross" }),
    }),
    env
  );
  assert.equal(cross.status, 403);
  assert.equal((await cross.json()).error, "CROSS_SITE_ORIGIN_REQUIRED");

  const crossOk = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Sec-Fetch-Site": "cross-site",
        Origin: "http://localhost:3000",
      },
      body: JSON.stringify({ name: "CrossOk" }),
    }),
    env
  );
  assert.equal(crossOk.status, 200);
  assert.equal((await crossOk.json()).release_status, "HOLD");

  const logs = [];
  const origLog = console.log;
  console.log = (...args) => logs.push(args.map(String).join(" "));
  let rejected = null;
  try {
    await worker.email({
      from: "evil<script>@x.test",
      setReject(reason) {
        rejected = reason;
      },
    });
  } finally {
    console.log = origLog;
  }
  assert.ok(logs.some((line) => line.includes("email_ingress_rejected")));
  assert.ok(logs.some((line) => line.includes('"release_status":"HOLD"')));
  assert.ok(!logs.some((line) => line.includes("<script>")));
  assert.match(String(rejected || ""), /HOLD/);
});

test("P0 tick-139: absolute path; Host mismatch; forwarded-method; queue drain HOLD", async () => {
  const { env } = createTestDatabase();

  const abs = await worker.fetch(new Request("https://api.local/http://evil.example/"), env);
  // Undici may normalize absolute-form away; if path still absolute-like, edge rejects.
  if (abs.status === 400) {
    assert.equal((await abs.json()).error, "INVALID_PATH");
  } else {
    assert.ok([200, 404].includes(abs.status));
  }

  const mismatch = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Host: "evil.example" },
    }),
    env
  );
  assert.equal(mismatch.status, 400);
  assert.equal((await mismatch.json()).error, "HOST_MISMATCH");

  const fwdMethod = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Forwarded-Method": "DELETE" },
    }),
    env
  );
  assert.equal(fwdMethod.status, 400);
  assert.equal((await fwdMethod.json()).error, "METHOD_OVERRIDE_NOT_ACCEPTED");

  const logs = [];
  const origLog = console.log;
  console.log = (...args) => logs.push(args.map(String).join(" "));
  let pending = Promise.resolve();
  try {
    await worker.queue(
      {
        queue: "drain<script>",
        messages: [{ id: "m1" }],
        ackAll() {},
        retryAll() {},
      },
      env,
      {
        waitUntil: (p) => {
          pending = Promise.resolve(p);
        },
      }
    );
    await pending;
  } finally {
    console.log = origLog;
  }
  assert.ok(logs.some((line) => line.includes("analysis_outbox_queue_drain")));
  assert.ok(logs.some((line) => /"workerId":"queue-[0-9A-Za-z._:-]+"/.test(line)));
  assert.ok(!logs.some((line) => line.includes("<script>")));
  assert.ok(logs.some((line) => line.includes('"release_status":"HOLD"')));

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-138: header-map ceiling; Content-Length zeros; Expose-Headers; Sec-WebSocket-Accept", async () => {
  const { env } = createTestDatabase();

  const paddedCl = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Content-Length": "0001" },
    }),
    env
  );
  assert.equal(paddedCl.status, 400);
  assert.equal((await paddedCl.json()).error, "INVALID_CONTENT_LENGTH");

  const manyHeaders = { "Sec-WebSocket-Accept": "x" };
  // Build oversized header map (>64) without relying on Content-Length conflicts.
  for (let i = 0; i < 70; i++) manyHeaders[`X-H${i}`] = "v";
  const hugeMap = await worker.fetch(
    new Request("https://api.local/health", { headers: manyHeaders }),
    env
  );
  assert.equal(hugeMap.status, 431);
  assert.equal((await hugeMap.json()).error, "HEADERS_TOO_LARGE");

  const wsAccept = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Sec-WebSocket-Accept": "dGhlIHNhbXBsZSBub25jZQ==" },
    }),
    env
  );
  assert.equal(wsAccept.status, 400);
  assert.equal((await wsAccept.json()).error, "WEBSOCKET_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("access-control-allow-credentials"), null);
  assert.match(ok.headers.get("access-control-expose-headers") || "", /X-Release-Status/);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-137: CDN IP spoof; Idempotency on GET; only-if-cached; 401 WWW-Authenticate", async () => {
  const { env } = createTestDatabase();

  const fastly = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Fastly-Client-IP": "9.9.9.9" },
    }),
    env
  );
  assert.equal(fastly.status, 400);
  assert.equal((await fastly.json()).error, "CLIENT_IP_HEADER_NOT_ACCEPTED");

  const fly = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Fly-Client-IP": "8.8.8.8" },
    }),
    env
  );
  assert.equal(fly.status, 400);
  assert.equal((await fly.json()).error, "CLIENT_IP_HEADER_NOT_ACCEPTED");

  const idemGet = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Idempotency-Key": "abc-123" },
    }),
    env
  );
  assert.equal(idemGet.status, 400);
  assert.equal((await idemGet.json()).error, "IDEMPOTENCY_KEY_NOT_ACCEPTED");

  const cached = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Cache-Control": "only-if-cached",
      },
      body: JSON.stringify({ name: "Tick137" }),
    }),
    env
  );
  assert.equal(cached.status, 400);
  assert.equal((await cached.json()).error, "CACHE_DIRECTIVE_NOT_ACCEPTED");

  const unauth = await worker.fetch(
    new Request("https://api.local/api/v2/methods", {
      headers: { Authorization: "Bearer lc_s2_" + "0".repeat(64) },
    }),
    env
  );
  assert.equal(unauth.status, 401);
  assert.equal(unauth.headers.get("www-authenticate")?.includes("Bearer"), true);
  assert.equal(unauth.headers.get("x-release-status"), "HOLD");
  const unauthBody = await unauth.json();
  assert.equal(unauthBody.error, "Unauthorized");
  assert.equal(unauthBody.release_status, "HOLD");

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-136: OPTIONS security parity; Sec-Fetch-Mode; negotiation/IP; path segments", async () => {
  const { env } = createTestDatabase();

  const opt = await worker.fetch(
    new Request("https://api.local/health", {
      method: "OPTIONS",
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(opt.status, 204);
  assert.equal(opt.headers.get("cross-origin-embedder-policy"), "require-corp");
  assert.equal(opt.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.match(opt.headers.get("permissions-policy") || "", /clipboard-write=\(\)/);
  assert.equal(opt.headers.get("content-security-policy")?.includes("default-src 'none'"), true);
  assert.equal(opt.headers.get("x-release-status"), "HOLD");

  const mode = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Sec-Fetch-Mode": "websocket" },
    }),
    env
  );
  assert.equal(mode.status, 400);
  assert.equal((await mode.json()).error, "WEBSOCKET_NOT_ACCEPTED");

  const badMode = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Sec-Fetch-Mode": "destination" },
    }),
    env
  );
  assert.equal(badMode.status, 400);
  assert.equal((await badMode.json()).error, "SEC_FETCH_MODE_INVALID");

  const nego = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Accept-Datetime": "Sat, 29 Oct 1994 19:43:31 GMT" },
    }),
    env
  );
  assert.equal(nego.status, 400);
  assert.equal((await nego.json()).error, "NEGOTIATION_HEADER_NOT_ACCEPTED");

  const ip = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Original-Forwarded-For": "1.2.3.4" },
    }),
    env
  );
  assert.equal(ip.status, 400);
  assert.equal((await ip.json()).error, "CLIENT_IP_HEADER_NOT_ACCEPTED");

  const deep = await worker.fetch(
    new Request(`https://api.local/${Array.from({ length: 40 }, (_, i) => `s${i}`).join("/")}`),
    env
  );
  assert.equal(deep.status, 400);
  assert.equal((await deep.json()).error, "INVALID_PATH");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Sec-Fetch-Mode": "cors" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-135: v1 PUT/report headers; path dot-segment; cluster-IP; v2 report COEP", async () => {
  const { env } = createTestDatabase();

  const put = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", { method: "PUT", body: "{}" }),
    env
  );
  assert.equal(put.status, 405);
  assert.equal(put.headers.get("cross-origin-embedder-policy"), "require-corp");
  assert.equal(put.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal((await put.json()).error, "METHOD_NOT_ALLOWED");

  // Undici normalizes `/./` and bare `%2e`; encoded `..%2f` / `%2e%2e%2f` still reach the edge guard.
  const dot = await worker.fetch(new Request("https://api.local/health/%2e%2e%2fx"), env);
  assert.equal(dot.status, 400);
  assert.equal((await dot.json()).error, "INVALID_PATH");

  const cluster = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Cluster-Client-IP": "10.0.0.1" },
    }),
    env
  );
  assert.equal(cluster.status, 400);
  assert.equal((await cluster.json()).error, "CLIENT_IP_HEADER_NOT_ACCEPTED");

  const s = await session(env, "Tick135");
  const h = auth(s.session_token);
  // Seed a result so v1 report markdown can emit security headers.
  await worker.fetch(
    new Request("https://api.local/api/v1/life-code-data", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        full_name: "Tick135",
        birth_date: "1990-01-01",
      }),
    }),
    env
  );
  const report = await worker.fetch(
    new Request("https://api.local/api/v1/report", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ level: 1 }),
    }),
    env
  );
  assert.ok([200, 404].includes(report.status));
  if (report.status === 200) {
    assert.equal(report.headers.get("cross-origin-embedder-policy"), "require-corp");
    assert.equal(report.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.equal(report.headers.get("x-release-status"), "HOLD");
    assert.match(report.headers.get("permissions-policy") || "", /clipboard-write=\(\)/);
  }

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-134: Digest/Signature; identity spoof; Save-Data; Clear-Site; Permissions-Policy", async () => {
  const { env } = createTestDatabase();

  const digest = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Digest: "sha-256=:abc:" },
    }),
    env
  );
  assert.equal(digest.status, 400);
  assert.equal((await digest.json()).error, "DIGEST_SIGNATURE_NOT_ACCEPTED");

  const sig = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Signature: "sig1=:abc:" },
    }),
    env
  );
  assert.equal(sig.status, 400);
  assert.equal((await sig.json()).error, "DIGEST_SIGNATURE_NOT_ACCEPTED");

  const spoof = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-User-Id": "admin" },
    }),
    env
  );
  assert.equal(spoof.status, 400);
  assert.equal((await spoof.json()).error, "IDENTITY_SPOOF_NOT_ACCEPTED");

  const save = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Save-Data": "maybe" },
    }),
    env
  );
  assert.equal(save.status, 400);
  assert.equal((await save.json()).error, "SAVE_DATA_INVALID");

  const csd = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Clear-Site-Data": '"cookies"' },
    }),
    env
  );
  assert.equal(csd.status, 400);
  assert.equal((await csd.json()).error, "CLEAR_SITE_DATA_NOT_ACCEPTED");

  const badHint = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Sec-CH-Prefers-Color-Scheme": "dark\u007f" },
    }),
    env
  );
  assert.equal(badHint.status, 400);
  assert.equal((await badHint.json()).error, "CLIENT_PREF_HINT_INVALID");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Save-Data": "on", "Sec-CH-Prefers-Color-Scheme": "dark" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  const pp = ok.headers.get("permissions-policy") || "";
  assert.match(pp, /display-capture=\(\)/);
  assert.match(pp, /clipboard-write=\(\)/);
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-133: query/fragment bounds; DNT/GPC; envoy/runtime; extended COEP", async () => {
  const { env } = createTestDatabase();

  const dblQ = await worker.fetch(new Request("https://api.local/health?a=1?b=2"), env);
  assert.equal(dblQ.status, 400);
  assert.equal((await dblQ.json()).error, "INVALID_QUERY");

  const many = await worker.fetch(
    new Request(`https://api.local/health?${Array.from({ length: 70 }, (_, i) => `k${i}=1`).join("&")}`),
    env
  );
  assert.equal(many.status, 400);
  assert.equal((await many.json()).error, "INVALID_QUERY");

  // Request/undici strips URL fragments before fetch; oversized single query pair still rejected.
  const longPair = await worker.fetch(
    new Request(`https://api.local/health?${"k".repeat(520)}=1`),
    env
  );
  assert.equal(longPair.status, 400);
  assert.equal((await longPair.json()).error, "INVALID_QUERY");

  const dnt = await worker.fetch(
    new Request("https://api.local/health", { headers: { DNT: "yes" } }),
    env
  );
  assert.equal(dnt.status, 400);
  assert.equal((await dnt.json()).error, "DNT_INVALID");

  const gpc = await worker.fetch(
    new Request("https://api.local/health", { headers: { "Sec-GPC": "0" } }),
    env
  );
  assert.equal(gpc.status, 400);
  assert.equal((await gpc.json()).error, "SEC_GPC_INVALID");

  const envoy = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Envoy-External-Address": "1.2.3.4" },
    }),
    env
  );
  assert.equal(envoy.status, 400);
  assert.equal((await envoy.json()).error, "PROXY_RUNTIME_HEADER_NOT_ACCEPTED");

  const cl = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Content-Location": "https://evil.example/" },
    }),
    env
  );
  assert.equal(cl.status, 400);
  assert.equal((await cl.json()).error, "CONTENT_LOCATION_NOT_ACCEPTED");

  const ok = await worker.fetch(
    new Request("https://api.local/health?x=1", {
      headers: { DNT: "1", "Sec-GPC": "1" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cross-origin-embedder-policy"), "require-corp");
  assert.equal((await ok.json()).release_status, "HOLD");

  const catalog = await worker.fetch(new Request("https://api.local/api/v2/catalog"), env);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get("cross-origin-embedder-policy"), "require-corp");
  assert.equal((await catalog.json()).release_status, "HOLD");
});

test("P0 tick-132: COEP; vendor-trace/timing/OAC; Sec-Fetch-User", async () => {
  const { env } = createTestDatabase();

  const amzn = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Amzn-Trace-Id": "Root=1-xxx" },
    }),
    env
  );
  assert.equal(amzn.status, 400);
  assert.equal((await amzn.json()).error, "VENDOR_TRACE_NOT_ACCEPTED");

  const timing = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Server-Timing": "miss" },
    }),
    env
  );
  assert.equal(timing.status, 400);
  assert.equal((await timing.json()).error, "TIMING_HEADER_NOT_ACCEPTED");

  const oac = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Origin-Agent-Cluster": "?1" },
    }),
    env
  );
  assert.equal(oac.status, 400);
  assert.equal((await oac.json()).error, "ORIGIN_AGENT_CLUSTER_NOT_ACCEPTED");

  const sfu = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Sec-Fetch-User": "?0" },
    }),
    env
  );
  assert.equal(sfu.status, 400);
  assert.equal((await sfu.json()).error, "SEC_FETCH_USER_INVALID");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Sec-Fetch-User": "?1" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cross-origin-embedder-policy"), "require-corp");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  assert.equal((await ok.json()).release_status, "HOLD");

  const s = await session(env, "Tick132");
  const me = await worker.fetch(
    new Request("https://api.local/api/v2/methods", {
      headers: { Authorization: `Bearer ${s.session_token}` },
    }),
    env
  );
  assert.equal(me.status, 200);
  assert.equal(me.headers.get("cross-origin-embedder-policy"), "require-corp");
});

test("P0 tick-131: Accept-Charset/Priority/CSRF/prefix/middleware; JSON number bounds", async () => {
  const { env } = createTestDatabase();

  const charset = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Accept-Charset": "iso-8859-1" },
    }),
    env
  );
  assert.equal(charset.status, 400);
  assert.equal((await charset.json()).error, "ACCEPT_CHARSET_NOT_ACCEPTED");

  const priority = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Priority: "u=0, i" },
    }),
    env
  );
  assert.equal(priority.status, 400);
  assert.equal((await priority.json()).error, "PRIORITY_HEADER_NOT_ACCEPTED");

  const csrf = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-CSRF-Token": "not-a-session" },
    }),
    env
  );
  assert.equal(csrf.status, 400);
  assert.equal((await csrf.json()).error, "CSRF_HEADER_NOT_ACCEPTED");

  const prefix = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Forwarded-Prefix": "/api" },
    }),
    env
  );
  assert.equal(prefix.status, 400);
  assert.equal((await prefix.json()).error, "FORWARD_PREFIX_NOT_ACCEPTED");

  const mw = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Middleware-Subrequest": "middleware:middleware" },
    }),
    env
  );
  assert.equal(mw.status, 400);
  assert.equal((await mw.json()).error, "MIDDLEWARE_SPOOF_NOT_ACCEPTED");

  const hugeNum = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"name":"N","score":1e309}',
    }),
    env
  );
  assert.equal(hugeNum.status, 400);
  const hugeBody = await hugeNum.json();
  assert.equal(hugeBody.error, "INVALID_JSON");
  assert.equal(hugeBody.release_status, "HOLD");

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
});

test("P0 tick-130: Keep-Alive/Connection; W3C trace; host-spoof; correlation; Accept-Encoding", async () => {
  const { env } = createTestDatabase();

  const keepAlive = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Keep-Alive": "timeout=5" },
    }),
    env
  );
  assert.equal(keepAlive.status, 400);
  assert.equal((await keepAlive.json()).error, "KEEP_ALIVE_NOT_ACCEPTED");

  const connUpgrade = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Connection: "Upgrade" },
    }),
    env
  );
  assert.equal(connUpgrade.status, 400);
  assert.equal((await connUpgrade.json()).error, "CONNECTION_TOKEN_NOT_ACCEPTED");

  const connTe = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Connection: "TE, close" },
    }),
    env
  );
  assert.equal(connTe.status, 400);
  assert.equal((await connTe.json()).error, "CONNECTION_TOKEN_NOT_ACCEPTED");

  const trace = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01" },
    }),
    env
  );
  assert.equal(trace.status, 400);
  assert.equal((await trace.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const baggage = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { baggage: "userId=alice" },
    }),
    env
  );
  assert.equal(baggage.status, 400);
  assert.equal((await baggage.json()).error, "TRACE_CONTEXT_NOT_ACCEPTED");

  const hostSpoof = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Original-Host": "evil.example" },
    }),
    env
  );
  assert.equal(hostSpoof.status, 400);
  assert.equal((await hostSpoof.json()).error, "HOST_SPOOF_NOT_ACCEPTED");

  const badCorr = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Request-Id": "bad id with spaces!" },
    }),
    env
  );
  assert.equal(badCorr.status, 400);
  assert.equal((await badCorr.json()).error, "CORRELATION_ID_INVALID");

  const badAe = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Accept-Encoding": "gzip\u007f" },
    }),
    env
  );
  assert.equal(badAe.status, 400);
  assert.equal((await badAe.json()).error, "ACCEPT_ENCODING_INVALID");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: {
        "X-Request-Id": "req-tick-130",
        "Accept-Encoding": "identity",
        Connection: "close",
      },
    }),
    env
  );
  assert.equal(ok.status, 200);
  const okBody = await ok.json();
  assert.equal(okBody.release_status, "HOLD");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  assert.equal(ok.headers.get("x-robots-tag"), "noindex, nofollow");
});

test("P0 tick-129: X-Robots-Tag; X-Forwarded-Server; scheduled workerId sanitize", async () => {
  const { env } = createTestDatabase();

  const fwdSrv = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Forwarded-Server": "evil.proxy" },
    }),
    env
  );
  assert.equal(fwdSrv.status, 400);
  assert.equal((await fwdSrv.json()).error, "FORWARD_HOST_NOT_ACCEPTED");

  const fwdBy = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Forwarded-By": "1.2.3.4" },
    }),
    env
  );
  assert.equal(fwdBy.status, 400);
  assert.equal((await fwdBy.json()).error, "FORWARD_HOST_NOT_ACCEPTED");

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");

  const logs = [];
  const origLog = console.log;
  console.log = (...args) => logs.push(args.map(String).join(" "));
  let pending = Promise.resolve();
  try {
    await worker.scheduled(
      { scheduledTime: "ts<script>99" },
      env,
      {
        waitUntil: (p) => {
          pending = Promise.resolve(p);
        },
      }
    );
    await pending;
  } finally {
    console.log = origLog;
  }
  assert.ok(logs.some((line) => line.includes("analysis_outbox_drain")));
  assert.ok(logs.some((line) => /"workerId":"cron-[0-9A-Za-z._:-]+"/.test(line)));
  assert.ok(!logs.some((line) => line.includes("<script>")));
  assert.ok(logs.some((line) => line.includes('"release_status":"HOLD"')));
});

test("P0 tick-128: Content-Length grammar; OPTIONS body; early payload ceiling", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Tick128");
  const h = auth(s.session_token);

  const badCl = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Content-Length": "12abc" },
    }),
    env
  );
  assert.equal(badCl.status, 400);
  assert.equal((await badCl.json()).error, "INVALID_CONTENT_LENGTH");

  const neg = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Content-Length": "-1" },
    }),
    env
  );
  assert.equal(neg.status, 400);
  assert.equal((await neg.json()).error, "INVALID_CONTENT_LENGTH");

  const optBody = await worker.fetch(
    new Request("https://api.local/health", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Content-Length": "5",
      },
    }),
    env
  );
  assert.equal(optBody.status, 400);
  assert.equal((await optBody.json()).error, "UNEXPECTED_BODY");

  const huge = await worker.fetch(
    new Request("https://api.local/api/v2/subjects", {
      method: "POST",
      headers: {
        ...h,
        "Content-Length": "300000",
      },
      body: "{}",
    }),
    env
  );
  assert.equal(huge.status, 413);
  const hugeBody = await huge.json();
  assert.equal(hugeBody.error, "PAYLOAD_TOO_LARGE");
  assert.equal(hugeBody.release_status, "HOLD");
});

test("P0 tick-127: JSON string/key length and control-char guards", async () => {
  const { env } = createTestDatabase();

  const longStr = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "a".repeat(9000) }),
    }),
    env
  );
  assert.equal(longStr.status, 400);
  assert.equal((await longStr.json()).error, "INVALID_JSON");

  const ctrl = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "bad\u0007name" }),
    }),
    env
  );
  assert.equal(ctrl.status, 400);
  assert.equal((await ctrl.json()).error, "INVALID_JSON");

  const longKey = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ["k".repeat(200)]: "x", name: "Y" }),
    }),
    env
  );
  assert.equal(longKey.status, 400);
  const longKeyBody = await longKey.json();
  assert.equal(longKeyBody.error, "INVALID_JSON");
  assert.equal(longKeyBody.release_status, "HOLD");

  const ok = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Tick127" }),
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-126: JSON proto/depth/root-object guards; Vary Authorization", async () => {
  const { env } = createTestDatabase();

  const proto = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"__proto__":{"admin":true},"name":"X"}',
    }),
    env
  );
  assert.equal(proto.status, 400);
  assert.equal((await proto.json()).error, "INVALID_JSON");

  const arr = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '[{"name":"X"}]',
    }),
    env
  );
  assert.equal(arr.status, 400);
  assert.equal((await arr.json()).error, "INVALID_JSON");

  let deep = '"x"';
  for (let i = 0; i < 20; i++) deep = `{"a":${deep}}`;
  const deepRes = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: deep,
    }),
    env
  );
  assert.equal(deepRes.status, 400);
  const deepBody = await deepRes.json();
  assert.equal(deepBody.error, "INVALID_JSON");
  assert.equal(deepBody.release_status, "HOLD");

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get("Vary") || "", /Authorization/);
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
});

test("P0 tick-125: Permissions-Policy expanded; Report-To/CDN-Loop/Host bounds", async () => {
  const { env } = createTestDatabase();

  const reportTo = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Report-To": '{"group":"default"}' },
    }),
    env
  );
  assert.equal(reportTo.status, 400);
  assert.equal((await reportTo.json()).error, "REPORTING_HEADER_NOT_ACCEPTED");

  const nel = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { NEL: '{"report_to":"default"}' },
    }),
    env
  );
  assert.equal(nel.status, 400);
  assert.equal((await nel.json()).error, "REPORTING_HEADER_NOT_ACCEPTED");

  const cdn = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "CDN-Loop": "cloudflare" },
    }),
    env
  );
  assert.equal(cdn.status, 400);
  assert.equal((await cdn.json()).error, "CDN_LOOP_NOT_ACCEPTED");

  const host = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Host: "evil@example.com" },
    }),
    env
  );
  assert.equal(host.status, 400);
  const hostBody = await host.json();
  assert.equal(hostBody.error, "HOST_HEADER_INVALID");
  assert.equal(hostBody.release_status, "HOLD");

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  const pp = ok.headers.get("permissions-policy") || "";
  assert.match(pp, /payment=\(\)/);
  assert.match(pp, /browsing-topics=\(\)/);
  assert.match(pp, /interest-cohort=\(\)/);
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-124: path slash/backslash; Alt-Svc; OPTIONS security headers", async () => {
  const { env } = createTestDatabase();

  const dbl = await worker.fetch(new Request("https://api.local//health"), env);
  assert.equal(dbl.status, 400);
  assert.equal((await dbl.json()).error, "INVALID_PATH");

  const bslash = await worker.fetch(new Request("https://api.local/api%5cv1/me"), env);
  assert.equal(bslash.status, 400);
  assert.equal((await bslash.json()).error, "INVALID_PATH");

  const alt = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Alt-Svc": 'h3=":443"' },
    }),
    env
  );
  assert.equal(alt.status, 400);
  assert.equal((await alt.json()).error, "ALT_SVC_NOT_ACCEPTED");

  const ims = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "If-Modified-Since": "x".repeat(80) },
    }),
    env
  );
  assert.equal(ims.status, 400);
  const imsBody = await ims.json();
  assert.equal(imsBody.error, "CONDITIONAL_HEADER_INVALID");
  assert.equal(imsBody.release_status, "HOLD");

  const preflight = await worker.fetch(
    new Request("https://api.local/health", {
      method: "OPTIONS",
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("x-content-type-options"), "nosniff");
  assert.equal(preflight.headers.get("cross-origin-opener-policy"), "same-origin");
  assert.equal(preflight.headers.get("x-dns-prefetch-control"), "off");
  assert.equal(preflight.headers.get("x-release-status"), "HOLD");
});

test("P0 tick-123: Service-Worker/Sec-Fetch/Client-Hints/XRW bounds", async () => {
  const { env } = createTestDatabase();

  const sw = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Service-Worker": "script" },
    }),
    env
  );
  assert.equal(sw.status, 400);
  assert.equal((await sw.json()).error, "SERVICE_WORKER_NOT_ACCEPTED");

  const dest = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Sec-Fetch-Dest": "websocket" },
    }),
    env
  );
  assert.equal(dest.status, 400);
  assert.equal((await dest.json()).error, "SEC_FETCH_DEST_NOT_ACCEPTED");

  const site = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Sec-Fetch-Site": "evil-site" },
    }),
    env
  );
  assert.equal(site.status, 400);
  assert.equal((await site.json()).error, "SEC_FETCH_SITE_INVALID");

  const xrw = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Requested-With": "bad value!" },
    }),
    env
  );
  assert.equal(xrw.status, 400);
  assert.equal((await xrw.json()).error, "X_REQUESTED_WITH_INVALID");

  const ch = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Sec-CH-UA": "x".repeat(300) },
    }),
    env
  );
  assert.equal(ch.status, 400);
  const chBody = await ch.json();
  assert.equal(chBody.error, "CLIENT_HINT_INVALID");
  assert.equal(chBody.release_status, "HOLD");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: {
        "Sec-Fetch-Site": "same-origin",
        "Sec-Fetch-Dest": "empty",
        "X-Requested-With": "XMLHttpRequest",
        "Sec-CH-UA": '"Chromium";v="120"',
      },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-122: ACRM/From rejected; monitor-key bound; INVALID_PARAM shape", async () => {
  const { env } = createTestDatabase();
  env.MONITOR_KEY = "mon-tick122";

  const acrm = await worker.fetch(
    new Request("https://api.local/health", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Method": "TRACE",
      },
    }),
    env
  );
  assert.equal(acrm.status, 400);
  assert.equal((await acrm.json()).error, "ACRM_NOT_ALLOWED");

  const from = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { From: "attacker@evil.example" },
    }),
    env
  );
  assert.equal(from.status, 400);
  assert.equal((await from.json()).error, "FROM_HEADER_NOT_ACCEPTED");

  const mon = await worker.fetch(
    new Request("https://api.local/api/v1/ops/summary?window_minutes=5", {
      headers: { "x-monitor-key": "x".repeat(300) },
    }),
    env
  );
  assert.equal(mon.status, 400);
  assert.equal((await mon.json()).error, "MONITOR_KEY_HEADER_INVALID");

  const s = await session(env, "Tick122");
  const badLimit = await worker.fetch(
    new Request("https://api.local/api/v1/results?limit=nope", {
      headers: auth(s.session_token),
    }),
    env
  );
  assert.equal(badLimit.status, 400);
  const badBody = await badLimit.json();
  assert.equal(badBody.error, "INVALID_PARAM");
  assert.equal(badBody.field, "pagination");
  assert.equal(badBody.release_status, "HOLD");
  assert.ok(typeof badBody.message === "string" && badBody.message.length > 0);
});

test("P0 tick-121: Content-Type/charset/Link/WebDAV headers; CORS Allow includes HEAD", async () => {
  const { env } = createTestDatabase();

  const ctLong = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": `application/json; ${"x".repeat(140)}` },
      body: "{}",
    }),
    env
  );
  assert.equal(ctLong.status, 400);
  assert.equal((await ctLong.json()).error, "CONTENT_TYPE_INVALID");

  const charset = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json; charset=iso-8859-1" },
      body: "{}",
    }),
    env
  );
  assert.equal(charset.status, 415);
  assert.equal((await charset.json()).error, "CHARSET_NOT_ACCEPTED");

  const link = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Link: '</admin>; rel="prefetch"' },
    }),
    env
  );
  assert.equal(link.status, 400);
  assert.equal((await link.json()).error, "LINK_HEADER_NOT_ACCEPTED");

  const depth = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Depth: "infinity" },
    }),
    env
  );
  assert.equal(depth.status, 400);
  const depthBody = await depth.json();
  assert.equal(depthBody.error, "WEBDAV_HEADER_NOT_ACCEPTED");
  assert.equal(depthBody.release_status, "HOLD");

  const preflight = await worker.fetch(
    new Request("https://api.local/health", {
      method: "OPTIONS",
      headers: { Origin: "http://localhost:3000" },
    }),
    env
  );
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get("Access-Control-Allow-Methods") || "", /HEAD/);
  assert.equal(preflight.headers.get("x-release-status"), "HOLD");

  const ok = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ name: "Tick121" }),
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-120: ACRH allowlist; Accept bounds; report DNS-prefetch", async () => {
  const { env } = createTestDatabase();

  const acrhBad = await worker.fetch(
    new Request("https://api.local/health", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Headers": "cookie, x-custom-evil",
      },
    }),
    env
  );
  assert.equal(acrhBad.status, 400);
  const acrhBody = await acrhBad.json();
  assert.equal(acrhBody.error, "ACRH_NOT_ALLOWED");
  assert.equal(acrhBody.release_status, "HOLD");

  const acrhOk = await worker.fetch(
    new Request("https://api.local/health", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Headers": "Authorization, Content-Type",
      },
    }),
    env
  );
  assert.equal(acrhOk.status, 204);
  assert.equal(acrhOk.headers.get("x-release-status"), "HOLD");

  const accept = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Accept: "a".repeat(600) },
    }),
    env
  );
  assert.equal(accept.status, 400);
  assert.equal((await accept.json()).error, "ACCEPT_INVALID");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Accept: "application/json" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-dns-prefetch-control"), "off");
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-119: Referer/Sec-Fetch/private-network rejected; DNS-prefetch off", async () => {
  const { env } = createTestDatabase();

  const ref = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Referer: `https://evil.example/${"a".repeat(2100)}` },
    }),
    env
  );
  assert.equal(ref.status, 400);
  assert.equal((await ref.json()).error, "REFERER_INVALID");

  const wsMode = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Sec-Fetch-Mode": "websocket" },
    }),
    env
  );
  assert.equal(wsMode.status, 400);
  assert.equal((await wsMode.json()).error, "WEBSOCKET_NOT_ACCEPTED");

  const pna = await worker.fetch(
    new Request("https://api.local/health", {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:3000",
        "Access-Control-Request-Private-Network": "true",
      },
    }),
    env
  );
  assert.equal(pna.status, 400);
  const pnaBody = await pna.json();
  assert.equal(pnaBody.error, "PRIVATE_NETWORK_NOT_ACCEPTED");
  assert.equal(pnaBody.release_status, "HOLD");

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-dns-prefetch-control"), "off");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-118: unknown methods 405; User-Agent/Accept-Language bounds", async () => {
  const { env } = createTestDatabase();

  for (const method of ["FOO", "BAR", "PROPFIND", "SEARCH", "MKCOL"]) {
    const res = await worker.fetch(new Request("https://api.local/health", { method }), env);
    assert.equal(res.status, 405, method);
    assert.equal(res.headers.get("Allow"), "GET, HEAD, POST, DELETE, OPTIONS");
    assert.equal(res.headers.get("x-release-status"), "HOLD");
    assert.equal((await res.json()).error, "METHOD_NOT_ALLOWED");
  }

  const ua = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "User-Agent": "x".repeat(600) },
    }),
    env
  );
  assert.equal(ua.status, 400);
  assert.equal((await ua.json()).error, "USER_AGENT_INVALID");

  const al = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Accept-Language": `en${"\u007f"}` },
    }),
    env
  );
  assert.equal(al.status, 400);
  const alBody = await al.json();
  assert.equal(alBody.error, "ACCEPT_LANGUAGE_INVALID");
  assert.equal(alBody.release_status, "HOLD");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "User-Agent": "tick-118-agent", "Accept-Language": "en-US,en;q=0.9" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-117: ops/worker/If-Match bounds; prefetch on POST rejected", async () => {
  const { env } = createTestDatabase();

  const ops = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Ops-Token": "a".repeat(300) },
    }),
    env
  );
  assert.equal(ops.status, 400);
  assert.equal((await ops.json()).error, "OPS_TOKEN_HEADER_INVALID");

  const wid = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Worker-Id": "bad id with spaces" },
    }),
    env
  );
  assert.equal(wid.status, 400);
  assert.equal((await wid.json()).error, "WORKER_ID_HEADER_INVALID");

  const drain = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Drain-Jobs": "maybe" },
    }),
    env
  );
  assert.equal(drain.status, 400);
  assert.equal((await drain.json()).error, "DRAIN_HEADER_INVALID");

  const ifm = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "If-Match": `etag${"\u007f"}bad` },
    }),
    env
  );
  assert.equal(ifm.status, 400);
  assert.equal((await ifm.json()).error, "IF_MATCH_INVALID");

  const pref = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Purpose: "prefetch",
      },
      body: JSON.stringify({ name: "Pref" }),
    }),
    env
  );
  assert.equal(pref.status, 400);
  const prefBody = await pref.json();
  assert.equal(prefBody.error, "PREFETCH_NOT_ACCEPTED");
  assert.equal(prefBody.release_status, "HOLD");

  const ok = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "X-Drain-Jobs": "1", "X-Worker-Id": "cron-local-1" },
    }),
    env
  );
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).release_status, "HOLD");
});

test("P0 tick-116: WebSocket/Auth/Idempotency bounds; CSP on JSON", async () => {
  const { env } = createTestDatabase();

  const ws = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==", "Sec-WebSocket-Version": "13" },
    }),
    env
  );
  assert.equal(ws.status, 400);
  assert.equal((await ws.json()).error, "WEBSOCKET_NOT_ACCEPTED");

  const longAuth = await worker.fetch(
    new Request("https://api.local/health", {
      headers: { Authorization: `Bearer ${"a".repeat(600)}` },
    }),
    env
  );
  assert.equal(longAuth.status, 400);
  assert.equal((await longAuth.json()).error, "AUTH_HEADER_INVALID");

  const badIdem = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Idempotency-Key": "bad key with spaces!",
      },
      body: JSON.stringify({ name: "Idem" }),
    }),
    env
  );
  assert.equal(badIdem.status, 400);
  const badIdemBody = await badIdem.json();
  assert.equal(badIdemBody.error, "IDEMPOTENCY_KEY_INVALID");
  assert.equal(badIdemBody.release_status, "HOLD");

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get("content-security-policy") || "", /default-src 'none'/);
  assert.equal(ok.headers.get("x-permitted-cross-domain-policies"), "none");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");

  const v2 = await worker.fetch(new Request("https://api.local/api/v2/methods"), env);
  assert.equal(v2.status, 200);
  assert.match(v2.headers.get("content-security-policy") || "", /frame-ancestors 'none'/);
  assert.equal((await v2.json()).release_status, "HOLD");
});

test("P0 tick-115: client-IP/Proxy-Connection/Early-Data rejected; v2 COOP", async () => {
  const { env } = createTestDatabase();

  const xff = await worker.fetch(
    new Request("https://api.local/health", { headers: { "X-Forwarded-For": "1.2.3.4" } }),
    env
  );
  assert.equal(xff.status, 400);
  assert.equal((await xff.json()).error, "CLIENT_IP_HEADER_NOT_ACCEPTED");

  const xri = await worker.fetch(
    new Request("https://api.local/health", { headers: { "X-Real-IP": "9.9.9.9" } }),
    env
  );
  assert.equal(xri.status, 400);
  assert.equal((await xri.json()).error, "CLIENT_IP_HEADER_NOT_ACCEPTED");

  const pc = await worker.fetch(
    new Request("https://api.local/health", { headers: { "Proxy-Connection": "keep-alive" } }),
    env
  );
  assert.equal(pc.status, 400);
  assert.equal((await pc.json()).error, "PROXY_CONNECTION_NOT_ACCEPTED");

  const early = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "Early-Data": "1",
      },
      body: JSON.stringify({ name: "Early" }),
    }),
    env
  );
  assert.equal(early.status, 425);
  const earlyBody = await early.json();
  assert.equal(earlyBody.error, "EARLY_DATA_NOT_ACCEPTED");
  assert.equal(earlyBody.release_status, "HOLD");

  const methods = await worker.fetch(new Request("https://api.local/api/v2/methods"), env);
  assert.equal(methods.status, 200);
  assert.equal(methods.headers.get("cross-origin-opener-policy"), "same-origin");
  assert.equal(methods.headers.get("x-release-status"), "HOLD");
  assert.equal((await methods.json()).release_status, "HOLD");
});

test("P0 tick-114: Via/Trailer/TE/X-Forwarded-Host rejected; COOP header present", async () => {
  const { env } = createTestDatabase();

  const via = await worker.fetch(
    new Request("https://api.local/health", { headers: { Via: "1.1 proxy" } }),
    env
  );
  assert.equal(via.status, 400);
  assert.equal((await via.json()).error, "VIA_NOT_ACCEPTED");

  const trailer = await worker.fetch(
    new Request("https://api.local/health", { headers: { Trailer: "Expires" } }),
    env
  );
  assert.equal(trailer.status, 400);
  assert.equal((await trailer.json()).error, "TRAILER_NOT_ACCEPTED");

  const te = await worker.fetch(
    new Request("https://api.local/health", { headers: { TE: "trailers" } }),
    env
  );
  assert.equal(te.status, 400);
  assert.equal((await te.json()).error, "TE_NOT_ACCEPTED");

  const xfh = await worker.fetch(
    new Request("https://api.local/health", { headers: { "X-Forwarded-Host": "evil.example" } }),
    env
  );
  assert.equal(xfh.status, 400);
  const xfhBody = await xfh.json();
  assert.equal(xfhBody.error, "FORWARD_HOST_NOT_ACCEPTED");
  assert.equal(xfhBody.release_status, "HOLD");

  const xfp = await worker.fetch(
    new Request("https://api.local/health", { headers: { "X-Forwarded-Proto": "http" } }),
    env
  );
  assert.equal(xfp.status, 400);
  assert.equal((await xfp.json()).error, "FORWARD_HOST_NOT_ACCEPTED");

  const ok = await worker.fetch(new Request("https://api.local/health"), env);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("cross-origin-opener-policy"), "same-origin");
  assert.equal(ok.headers.get("x-release-status"), "HOLD");
  assert.equal((await ok.json()).release_status, "HOLD");
});
