// ==============================================================================
// Method Registry & Runtime Schema Gate
// Addresses AF-09: Closed registry, strict prototype pollution defense
// ==============================================================================

import { computeNUM23 } from "./numerology-num23.mjs";
import { computeBatCucLinhSo } from "./bat-cuc-linh-so.mjs";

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

export function executeMethod(methodId, input) {
  const method = METHOD_REGISTRY[methodId];
  if (!method) {
    throw new Error(`Unsupported method identifier: ${methodId}. Valid methods are: ${Object.keys(METHOD_REGISTRY).join(", ")}`);
  }
  return method.execute(input);
}
