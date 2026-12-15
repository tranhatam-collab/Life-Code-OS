// ==============================================================================
// Method Registry & Runtime Schema Gate — Complete 16-Method Canonical Catalog
// Closes AF-09 & DEC15-02:
//   - Closed registry with strict prototype pollution defense
//   - Exposes ALL 16 authentic adapters (zero bypassed direct-only modules)
//   - NEVER fabricates default birth_time ("12:00") when omitted by caller
//   - Explicit availability_status, missing_time_policy, variants, & copyright_scope
// ==============================================================================

import { computeNUM23 } from "./numerology-num23.mjs";
import { computeBatCucLinhSo } from "./bat-cuc-linh-so.mjs";
import { computePsychomatrix17, computeTail80 } from "./psychomatrix-tail80.mjs";
import { computeIChing } from "./iching-engine.mjs";
import { computeNameLinguistics } from "./name-linguistics.mjs";
import { computeBaZi } from "./bazi-solar-lunar.mjs";
import { computeZiWei } from "./zi-wei-dou-shu.mjs";
import { computeMayanKin } from "./mayan-dreamspell.mjs";
import { computeHumanDesign } from "./human-design.mjs";
import { computeWesternAstrology, computeJyotish } from "./astrology-jyotish.mjs";
import { computeQiMen, computeFengShui, computeSymbolicReflection } from "./tam-thuc-fengshui.mjs";
import { computeIpipBigFive } from "./empirical-psychometrics.mjs";

const FORBIDDEN_PROPERTY_NAMES = new Set(["__proto__", "constructor", "prototype"]);

export function checkPrototypePollution(obj, depth = 0) {
  if (!obj || typeof obj !== "object" || depth > 10) return;
  for (const key of Object.getOwnPropertyNames(obj)) {
    if (FORBIDDEN_PROPERTY_NAMES.has(key)) {
      throw new Error(`Security validation failure: forbidden prototype property detected: "${key}"`);
    }
    const val = obj[key];
    if (val && typeof val === "object") {
      checkPrototypePollution(val, depth + 1);
    }
  }
}

export const METHOD_REGISTRY = Object.freeze({
  NUM23: {
    id: "NUM23",
    family_id: "K10",
    name: "Western Pythagorean Numerology (23 Components)",
    version: "2026.2.0",
    tier: "tier_1_identity",
    availability_status: "available_local_verified",
    missing_time_policy: "not_required",
    supported_variants: ["reduced_components", "all_digits"],
    copyright_scope: "open_arithmetic_original_hnh_text",
    description: "23-component Pythagorean system with both life-path variants, explicit Y policy, NFC name preservation, and reduction paths.",
    required_inputs: ["full_name", "birth_date"],
    optional_inputs: ["y_policy", "life_path_variant", "allow_master", "reference_date"],
    dependencies: [],
    test_vectors: [
      { id: "NUM23-A", input: { full_name: "AN BINH", birth_date: "1990-01-02", life_path_variant: "all_digits" }, expect: { life_path: 22, birthday_number: 2 } },
      { id: "NUM23-B", input: { full_name: "LAN", birth_date: "1992-04-15", life_path_variant: "all_digits" }, expect: { life_path: 4, birthday_number: 6 } },
    ],
    source_conflicts: ["life_path_all_digits_vs_reduced_components", "y_vowel_policy"],
    execute(input) {
      checkPrototypePollution(input);
      if (!input.full_name || typeof input.full_name !== "string") throw new Error("NUM23 requires valid string input: full_name");
      if (!input.birth_date || typeof input.birth_date !== "string") throw new Error("NUM23 requires valid string input: birth_date (YYYY-MM-DD)");
      return computeNUM23({
        fullName: input.full_name,
        birthDate: input.birth_date,
        yPolicy: input.y_policy || "auto",
        lifePathVariant: input.life_path_variant || "reduced_components",
        allowMaster: input.allow_master !== false,
        referenceDate: input.reference_date || null,
      });
    },
  },
  BAT_CUC: {
    id: "BAT_CUC",
    family_id: "K11",
    name: "Bat Cuc Linh So (64 Base Pairs + Diagnostic 0/5 Bridges)",
    version: "2026.2.0-lock04",
    tier: "tier_1_identity",
    availability_status: "available_local_verified",
    missing_time_policy: "not_required",
    supported_variants: ["LOCK-04-STRICT-64"],
    copyright_scope: "open_pair_matrix_original_hnh_text",
    description: "Strict 64 base-pair sliding window preserving 0 and 5 as unresolved modifiers; diagnostic bridges kept strictly outside coverage.",
    required_inputs: ["digits"],
    optional_inputs: ["label"],
    dependencies: [],
    test_vectors: [{ id: "BCLC-12034", input: { digits: "12034" }, expect: { strict_coverage: 0.5, resolved_base_pairs: 2, unresolved_0_5_pairs: 2 } }],
    source_conflicts: ["0_5_bridge_multiplier_pending_edition_source"],
    execute(input) {
      checkPrototypePollution(input);
      if (!input.digits || typeof input.digits !== "string") throw new Error("BAT_CUC requires valid string input: digits");
      return computeBatCucLinhSo({ digits: input.digits, label: input.label || "generic_sequence" });
    },
  },
  PSYCHO17: {
    id: "PSYCHO17",
    family_id: "K10",
    name: "Pythagorean Psychomatrix (17 Positions: 9 Cells + 8 Arrows)",
    version: "2026.2.0",
    tier: "tier_1_identity",
    availability_status: "available_local_verified",
    missing_time_policy: "not_required",
    supported_variants: ["alexandrov_working_numbers", "birth_digits_only"],
    copyright_scope: "open_counting_convention",
    description: "Deterministic 9-cell Lo Shu/Pythagorean frequency matrix plus 8 structural arrows (Q36 symbolic counting convention).",
    required_inputs: ["birth_date"],
    optional_inputs: ["include_working_numbers"],
    dependencies: [],
    test_vectors: [{ id: "PSYCHO17-A", input: { birth_date: "1990-05-15" }, expect: { total_positions: 17 } }],
    source_conflicts: [],
    execute(input) {
      checkPrototypePollution(input);
      return computePsychomatrix17({
        birthDate: input.birth_date,
        includeWorkingNumbers: input.include_working_numbers !== false,
      });
    },
  },
  TAIL80: {
    id: "TAIL80",
    family_id: "K11",
    name: "Tail 80 Residue Numerology (Mã Đuôi 80)",
    version: "2026.2.0-lock03",
    tier: "tier_1_identity",
    availability_status: "available_local_verified",
    missing_time_policy: "not_required",
    supported_variants: ["map_to_80", "unresolved"],
    copyright_scope: "open_modulo_reference",
    description: "Evaluates 4-digit tail modulo 80 with explicit zero remainder policy (LOCK-03).",
    required_inputs: ["digits"],
    optional_inputs: ["zero_policy"],
    dependencies: [],
    test_vectors: [{ id: "TAIL80-ZERO", input: { digits: "0080", zero_policy: "map_to_80" }, expect: { index_80: 80 } }],
    source_conflicts: ["zero_remainder_mapping"],
    execute(input) {
      checkPrototypePollution(input);
      return computeTail80({ digits: input.digits, zeroPolicy: input.zero_policy || "map_to_80" });
    },
  },
  NAME_LINGUISTICS: {
    id: "NAME_LINGUISTICS",
    family_id: "K12",
    name: "Vietnamese & Unicode Name Linguistics",
    version: "2026.2.0",
    tier: "tier_1_identity",
    availability_status: "available_local_verified",
    missing_time_policy: "not_required",
    supported_variants: ["vi_nfc_phonetic_v1"],
    copyright_scope: "original_linguistic_rules",
    description: "Unicode NFC preservation, Vietnamese 6-tone Bằng/Trắc balance, and Five-Element phonetic articulation analysis.",
    required_inputs: ["full_name"],
    optional_inputs: [],
    dependencies: [],
    test_vectors: [{ id: "NAME-VN", input: { full_name: "Trần Hà Tâm" }, expect: { syllable_count: 3 } }],
    source_conflicts: [],
    execute(input) {
      checkPrototypePollution(input);
      return computeNameLinguistics({ fullName: input.full_name });
    },
  },
  ICHING: {
    id: "ICHING",
    family_id: "K04",
    name: "I Ching 64 Hexagrams & Mai Hoa Dich So (Kinh Dịch)",
    version: "2026.2.0",
    tier: "tier_2_architecture",
    availability_status: "available_local_verified",
    missing_time_policy: "not_required",
    supported_variants: ["six_lines", "mai_hoa_numbers"],
    copyright_scope: "classical_public_domain_structure",
    description: "Complete 64 King Wen hexagram decoder, Mutual (Quẻ Hổ), Transformed (Quẻ Biến), and Mai Hoa Thể/Dụng Five-Element analysis.",
    required_inputs: [],
    optional_inputs: ["lines", "moving_lines", "upper_num", "lower_num", "moving_num"],
    dependencies: [],
    test_vectors: [{ id: "ICHING-MH", input: { upper_num: 1, lower_num: 8, moving_num: 3 }, expect: { primary_kw: 12 } }],
    source_conflicts: [],
    execute(input) {
      checkPrototypePollution(input);
      return computeIChing({
        lines: input.lines || null,
        movingLines: input.moving_lines || [],
        upperNum: input.upper_num ?? null,
        lowerNum: input.lower_num ?? null,
        movingNum: input.moving_num ?? null,
      });
    },
  },
  BAZI: {
    id: "BAZI",
    family_id: "K02",
    name: "Eastern Four Pillars (Bát Tự / Tứ Trụ — VSOP87 Astronomical)",
    version: "2026.2.0-vsop87",
    tier: "tier_2_architecture",
    availability_status: "available_local_verified",
    missing_time_policy: "omit_hour_pillar_never_fabricate",
    supported_variants: ["true_solar_next_day_rat", "true_solar_same_day_rat"],
    copyright_scope: "open_astronomical_and_classical_rules",
    description: "True Li Chun & 24 Solar Terms Four Pillars, True Solar Time, Hidden Stems, Ten Gods, 12 Life Stages, and 10-year Luck Pillars (Đại Vận).",
    required_inputs: ["birth_date"],
    optional_inputs: ["birth_time", "timezone", "latitude", "longitude", "gender", "use_true_solar_time", "late_rat_policy"],
    dependencies: ["CAL-CIVIL", "CAL-TERMS"],
    test_vectors: [{ id: "BAZI-LICHUN-2024", input: { birth_date: "2024-02-04", birth_time: "16:00" }, expect: { year_can_chi: "Giáp Thìn" } }],
    source_conflicts: ["late_rat_23h_day_pillar_cutover"],
    execute(input) {
      checkPrototypePollution(input);
      if (!input.birth_date || typeof input.birth_date !== "string") throw new Error("BAZI requires valid string input: birth_date (YYYY-MM-DD)");
      return computeBaZi({
        birthDate: input.birth_date,
        birthTime: input.birth_time ?? null, // NEVER fabricate 12:00!
        timezone: input.timezone || "Asia/Ho_Chi_Minh",
        latitude: input.latitude ?? 21.0285,
        longitude: input.longitude ?? 105.8542,
        gender: input.gender || "male",
        useTrueSolarTime: input.use_true_solar_time !== false,
        lateRatPolicy: input.late_rat_policy || "next_day",
      });
    },
  },
  ZI_WEI: {
    id: "ZI_WEI",
    family_id: "K03",
    name: "Zi Wei Dou Shu (Tử Vi Đẩu Số — Vietnamese Lunar UTC+7)",
    version: "2026.2.0-authentic",
    tier: "tier_2_architecture",
    availability_status: "available_local_verified",
    missing_time_policy: "return_birth_time_required",
    supported_variants: ["viet_nam_phai", "toan_thu_bac_phai"],
    copyright_scope: "classical_public_domain_rules",
    description: "Vietnamese astronomical lunar calendar, Five-Element Bureau (Cục), authentic 14 Main Stars, 40+ Auxiliary Stars, Tứ Hóa, Tuần/Triệt, and 10-year Major Cycles.",
    required_inputs: ["birth_date"],
    optional_inputs: ["birth_time", "timezone", "gender", "leap_month_policy", "tu_hoa_school"],
    dependencies: ["CAL-LUNAR"],
    test_vectors: [{ id: "ZIWEI-1990", input: { birth_date: "1990-05-15", birth_time: "10:30" }, expect: { cuc: "Hỏa Lục Cục" } }],
    source_conflicts: ["canh_year_tu_hoa_nam_vs_bac_phai", "leap_month_split_day_15"],
    execute(input) {
      checkPrototypePollution(input);
      if (!input.birth_date || typeof input.birth_date !== "string") throw new Error("ZI_WEI requires valid string input: birth_date (YYYY-MM-DD)");
      return computeZiWei({
        birthDate: input.birth_date,
        birthTime: input.birth_time ?? null, // NEVER fabricate 12:00!
        timezone: input.timezone || "Asia/Ho_Chi_Minh",
        gender: input.gender || "male",
        leapMonthPolicy: input.leap_month_policy || "split_day_15",
        tuHoaSchool: input.tu_hoa_school || "viet_nam_phai",
      });
    },
  },
  ASTROLOGY: {
    id: "ASTROLOGY",
    family_id: "K08",
    name: "Western Tropical Astrology (Natal Chart, Aspects & Life Transits)",
    version: "2026.2.0-vsop87",
    tier: "tier_2_architecture",
    availability_status: "available_local_verified",
    missing_time_policy: "omit_angles_and_houses_mark_date_only",
    supported_variants: ["tropical_whole_sign"],
    copyright_scope: "open_vsop87_astronomy",
    description: "11-body Tropical Equinox-of-Date natal chart, Ascendant/MC (when time+coords provided), Whole Sign houses, major aspects, and outer-planet life transit windows.",
    required_inputs: ["birth_date"],
    optional_inputs: ["birth_time", "timezone", "latitude", "longitude"],
    dependencies: ["CAL-CIVIL"],
    test_vectors: [{ id: "ASTRO-1990", input: { birth_date: "1990-05-15", birth_time: "10:30" }, expect: { sun: "Kim Ngưu" } }],
    source_conflicts: ["whole_sign_vs_placidus_houses"],
    execute(input) {
      checkPrototypePollution(input);
      return computeWesternAstrology({
        birthDate: input.birth_date,
        birthTime: input.birth_time ?? null,
        timezone: input.timezone || "Asia/Ho_Chi_Minh",
        latitude: input.latitude ?? 21.0285,
        longitude: input.longitude ?? 105.8542,
        coordsProvided: Number.isFinite(input.latitude) && Number.isFinite(input.longitude),
      });
    },
  },
  JYOTISH: {
    id: "JYOTISH",
    family_id: "K07",
    name: "Vedic Jyotish (Lahiri Sidereal D1/D9, 27 Nakshatras & Vimshottari Dasha)",
    version: "2026.2.0-lahiri",
    tier: "tier_2_architecture",
    availability_status: "available_local_verified",
    missing_time_policy: "omit_lagna_mark_date_only",
    supported_variants: ["lahiri_chitrapaksha"],
    copyright_scope: "open_astronomy_classical_vedic_math",
    description: "Lahiri Ayanamsa Sidereal Rashi (D1), Navamsha (D9), Moon Janma Nakshatra & Pada, and exact 120-year Vimshottari Mahadasha sequence.",
    required_inputs: ["birth_date"],
    optional_inputs: ["birth_time", "timezone", "latitude", "longitude"],
    dependencies: ["CAL-CIVIL"],
    test_vectors: [{ id: "JYOTISH-1990", input: { birth_date: "1990-05-15", birth_time: "10:30" }, expect: { nakshatra: "Uttara Ashadha" } }],
    source_conflicts: ["ayanamsa_lahiri_vs_raman_vs_kp"],
    execute(input) {
      checkPrototypePollution(input);
      return computeJyotish({
        birthDate: input.birth_date,
        birthTime: input.birth_time ?? null,
        timezone: input.timezone || "Asia/Ho_Chi_Minh",
        latitude: input.latitude ?? 21.0285,
        longitude: input.longitude ?? 105.8542,
        coordsProvided: Number.isFinite(input.latitude) && Number.isFinite(input.longitude),
      });
    },
  },
  HUMAN_DESIGN: {
    id: "HUMAN_DESIGN",
    family_id: "K15",
    name: "Human Design & Gene Keys (VSOP87 88° Solar Arc Graph Engine)",
    version: "2026.2.0-vsop87",
    tier: "tier_2_architecture",
    availability_status: "research_preview",
    missing_time_policy: "mark_date_only_keep_dst_fold_candidates",
    supported_variants: ["rave_mandala_302deg"],
    copyright_scope: "open_astronomical_graph_original_hnh_text_no_third_party_prose",
    description: "Astronomical Personality + 88° Solar Arc Design calculation across 13 bodies -> 64 Gates -> 36 Channels -> 9 Centers graph BFS + Gene Keys sequences.",
    required_inputs: ["birth_date"],
    optional_inputs: ["birth_time", "timezone", "fold_choice"],
    dependencies: ["CAL-CIVIL"],
    test_vectors: [{ id: "HD-1990", input: { birth_date: "1990-05-15", birth_time: "10:30" }, expect: { energy_type: "Projector", profile_code: "6/2" } }],
    source_conflicts: ["commercial_trademark_terminology_separated"],
    execute(input) {
      checkPrototypePollution(input);
      if (!input.birth_date || typeof input.birth_date !== "string") throw new Error("HUMAN_DESIGN requires valid string input: birth_date (YYYY-MM-DD)");
      return computeHumanDesign({
        birthDate: input.birth_date,
        birthTime: input.birth_time ?? null, // NEVER fabricate 12:00!
        timezone: input.timezone || "Asia/Ho_Chi_Minh",
        foldChoice: input.fold_choice ?? null,
      });
    },
  },
  MAYAN: {
    id: "MAYAN",
    family_id: "K09",
    name: "Mayan Dreamspell (0.0 Hunab Ku) + Traditional GMT 584283 + SEA Regional",
    version: "2026.2.0-authentic",
    tier: "tier_3_mission",
    availability_status: "available_local_verified",
    missing_time_policy: "not_required",
    supported_variants: ["dreamspell_skip_feb29", "traditional_gmt_584283"],
    copyright_scope: "open_calendar_mathematics",
    description: "Separates Mayan Dreamspell (strict Feb 29 Hunab Ku skip, Wavespell, Castle, 5-part Oracle) from Traditional Maya Tzolkin (GMT 584283), plus Javanese Weton & Myanmar Mahabote.",
    required_inputs: ["birth_date"],
    optional_inputs: [],
    dependencies: [],
    test_vectors: [{ id: "MAYAN-ANCHOR-1987", input: { birth_date: "1987-07-26" }, expect: { kin: 34 } }],
    source_conflicts: ["dreamspell_vs_traditional_gmt_584283"],
    execute(input) {
      checkPrototypePollution(input);
      if (!input.birth_date || typeof input.birth_date !== "string") throw new Error("MAYAN requires valid string input: birth_date (YYYY-MM-DD)");
      return computeMayanKin({ birthDate: input.birth_date });
    },
  },
  QI_MEN: {
    id: "QI_MEN",
    family_id: "K05",
    name: "Qi Men Dun Jia (Kỳ Môn Độn Giáp Chuyển Bàn)",
    version: "2026.2.0-vsop87",
    tier: "tier_3_mission",
    availability_status: "research_preview",
    missing_time_policy: "return_birth_time_required",
    supported_variants: ["zhuan_pan_chai_bu"],
    copyright_scope: "classical_public_domain_rules",
    description: "24 Solar Terms Yang/Yin Dun polarity, Three Yuan (Thượng/Trung/Hạ), Ju number (1..9), and 9-Palace Earth Plate.",
    required_inputs: ["birth_date"],
    optional_inputs: ["birth_time", "timezone"],
    dependencies: ["CAL-TERMS", "BAZI"],
    test_vectors: [{ id: "QIMEN-1990", input: { birth_date: "1990-05-15", birth_time: "10:30" }, expect: { ju_number: 4 } }],
    source_conflicts: ["chai_bu_vs_zhi_run"],
    execute(input) {
      checkPrototypePollution(input);
      return computeQiMen({
        birthDate: input.birth_date,
        birthTime: input.birth_time ?? null,
        timezone: input.timezone || "Asia/Ho_Chi_Minh",
      });
    },
  },
  FENGSHUI: {
    id: "FENGSHUI",
    family_id: "K06",
    name: "Feng Shui (Ba Zhai Kua & Xuan Kong Flying Stars)",
    version: "2026.2.0",
    tier: "tier_2_architecture",
    availability_status: "available_local_verified",
    missing_time_policy: "not_required",
    supported_variants: ["ba_zhai_east_west", "xuan_kong_period_9"],
    copyright_scope: "classical_spatial_rules",
    description: "Personal Kua number (Đông/Tây Tứ Mệnh), 8 directional sectors, and Xuan Kong Flying Star grid for Period 9 (2024–2043).",
    required_inputs: ["birth_year"],
    optional_inputs: ["gender", "period_year"],
    dependencies: [],
    test_vectors: [{ id: "FS-1990-M", input: { birth_year: 1990, gender: "male" }, expect: { kua_number: 1 } }],
    source_conflicts: [],
    execute(input) {
      checkPrototypePollution(input);
      const yr = Number(input.birth_year || (typeof input.birth_date === "string" ? input.birth_date.slice(0, 4) : NaN));
      return computeFengShui({
        birthYear: yr,
        gender: input.gender || "male",
        periodYear: input.period_year ? Number(input.period_year) : new Date().getUTCFullYear(),
      });
    },
  },
  SYMBOLIC_REFLECTION: {
    id: "SYMBOLIC_REFLECTION",
    family_id: "K14",
    name: "Life Code HNH Symbolic Reflection Deck (22 Original Archetypes)",
    version: "2026.2.0-original",
    tier: "tier_3_mission",
    availability_status: "research_preview",
    missing_time_policy: "not_required",
    supported_variants: ["seeded_deterministic"],
    copyright_scope: "original_life_code_ip",
    description: "Original 22-archetype reflective psychology prompt generator (never predictive).",
    required_inputs: [],
    optional_inputs: ["seed", "draw_count"],
    dependencies: [],
    test_vectors: [{ id: "SYM-SEED-7", input: { seed: 7, draw_count: 3 }, expect: { drawn_count: 3 } }],
    source_conflicts: [],
    execute(input) {
      checkPrototypePollution(input);
      return computeSymbolicReflection({ seed: input.seed ?? 1, drawCount: input.draw_count ?? 3 });
    },
  },
  PSYCHOMETRICS_IPIP: {
    id: "PSYCHOMETRICS_IPIP",
    family_id: "K17",
    name: "IPIP Big Five Self-Report Assessment (Public Domain)",
    version: "2026.2.0",
    tier: "tier_2_empirical",
    availability_status: "available_local_verified",
    missing_time_policy: "not_required",
    supported_variants: ["ipip-mini-20-v1"],
    copyright_scope: "public_domain_ipip_vi_norm_pending",
    description: "Strict 1..5 Likert Big Five scoring with exact (6 - x) reverse keying, zero missing imputation, and non-clinical disclaimer.",
    required_inputs: ["responses"],
    optional_inputs: ["instrument_version"],
    dependencies: [],
    test_vectors: [],
    source_conflicts: ["vietnamese_norm_sample_pending"],
    execute(input) {
      checkPrototypePollution(input);
      return computeIpipBigFive({
        responses: input.responses,
        instrumentVersion: input.instrument_version || "ipip-mini-20-v1",
      });
    },
  },
});

export function listAvailableMethods() {
  return Object.values(METHOD_REGISTRY).map((m) => ({
    id: m.id,
    family_id: m.family_id,
    name: m.name,
    version: m.version,
    tier: m.tier,
    availability_status: m.availability_status,
    missing_time_policy: m.missing_time_policy,
    supported_variants: m.supported_variants,
    copyright_scope: m.copyright_scope,
    description: m.description,
    required_inputs: m.required_inputs,
    optional_inputs: m.optional_inputs,
  }));
}

export function getMethodRecord(methodId) {
  if (typeof methodId !== "string" || !Object.prototype.hasOwnProperty.call(METHOD_REGISTRY, methodId)) {
    return null;
  }
  return METHOD_REGISTRY[methodId];
}

export function executeMethod(methodId, input) {
  const method = getMethodRecord(methodId);
  if (!method) {
    throw new Error(`Unsupported method identifier: ${methodId}. Valid methods are: ${Object.keys(METHOD_REGISTRY).join(", ")}`);
  }
  return method.execute(input || {});
}
