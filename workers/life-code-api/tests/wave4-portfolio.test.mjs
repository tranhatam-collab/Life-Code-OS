import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import worker from "../src/index.js";
import { listAvailableMethods, executeMethod } from "../src/methods/method-registry.mjs";
import { computeBaZi } from "../src/methods/bazi-solar-lunar.mjs";
import { computeZiWei } from "../src/methods/zi-wei-dou-shu.mjs";
import { computeMayanKin } from "../src/methods/mayan-dreamspell.mjs";
import { computeHumanDesign } from "../src/methods/human-design.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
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

// ==============================================================================
// 1. Eastern BaZi (Four Pillars / Tứ Trụ)
// ==============================================================================
test("BaZi: accurately computes Four Pillars and 5-Element balance", () => {
  const bazi = computeBaZi({ birthDate: "1988-10-20", birthTime: "10:30" });
  assert.equal(bazi.method_id, "BAZI");
  assert.ok(bazi.four_pillars.year.stem);
  assert.ok(bazi.four_pillars.year.branch);
  assert.ok(bazi.four_pillars.month.stem);
  assert.ok(bazi.four_pillars.day.stem);
  assert.ok(bazi.four_pillars.hour.stem);
  assert.ok(bazi.day_master.stem);
  assert.ok(["Kim", "Mộc", "Thủy", "Hỏa", "Thổ"].includes(bazi.day_master.element));

  const totalElements = Object.values(bazi.element_balance).reduce((a, b) => a + b, 0);
  assert.equal(totalElements, 8, "Four Pillars must yield exactly 8 elements");
});

// ==============================================================================
// 2. Zi Wei Dou Shu (Tử Vi Đẩu Số)
// ==============================================================================
test("Zi Wei: computes Cung Mệnh, Cung Thân and assigns governing main star", () => {
  const ziwei = computeZiWei({ birthDate: "1988-10-20", birthTime: "10:30" });
  assert.equal(ziwei.method_id, "ZI_WEI");
  assert.equal(ziwei.palaces.length, 12, "Must produce all 12 Palaces");
  assert.ok(ziwei.menh_cung.primary_star);
  assert.ok(ziwei.palaces.some((p) => p.is_menh));
});

// ==============================================================================
// 3. Mayan Dreamspell
// ==============================================================================
test("Mayan: computes Kin 1..260, Solar Seal and Galactic Tone", () => {
  const mayan = computeMayanKin({ birthDate: "1988-10-20" });
  assert.equal(mayan.method_id, "MAYAN");
  assert.ok(mayan.kin >= 1 && mayan.kin <= 260);
  assert.ok(mayan.solar_seal);
  assert.ok(mayan.galactic_tone);
});

// ==============================================================================
// 4. Human Design Foundation
// ==============================================================================
test("Human Design: computes Type, Strategy, Inner Authority and Profile", () => {
  const hd = computeHumanDesign({ birthDate: "1988-10-20", birthTime: "10:30" });
  assert.equal(hd.method_id, "HUMAN_DESIGN");
  assert.ok(hd.energy_type);
  assert.ok(hd.strategy);
  assert.ok(hd.inner_authority);
  assert.ok(hd.profile);
});

// ==============================================================================
// 5. Portfolio Method Registry Integration
// ==============================================================================
test("Method Registry Portfolio: provides all 16 verified canonical methods via API", async () => {
  const { env } = createTestDatabase();
  const methods = listAvailableMethods();
  assert.ok(methods.length >= 16, `Registry must register all 16 canonical methods, got ${methods.length}`);

  const expectedIds = [
    "NUM23", "BAT_CUC", "PSYCHO17", "TAIL80", "NAME_LINGUISTICS", "ICHING",
    "BAZI", "ZI_WEI", "ASTROLOGY", "JYOTISH", "MAYAN", "HUMAN_DESIGN",
    "QI_MEN", "FENGSHUI", "SYMBOLIC_REFLECTION", "PSYCHOMETRICS_IPIP",
  ];
  for (const id of expectedIds) {
    assert.ok(methods.some((m) => m.id === id), `Method ${id} must be in registry`);
  }

  // Verify GET /api/v2/methods endpoint
  const res = await worker.fetch(new Request("https://api.local/api/v2/methods", { method: "GET" }), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.methods.length >= 16);
});
