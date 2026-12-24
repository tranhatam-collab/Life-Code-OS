import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../src/index.js";
import { createTestDatabase } from "../src/test-harness.mjs";
import { computeNUM23, reduceToSingleOrMaster } from "../src/methods/numerology-num23.mjs";
import { computeBatCucLinhSo } from "../src/methods/bat-cuc-linh-so.mjs";
import {
  drainAnalysisOutbox,
  advanceDeletionJob,
  restoreSubjectIfAllowed,
  restoreFromBackupSnapshot,
} from "../src/jobs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function session(env, name = "BE User") {
  const res = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    }),
    env
  );
  assert.equal(res.status, 200);
  return res.json();
}

function auth(token) {
  return { Authorization: `Bearer ${token}`, "content-type": "application/json" };
}

test("BE-02: invalid callback rejected with zero session writes; valid one-time code passes once", async () => {
  const { env, sqlite } = createTestDatabase();
  const before = sqlite.prepare("SELECT COUNT(*) AS c FROM user_sessions").get().c;

  const loginRes = await worker.fetch(new Request("https://api.local/api/v2/auth/login"), env);
  assert.equal(loginRes.status, 200);
  const login = await loginRes.json();

  const bad = await worker.fetch(
    new Request(`https://api.local/api/v2/auth/callback?state=${login.state}&code=wrong`),
    env
  );
  assert.equal(bad.status, 401);
  const mid = sqlite.prepare("SELECT COUNT(*) AS c FROM user_sessions").get().c;
  assert.equal(mid, before);

  const good = await worker.fetch(
    new Request(`https://api.local/api/v2/auth/callback?state=${login.state}&code=mock-code-${login.state}`),
    env
  );
  assert.equal(good.status, 200);
  const replay = await worker.fetch(
    new Request(`https://api.local/api/v2/auth/callback?state=${login.state}&code=mock-code-${login.state}`),
    env
  );
  assert.equal(replay.status, 401);
});

test("BE-03: tenant from principal; grant required for foreign check-in", async () => {
  const { env } = createTestDatabase();
  const owner = await session(env, "Owner");
  const other = await session(env, "Other");

  const subRes = await worker.fetch(
    new Request("https://api.local/api/v2/subjects", {
      method: "POST",
      headers: auth(owner.session_token),
      body: JSON.stringify({ tenant_id: "attacker-tenant" }),
    }),
    env
  );
  const subject = await subRes.json();
  assert.notEqual(subject.tenant_id, "attacker-tenant");

  const planRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${subject.id}/plans`, {
      method: "POST",
      headers: auth(owner.session_token),
      body: JSON.stringify({ title: "Plan" }),
    }),
    env
  );
  const plan = await planRes.json();

  const denied = await worker.fetch(
    new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
      method: "POST",
      headers: auth(other.session_token),
      body: JSON.stringify({ status: "completed" }),
    }),
    env
  );
  assert.equal(denied.status, 403);

  const grantRes = await worker.fetch(
    new Request("https://api.local/api/v2/grants", {
      method: "POST",
      headers: auth(owner.session_token),
      body: JSON.stringify({
        user_id: other.user_id,
        subject_id: subject.id,
        resource: "action",
        action: "checkin",
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
      }),
    }),
    env
  );
  assert.equal(grantRes.status, 201);
  const grant = await grantRes.json();

  const allowed = await worker.fetch(
    new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
      method: "POST",
      headers: auth(other.session_token),
      body: JSON.stringify({ status: "completed" }),
    }),
    env
  );
  assert.equal(allowed.status, 201);

  await worker.fetch(
    new Request(`https://api.local/api/v2/grants/${grant.id}`, {
      method: "DELETE",
      headers: auth(owner.session_token),
    }),
    env
  );
  const afterRevoke = await worker.fetch(
    new Request(`https://api.local/api/v2/actions/${plan.id}/check-ins`, {
      method: "POST",
      headers: auth(other.session_token),
      body: JSON.stringify({ status: "completed" }),
    }),
    env
  );
  assert.equal(afterRevoke.status, 403);
});

test("BE-04: concurrent head update — only one success, no orphan version", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "CAS User");
  const sub = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/subjects", { method: "POST", headers: auth(s.session_token), body: "{}" }),
      env
    )
  ).json();

  const v1 = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
        method: "POST",
        headers: auth(s.session_token),
        body: JSON.stringify({ full_name: "A", birth_date: "1990-01-01" }),
      }),
      env
    )
  ).json();

  const headers = auth(s.session_token);
  const body = JSON.stringify({
    full_name: "B",
    birth_date: "1990-01-01",
    base_version_id: v1.id,
  });

  const [r1, r2] = await Promise.all([
    worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, { method: "POST", headers, body }), env),
    worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, { method: "POST", headers, body }), env),
  ]);
  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [201, 409]);
  const count = sqlite.prepare("SELECT COUNT(*) AS c FROM profile_versions WHERE subject_id = ?").get(sub.id).c;
  assert.equal(count, 2); // v1 + one winner only

  const staleIfMatch = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: { ...headers, "If-Match": `"sub-${sub.id}-${v1.id}"` },
      body: JSON.stringify({ full_name: "C", birth_date: "1990-01-01", base_version_id: v1.id }),
    }),
    env
  );
  assert.ok([409, 412].includes(staleIfMatch.status));
});

test("BE-04: mid-transaction throw rolls back — no orphan profile version", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "Tx Abort");
  const h = auth(s.session_token);
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  const v1 = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "A", birth_date: "1990-01-01" }),
      }),
      env
    )
  ).json();

  const before = sqlite.prepare("SELECT COUNT(*) AS c FROM profile_versions WHERE subject_id = ?").get(sub.id).c;
  const raw = env.LIFE_CODE_DB.raw;
  const origExec = raw.exec.bind(raw);
  let began = false;
  raw.exec = (sql) => {
    const ssql = String(sql).toUpperCase();
    if (ssql.includes("BEGIN")) began = true;
    if (began && ssql.includes("COMMIT")) {
      throw new Error("injected_mid_tx_failure");
    }
    return origExec(sql);
  };

  let threw = false;
  try {
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
        method: "POST",
        headers: { ...h, "If-Match": `"sub-${sub.id}-${v1.id}"` },
        body: JSON.stringify({ full_name: "B", birth_date: "1990-01-01", base_version_id: v1.id }),
      }),
      env
    );
  } catch {
    threw = true;
  }
  raw.exec = origExec;

  const after = sqlite.prepare("SELECT COUNT(*) AS c FROM profile_versions WHERE subject_id = ?").get(sub.id).c;
  const head = sqlite.prepare("SELECT head_version_id FROM subjects WHERE id = ?").get(sub.id).head_version_id;
  assert.equal(head, v1.id, "head must not advance after failed commit");
  assert.equal(after, before, "profile_versions must roll back on mid-tx failure");
  assert.ok(threw || after === before);
});

test("BE-05: formula oracle matrix asserts every expected field for A/B", () => {
  const matrix = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/formula-oracle-matrix.json"), "utf8"));
  for (const c of matrix.cases) {
    assert.ok(c.source && c.page, `${c.id} must cite source/page`);
    if (c.method === "NUM23" && c.input.fullName) {
      const out = computeNUM23(c.input);
      assert.equal(out.method_id, c.expected.method_id);
      if (c.expected.birthday_number != null) {
        assert.equal(out.components.birthday_number, c.expected.birthday_number);
      }
      if (c.expected.life_path_min != null) {
        assert.ok(out.components.life_path >= c.expected.life_path_min);
        assert.ok(out.components.life_path <= c.expected.life_path_max);
      }
      if (c.expected.pinnacles_len != null) {
        assert.equal(out.components.pinnacles.length, c.expected.pinnacles_len);
        assert.equal(out.components.challenges.length, c.expected.challenges_len);
      }
      if (c.expected.assert_soul_differs_from_consonant) {
        const asConsonant = computeNUM23({ ...c.input, yPolicy: "consonant" });
        assert.notEqual(
          out.components.soul_urge,
          asConsonant.components.soul_urge,
          `${c.id}: Y vowel vs consonant must change soul_urge`
        );
      }
      if (c.expected.life_path_is_master_or_reduced) {
        const lp = out.components.life_path;
        assert.ok(lp >= 1 && lp <= 33);
        if (c.expected.masters_allowed.includes(lp)) {
          assert.ok([11, 22, 33].includes(lp));
        }
      }
    }
    if (c.id === "NUM23-MASTER") {
      for (const m of c.expected.masters) assert.equal(reduceToSingleOrMaster(m), m);
      assert.equal(reduceToSingleOrMaster(15), c.expected.reduce_15);
      assert.equal(reduceToSingleOrMaster(29), c.expected.reduce_29);
    }
    if (c.id === "BCLC-0-5") {
      const out = computeBatCucLinhSo(c.input);
      assert.equal(out.provenance.ban_global_5_strip, c.expected.ban_global_5_strip);
      assert.ok(String(out.provenance.input_digits).includes("0"));
      assert.ok(String(out.provenance.input_digits).includes("5"));
      assert.ok(out.summary.total_segments >= c.expected.min_segments);
    }
    if (c.id === "BCLC-SINH-KHI") {
      const out = computeBatCucLinhSo(c.input);
      assert.ok(out.summary.auspicious_count >= c.expected.auspicious_min);
      assert.ok((out.summary.star_distribution?.SINH_KHI || 0) >= 1 || out.summary.auspicious_count >= 1);
    }
  }
});

test("BE-06: analyze queues outbox; drain completes; cancel while queued", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Jobs User");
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
      body: JSON.stringify({ full_name: "Jobs", birth_date: "1988-10-20" }),
    }),
    env
  );

  // User session cannot call ops drain
  const userDrain = await worker.fetch(
    new Request("https://api.local/api/v2/internal/drain-analysis", { method: "POST", headers: h }),
    env
  );
  assert.equal(userDrain.status, 403);

  const queued = await worker.fetch(
    new Request("https://api.local/api/v2/analysis-runs", {
      method: "POST",
      headers: h,
      body: JSON.stringify({ subject_id: sub.id }),
    }),
    env
  );
  assert.equal(queued.status, 202);
  const run = await queued.json();
  assert.equal(run.status, "queued");

  const cancel = await worker.fetch(
    new Request(`https://api.local/api/v2/analysis-runs/${run.id}/cancel`, { method: "POST", headers: h }),
    env
  );
  assert.equal(cancel.status, 200);

  const queued2 = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "Idempotency-Key": "drain-me" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  assert.equal(queued2.status, "queued");
  const processed = await drainAnalysisOutbox(env.LIFE_CODE_DB);
  assert.ok(processed.some((p) => p.id === queued2.id));
  const status = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${queued2.id}`, { headers: h }), env)
  ).json();
  assert.equal(status.status, "completed");
});

test("BE-07: report requires completed run; diff between two reports", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "Report User");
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
      body: JSON.stringify({ full_name: "Report A", birth_date: "1988-10-20" }),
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
  const claims = sqlite.prepare("SELECT evidence_ref, confidence FROM claim_graph_entries WHERE run_id = ?").all(run.id);
  assert.ok(claims.length >= 5);
  for (const cl of claims) {
    assert.ok(cl.evidence_ref, "evidence_ref persisted");
    assert.equal(cl.confidence, 1);
  }
  const results = await (
    await worker.fetch(new Request(`https://api.local/api/v2/analysis-runs/${run.id}/results`, { headers: h }), env)
  ).json();
  const graph = results.results?.claim_graph || results.claim_graph;
  assert.ok(graph?.every((c) => c.evidence_ref && c.confidence === 1));

  const rep1 = await (
    await worker.fetch(new Request("https://api.local/api/v2/reports", { method: "POST", headers: h, body: JSON.stringify({ analysis_run_id: run.id }) }), env)
  ).json();
  const report = await (
    await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep1.id}`, { headers: h }), env)
  ).json();
  assert.match(report.content_markdown, /NUM23\.components\.soul_urge/);
  assert.doesNotMatch(report.content_markdown, /cảm hứng sâu kín|hào quang|ổn định cao khi duy trì/);

  // Fact change A/B: different profile → different life_path claim statements when re-analyzed
  await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: { ...h, "If-Match": `"sub-${sub.id}-${(await env.LIFE_CODE_DB.prepare("SELECT head_version_id FROM subjects WHERE id = ?").bind(sub.id).first()).head_version_id}"` },
      body: JSON.stringify({ full_name: "Report B", birth_date: "1990-05-15" }),
    }),
    env
  );
  const runB = await (
    await worker.fetch(
      new Request("https://api.local/api/v2/analysis-runs", {
        method: "POST",
        headers: { ...h, "X-Drain-Jobs": "1" },
        body: JSON.stringify({ subject_id: sub.id }),
      }),
      env
    )
  ).json();
  const rep2 = await (
    await worker.fetch(new Request("https://api.local/api/v2/reports", { method: "POST", headers: h, body: JSON.stringify({ analysis_run_id: runB.id }) }), env)
  ).json();
  const diff = await (
    await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep2.id}/diff/${rep1.id}`, { headers: h }), env)
  ).json();
  assert.ok(diff.diff.includes("--- Previous Version"));
  assert.ok(diff.diff.length > 40, "A/B profile change must produce non-trivial report diff");

  const exp = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/reports/${rep1.id}/exports`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ format: "markdown" }),
      }),
      env
    )
  ).json();
  assert.ok(exp.artifact_id);
  const dl = await worker.fetch(new Request(`https://api.local/api/v2/artifacts/${exp.artifact_id}/download`, { headers: h }), env);
  assert.equal(dl.status, 200);
  const other = await session(env, "Other Export");
  assert.equal(
    (await worker.fetch(new Request(`https://api.local/api/v2/artifacts/${exp.artifact_id}/download`, { headers: auth(other.session_token) }), env))
      .status,
    403
  );

  const reviewed = await (
    await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep1.id}/review`, { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(reviewed.status, "in_review");
  const published = await (
    await worker.fetch(new Request(`https://api.local/api/v2/reports/${rep1.id}/publish`, { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  assert.equal(published.status, "published");
  assert.equal(published.release_status, "HOLD");
  const row = sqlite.prepare("SELECT status FROM l1_reports WHERE id = ?").get(rep1.id);
  assert.equal(row.status, "published");
});

test("BE-08: deletion stays pending until stores advanced; restore blocked after purge", async () => {
  const { env, sqlite } = createTestDatabase();
  const s = await session(env, "Privacy User");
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
      body: JSON.stringify({ full_name: "Del", birth_date: "1990-01-01" }),
    }),
    env
  );

  const del = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/deletion-jobs`, { method: "POST", headers: h }), env)
  ).json();
  assert.equal(del.status, "pending");

  const gone = await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}`, { headers: h }), env);
  assert.equal(gone.status, 404);

  const advanced = await advanceDeletionJob(env.LIFE_CODE_DB, del.id);
  assert.equal(advanced.status, "completed");
  // Verify-read: stores actually empty
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM profile_versions WHERE subject_id = ?").get(sub.id).c, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM analysis_runs WHERE subject_id = ?").get(sub.id).c, 0);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM l1_reports WHERE subject_id = ?").get(sub.id).c, 0);

  const restore = await restoreSubjectIfAllowed(env.LIFE_CODE_DB, sub.id);
  assert.equal(restore.ok, false);
  assert.equal(restore.reason, "irreversible_purge_receipts_present");

  const fromBackup = await restoreFromBackupSnapshot(env.LIFE_CODE_DB, {
    subjectId: sub.id,
    jobId: del.id,
    backup: { subject: { id: sub.id, head_version_id: null } },
  });
  assert.equal(fromBackup.ok, false);
  assert.equal(fromBackup.reason, "irreversible_purge_receipts_present");
});

test("BE-08: restoreFromBackupSnapshot allowed only before purge receipts", async () => {
  const { env } = createTestDatabase();
  const s = await session(env, "Backup Restore");
  const h = auth(s.session_token);
  const sub = await (await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)).json();
  const ver = await (
    await worker.fetch(
      new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({ full_name: "Bak", birth_date: "1992-02-02" }),
      }),
      env
    )
  ).json();
  const del = await (
    await worker.fetch(new Request(`https://api.local/api/v2/subjects/${sub.id}/deletion-jobs`, { method: "POST", headers: h }), env)
  ).json();
  assert.equal(del.status, "pending");

  const ok = await restoreFromBackupSnapshot(env.LIFE_CODE_DB, {
    subjectId: sub.id,
    jobId: del.id,
    backup: { subject: { id: sub.id, head_version_id: ver.id } },
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.from_backup, true);
  const status = await env.LIFE_CODE_DB.prepare("SELECT status, head_version_id FROM subjects WHERE id = ?").bind(sub.id).first();
  assert.equal(status.status, "active");
  assert.equal(status.head_version_id, ver.id);
});
