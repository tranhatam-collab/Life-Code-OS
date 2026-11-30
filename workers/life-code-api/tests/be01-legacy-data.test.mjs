import test from "node:test";
import assert from "node:assert/strict";
import { createLegacyThenUpgradeDatabase, applyMigrations, wrapD1, listMigrationFiles } from "../src/test-harness.mjs";
import { DatabaseSync } from "node:sqlite";

test("BE-01: legacy user_profiles rows survive upgrade through 013", () => {
  const sqlite = new DatabaseSync(":memory:");
  applyMigrations(sqlite, { until: "008_revoke_unverified_legacy_sessions.sql" });
  const now = new Date().toISOString();
  sqlite
    .prepare(
      `INSERT INTO user_profiles (id, full_name, birth_date, birth_time, birth_place, gender, current_location, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run("legacy-user-1", "Legacy Person", "1980-01-02", null, null, null, null, now, now);

  const before = sqlite.prepare("SELECT full_name, birth_date FROM user_profiles WHERE id = ?").get("legacy-user-1");
  assert.equal(before.full_name, "Legacy Person");

  applyMigrations(sqlite, { from: "009_l1_vertical_slice_schema.sql" });
  const after = sqlite.prepare("SELECT full_name, birth_date FROM user_profiles WHERE id = ?").get("legacy-user-1");
  assert.deepEqual(after, before);

  const tables = sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('subjects','analysis_jobs_outbox','subject_observations')")
    .all();
  assert.equal(tables.length, 3);
  assert.ok(listMigrationFiles().includes("013_be10_extended_resources.sql"));
  assert.ok(listMigrationFiles().includes("014_claim_evidence_ref.sql"));
  const cols = sqlite.prepare("PRAGMA table_info(claim_graph_entries)").all().map((r) => r.name);
  assert.ok(cols.includes("evidence_ref"), "014 must add evidence_ref through upgrade path");
});

test("BE-01: harness legacy_then_upgrade still works with 013", () => {
  const db = createLegacyThenUpgradeDatabase();
  assert.ok(db.upgrade.some((f) => f.startsWith("013_")));
  assert.ok(db.upgrade.some((f) => f.startsWith("014_")));
  const d1 = wrapD1(db.sqlite);
  assert.ok(d1);
});

test("BE-01: outbox FK rejects orphan run_id after upgrade", () => {
  const db = createLegacyThenUpgradeDatabase();
  let failed = false;
  try {
    db.sqlite
      .prepare(
        `INSERT INTO analysis_jobs_outbox (id, run_id, event_type, payload_json, idempotency_key, status, retry_count, created_at, processed_at)
         VALUES ('o1', 'missing-run', 'analysis.queued', '{}', NULL, 'queued', 0, datetime('now'), NULL)`
      )
      .run();
  } catch {
    failed = true;
  }
  // SQLite FK may be off by default — enforce and recheck
  db.sqlite.exec("PRAGMA foreign_keys = ON");
  try {
    db.sqlite
      .prepare(
        `INSERT INTO analysis_jobs_outbox (id, run_id, event_type, payload_json, idempotency_key, status, retry_count, created_at, processed_at)
         VALUES ('o2', 'missing-run', 'analysis.queued', '{}', NULL, 'queued', 0, datetime('now'), NULL)`
      )
      .run();
  } catch {
    failed = true;
  }
  assert.equal(failed, true, "orphan outbox row must fail under foreign_keys=ON");
});
