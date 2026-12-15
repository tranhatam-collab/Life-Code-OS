// ==============================================================================
// Golden Oracle, Synthesis, Strict D1, & Universe.iai.one Federation Test Suite
// Directly verifies closure of DEC15-01, DEC15-02, DEC15-03, DEC15-04 + Phase 2-4
// ==============================================================================

import test from "node:test";
import assert from "node:assert/strict";

import worker from "../src/index.js";
import { createStrictD1Database } from "../src/test-harness.mjs";
import {
  resolveLocalDateTimeToUtc,
  solarToLunarVN,
  getSolarTermContext,
} from "../src/kernels/astro-chrono-kernel.mjs";
import { computeNUM23 } from "../src/methods/numerology-num23.mjs";
import { computeBatCucLinhSo } from "../src/methods/bat-cuc-linh-so.mjs";
import { computeBaZi } from "../src/methods/bazi-solar-lunar.mjs";
import { computeZiWei } from "../src/methods/zi-wei-dou-shu.mjs";
import { computeHumanDesign } from "../src/methods/human-design.mjs";
import { computeMayanKin } from "../src/methods/mayan-dreamspell.mjs";
import { computeWesternAstrology, computeJyotish } from "../src/methods/astrology-jyotish.mjs";
import { computeIChing } from "../src/methods/iching-engine.mjs";
import { computePsychomatrix17, computeTail80 } from "../src/methods/psychomatrix-tail80.mjs";
import { computeIpipBigFive, computeCashflowIntegerSafe } from "../src/methods/empirical-psychometrics.mjs";
import { listAvailableMethods, executeMethod } from "../src/methods/method-registry.mjs";
import { computeProvenanceHash, orchestrateLevel1 } from "../src/orchestrator/level1-orchestrator.mjs";
import { synthesizeFullLifeCode, computeMultiSubjectSynastry } from "../src/synthesis/life-code-synthesizer.mjs";

async function createSession(env, name = "Oracle User") {
  const res = await worker.fetch(
    new Request("https://api.local/api/v1/session/start", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://lifecode.iai.one" },
      body: JSON.stringify({ name }),
    }),
    env
  );
  assert.equal(res.status, 200);
  return await res.json();
}

const auth = (token) => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${token}`,
  Origin: "https://lifecode.iai.one",
});

// 1. K01 Astro-Chrono Kernel Golden Oracles
test("Oracle K01: Vietnamese Lunar Calendar (incl. leap months & VN vs CN 1985-01-21) + DST Gap/Fold + Li Chun", () => {
  const tet2024 = solarToLunarVN(2024, 2, 10, 7);
  assert.deepEqual([tet2024.lunar_year, tet2024.lunar_month, tet2024.lunar_day, tet2024.is_leap_month], [2024, 1, 1, false]);

  const eve2024 = solarToLunarVN(2024, 2, 9, 7);
  assert.deepEqual([eve2024.lunar_year, eve2024.lunar_month, eve2024.lunar_day], [2023, 12, 30]);

  const leap2023 = solarToLunarVN(2023, 3, 22, 7);
  assert.deepEqual([leap2023.lunar_year, leap2023.lunar_month, leap2023.lunar_day, leap2023.is_leap_month], [2023, 2, 1, true]);

  const leap2025 = solarToLunarVN(2025, 7, 25, 7);
  assert.deepEqual([leap2025.lunar_year, leap2025.lunar_month, leap2025.lunar_day, leap2025.is_leap_month], [2025, 6, 1, true]);

  // Famous historical VN vs CN lunar divergence (1985-01-21)
  const vn1985 = solarToLunarVN(1985, 1, 21, 7);
  const cn1985 = solarToLunarVN(1985, 1, 21, 8);
  assert.equal(vn1985.lunar_year, 1985);
  assert.equal(vn1985.lunar_month, 1);
  assert.equal(cn1985.lunar_year, 1984);
  assert.equal(cn1985.lunar_month, 12);

  // DST Gap & Fold (CALENDAR_AND_MEASUREMENT.md golden cases)
  const gap = resolveLocalDateTimeToUtc({ date: "2024-03-10", time: "02:30", timezone: "America/New_York" });
  assert.equal(gap.status, "dst_gap");
  assert.equal(gap.candidates.length, 0);

  const fold = resolveLocalDateTimeToUtc({ date: "2024-11-03", time: "01:30", timezone: "America/New_York" });
  assert.equal(fold.status, "dst_fold");
  assert.equal(fold.candidates.length, 2);
  assert.equal(fold.candidates[0].utc_iso, "2024-11-03T05:30:00.000Z");
  assert.equal(fold.candidates[1].utc_iso, "2024-11-03T06:30:00.000Z");

  // Li Chun 2024 exact cutover (2024-02-04 08:26:49Z)
  const pre = getSolarTermContext(new Date("2024-02-04T08:00:00Z"));
  const post = getSolarTermContext(new Date("2024-02-04T09:00:00Z"));
  assert.equal(pre.bazi_year, 2023);
  assert.equal(post.bazi_year, 2024);
  assert.equal(post.bazi_month_index, 1);
});

// 2. DEC15-01 Exhaustive Bat Cuc 00..99 (64 base + 36 unresolved) + Bridge outside coverage
test("Oracle DEC15-01: Exhaustive 100 pairs (64 base + 36 unresolved_0_5), n-1 spans, bridges outside coverage", () => {
  let resolved = 0;
  let unresolved = 0;
  for (let d = 0; d <= 99; d++) {
    const pair = String(d).padStart(2, "0");
    const out = computeBatCucLinhSo({ digits: pair });
    assert.equal(out.segments.length, 1);
    const has0or5 = pair.includes("0") || pair.includes("5");
    if (has0or5) {
      assert.equal(out.segments[0].status, "unresolved_0_5");
      assert.ok(["latent", "amplified", "amplified_latent"].includes(out.segments[0].modifier));
      unresolved += 1;
    } else {
      assert.equal(out.segments[0].status, "resolved_base_64");
      assert.ok(out.segments[0].star_key);
      resolved += 1;
    }
  }
  assert.equal(resolved, 64);
  assert.equal(unresolved, 36);

  // Spec case: "12034" -> 4 adjacent pairs (12, 20, 03, 34), 2 resolved, 2 unresolved, strict_coverage = 0.50 (NOT 0.75!)
  const specCase = computeBatCucLinhSo({ digits: "12034" });
  assert.equal(specCase.segments.length, 4);
  assert.equal(specCase.transitions.length, 3);
  assert.equal(specCase.summary.resolved_base_pairs, 2);
  assert.equal(specCase.summary.unresolved_0_5_pairs, 2);
  assert.equal(specCase.summary.strict_coverage, 0.5);
  assert.equal(specCase.diagnostic_bridges.length, 1);
  assert.equal(specCase.diagnostic_bridges[0].bridged_pair, "23");
});

// 3. NUM23 Hand Oracles A & B (NUM23_SPEC.md) + Y_POLICY_UNRESOLVED
test("Oracle NUM23: Hand-verified profiles A (AN BINH 1990-01-02) & B (LAN 1992-04-15) + Y unknown null", () => {
  const aAll = computeNUM23({ fullName: "AN BINH", birthDate: "1990-01-02", lifePathVariant: "all_digits", allowMaster: true });
  assert.equal(aAll.components.life_path, 22);
  assert.equal(aAll.components.life_path_root, 4);
  assert.equal(aAll.components.destiny_expression, 3);
  assert.deepEqual(aAll.components.destiny_path, [30, 3]);
  assert.equal(aAll.components.soul_urge, 1);
  assert.equal(aAll.components.personality, 2);
  assert.deepEqual(aAll.components.challenges.map((c) => c.value), [1, 1, 0, 0]);
  assert.deepEqual(aAll.components.pinnacles.map((p) => p.value), [3, 3, 6, 2]);

  const aRed = computeNUM23({ fullName: "AN BINH", birthDate: "1990-01-02", lifePathVariant: "reduced_components", allowMaster: true });
  assert.equal(aRed.components.life_path, 4); // distinct from all_digits (22)!

  const bAll = computeNUM23({ fullName: "LAN", birthDate: "1992-04-15", lifePathVariant: "all_digits", allowMaster: true });
  assert.equal(bAll.components.life_path, 4);
  assert.equal(bAll.components.destiny_expression, 9);
  assert.equal(bAll.components.birthday_number, 6);
  assert.deepEqual(bAll.components.challenges.map((c) => c.value), [2, 3, 1, 1]);
  assert.deepEqual(bAll.components.pinnacles.map((p) => p.value), [1, 9, 1, 7]);

  // Explicit LOCK-03 Y_POLICY_UNRESOLVED
  const yUnknown = computeNUM23({ fullName: "LYNN", birthDate: "1991-11-22", yPolicy: "unknown" });
  assert.equal(yUnknown.components.soul_urge, null);
  assert.equal(yUnknown.components.personality, null);
  assert.equal(yUnknown.components.unresolved_reason, "Y_POLICY_UNRESOLVED");
  assert.equal(yUnknown.components.destiny_expression > 0, true); // total still computed
});

// 4. DEC15-02 Registry 16 methods + Missing birth_time never fabricated + Authentic BaZi/ZiWei/HD/Mayan/Astro/Jyotish
test("Oracle DEC15-02: 16 methods registered, never fabricates birth_time, mathematically consistent HD/BaZi/ZiWei/Mayan", () => {
  const catalog = listAvailableMethods();
  assert.ok(catalog.length >= 16, `Expected >= 16 methods in registry, got ${catalog.length}`);
  for (const reqId of [
    "NUM23", "BAT_CUC", "PSYCHO17", "TAIL80", "NAME_LINGUISTICS", "ICHING",
    "BAZI", "ZI_WEI", "ASTROLOGY", "JYOTISH", "HUMAN_DESIGN", "MAYAN",
    "QI_MEN", "FENGSHUI", "SYMBOLIC_REFLECTION", "PSYCHOMETRICS_IPIP",
  ]) {
    assert.ok(catalog.some((m) => m.id === reqId), `Method ${reqId} must be exposed in registry`);
  }

  // Missing birth_time MUST NOT fabricate 12:00!
  const baziNoTime = executeMethod("BAZI", { birth_date: "1990-05-15" });
  assert.equal(baziNoTime.four_pillars.hour, null);
  assert.equal(baziNoTime.provenance.birth_time_known, false);

  const ziWeiNoTime = executeMethod("ZI_WEI", { birth_date: "1990-05-15" });
  assert.equal(ziWeiNoTime.status, "birth_time_required");

  const qimenNoTime = executeMethod("QI_MEN", { birth_date: "1990-05-15" });
  assert.equal(qimenNoTime.status, "birth_time_required");

  // DST Fold preserved as 2 UTC candidates in Human Design when fold_choice omitted
  const hdFold = executeMethod("HUMAN_DESIGN", { birth_date: "2024-11-03", birth_time: "01:30", timezone: "America/New_York" });
  assert.equal(hdFold.status, "ambiguous_dst_fold");
  assert.equal(hdFold.utc_candidates.length, 2);

  // Authentic BaZi Li Chun boundary
  const baziPre = computeBaZi({ birthDate: "2024-02-04", birthTime: "15:00" });
  const baziPost = computeBaZi({ birthDate: "2024-02-04", birthTime: "16:00" });
  assert.equal(baziPre.four_pillars.year.can_chi, "Quý Mão");
  assert.equal(baziPost.four_pillars.year.can_chi, "Giáp Thìn");
  assert.equal(baziPost.four_pillars.month.can_chi, "Bính Dần");

  // Authentic Zi Wei 14 main stars placed across 12 palaces (no duplicate or missing star!)
  const zw = computeZiWei({ birthDate: "1990-05-15", birthTime: "10:30", gender: "male" });
  assert.equal(zw.palaces.length, 12);
  const allPlacedStars = zw.palaces.flatMap((p) => p.main_stars.map((s) => s.name_vi));
  assert.equal(allPlacedStars.length, 14);
  assert.equal(new Set(allPlacedStars).size, 14);

  // Authentic Human Design mathematical invariants (Reflector NEVER has Sacral/Emotional authority!)
  for (let day = 1; day <= 28; day += 3) {
    const hd = computeHumanDesign({ birthDate: `1992-03-${String(day).padStart(2, "0")}`, birthTime: "09:15" });
    if (hd.energy_type === "Reflector") {
      assert.equal(hd.defined_centers.length, 0);
      assert.ok(hd.inner_authority.includes("Lunar"));
    }
    if (hd.energy_type === "Generator" || hd.energy_type === "Manifesting Generator") {
      assert.ok(hd.defined_centers.includes("SACRAL"));
    }
    if (hd.energy_type === "Projector" || hd.energy_type === "Manifestor") {
      assert.equal(hd.defined_centers.includes("SACRAL"), false);
    }
  }

  // Authentic Mayan Dreamspell 1987-07-26 = Kin 34 & Feb 29 = Hunab Ku
  assert.equal(computeMayanKin({ birthDate: "1987-07-26" }).kin, 34);
  const leapMayan = computeMayanKin({ birthDate: "2024-02-29" });
  assert.equal(leapMayan.provenance.is_hunab_ku_leap_day, true);
  assert.equal(leapMayan.traditional_maya_gmt.tzolkin_kin >= 1 && leapMayan.traditional_maya_gmt.tzolkin_kin <= 260, true);

  // I Ching, Psycho17, Tail80
  const ic = computeIChing({ upperNum: 1, lowerNum: 8, movingNum: 3 });
  assert.equal(ic.primary_hexagram.king_wen_number, 12); // Thiên Địa Bĩ
  assert.equal(ic.transformed_hexagram.king_wen_number, 33); // Thiên Sơn Độn
  assert.equal(computePsychomatrix17({ birthDate: "1990-05-15" }).total_positions, 17);
  assert.equal(computeTail80({ digits: "0080", zeroPolicy: "map_to_80" }).index_80, 80);
  assert.equal(computeTail80({ digits: "0080", zeroPolicy: "unresolved" }).index_80, null);
});

// 5. DEC15-04 Deep Provenance Hash Sensitivity & Profile A vs B differentiation
test("Oracle DEC15-04: Deep provenance hash changes on nested field edit + Report A vs B distinct", async () => {
  const h1 = await computeProvenanceHash({ a: 1, nested: { x: "1990-01-02", deep: { y: "auto" } } });
  const h2 = await computeProvenanceHash({ a: 1, nested: { x: "1990-01-03", deep: { y: "auto" } } });
  const h3 = await computeProvenanceHash({ nested: { deep: { y: "auto" }, x: "1990-01-02" }, a: 1 });
  assert.notEqual(h1, h2, "Changing a nested field MUST change provenance hash");
  assert.equal(h1, h3, "Different key insertion order at any depth MUST produce identical canonical hash");

  const repA = await orchestrateLevel1({
    profile: { id: "a", full_name: "AN BINH", birth_date: "1990-01-02", digits: "12034" },
    options: { life_path_variant: "all_digits", user_goals: ["Duy trì 20 phút học mỗi ngày"], fixed_executed_at: "2026-12-15T00:00:00.000Z" },
  });
  const repB = await orchestrateLevel1({
    profile: { id: "b", full_name: "LAN", birth_date: "1992-04-15", digits: "09146788" },
    options: { life_path_variant: "all_digits", user_goals: ["Lập quỹ dự phòng 3 tháng"], fixed_executed_at: "2026-12-15T00:00:00.000Z" },
  });
  assert.notEqual(repA.provenance_hash, repB.provenance_hash);
  assert.ok(repA.report_markdown.includes("self_reported"));
  assert.ok(repA.report_markdown.includes("Duy trì 20 phút học mỗi ngày"));
  assert.ok(repB.report_markdown.includes("Lập quỹ dự phòng 3 tháng"));
  assert.equal(repA.report_markdown.includes("Ngày sinh xác thực"), false);
});

// 6. K17-K19 Empirical Psychometrics & Integer-Safe Cashflow
test("Oracle K17-K18: IPIP reverse keying (6-x), no missing imputation, integer-safe multi-currency cashflow", () => {
  const fullResp = {};
  for (const prefix of ["E", "A", "C", "N", "O"]) {
    fullResp[`${prefix}1`] = 4; // +1 -> 4
    fullResp[`${prefix}2`] = 2; // -1 -> 6-2 = 4
    fullResp[`${prefix}3`] = 5; // +1 -> 5
    fullResp[`${prefix}4`] = 1; // -1 -> 6-1 = 5
  }
  const scored = computeIpipBigFive({ responses: fullResp });
  assert.equal(scored.traits.Extraversion.raw_sum, 18);
  assert.equal(scored.traits.Extraversion.mean_1_to_5, 4.5);
  assert.equal(scored.traits.Extraversion.percentile, null);

  // Missing item MUST NOT impute as 3
  const partialResp = { ...fullResp };
  delete partialResp.E4;
  const partialScored = computeIpipBigFive({ responses: partialResp });
  assert.equal(partialScored.traits.Extraversion.mean_1_to_5, null);
  assert.deepEqual(partialScored.traits.Extraversion.missing_items, ["E4"]);

  // Out-of-range value rejected
  assert.throws(() => computeIpipBigFive({ responses: { ...fullResp, E1: 6 } }), /1\.\.5/);

  // Cashflow keeps VND & USD strictly separated (zero currency mixing)
  const cf = computeCashflowIntegerSafe({
    entries: [
      { currency: "VND", amount_minor: 50_000_000, kind: "income" },
      { currency: "VND", amount_minor: 20_000_000, kind: "expense" },
      { currency: "USD", amount_minor: 150000, kind: "income" },
    ],
  });
  assert.equal(cf.currencies.length, 2);
  const vnd = cf.currencies.find((c) => c.currency === "VND");
  const usd = cf.currencies.find((c) => c.currency === "USD");
  assert.equal(vnd.net_minor, 30_000_000);
  assert.equal(usd.net_minor, 150000);
});

// 7. Unified Synthesis, Real Timeline 0-99, Event Calibration, Synastry, & Universe.iai.one Federation on STRICT D1 (no db.raw!)
test("Integration Strict D1: Synthesis, Real Timeline 0-99, Event Calibration, Universe Blueprint/CycleVector & Consent-gated MCP", async () => {
  const { env } = createStrictD1Database();
  assert.equal(Object.prototype.hasOwnProperty.call(env.LIFE_CODE_DB, "raw"), false, "Strict D1 MUST NOT expose db.raw");

  const sess = await createSession(env, "Universe Pioneer");
  const h = auth(sess.session_token);

  // Create Subject + Profile Version (uses D1-native db.batch CAS!)
  const sub = await (
    await worker.fetch(new Request("https://api.local/api/v2/subjects", { method: "POST", headers: h, body: "{}" }), env)
  ).json();
  const pvRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/profile-versions`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ full_name: "Trần Hà Tâm", birth_date: "1990-05-15", birth_time: "10:30", timezone: "Asia/Ho_Chi_Minh", gender: "male" }),
    }),
    env
  );
  assert.equal(pvRes.status, 201);

  // Universe Blueprint MUST reject 403 before active consent
  const bpBefore = await worker.fetch(
    new Request(`https://api.local/api/v2/universe/blueprint/${sub.id}`, { method: "GET", headers: h }),
    env
  );
  assert.equal(bpBefore.status, 403);

  // Grant consent
  const consentRes = await worker.fetch(
    new Request(`https://api.local/api/v2/subjects/${sub.id}/consents`, {
      method: "POST",
      headers: h,
      body: JSON.stringify({ purpose: "analysis", granted: true, evidence_ref: "uni-consent-v1" }),
    }),
    env
  );
  assert.equal(consentRes.status, 201);

  // Universe Blueprint & CycleVector succeed after consent
  const bpRes = await worker.fetch(
    new Request(`https://api.local/api/v2/universe/blueprint/${sub.id}`, { method: "GET", headers: h }),
    env
  );
  assert.equal(bpRes.status, 200);
  const bpData = await bpRes.json();
  assert.equal(bpData.blueprint.entity_type, "HumanBlueprint");
  assert.equal(bpData.cloud_event.specversion, "1.0");
  assert.ok(bpData.blueprint.convergence.methods_executed_count >= 12);

  const cvRes = await worker.fetch(
    new Request(`https://api.local/api/v2/universe/cycle-vector/${sub.id}?year=2026`, { method: "GET", headers: h }),
    env
  );
  assert.equal(cvRes.status, 200);
  const cvData = await cvRes.json();
  assert.equal(cvData.cycle_vector.target_year, 2026);
  assert.ok(cvData.cycle_vector.active_cycles.bazi_luck_pillar);

  // MCP Tool Server catalog & call
  const mcpList = await (
    await worker.fetch(new Request("https://api.local/api/v2/mcp/tools", { method: "GET", headers: h }), env)
  ).json();
  assert.equal(mcpList.tools.length, 5);

  const mcpCall = await worker.fetch(
    new Request("https://api.local/api/v2/mcp/call", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        tool: "lifecode.get_cycle_vector",
        arguments: { subject_id: sub.id, full_name: "Trần Hà Tâm", birth_date: "1990-05-15", birth_time: "10:30", target_year: 2026 },
      }),
    }),
    env
  );
  assert.equal(mcpCall.status, 200);

  // Full Synthesis + Real Timeline 0-99 + Past Event Calibration via HTTP
  const synRes = await worker.fetch(
    new Request("https://api.local/api/v2/synthesis/full", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        full_name: "Trần Hà Tâm",
        birth_date: "1990-05-15",
        birth_time: "10:30",
        gender: "male",
        digits: "09146788",
        past_events: [{ year: 2019, category: "transformation", label: "Saturn Return #1" }],
      }),
    }),
    env
  );
  assert.equal(synRes.status, 200);
  const syn = await synRes.json();
  assert.equal(syn.timeline_0_99.pseudo_random_math_sin_used, false);
  assert.equal(syn.timeline_0_99.years.length, 100);
  assert.equal(syn.event_calibration.matched_count, 1);

  // Multi-Subject Synastry
  const synastryRes = await worker.fetch(
    new Request("https://api.local/api/v2/synastry/compare", {
      method: "POST",
      headers: h,
      body: JSON.stringify({
        subject_a: { full_name: "AN BINH", birth_date: "1990-01-02", birth_time: "08:00" },
        subject_b: { full_name: "LAN", birth_date: "1992-04-15", birth_time: "14:30" },
      }),
    }),
    env
  );
  assert.equal(synastryRes.status, 200);
  const synastry = await synastryRes.json();
  assert.equal(synastry.cross_system_signals.length, 4);
});
