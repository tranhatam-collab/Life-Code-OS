// ==============================================================================
// Method Registry & Runtime Schema Gate
// Addresses AF-09: Closed registry, strict prototype pollution defense
// ==============================================================================

import { computeNUM23 } from "./numerology-num23.mjs";
import { computeBatCucLinhSo } from "./bat-cuc-linh-so.mjs";
import { computeBaZi } from "./bazi-solar-lunar.mjs";
import { computeZiWei } from "./zi-wei-dou-shu.mjs";
import { computeMayanKin } from "./mayan-dreamspell.mjs";
import { computeHumanDesign } from "./human-design.mjs";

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

export const METHOD_REGISTRY = {
  NUM23: {
    id: "NUM23",
    name: "Western Pythagorean Numerology (23 Components)",
    version: "2026.1.0",
    tier: "tier_1_identity",
    description: "23-component Pythagorean system covering life path, pinnacles, challenges, and cycles.",
    required_inputs: ["full_name", "birth_date"],
    optional_inputs: ["y_policy", "reference_date"],
    dependencies: [],
    test_vectors: [
      { id: "NUM23-A", input: { full_name: "Nguyễn Văn An", birth_date: "1990-05-15" }, expect: { birthday_number: 6 } },
      { id: "NUM23-Y", input: { full_name: "Lynn Y", birth_date: "1991-11-22", y_policy: "vowel" }, expect: { y_policy: "vowel" } },
    ],
    source_conflicts: [],
    execute(input) {
      checkPrototypePollution(input);
      if (!input.full_name || typeof input.full_name !== "string") {
        throw new Error("NUM23 requires valid string input: full_name");
      }
      if (!input.birth_date || typeof input.birth_date !== "string") {
        throw new Error("NUM23 requires valid string input: birth_date (YYYY-MM-DD)");
      }
      return computeNUM23({
        fullName: input.full_name,
        birthDate: input.birth_date,
        yPolicy: input.y_policy || "auto",
        referenceDate: input.reference_date || null,
      });
    },
  },
  BAT_CUC: {
    id: "BAT_CUC",
    name: "Bat Cuc Linh So (8 energetic stars)",
    version: "2026.1.0",
    tier: "tier_1_identity",
    description: "Canonical 8-star energy evaluation with sliding window and strict 0/5 preservation.",
    required_inputs: ["digits"],
    optional_inputs: ["label"],
    dependencies: [],
    test_vectors: [{ id: "BCLC-0-5", input: { digits: "103568" }, expect: { preserve_0_5: true } }],
    source_conflicts: [],
    execute(input) {
      checkPrototypePollution(input);
      if (!input.digits || typeof input.digits !== "string") {
        throw new Error("BAT_CUC requires valid string input: digits");
      }
      return computeBatCucLinhSo({
        digits: input.digits,
        label: input.label || "default",
      });
    },
  },
  BAZI: {
    id: "BAZI",
    name: "Eastern Four Pillars (Bát Tự / Tứ Trụ)",
    version: "2026.1.0",
    tier: "tier_2_architecture",
    description: "Eastern Solar/Lunar four pillars, heavenly stems, earthly branches, and 5-element balance.",
    required_inputs: ["birth_date"],
    optional_inputs: ["birth_time"],
    execute(input) {
      checkPrototypePollution(input);
      if (!input.birth_date || typeof input.birth_date !== "string") {
        throw new Error("BAZI requires valid string input: birth_date (YYYY-MM-DD)");
      }
      return computeBaZi({ birthDate: input.birth_date, birthTime: input.birth_time || "12:00" });
    },
  },
  ZI_WEI: {
    id: "ZI_WEI",
    name: "Zi Wei Dou Shu (Tử Vi Đẩu Số 12 Cung)",
    version: "2026.1.0",
    tier: "tier_2_architecture",
    description: "12 Palaces, Cung Mệnh/Thân, and primary governing main star.",
    required_inputs: ["birth_date"],
    optional_inputs: ["birth_time"],
    execute(input) {
      checkPrototypePollution(input);
      if (!input.birth_date || typeof input.birth_date !== "string") {
        throw new Error("ZI_WEI requires valid string input: birth_date (YYYY-MM-DD)");
      }
      return computeZiWei({ birthDate: input.birth_date, birthTime: input.birth_time || "12:00" });
    },
  },
  MAYAN: {
    id: "MAYAN",
    name: "Mayan Tzolkin Dreamspell",
    version: "2026.1.0",
    tier: "tier_3_mission",
    description: "260-kin galactic cycle, 20 solar seals, and 13 galactic tones.",
    required_inputs: ["birth_date"],
    optional_inputs: [],
    execute(input) {
      checkPrototypePollution(input);
      if (!input.birth_date || typeof input.birth_date !== "string") {
        throw new Error("MAYAN requires valid string input: birth_date (YYYY-MM-DD)");
      }
      return computeMayanKin({ birthDate: input.birth_date });
    },
  },
  HUMAN_DESIGN: {
    id: "HUMAN_DESIGN",
    name: "Human Design Foundation",
    version: "2026.1.0",
    tier: "tier_2_architecture",
    description: "Energy type, decision strategy, inner authority, and profile.",
    required_inputs: ["birth_date"],
    optional_inputs: ["birth_time"],
    execute(input) {
      checkPrototypePollution(input);
      if (!input.birth_date || typeof input.birth_date !== "string") {
        throw new Error("HUMAN_DESIGN requires valid string input: birth_date (YYYY-MM-DD)");
      }
      return computeHumanDesign({ birthDate: input.birth_date, birthTime: input.birth_time || "12:00" });
    },
  },
};

export function listAvailableMethods() {
  return Object.values(METHOD_REGISTRY).map((m) => ({
    id: m.id,
    name: m.name,
    version: m.version,
    tier: m.tier,
    description: m.description,
    required_inputs: m.required_inputs,
    optional_inputs: m.optional_inputs,
  }));
}

export function getMethodRecord(methodId) {
  return METHOD_REGISTRY[methodId] || null;
}

export function executeMethod(methodId, input) {
  const method = METHOD_REGISTRY[methodId];
  if (!method) {
    throw new Error(`Unsupported method identifier: ${methodId}. Valid methods are: ${Object.keys(METHOD_REGISTRY).join(", ")}`);
  }
  return method.execute(input);
}
