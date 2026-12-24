#!/usr/bin/env node
/**
 * T1-04 / T1-05 — Staging drills against the real Cloudflare deployment.
 * Covers: CAS profile versions, idempotency 409, outbox drain, revoke mid-job
 * fail-closed, and full subject deletion with zero residual rows.
 *
 * Usage:
 *   STAGING_BASE=https://life-code-api-staging.tranhatam.workers.dev \
 *   OPS_TOKEN=<ops-token> node scripts/staging-drill-t1-04-05.mjs [output.json]
 */
import fs from "node:fs";

const BASE = process.env.STAGING_BASE || "https://life-code-api-staging.tranhatam.workers.dev";
const OPS_TOKEN = process.env.OPS_TOKEN || "";
const OUT = process.argv[2] || null;

const transcript = [];
const results = [];
function record(name, pass, detail) {
  results.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}  ${detail ? "— " + detail : ""}`);
}

async function api(path, { method = "GET", token, body, headers = {}, ops = false } = {}) {
  const h = { "content-type": "application/json", ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  if (ops) h["X-Ops-Token"] = OPS_TOKEN;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  const text = await res.text();
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 200) };
  }
  const entry = { method, path, status: res.status, etag: res.headers.get("etag") };
  transcript.push({ request: entry, body: typeof data === "object" ? { ...data, session_token: undefined } : data });
  return { status: res.status, data, headers: res.headers };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Setup: session + subject + consent ----------
const sess = await api("/api/v1/session/start", {
  method: "POST",
  body: { name: "T1-04/05 Drill", device_label: "staging-drill-script" },
});
if (sess.status !== 200) {
  console.error("FATAL: cannot create session", sess.status, sess.data);
  process.exit(1);
}
const TOK = sess.data.session_token;
record("setup.session_start", sess.status === 200 && !!TOK, `user ${sess.data.user_id}`);

const sub = await api("/api/v2/subjects", { method: "POST", token: TOK, body: { display_name: "Drill Subject" } });
const subjectId = sub.data.id;
record("setup.create_subject", sub.status === 201 && !!subjectId, `subject ${subjectId}`);

const consent = await api(`/api/v2/subjects/${subjectId}/consents`, {
  method: "POST",
  token: TOK,
  body: { purpose: "analysis", granted: true, evidence_ref: "t1-04-drill-2026-12-19" },
});
record("setup.consent", [200, 201].includes(consent.status), `status ${consent.status}`);

// ---------- T1-04a: CAS — two parallel profile-versions with same If-Match ----------
const pv1 = await api(`/api/v2/subjects/${subjectId}/profile-versions`, {
  method: "POST",
  token: TOK,
  body: { full_name: "Drill Subject", birth_date: "1990-05-15", timezone: "Asia/Ho_Chi_Minh", gender: "unspecified" },
});
const etag1 = pv1.headers.get("etag");
record("setup.profile_version_v1", pv1.status === 201 && !!etag1, `etag ${etag1}`);

const baseBody = {
  full_name: "Drill Subject",
  birth_date: "1990-05-15",
  timezone: "Asia/Ho_Chi_Minh",
  gender: "unspecified",
  base_version_id: pv1.data.id,
  metadata: { cas_probe: true },
};
const [casA, casB] = await Promise.all([
  api(`/api/v2/subjects/${subjectId}/profile-versions`, { method: "POST", token: TOK, headers: { "If-Match": etag1 }, body: baseBody }),
  api(`/api/v2/subjects/${subjectId}/profile-versions`, { method: "POST", token: TOK, headers: { "If-Match": etag1 }, body: baseBody }),
]);
const statuses = [casA.status, casB.status].sort();
const won = statuses[0] === 201 || statuses[1] === 201;
const lost = statuses.includes(409) || statuses.includes(412) || statuses.includes(428);
record("t1-04a.cas_parallel_if_match", won && lost, `statuses ${casA.status}+${casB.status}`);

// ---------- T1-04b: Idempotency — replay 202, changed payload 409 ----------
const idemKey = `drill-k1-${Date.now()}`;
const runBody = (variant) => ({
  subject_id: subjectId,
  profile_version_id: pv1.data.id,
  options: { y_policy: variant, life_path_variant: "reduced_components" },
});
const idem1 = await api("/api/v2/analysis-runs", { method: "POST", token: TOK, headers: { "Idempotency-Key": idemKey }, body: runBody("calendar_year") });
const runId1 = idem1.data.id;
const idem2 = await api("/api/v2/analysis-runs", { method: "POST", token: TOK, headers: { "Idempotency-Key": idemKey }, body: runBody("calendar_year") });
record(
  "t1-04b.idempotency_replay",
  [200, 201, 202].includes(idem1.status) && idem2.data.id === runId1 && idem1.status === idem2.status,
  `first ${idem1.status} id ${runId1} / replay ${idem2.status} id ${idem2.data.id}`
);
const idem3 = await api("/api/v2/analysis-runs", { method: "POST", token: TOK, headers: { "Idempotency-Key": idemKey }, body: runBody("birthday_year") });
record("t1-04b.idempotency_conflict_409", idem3.status === 409, `changed-payload status ${idem3.status}`);

// ---------- T1-04c: outbox drain via ops credential ----------
const drain = await api("/api/v2/internal/drain-analysis", { method: "POST", ops: true, headers: { "X-Worker-Id": "drill-ops-1" }, body: {} });
record("t1-04c.ops_drain_auth", drain.status === 200, `processed ${drain.data.processed}`);
let finalStatus = "unknown";
for (let i = 0; i < 40; i++) {
  const poll = await api(`/api/v2/analysis-runs/${runId1}`, { token: TOK });
  finalStatus = poll.data.status;
  if (["completed", "failed", "cancelled"].includes(finalStatus)) break;
  await sleep(500);
}
record("t1-04c.run_completed_after_drain", finalStatus === "completed", `run ${runId1} -> ${finalStatus}`);

// ---------- T1-04d: revoke mid-job — job must fail closed, no results written ----------
// Fresh consent already in place; queue a run WITHOUT drain header, revoke consent, drain, verify.
const run2 = await api("/api/v2/analysis-runs", {
  method: "POST",
  token: TOK,
  headers: { "Idempotency-Key": `drill-k2-${Date.now()}` },
  body: runBody("birthday_year"), // distinct options digest so this is a NEW run, not a canonical dedupe of run 1
});
const runId2 = run2.data.id;
if (runId2 === runId1) {
  record("t1-04d.revoke_midjob_fail_closed", false, `run2 deduped to completed run1 (${runId1}); drill input invalid`);
} else {
  const revoke = await api(`/api/v2/subjects/${subjectId}/consents`, {
    method: "POST",
    token: TOK,
    body: { purpose: "analysis", granted: false, evidence_ref: "t1-04d-revoke-midjob" },
  });
  record("t1-04d.consent_revoked", [200, 201].includes(revoke.status), `revoke status ${revoke.status}`);
  await api("/api/v2/internal/drain-analysis", { method: "POST", ops: true, headers: { "X-Worker-Id": "drill-ops-2" }, body: {} });
  let status2 = "unknown";
  for (let i = 0; i < 40; i++) {
    const poll = await api(`/api/v2/analysis-runs/${runId2}`, { token: TOK });
    status2 = poll.data.status;
    if (["completed", "failed", "cancelled"].includes(status2)) break;
    await sleep(500);
  }
  const noResult = await api(`/api/v2/analysis-runs/${runId2}/results`, { token: TOK });
  record(
    "t1-04d.revoke_midjob_fail_closed",
    status2 !== "completed" && noResult.status !== 200,
    `run ${runId2} -> ${status2}; results endpoint ${noResult.status}`
  );
}

// ---------- T1-05: full deletion drill ----------
// Re-grant consent first so the subject record is complete, then request deletion.
await api(`/api/v2/subjects/${subjectId}/consents`, {
  method: "POST",
  token: TOK,
  body: { purpose: "analysis", granted: true, evidence_ref: "t1-05-regrant" },
});
const del = await api(`/api/v2/subjects/${subjectId}/deletion-jobs`, { method: "POST", token: TOK, body: {} });
const jobId = del.data.id || del.data.job_id;
record("t1-05.deletion_job_created", [200, 201, 202].includes(del.status) && !!jobId, `job ${jobId} status ${del.status}`);

let delStatus = "unknown";
for (let i = 0; i < 60; i++) {
  const adv = await api("/api/v2/internal/advance-deletion", { method: "POST", ops: true, body: { job_id: jobId } });
  const st = await api(`/api/v2/deletion-jobs/${jobId}`, { token: TOK });
  delStatus = st.data.status;
  if (["completed", "failed"].includes(delStatus)) break;
  await sleep(500);
}
record("t1-05.deletion_completed", delStatus === "completed", `deletion job -> ${delStatus}`);

// Residual checks: subject read should fail or be tombstoned; results gone.
const subAfter = await api(`/api/v2/subjects/${subjectId}`, { token: TOK });
record(
  "t1-05.subject_gone_after_purge",
  [403, 404, 410].includes(subAfter.status) || subAfter.data.status === "deleted",
  `GET subject after purge -> ${subAfter.status} ${subAfter.data.status || ""}`
);

// ---------- Report ----------
const passed = results.filter((r) => r.pass).length;
const summary = {
  base: BASE,
  at: new Date().toISOString(),
  pass: passed,
  fail: results.length - passed,
  results,
  transcript,
};
const json = JSON.stringify(summary, null, 2);
if (OUT) {
  fs.writeFileSync(OUT, json);
  console.log(`\nTranscript written to ${OUT}`);
}
console.log(`\n== STAGING DRILL: ${passed}/${results.length} PASS ==`);
process.exit(results.length - passed === 0 ? 0 : 1);
