// Shared Worker/D1 isolated harness for local acceptance (BE-01).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.resolve(__dirname, "../migrations");

export function listMigrationFiles() {
  return fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
}

export function applyMigrations(sqlite, { from = null, until = null, files = null } = {}) {
  const all = files || listMigrationFiles();
  let selected = all;
  if (from) selected = selected.filter((f) => f >= from);
  if (until) selected = selected.filter((f) => f <= until);
  const applied = [];
  for (const f of selected) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, f), "utf8");
    sqlite.exec(sql);
    applied.push(f);
  }
  return applied;
}

export function wrapD1(sqlite) {
  return {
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
          return stmt.get(...this._params) || null;
        },
        async all() {
          const stmt = sqlite.prepare(sql);
          return { results: stmt.all(...this._params) || [] };
        },
        async run() {
          const stmt = sqlite.prepare(sql);
          const res = stmt.run(...this._params);
          return { success: true, meta: { changes: res.changes } };
        },
      };
    },
    async batch(statements) {
      const results = [];
      sqlite.exec("BEGIN");
      try {
        for (const s of statements) {
          results.push(await s.run());
        }
        sqlite.exec("COMMIT");
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
      return results;
    },
  };
}

/** Fresh empty DB with full current migrations. */
export function createEmptyMigratedDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  const applied = applyMigrations(sqlite);
  const d1Mock = wrapD1(sqlite);
  return {
    mode: "empty_full_migrate",
    applied,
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

/**
 * Legacy path: apply only pre-L1 migrations (001-008), then upgrade through 009+.
 * Proves upgrade from schema before Level 1 vertical slice.
 */
export function createLegacyThenUpgradeDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  const legacy = applyMigrations(sqlite, { until: "008_revoke_unverified_legacy_sessions.sql" });
  const upgrade = applyMigrations(sqlite, { from: "009_l1_vertical_slice_schema.sql" });
  const d1Mock = wrapD1(sqlite);
  return {
    mode: "legacy_then_upgrade",
    applied: [...legacy, ...upgrade],
    legacy,
    upgrade,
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

export function createTestDatabase() {
  return createEmptyMigratedDatabase();
}

/**
 * Strict Cloudflare D1 simulator WITHOUT `.raw` escape hatch.
 * Proves all production Worker paths use D1-native `prepare/batch` exclusively.
 */
export function createStrictD1Database() {
  const base = createEmptyMigratedDatabase();
  const { raw: _omitted, ...strictD1 } = base.d1Mock;
  return {
    ...base,
    mode: "strict_d1_no_raw",
    d1Mock: strictD1,
    env: {
      ...base.env,
      LIFE_CODE_DB: strictD1,
    },
  };
}
