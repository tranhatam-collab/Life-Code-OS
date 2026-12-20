import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

import worker from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "../../..");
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

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

// ==============================================================================
// P0-T01: Send valid raw token lc_s2_... to GET /api/v1/me -> 200 OK, NO token_tail
// ==============================================================================
test("P0-T01: valid raw token gives 200 OK and response contains NO token_tail", async () => {
  const { env } = createTestDatabase();

  // 1. Create a session via /api/v1/session/start
  const startReq = new Request("https://api.local/api/v1/session/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Alice", birth_place: "Hanoi" }),
  });
  const startRes = await worker.fetch(startReq, env);
  assert.equal(startRes.status, 200, "session/start must return 200");
  const startBody = await startRes.json();

  assert.ok(startBody.session_token, "session_token must be present");
  assert.match(startBody.session_token, /^lc_s2_[a-f0-9]{64}$/, "token format must be lc_s2_<64hex>");

  // Verify DB stores only 64-hex SHA-256 digest
  const sessionRow = await env.LIFE_CODE_DB.prepare("SELECT session_token FROM user_sessions WHERE id = ?")
    .bind(startBody.session_id)
    .first();
  assert.equal(sessionRow.session_token.length, 64, "D1 must store exactly 64-hex SHA-256 digest");
  assert.notEqual(sessionRow.session_token, startBody.session_token, "D1 must NOT store the raw token");

  // 2. Query GET /api/v1/me with raw token
  const meReq = new Request("https://api.local/api/v1/me", {
    method: "GET",
    headers: { Authorization: `Bearer ${startBody.session_token}` },
  });
  const meRes = await worker.fetch(meReq, env);
  assert.equal(meRes.status, 200, "/api/v1/me must return 200");
  const meBody = await meRes.json();

  assert.ok(meBody.session, "session info must be present");
  assert.equal(meBody.session.token_tail, undefined, "token_tail must NOT be present (NEW-AUD-01)");
  assert.equal(meBody.session.id, startBody.session_id);
});

// ==============================================================================
// P0-T02: Send direct SHA-256 digest 64-hex as Bearer -> 401 Unauthorized, DB untouched
// ==============================================================================
test("P0-T02: passing raw SHA-256 digest directly as bearer returns 401 and does not update DB", async () => {
  const { env, sqlite } = createTestDatabase();

  // Create session
  const startReq = new Request("https://api.local/api/v1/session/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Bob" }),
  });
  const startRes = await worker.fetch(startReq, env);
  const startBody = await startRes.json();

  const sessionBefore = sqlite.prepare("SELECT * FROM user_sessions WHERE id = ?").get(startBody.session_id);
  const digestStored = sessionBefore.session_token; // 64-hex string

  // Attempt to authenticate using the stored 64-hex digest directly (pass-the-hash attempt)
  const attackReq = new Request("https://api.local/api/v1/me", {
    method: "GET",
    headers: { Authorization: `Bearer ${digestStored}` },
  });
  const attackRes = await worker.fetch(attackReq, env);
  assert.equal(attackRes.status, 401, "Direct digest bearer must be rejected with 401 Unauthorized");

  // Verify session in DB was NOT updated (last_seen_at unchanged)
  const sessionAfter = sqlite.prepare("SELECT * FROM user_sessions WHERE id = ?").get(startBody.session_id);
  assert.equal(sessionAfter.last_seen_at, sessionBefore.last_seen_at, "D1 row must remain unmodified");
});

// ==============================================================================
// P0-T03: Expired, null expires_at, invalid, or revoked session -> 401 Unauthorized
// ==============================================================================
test("P0-T03: expired, invalid, null expiry, or revoked sessions return 401 without updating last_seen_at", async () => {
  const { env, sqlite } = createTestDatabase();

  // 1. Create a base user
  sqlite.exec(`INSERT INTO user_profiles (id, full_name, created_at, updated_at) VALUES ('u1', 'User 1', '2026-01-01', '2026-01-01')`);

  const rawTokenExpired = "lc_s2_" + "1".repeat(64);
  const hashExpired = await sha256Hex(rawTokenExpired);
  const rawTokenRevoked = "lc_s2_" + "2".repeat(64);
  const hashRevoked = await sha256Hex(rawTokenRevoked);
  const rawTokenEmptyExp = "lc_s2_" + "3".repeat(64);
  const hashEmptyExp = await sha256Hex(rawTokenEmptyExp);
  const rawTokenInvalidExp = "lc_s2_" + "4".repeat(64);
  const hashInvalidExp = await sha256Hex(rawTokenInvalidExp);

  // Insert test sessions
  sqlite.prepare(`
    INSERT INTO user_sessions (id, user_id, session_token, created_at, expires_at, last_seen_at, revoked_at)
    VALUES ('s-expired', 'u1', ?, '2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z', '2026-01-01T00:00:00Z', NULL)
  `).run(hashExpired);

  sqlite.prepare(`
    INSERT INTO user_sessions (id, user_id, session_token, created_at, expires_at, last_seen_at, revoked_at)
    VALUES ('s-revoked', 'u1', ?, '2026-01-01T00:00:00Z', '2030-01-01T00:00:00Z', '2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z')
  `).run(hashRevoked);

  sqlite.prepare(`
    INSERT INTO user_sessions (id, user_id, session_token, created_at, expires_at, last_seen_at, revoked_at)
    VALUES ('s-emptyexp', 'u1', ?, '2026-01-01T00:00:00Z', '', '2026-01-01T00:00:00Z', NULL)
  `).run(hashEmptyExp);

  sqlite.prepare(`
    INSERT INTO user_sessions (id, user_id, session_token, created_at, expires_at, last_seen_at, revoked_at)
    VALUES ('s-invexp', 'u1', ?, '2026-01-01T00:00:00Z', 'not-a-date', '2026-01-01T00:00:00Z', NULL)
  `).run(hashInvalidExp);

  // Check expired
  const res1 = await worker.fetch(new Request("https://api.local/api/v1/me", {
    headers: { Authorization: `Bearer ${rawTokenExpired}` },
  }), env);
  assert.equal(res1.status, 401, "Expired session must return 401");

  // Check revoked
  const res2 = await worker.fetch(new Request("https://api.local/api/v1/me", {
    headers: { Authorization: `Bearer ${rawTokenRevoked}` },
  }), env);
  assert.equal(res2.status, 401, "Revoked session must return 401");

  // Check empty string expires_at
  const res3 = await worker.fetch(new Request("https://api.local/api/v1/me", {
    headers: { Authorization: `Bearer ${rawTokenEmptyExp}` },
  }), env);
  assert.equal(res3.status, 401, "Empty expires_at must return 401");

  // Check invalid expires_at
  const res4 = await worker.fetch(new Request("https://api.local/api/v1/me", {
    headers: { Authorization: `Bearer ${rawTokenInvalidExp}` },
  }), env);
  assert.equal(res4.status, 401, "Invalid expires_at must return 401");

  // Ensure last_seen_at was never updated
  const sExpired = sqlite.prepare("SELECT last_seen_at FROM user_sessions WHERE id = 's-expired'").get();
  assert.equal(sExpired.last_seen_at, "2026-01-01T00:00:00Z");
});

// ==============================================================================
// P0-T04: POST /api/v1/session/start with bad Authorization -> 401, 0 new rows
// ==============================================================================
test("P0-T04: session/start with invalid/expired Authorization header returns 401 with 0 DB writes", async () => {
  const { env, sqlite } = createTestDatabase();

  const countProfilesBefore = sqlite.prepare("SELECT COUNT(*) AS c FROM user_profiles").get().c;
  const countSessionsBefore = sqlite.prepare("SELECT COUNT(*) AS c FROM user_sessions").get().c;

  const req = new Request("https://api.local/api/v1/session/start", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Authorization: "Bearer lc_s2_deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef",
    },
    body: JSON.stringify({ name: "Malicious Starter" }),
  });

  const res = await worker.fetch(req, env);
  assert.equal(res.status, 401, "session/start with invalid Authorization must return 401 Unauthorized");

  const countProfilesAfter = sqlite.prepare("SELECT COUNT(*) AS c FROM user_profiles").get().c;
  const countSessionsAfter = sqlite.prepare("SELECT COUNT(*) AS c FROM user_sessions").get().c;

  assert.equal(countProfilesAfter, countProfilesBefore, "Zero new user_profiles rows allowed");
  assert.equal(countSessionsAfter, countSessionsBefore, "Zero new user_sessions rows allowed");
});

// ==============================================================================
// P0-T05: POST /api/v1/life-code-data without session -> 401, 0 rows in D1
// ==============================================================================
test("P0-T05: life-code-data without session returns 401 with 0 DB writes", async () => {
  const { env, sqlite } = createTestDatabase();

  const countProfilesBefore = sqlite.prepare("SELECT COUNT(*) AS c FROM user_profiles").get().c;
  const countResultsBefore = sqlite.prepare("SELECT COUNT(*) AS c FROM life_code_results").get().c;

  const req = new Request("https://api.local/api/v1/life-code-data", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Unauthenticated Test",
      layers: [{ layer: 1, score: 80 }],
    }),
  });

  const res = await worker.fetch(req, env);
  assert.equal(res.status, 401, "Unauthenticated non-synthetic life-code-data must return 401");

  const countProfilesAfter = sqlite.prepare("SELECT COUNT(*) AS c FROM user_profiles").get().c;
  const countResultsAfter = sqlite.prepare("SELECT COUNT(*) AS c FROM life_code_results").get().c;

  assert.equal(countProfilesAfter, countProfilesBefore, "Zero user_profiles writes allowed");
  assert.equal(countResultsAfter, countResultsBefore, "Zero life_code_results writes allowed");

  // Test synthetic flag: unauthenticated allowed stateless compute with zero DB writes
  const synthReq = new Request("https://api.local/api/v1/life-code-data", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      layers: [{ layer: 1, score: 80 }],
      synthetic: true,
    }),
  });
  const synthRes = await worker.fetch(synthReq, env);
  assert.equal(synthRes.status, 200, "Synthetic stateless calculation returns 200");
  const synthBody = await synthRes.json();
  assert.equal(synthBody.synthetic, true);

  const countResultsAfterSynth = sqlite.prepare("SELECT COUNT(*) AS c FROM life_code_results").get().c;
  assert.equal(countResultsAfterSynth, countResultsBefore, "Synthetic calculation must NOT write to D1");
});

// ==============================================================================
// P0-T06: CORS hardening — Never wildcard *, always Vary: Origin, reject bad mutation Origin
// ==============================================================================
test("P0-T06: CORS headers never emit * wildcard, always emit Vary: Origin, reject disallowed origin mutations", async () => {
  const { env } = createTestDatabase();

  // 1. GET /health with no Origin
  const noOriginReq = new Request("https://api.local/health", { method: "GET" });
  const noOriginRes = await worker.fetch(noOriginReq, env);
  assert.equal(noOriginRes.headers.get("Access-Control-Allow-Origin"), null, "Never return wildcard * for missing origin");
  assert.match(noOriginRes.headers.get("Vary") || "", /\bOrigin\b/, "Always return Vary: Origin");

  // 2. GET /health with disallowed origin
  const evilOriginReq = new Request("https://api.local/health", {
    method: "GET",
    headers: { Origin: "https://evil.example.com" },
  });
  const evilOriginRes = await worker.fetch(evilOriginReq, env);
  assert.equal(evilOriginRes.headers.get("Access-Control-Allow-Origin"), null, "Disallowed origin must NOT get ACAO header");
  assert.match(evilOriginRes.headers.get("Vary") || "", /\bOrigin\b/, "Always return Vary: Origin");

  // 3. POST mutation with disallowed origin -> 403 ORIGIN_DENIED
  const evilPostReq = new Request("https://api.local/api/v1/session/start", {
    method: "POST",
    headers: {
      Origin: "https://evil.example.com",
      "content-type": "application/json",
    },
    body: JSON.stringify({ name: "Evil" }),
  });
  const evilPostRes = await worker.fetch(evilPostReq, env);
  assert.equal(evilPostRes.status, 403, "Disallowed origin mutation must return 403");
  const evilBody = await evilPostRes.json();
  assert.equal(evilBody.error, "ORIGIN_DENIED");

  // 4. GET with allowed origin
  const goodOriginReq = new Request("https://api.local/health", {
    method: "GET",
    headers: { Origin: "https://lifecode.iai.one" },
  });
  const goodOriginRes = await worker.fetch(goodOriginReq, env);
  assert.equal(goodOriginRes.headers.get("Access-Control-Allow-Origin"), "https://lifecode.iai.one");
  assert.match(goodOriginRes.headers.get("Vary") || "", /\bOrigin\b/);
  assert.match(goodOriginRes.headers.get("Vary") || "", /\bAuthorization\b/);
});

// ==============================================================================
// P0-T07: prepare-pages.sh strictly rejects dummy leaks and includes only allowlist
// ==============================================================================
test("P0-T07: prepare-pages.sh enforces strict allowlist and excludes all forbidden internal files", () => {
  const dummyLeak = path.join(ROOT_DIR, "dummy-test-leak.txt");
  const dummyEnv = path.join(ROOT_DIR, ".env.production");
  fs.writeFileSync(dummyLeak, "secret leak data");
  fs.writeFileSync(dummyEnv, "SECRET_KEY=leak");

  try {
    execSync("bash scripts/prepare-pages.sh", { cwd: ROOT_DIR });

    const distDir = path.join(ROOT_DIR, "dist");
    assert.ok(fs.existsSync(distDir), "dist/ must exist");

    // Ensure forbidden files do NOT exist in dist/
    assert.equal(fs.existsSync(path.join(distDir, "dummy-test-leak.txt")), false);
    assert.equal(fs.existsSync(path.join(distDir, ".env.production")), false);
    assert.equal(fs.existsSync(path.join(distDir, "engine-lab.html")), false);
    assert.equal(fs.existsSync(path.join(distDir, "monitor.html")), false);
    assert.equal(fs.existsSync(path.join(distDir, "engine")), false);
    assert.equal(fs.existsSync(path.join(distDir, "workers")), false);
    assert.equal(fs.existsSync(path.join(distDir, "scripts")), false);

    // Verify exact count of 27 allowlisted files (22 core + armillary.jpg, lc-home.css, lc-v2.js, manifest.webmanifest, sw.js)
    const distFiles = fs.readdirSync(distDir);
    assert.equal(distFiles.length, 27, `dist/ must contain exactly 27 allowlisted files, found: ${distFiles.length}`);
    assert.ok(distFiles.includes("armillary.jpg") && distFiles.includes("lc-home.css") && distFiles.includes("lc-v2.js"));
    assert.ok(distFiles.includes("manifest.webmanifest") && distFiles.includes("sw.js"));
  } finally {
    if (fs.existsSync(dummyLeak)) fs.unlinkSync(dummyLeak);
    if (fs.existsSync(dummyEnv)) fs.unlinkSync(dummyEnv);
    // Re-run clean prepare-pages.sh
    execSync("bash scripts/prepare-pages.sh", { cwd: ROOT_DIR });
  }
});

// ==============================================================================
// Additional verification: Profile preservation (LC-AUD-13) & Legacy cutover (AF-04)
// ==============================================================================
test("LC-AUD-13: session/start preserves existing profile birth fields when omitted in subsequent calls", async () => {
  const { env, sqlite } = createTestDatabase();

  // 1. First session with birth fields
  const firstReq = new Request("https://api.local/api/v1/session/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Carol",
      birth_date: "1990-05-15",
      birth_time: "08:30",
      birth_place: "Da Nang",
      gender: "female",
    }),
  });
  const firstRes = await worker.fetch(firstReq, env);
  const firstBody = await firstRes.json();
  const userId = firstBody.user_id;

  // 2. Second session for same user WITHOUT birth fields
  const secondReq = new Request("https://api.local/api/v1/session/start", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${firstBody.session_token}`,
    },
    body: JSON.stringify({
      user_id: userId,
      name: "Carol Updated",
      device_label: "Device 2",
    }),
  });
  const secondRes = await worker.fetch(secondReq, env);
  assert.equal(secondRes.status, 200);

  const profile = sqlite.prepare("SELECT * FROM user_profiles WHERE id = ?").get(userId);
  assert.equal(profile.birth_date, "1990-05-15", "birth_date must be preserved");
  assert.equal(profile.birth_time, "08:30", "birth_time must be preserved");
  assert.equal(profile.birth_place, "Da Nang", "birth_place must be preserved");
  assert.equal(profile.gender, "female", "gender must be preserved");
  assert.equal(profile.full_name, "Carol Updated");
});

test("AF-04: legacy LCI and timeline endpoints disabled by default", async () => {
  const { env } = createTestDatabase();

  const lciReq = new Request("https://api.local/api/v1/lci", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ layers: [] }),
  });
  const lciRes = await worker.fetch(lciReq, env);
  assert.equal(lciRes.status, 422, "Legacy LCI must return 422 LEGACY_METHOD_DISABLED");
  const lciBody = await lciRes.json();
  assert.equal(lciBody.error, "LEGACY_METHOD_DISABLED");

  const timelineReq = new Request("https://api.local/api/v1/timeline", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  const timelineRes = await worker.fetch(timelineReq, env);
  assert.equal(timelineRes.status, 422, "Legacy timeline must return 422 LEGACY_METHOD_DISABLED");
  const timelineBody = await timelineRes.json();
  assert.equal(timelineBody.error, "LEGACY_METHOD_DISABLED");
});
