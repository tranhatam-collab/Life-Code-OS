// ==============================================================================
// Method Core: Empirical Behavioral & Life Science Modules (K17, K18, K19)
//   - K17: IPIP Big Five Psychometrics (strict 1..5 scale, reverse 6-x, no missing imputation)
//   - K18: Integer-Safe Cashflow Analyzer (zero cross-currency coercion)
//   - K19: 12 Resonance Fields (12 Trường Đồng Nhịp) & 30/90-Day Action Check
// ==============================================================================

export const IPIP_MINI_20_SPEC = Object.freeze([
  // 4 items per Big Five trait (2 positive, 2 reversed) — IPIP Public Domain structure
  { id: "E1", trait: "Extraversion", keyed: 1 }, { id: "E2", trait: "Extraversion", keyed: -1 },
  { id: "E3", trait: "Extraversion", keyed: 1 }, { id: "E4", trait: "Extraversion", keyed: -1 },
  { id: "A1", trait: "Agreeableness", keyed: 1 }, { id: "A2", trait: "Agreeableness", keyed: -1 },
  { id: "A3", trait: "Agreeableness", keyed: 1 }, { id: "A4", trait: "Agreeableness", keyed: -1 },
  { id: "C1", trait: "Conscientiousness", keyed: 1 }, { id: "C2", trait: "Conscientiousness", keyed: -1 },
  { id: "C3", trait: "Conscientiousness", keyed: 1 }, { id: "C4", trait: "Conscientiousness", keyed: -1 },
  { id: "N1", trait: "EmotionalStability", keyed: 1 }, { id: "N2", trait: "EmotionalStability", keyed: -1 },
  { id: "N3", trait: "EmotionalStability", keyed: 1 }, { id: "N4", trait: "EmotionalStability", keyed: -1 },
  { id: "O1", trait: "Openness", keyed: 1 }, { id: "O2", trait: "Openness", keyed: -1 },
  { id: "O3", trait: "Openness", keyed: 1 }, { id: "O4", trait: "Openness", keyed: -1 },
]);

/**
 * K17 — Score IPIP Big Five responses strictly per CALENDAR_AND_MEASUREMENT.md:
 * - Reject values outside integer 1..5
 * - Reverse-key exactly once via (6 - x)
 * - NEVER impute missing answers as 3; trait score is null when items missing
 * - Explicitly labeled as self-reported snapshot; prohibited for hiring/credit/clinical use.
 */
export function computeIpipBigFive({ responses, instrumentVersion = "ipip-mini-20-v1" }) {
  if (!responses || typeof responses !== "object" || Array.isArray(responses)) {
    throw new Error("responses object mapping item_id -> integer(1..5) is required");
  }

  const traits = {};
  for (const item of IPIP_MINI_20_SPEC) {
    if (!traits[item.trait]) {
      traits[item.trait] = { answered: 0, expected: 0, raw_sum: 0, missing_items: [] };
    }
    traits[item.trait].expected += 1;

    if (!Object.prototype.hasOwnProperty.call(responses, item.id) || responses[item.id] == null) {
      traits[item.trait].missing_items.push(item.id);
      continue;
    }

    const raw = responses[item.id];
    if (!Number.isInteger(raw) || raw < 1 || raw > 5) {
      throw new Error(`Invalid IPIP response for ${item.id}: must be integer 1..5 (received ${raw})`);
    }
    const scored = item.keyed === 1 ? raw : 6 - raw;
    traits[item.trait].answered += 1;
    traits[item.trait].raw_sum += scored;
  }

  const results = {};
  let totalAnswered = 0;
  for (const [trait, stat] of Object.entries(traits)) {
    totalAnswered += stat.answered;
    const complete = stat.missing_items.length === 0;
    results[trait] = {
      status: complete ? "complete" : "incomplete_missing_items",
      raw_sum: complete ? stat.raw_sum : null,
      mean_1_to_5: complete ? Number((stat.raw_sum / stat.expected).toFixed(3)) : null,
      answered: stat.answered,
      expected: stat.expected,
      missing_items: stat.missing_items,
      percentile: null, // Explicitly null until validated Vietnamese norm sample is published
    };
  }

  return {
    method_id: "PSYCHOMETRICS_IPIP",
    method_version: "2026.2.0",
    instrument_version: instrumentVersion,
    provenance: {
      scale: "1..5 Likert",
      reverse_formula: "6 - x",
      missing_policy: "no_imputation_return_null",
      norm_status: "VI_NORM_VALIDATION_PENDING",
      measurement_label: "Điểm tự báo cáo tại thời điểm đánh giá (self-reported snapshot)",
      prohibited_uses: ["hiring_screening", "credit_scoring", "clinical_diagnosis"],
    },
    completion_ratio: Number((totalAnswered / IPIP_MINI_20_SPEC.length).toFixed(4)),
    traits: results,
  };
}

/**
 * K18 — Integer-safe multi-currency cashflow analyzer.
 * Uses exact integer minor units; NEVER mixes different currencies into a single sum.
 */
export function computeCashflowIntegerSafe({ entries }) {
  if (!Array.isArray(entries)) {
    throw new Error("entries array is required");
  }
  const byCurrency = Object.create(null);

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (!e || typeof e !== "object") throw new Error(`Entry ${i} must be an object`);
    const currency = typeof e.currency === "string" ? e.currency.trim().toUpperCase() : "";
    if (!/^[A-Z]{3}$/.test(currency)) throw new Error(`Entry ${i} invalid ISO-4217 currency: "${e.currency}"`);
    if (!Number.isSafeInteger(e.amount_minor)) {
      throw new Error(`Entry ${i} amount_minor must be a safe integer (minor currency units)`);
    }
    const kind = e.kind === "income" || e.kind === "expense" ? e.kind : null;
    if (!kind) throw new Error(`Entry ${i} kind must be "income" or "expense"`);

    if (!byCurrency[currency]) {
      byCurrency[currency] = { currency, total_income_minor: 0, total_expense_minor: 0, net_minor: 0, count: 0 };
    }
    const bucket = byCurrency[currency];
    if (kind === "income") {
      if (!Number.isSafeInteger(bucket.total_income_minor + e.amount_minor)) throw new Error("Integer overflow in income sum");
      bucket.total_income_minor += e.amount_minor;
    } else {
      if (!Number.isSafeInteger(bucket.total_expense_minor + e.amount_minor)) throw new Error("Integer overflow in expense sum");
      bucket.total_expense_minor += e.amount_minor;
    }
    bucket.net_minor = bucket.total_income_minor - bucket.total_expense_minor;
    bucket.count += 1;
  }

  return {
    method_id: "CASHFLOW",
    method_version: "2026.2.0",
    provenance: {
      unit_mode: "integer_minor_units_only",
      cross_currency_coercion: "strictly_prohibited",
    },
    currencies: Object.values(byCurrency),
  };
}

export const RESONANCE_12_FIELDS = Object.freeze([
  "physical_energy", "sleep_recovery", "emotional_clarity", "deep_focus",
  "work_alignment", "financial_stability", "family_harmony", "social_support",
  "learning_growth", "creative_expression", "living_space", "inner_stillness",
]);

/**
 * K19 — 12 Resonance Fields self-observation tracker.
 */
export function computeResonance12({ scores = {} }) {
  if (!scores || typeof scores !== "object" || Array.isArray(scores)) {
    throw new Error("scores object is required");
  }
  const fields = {};
  let sum = 0;
  let count = 0;
  const lowest = [];

  for (const key of RESONANCE_12_FIELDS) {
    const val = scores[key];
    if (val == null) {
      fields[key] = null;
      continue;
    }
    if (!Number.isFinite(val) || val < 1 || val > 10) {
      throw new Error(`Resonance field ${key} must be between 1 and 10`);
    }
    fields[key] = val;
    sum += val;
    count += 1;
    lowest.push({ field: key, score: val });
  }

  lowest.sort((a, b) => a.score - b.score);
  return {
    method_id: "RESONANCE_12",
    method_version: "2026.2.0",
    coverage: Number((count / RESONANCE_12_FIELDS.length).toFixed(4)),
    mean_score: count > 0 ? Number((sum / count).toFixed(2)) : null,
    priority_focus_fields: lowest.slice(0, 3),
    fields,
  };
}
