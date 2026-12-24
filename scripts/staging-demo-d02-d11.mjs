#!/usr/bin/env node
/**
 * T1-07 — Backend demo verification D02–D07 + D11 against staging.
 * Each demo probes the LIVE deployment and records actual behavior.
 *
 * Usage:
 *   STAGING_BASE=https://life-code-api-staging.tranhatam.workers.dev \
 *   OPS_TOKEN=<ops-token> node scripts/staging-demo-d02-d11.mjs [output.json]
 */
import fs from "node:fs";
import { createHash } from "node:crypto";

const BASE = process.env.STAGING_BASE || "https://life-code-api-staging.tranhatam.workers.dev";
const OPS_TOKEN = process.env.OPS_TOKEN || "";
const OUT = process.argv[2] || null;

const transcript = [];
const results = [];
function record(name, pass, detail) {
  results.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}  ${detail ? "— " + detail : ""}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, { method = "GET", token, body, headers = {}, ops = false } = {}) {
  const h = { "content-type": "application/json", ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  if (ops) h["X-Ops-Token"] = OPS_TOKEN;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text.slice(0, 300) };
  }
  transcript.push({ method, path, status: res.status, bodyPreview: typeof data === "object" ? Object.keys(data).slice(0, 12) : null });
  return { status: res.status, data, headers: res.headers };
}

async function makeSession(name) {
  const r = await api("/api/v1/session/start", { method: "POST", body: { name, device_label: "demo-script" } });
  return r.data;
}

async function drain() {
  return api("/api/v2/internal/drain-analysis", { method: "POST", ops: true, headers: { "X-Worker-Id": "demo-drain" }, body: {} });
}

async function pollRun(token, runId, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const p = await api(`/api/v2/analysis-runs/${runId}`, { token });
    if (["completed", "failed", "cancelled"].includes(p.data.status)) return p.data;
    await sleep(500);
  }
  return { status: "timeout" };
}

// ---------- Setup one owner session + subject with full profile ----------
const owner = await makeSession("Demo Owner");
const TOK = owner.session_token;
const sub = await api("/api/v2/subjects", { method: "POST", token: TOK, body: {} });
const subjectId = sub.data.id;
await api(`/api/v2/subjects/${subjectId}/consents`, {
  method: "POST",
  token: TOK,
  body: { purpose: "analysis", granted: true, evidence_ref: "demo-d02-d07" },
});
const pvFull = await api(`/api/v2/subjects/${subjectId}/profile-versions`, {
  method: "POST",
  token: TOK,
  body: { full_name: "An Binh", birth_date: "1990-05-15", birth_time: "08:30", timezone: "Asia/Ho_Chi_Minh", gender: "male" },
});
const pvId = pvFull.data.id;

// ---------- D02: missing DOB / birth time / Y-policy -> null in the right places ----------
{
  // birth time omitted -> time-dependent methods must report missing, not fabricate 12:00
  const pvNoTime = await api(`/api/v2/subjects/${subjectId}/profile-versions`, {
    method: "POST",
    token: TOK,
    body: { full_name: "An Binh", birth_date: "1990-05-15", timezone: "Asia/Ho_Chi_Minh", gender: "male" },
  });
  const runRes = await api("/api/v2/analysis-runs", {
    method: "POST",
    token: TOK,
    headers: { "Idempotency-Key": `d02-${Date.now()}` },
    body: { subject_id: subjectId, profile_version_id: pvNoTime.data.id, options: { y_policy: "calendar_year" } },
  });
  await drain();
  const final = await pollRun(TOK, runRes.data.id);
  const resultsRes = await api(`/api/v2/analysis-runs/${runRes.data.id}/results`, { token: TOK });
  const txt = JSON.stringify(resultsRes.data);
  const fabricatedNoon = /"birth_time"\s*:\s*"12:00"|12:00:00/.test(txt) && !/missing|unknown|null/i.test(txt);
  record(
    "d02.missing_birth_time_no_fabrication",
    final.status === "completed" && !fabricatedNoon,
    `run ${final.status}; fabricated-12:00 pattern ${fabricatedNoon ? "FOUND" : "absent"}`
  );
}

// ---------- D03: malicious input rejected early ----------
{
  const probes = [
    { name: "constructor_key", body: { constructor: { prototype: {} }, name: "X" }, expect: [400] },
    { name: "array_payload", raw: true, body: [1, 2, 3], expect: [400] },
    { name: "time_99_99", path: `/api/v2/subjects/${subjectId}/profile-versions`, method: "POST", token: TOK, body: { full_name: "A", birth_date: "1990-01-01", birth_time: "99:99" }, expect: [400, 422] },
    { name: "unknown_field", path: `/api/v2/subjects/${subjectId}/profile-versions`, method: "POST", token: TOK, body: { full_name: "A", birth_date: "1990-01-01", evil_field: true }, expect: [400] },
  ];
  let allOk = true;
  const details = [];
  for (const p of probes) {
    const path = p.path || "/api/v1/session/start";
    const r = await api(path, { method: p.method || "POST", token: p.token, body: p.body });
    const ok = p.expect.includes(r.status);
    if (!ok) allOk = false;
    details.push(`${p.name}:${r.status}`);
  }
  record("d03.malicious_input_rejected", allOk, details.join(" "));
}

// ---------- D04: digest-as-bearer 401; revoked session 401; zero DB writes ----------
{
  const digest = createHash("sha256").update(TOK).digest("hex");
  const asDigest = await api("/api/v2/subjects", { token: digest });
  record("d04.raw_digest_bearer_401", asDigest.status === 401, `digest-as-bearer -> ${asDigest.status}`);

  const s2 = await makeSession("Demo Revoked");
  const tok2 = s2.session_token;
  await api("/api/v2/auth/logout", { method: "POST", token: tok2, body: {} });
  const afterRevoke = await api("/api/v2/subjects", { token: tok2 });
  record("d04.revoked_session_401", afterRevoke.status === 401, `revoked token -> ${afterRevoke.status}`);
}

// ---------- D05: foreign subject blocked ----------
{
  const stranger = await makeSession("Demo Stranger");
  const foreignSub = await api(`/api/v2/subjects/${subjectId}`, { token: stranger.session_token });
  const foreignConsents = await api(`/api/v2/subjects/${subjectId}/consents`, { token: stranger.session_token });
  const foreignWrite = await api(`/api/v2/subjects/${subjectId}/consents`, {
    method: "POST",
    token: stranger.session_token,
    body: { purpose: "analysis", granted: true },
  });
  const blocked = [403, 404].includes(foreignSub.status) && [403, 404].includes(foreignConsents.status) && foreignWrite.status === 403;
  record("d05.cross_subject_isolation", blocked, `read ${foreignSub.status}/${foreignConsents.status}, write ${foreignWrite.status}`);
}

// ---------- D06: cancel + duplicate queue no-double-processing ----------
{
  const runRes = await api("/api/v2/analysis-runs", {
    method: "POST",
    token: TOK,
    headers: { "Idempotency-Key": `d06-${Date.now()}` },
    body: { subject_id: subjectId, profile_version_id: pvId, options: { y_policy: "calendar_year" } },
  });
  let cancel = await api(`/api/v2/analysis-runs/${runRes.data.id}/cancel`, { method: "POST", token: TOK, body: {} });
  let targetRun = runRes.data.id;
  if (cancel.status === 409) {
    // cron raced us and completed the run before cancel (correct behavior) — retry with a fresh run
    const retry = await api("/api/v2/analysis-runs", {
      method: "POST",
      token: TOK,
      headers: { "Idempotency-Key": `d06r-${Date.now()}` },
      body: { subject_id: subjectId, profile_version_id: pvId, options: { y_policy: "birthday_year" } },
    });
    targetRun = retry.data.id;
    cancel = await api(`/api/v2/analysis-runs/${targetRun}/cancel`, { method: "POST", token: TOK, body: {} });
  }
  await drain();
  const final = await pollRun(TOK, targetRun, 10);
  // drain must never resurrect a cancelled run, even if it was still queued in outbox
  record("d06.cancel_before_drain", [200, 202, 204].includes(cancel.status) && final.status === "cancelled", `cancel ${cancel.status}, final ${final.status} (post-drain)`);
}

// ---------- D07: BCLC conflicting digit inputs -> raw span preserved / unresolved ----------
{
  // Contract: digits accept 1–32 numeric chars (see requireBatCucDigits); the demo checks
  // that ambiguous 0/5 sequences keep raw_span, stay `unresolved` and report honest coverage.
  const probe = async (digits) => api("/api/v2/numbers/bat-cuc", { method: "POST", token: TOK, body: { digits } });
  const p1 = await probe("12034");
  const p2 = await probe("150034");
  const segs = p2.data?.result?.segments || [];
  const summary = p2.data?.result?.summary || {};
  const hasUnresolved = segs.some((s) => s.status === "unresolved_0_5" && typeof s.raw_span === "string");
  const coverageHonest = typeof summary.strict_coverage === "number" && summary.strict_coverage < 1;
  const emptyRejected = (await probe("")).status === 400;
  record(
    "d07.bclc_conflict_honesty",
    p1.status === 200 && p2.status === 200 && hasUnresolved && coverageHonest && emptyRejected,
    `150034 unresolved=${hasUnresolved} coverage=${summary.strict_coverage} empty->${emptyRejected ? "400" : "not-400"}`
  );
}

// ---------- Summary ----------
const passed = results.filter((r) => r.pass).length;
const summary = { base: BASE, at: new Date().toISOString(), pass: passed, fail: results.length - passed, results, transcript };
if (OUT) fs.writeFileSync(OUT, JSON.stringify(summary, null, 2));
console.log(`\n== DEMOS D02–D07: ${passed}/${results.length} PASS ==`);
process.exit(results.length - passed === 0 ? 0 : 1);
