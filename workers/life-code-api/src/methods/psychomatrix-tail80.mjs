// ==============================================================================
// Method Core: Psychomatrix 17 (K10: PSYCHO17) & Tail 80 (K11: TAIL80)
// Pure deterministic counting conventions with explicit policy provenance.
// ==============================================================================

import { parseStrictIsoDate } from "../kernels/astro-chrono-kernel.mjs";

const ARROWS_8 = Object.freeze([
  { id: "PLANE_PRACTICAL", name_vi: "Trục Thực tế (1-4-7)", digits: [1, 4, 7] },
  { id: "PLANE_EMOTIONAL", name_vi: "Trục Cảm xúc / Cân bằng (2-5-8)", digits: [2, 5, 8] },
  { id: "PLANE_MENTAL", name_vi: "Trục Trí tuệ (3-6-9)", digits: [3, 6, 9] },
  { id: "LINE_ACTION", name_vi: "Hàng Hành động (1-2-3)", digits: [1, 2, 3] },
  { id: "LINE_WILL", name_vi: "Hàng Ý chí (4-5-6)", digits: [4, 5, 6] },
  { id: "LINE_PLAN", name_vi: "Hàng Mục tiêu (7-8-9)", digits: [7, 8, 9] },
  { id: "DIAG_DETERMINATION", name_vi: "Chéo Quyết tâm (1-5-9)", digits: [1, 5, 9] },
  { id: "DIAG_SENSITIVITY", name_vi: "Chéo Nhạy bén (3-5-7)", digits: [3, 5, 7] },
]);

/**
 * K10 — PSYCHO17: 9 cell frequencies (1..9) + 8 arrows/axes = 17 deterministic positions.
 */
export function computePsychomatrix17({ birthDate, includeWorkingNumbers = true }) {
  const { year, month, day } = parseStrictIsoDate(birthDate);
  const rawDigitsStr = `${year}${String(month).padStart(2, "0")}${String(day).padStart(2, "0")}`;

  // Alexandrov working numbers (optional classical Psychomatrix extension)
  const w1 = rawDigitsStr.split("").reduce((a, d) => a + Number(d), 0);
  const w2 = String(w1).split("").reduce((a, d) => a + Number(d), 0);
  const firstNonZeroDayDigit = Number(String(day)[0]);
  const w3 = Math.abs(w1 - 2 * firstNonZeroDayDigit);
  const w4 = String(w3).split("").reduce((a, d) => a + Number(d), 0);

  const countSource = includeWorkingNumbers
    ? `${rawDigitsStr}${w1}${w2}${w3}${w4}`
    : rawDigitsStr;

  const cells = {};
  for (let i = 1; i <= 9; i++) cells[i] = 0;
  for (const ch of countSource) {
    const d = Number(ch);
    if (d >= 1 && d <= 9) cells[d] += 1;
  }

  const axes = ARROWS_8.map((ax) => {
    const present = ax.digits.filter((d) => cells[d] > 0);
    const totalCount = ax.digits.reduce((acc, d) => acc + cells[d], 0);
    let state = "partial";
    if (present.length === 3) state = "complete_arrow";
    else if (present.length === 0) state = "empty_arrow";
    return {
      id: ax.id,
      name_vi: ax.name_vi,
      digits: ax.digits,
      total_digit_count: totalCount,
      state,
    };
  });

  return {
    method_id: "PSYCHO17",
    method_version: "2026.2.0",
    provenance: {
      birth_date: birthDate,
      include_working_numbers: includeWorkingNumbers,
      working_numbers: includeWorkingNumbers ? [w1, w2, w3, w4] : null,
      note: "Symbolic digit-frequency counting convention (Q36); not a clinical psychometric measure.",
    },
    cells,
    axes,
    total_positions: 17,
  };
}

// K11 — TAIL80: Traditional 80-residue reference table (explicit polarity classification)
const TAIL80_POLARITY = Object.freeze({
  auspicious: new Set([1, 3, 5, 6, 7, 8, 11, 13, 15, 16, 17, 18, 21, 23, 24, 25, 29, 31, 32, 33, 35, 37, 39, 41, 45, 47, 48, 52, 57, 63, 65, 67, 68, 73, 77, 80]),
  mixed: new Set([27, 30, 38, 40, 42, 43, 50, 51, 53, 55, 58, 61, 71, 75, 78]),
});

/**
 * K11 — TAIL80: Evaluates last 4 digits (or full integer) mod 80 with explicit zeroPolicy (LOCK-03).
 */
export function computeTail80({ digits, zeroPolicy = "map_to_80" }) {
  if (!digits || typeof digits !== "string") throw new Error("digits string is required");
  const clean = digits.replace(/\D/g, "");
  if (clean.length < 1) throw new Error("digits must contain at least 1 numeric character");

  const tail4 = clean.slice(-4);
  const tailNum = Number(tail4);
  const rawRemainder = tailNum % 80;

  let index80 = rawRemainder;
  let zeroApplied = false;
  if (rawRemainder === 0) {
    zeroApplied = true;
    if (zeroPolicy === "map_to_80") index80 = 80;
    else if (zeroPolicy === "unresolved") index80 = null;
    else throw new Error(`Unsupported zeroPolicy: ${zeroPolicy}`);
  }

  let polarity = "unresolved";
  if (index80 !== null) {
    if (TAIL80_POLARITY.auspicious.has(index80)) polarity = "cat";
    else if (TAIL80_POLARITY.mixed.has(index80)) polarity = "ban_cat_ban_hung";
    else polarity = "hung";
  }

  return {
    method_id: "TAIL80",
    method_version: "2026.2.0-lock03",
    provenance: {
      input_digits_length: clean.length,
      tail4_evaluated: tail4,
      raw_remainder: rawRemainder,
      zero_policy: zeroPolicy,
      zero_policy_applied: zeroApplied,
    },
    index_80: index80,
    polarity,
  };
}
