#!/usr/bin/env node
/**
 * BE-01 / BE-09: Migration rehearsal — empty DB and legacy→upgrade paths.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createEmptyMigratedDatabase,
  createLegacyThenUpgradeDatabase,
  listMigrationFiles,
} from "../src/test-harness.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function tableCount(sqlite) {
  const rows = sqlite.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  ).all();
  return rows.map((r) => r.name);
}

const empty = createEmptyMigratedDatabase();
const legacy = createLegacyThenUpgradeDatabase();

const receipt = {
  generated_at: new Date().toISOString(),
  migrations: listMigrationFiles(),
  empty_full_migrate: {
    applied: empty.applied,
    tables: tableCount(empty.sqlite),
  },
  legacy_then_upgrade: {
    legacy: legacy.legacy,
    upgrade: legacy.upgrade,
    tables: tableCount(legacy.sqlite),
  },
  rollback_note:
    "Local SQLite rehearsal only. Production D1 rollback requires provider snapshot restore; release remains HOLD.",
  release_status: "HOLD",
};

const outDir = path.resolve(__dirname, "../tests/receipts");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "MIGRATION_REHEARSAL.json");
fs.writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n");
console.log(JSON.stringify({ ok: true, outPath, table_count_empty: receipt.empty_full_migrate.tables.length, table_count_upgrade: receipt.legacy_then_upgrade.tables.length }, null, 2));
