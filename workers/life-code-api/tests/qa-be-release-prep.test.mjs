import test from "node:test";
import assert from "node:assert/strict";

import worker from "../src/index.js";
import { createStrictD1Database } from "../src/test-harness.mjs";
import { advanceDeletionJob, verifySubjectInventoryEmpty } from "../src/jobs.mjs";

async function req(env, method, path, { headers = {}, body } = {}) {
  const res = await worker.fetch(
    new Request(`https://api.local${path}`, {
      method,
      headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...headers },
      body: body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
    }),
    env
  );
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
}

async function createUser(env, name = "QA User") {
  const s = (await req(env, "POST", "/api/v1/session/start", { body: { name } })).json;
  const h = { authorization: `Bearer ${s.session_token}` };
  return { userId: s.user_id, token: s.session_token, headers: h };
}

test("QA-BE-01: restore-from-backup refuses purged subject even when job_id is omitted and blocks forged head_version_id on active subjects", async () => {
  const { env } = createStrictD1Database();
  const owner = await createUser(env, "QA Purge");
  const sub = (await req(env, "POST", "/api/v2/subjects", { headers: owner.headers, body: {} })).json;
  const ver = (
    await req(env, "POST", `/api/v2/subjects/${sub.id}/profile-versions`, {
      headers: owner.headers,
      body: { full_name: "An Binh", birth_date: "1990-01-02" },
    })
  ).json;

  // 1. Active subject cannot be mutated via restore-from-backup with a forged head_version_id
  const activeRestore = await req(env, "POST", `/api/v2/subjects/${sub.id}/restore-from-backup`, {
    headers: owner.headers,
    body: { backup: { subject: { id: sub.id, head_version_id: "forged-head-id-12345" } } },
  });
  assert.equal(activeRestore.status, 409);
  assert.equal(activeRestore.json.detail, "subject_not_deleted");
  const stillOriginal = await env.LIFE_CODE_DB.prepare("SELECT status, head_version_id FROM subjects WHERE id = ?").bind(sub.id).first();
  assert.equal(stillOriginal.status, "active");
  assert.equal(stillOriginal.head_version_id, ver.id);

  // 2. Deleted subject before purge rejects nonexistent head_version_id
  const del = (await req(env, "POST", `/api/v2/subjects/${sub.id}/deletion-jobs`, { headers: owner.headers, body: {} })).json;
  const badHeadRestore = await req(env, "POST", `/api/v2/subjects/${sub.id}/restore-from-backup`, {
    headers: owner.headers,
    body: { backup: { subject: { id: sub.id, head_version_id: "forged-head-id-12345" } } },
  });
  assert.equal(badHeadRestore.status, 409);
  assert.equal(badHeadRestore.json.detail, "backup_head_version_not_found");

  // 3. After irreversible purge receipts exist, omitting job_id STILL returns 409 and never resurrects subject
  const done = await advanceDeletionJob(env.LIFE_CODE_DB, del.id);
  assert.equal(done.status, "completed");
  const omitJobRestore = await req(env, "POST", `/api/v2/subjects/${sub.id}/restore-from-backup`, {
    headers: owner.headers,
    body: { backup: { subject: { id: sub.id, head_version_id: null } } },
  });
  assert.equal(omitJobRestore.status, 409);
  assert.equal(omitJobRestore.json.detail, "irreversible_purge_receipts_present");
  const afterRow = await env.LIFE_CODE_DB.prepare("SELECT status FROM subjects WHERE id = ?").bind(sub.id).first();
  assert.equal(afterRow.status, "deleted");
});

test("QA-BE-02: revoking purpose 'analysis' revokes all analysis consent aliases (l1, life_code_level_1_full, etc.)", async () => {
  const { env } = createStrictD1Database();
  const owner = await createUser(env, "QA Consent");
  const sub = (await req(env, "POST", "/api/v2/subjects", { headers: owner.headers, body: {} })).json;
  await req(env, "POST", `/api/v2/subjects/${sub.id}/profile-versions`, {
    headers: owner.headers,
    body: { full_name: "An Binh", birth_date: "1990-01-02" },
  });

  // Grant via alias `l1` and `life_code_level_1_full`
  assert.equal((await req(env, "POST", `/api/v2/subjects/${sub.id}/consents`, { headers: owner.headers, body: { purpose: "l1", granted: true } })).status, 201);
  assert.equal(
    (await req(env, "POST", `/api/v2/subjects/${sub.id}/consents`, { headers: owner.headers, body: { purpose: "life_code_level_1_full", granted: true } })).status,
    201
  );

  // Revoke via canonical `analysis`
  assert.equal((await req(env, "POST", `/api/v2/subjects/${sub.id}/consents`, { headers: owner.headers, body: { purpose: "analysis", granted: false } })).status, 201);

  // Analysis run MUST now fail closed with 403 Consent Required
  const runAfter = await req(env, "POST", "/api/v2/analysis-runs", { headers: owner.headers, body: { subject_id: sub.id } });
  assert.equal(runAfter.status, 403);
});

test("QA-BE-03: MCP consent-gated tools fail closed when subject_id is omitted or either synastry subject lacks consent", async () => {
  const { env } = createStrictD1Database();
  const owner = await createUser(env, "QA MCP");
  const subA = (await req(env, "POST", "/api/v2/subjects", { headers: owner.headers, body: {} })).json;
  const subB = (await req(env, "POST", "/api/v2/subjects", { headers: owner.headers, body: {} })).json;

  // Missing subject_id on lifecode.get_blueprint -> 400 (never bypasses consent!)
  const bpMissing = await req(env, "POST", "/api/v2/mcp/call", {
    headers: owner.headers,
    body: { tool: "lifecode.get_blueprint", arguments: { full_name: "An Binh", birth_date: "1990-01-02" } },
  });
  assert.equal(bpMissing.status, 400);

  // Valid subject_id WITHOUT consent -> 403
  const bpNoConsent = await req(env, "POST", "/api/v2/mcp/call", {
    headers: owner.headers,
    body: { tool: "lifecode.get_blueprint", arguments: { subject_id: subA.id, full_name: "An Binh", birth_date: "1990-01-02" } },
  });
  assert.equal(bpNoConsent.status, 403);

  // lifecode.compare_subjects without subject_ids -> 400
  const cmpNoIds = await req(env, "POST", "/api/v2/mcp/call", {
    headers: owner.headers,
    body: {
      tool: "lifecode.compare_subjects",
      arguments: {
        subject_a: { fullName: "An Binh", birthDate: "1990-01-02" },
        subject_b: { fullName: "Lan", birthDate: "1992-04-15" },
      },
    },
  });
  assert.equal(cmpNoIds.status, 400);

  // Grant consent on subA ONLY -> lifecode.compare_subjects still 403 because subB lacks consent
  await req(env, "POST", `/api/v2/subjects/${subA.id}/consents`, { headers: owner.headers, body: { purpose: "analysis", granted: true } });
  const cmpHalfConsent = await req(env, "POST", "/api/v2/mcp/call", {
    headers: owner.headers,
    body: {
      tool: "lifecode.compare_subjects",
      arguments: {
        subject_a: { subject_id: subA.id, fullName: "An Binh", birthDate: "1990-01-02" },
        subject_b: { subject_id: subB.id, fullName: "Lan", birthDate: "1992-04-15" },
      },
    },
  });
  assert.equal(cmpHalfConsent.status, 403);

  // Grant consent on subB too -> 200 OK
  await req(env, "POST", `/api/v2/subjects/${subB.id}/consents`, { headers: owner.headers, body: { purpose: "analysis", granted: true } });
  const cmpOk = await req(env, "POST", "/api/v2/mcp/call", {
    headers: owner.headers,
    body: {
      tool: "lifecode.compare_subjects",
      arguments: {
        subject_a: { subject_id: subA.id, fullName: "An Binh", birthDate: "1990-01-02" },
        subject_b: { subject_id: subB.id, fullName: "Lan", birthDate: "1992-04-15" },
      },
    },
  });
  assert.equal(cmpOk.status, 200);
});

test("QA-BE-04: OIDC callback accepts real Google/Entra-style authorization codes with '/' and >256 chars up to 2048", async () => {
  const { env } = createStrictD1Database();
  env.IDP_MODE = "oidc";
  env.OIDC_CLIENT_ID = "qa-client";
  env.OIDC_CLIENT_SECRET = "qa-secret";
  env.OIDC_ISSUER = "https://accounts.google.com";
  env.OIDC_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
  env.OIDC_TOKEN_URL = "https://127.0.0.1:1/unreachable-token";
  env.OIDC_JWKS_URL = "https://127.0.0.1:1/unreachable-jwks";

  const login = (await req(env, "GET", "/api/v2/auth/login")).json;
  const googleCode = "4/0AeaYSHD_" + "x".repeat(320) + "~+==%20";
  const cb = await req(env, "GET", `/api/v2/auth/callback?state=${login.state}&code=${encodeURIComponent(googleCode)}`);
  // Must pass format validation and fail at token exchange (NOT "state/code format invalid")
  assert.equal(cb.status, 401);
  assert.equal(cb.json.detail, "OIDC token exchange failed");
});

test("QA-BE-07 + QA-BE-08: heavy synthesis/MCP endpoints reject unknown keys, enforce rate limits, and bind blueprint iai_account_id to subject owner", async () => {
  const { env } = createStrictD1Database();
  const owner = await createUser(env, "Owner Uni");
  const grantee = await createUser(env, "Grantee Uni");

  // Unknown key rejected on /synthesis/full
  const unkSyn = await req(env, "POST", "/api/v2/synthesis/full", {
    headers: owner.headers,
    body: { full_name: "An Binh", birth_date: "1990-01-02", unexpected_field: true },
  });
  assert.equal(unkSyn.status, 400);

  // Unknown key rejected on /mcp/call
  const unkMcp = await req(env, "POST", "/api/v2/mcp/call", {
    headers: owner.headers,
    body: { tool: "lifecode.list_methods", extra: 1 },
  });
  assert.equal(unkMcp.status, 400);

  // Delegated grantee gets OWNER's iai_account_id on GET /universe/blueprint/{id}
  const sub = (await req(env, "POST", "/api/v2/subjects", { headers: owner.headers, body: {} })).json;
  await req(env, "POST", `/api/v2/subjects/${sub.id}/consents`, { headers: owner.headers, body: { purpose: "analysis", granted: true } });
  await req(env, "POST", `/api/v2/subjects/${sub.id}/profile-versions`, {
    headers: owner.headers,
    body: { full_name: "Owner Person", birth_date: "1990-01-02" },
  });
  await req(env, "POST", "/api/v2/grants", {
    headers: owner.headers,
    body: {
      user_id: grantee.userId,
      subject_id: sub.id,
      resource: "subject",
      action: "read",
      expires_at: new Date(Date.now() + 86400_000).toISOString(),
    },
  });
  const now = new Date().toISOString();
  await env.LIFE_CODE_DB.prepare("INSERT INTO iai_federated_identities (id, iai_account_id, local_user_id, issuer, linked_at) VALUES (?, ?, ?, ?, ?)")
    .bind("fed-owner", "iai-OWNER-001", owner.userId, "https://id.iai.one", now)
    .run();
  await env.LIFE_CODE_DB.prepare("INSERT INTO iai_federated_identities (id, iai_account_id, local_user_id, issuer, linked_at) VALUES (?, ?, ?, ?, ?)")
    .bind("fed-grantee", "iai-GRANTEE-999", grantee.userId, "https://id.iai.one", now)
    .run();

  const bp = await req(env, "GET", `/api/v2/universe/blueprint/${sub.id}`, { headers: grantee.headers });
  assert.equal(bp.status, 200);
  assert.equal(bp.json.blueprint.iai_account_id, "iai-OWNER-001");

  // Rate limit enforced on /mcp/call (20/60s -> 21st returns 429)
  let got429 = false;
  for (let i = 0; i < 22; i += 1) {
    const r = await req(env, "POST", "/api/v2/mcp/call", {
      headers: owner.headers,
      body: { tool: "lifecode.list_methods", arguments: {} },
    });
    if (r.status === 429) {
      got429 = true;
      break;
    }
  }
  assert.equal(got429, true, "POST /api/v2/mcp/call must enforce rate limit");
});

test("QA-BE-09: verifySubjectInventoryEmpty checks all child tables and concurrent advanceDeletionJob never duplicates purge receipts", async () => {
  const { env } = createStrictD1Database();
  const owner = await createUser(env, "QA DelRace");
  const sub = (await req(env, "POST", "/api/v2/subjects", { headers: owner.headers, body: {} })).json;

  // Seed questionnaire response to prove verifySubjectInventoryEmpty sees it before purge
  await env.LIFE_CODE_DB.prepare(
    "INSERT INTO subject_questionnaire_responses (id, subject_id, instrument_id, answers_json, created_at) VALUES (?, ?, 'l1', '{}', ?)"
  )
    .bind("qr-1", sub.id, new Date().toISOString())
    .run();

  const pre = await verifySubjectInventoryEmpty(env.LIFE_CODE_DB, sub.id);
  assert.equal(pre.checks.questionnaire_responses, 1);
  assert.ok("report_exports" in pre.checks && "report_reviews" in pre.checks && "analysis_jobs_outbox" in pre.checks && "claim_graph_entries" in pre.checks && "analysis_job_locks" in pre.checks);

  const del = (await req(env, "POST", `/api/v2/subjects/${sub.id}/deletion-jobs`, { headers: owner.headers, body: {} })).json;
  await Promise.all([advanceDeletionJob(env.LIFE_CODE_DB, del.id), advanceDeletionJob(env.LIFE_CODE_DB, del.id)]);

  const post = await verifySubjectInventoryEmpty(env.LIFE_CODE_DB, sub.id);
  assert.equal(post.residual, 0);
  const receiptCount = await env.LIFE_CODE_DB.prepare("SELECT COUNT(*) AS c FROM deletion_purge_receipts WHERE job_id = ?").bind(del.id).first();
  const storeCount = await env.LIFE_CODE_DB.prepare("SELECT COUNT(*) AS c FROM deletion_job_stores WHERE job_id = ?").bind(del.id).first();
  assert.equal(receiptCount.c, storeCount.c, "Must record exactly 1 purge receipt per store with zero duplicates");
});
