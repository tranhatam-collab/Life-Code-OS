import test from "node:test";
import assert from "node:assert/strict";
import {
  createEmptyMigratedDatabase,
  createLegacyThenUpgradeDatabase,
  listMigrationFiles,
} from "../src/test-harness.mjs";

test("BE-01: empty DB migrates all SQL files including 011+012", () => {
  const files = listMigrationFiles();
  assert.ok(files.includes("011_trust_jobs_deletion_auth.sql"));
  assert.ok(files.includes("012_outbox_lease_and_ops.sql"));
  assert.ok(files.includes("013_be10_extended_resources.sql"));
  assert.ok(files.includes("014_claim_evidence_ref.sql"));
  assert.ok(files.includes("015_report_lifecycle_status.sql"));
  const db = createEmptyMigratedDatabase();
  assert.equal(db.mode, "empty_full_migrate");
  assert.ok(db.applied.length >= 15);
  const tables = db.sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('auth_login_states','deletion_job_stores','principal_tenants')")
    .all();
  assert.equal(tables.length, 3);
  const cols = db.sqlite.prepare("PRAGMA table_info(claim_graph_entries)").all().map((r) => r.name);
  assert.ok(cols.includes("evidence_ref"));
  const reportCols = db.sqlite.prepare("PRAGMA table_info(l1_reports)").all().map((r) => r.name);
  assert.ok(reportCols.includes("status"));
});

test("BE-01: legacy 001-008 then upgrade 009+ succeeds", () => {
  const db = createLegacyThenUpgradeDatabase();
  assert.ok(db.legacy.some((f) => f.startsWith("008_")));
  assert.ok(db.upgrade.some((f) => f.startsWith("009_")));
  assert.ok(db.upgrade.some((f) => f.startsWith("011_")));
  const subjects = db.sqlite.prepare("SELECT name FROM sqlite_master WHERE name='subjects'").get();
  assert.ok(subjects);
});
