// ==============================================================================
// Method Core 04: Eastern BaZi (Four Pillars / Tứ Trụ) — True Astronomical Engine (K02)
// Powered by Astro-Chrono Kernel (VSOP87 24 Solar Terms, Li Chun Year Cutover,
// True Solar Time, Hidden Stems, Ten Gods, 12 Life Stages, Luck Pillars / Đại Vận).
// ==============================================================================

import { buildAstroChronoContext } from "../kernels/astro-chrono-kernel.mjs";

export const HEAVENLY_STEMS = Object.freeze([
  { idx: 0, name_vi: "Giáp", element: "Mộc", polarity: "Yang" },
  { idx: 1, name_vi: "Ất", element: "Mộc", polarity: "Yin" },
  { idx: 2, name_vi: "Bính", element: "Hỏa", polarity: "Yang" },
  { idx: 3, name_vi: "Đinh", element: "Hỏa", polarity: "Yin" },
  { idx: 4, name_vi: "Mậu", element: "Thổ", polarity: "Yang" },
  { idx: 5, name_vi: "Kỷ", element: "Thổ", polarity: "Yin" },
  { idx: 6, name_vi: "Canh", element: "Kim", polarity: "Yang" },
  { idx: 7, name_vi: "Tân", element: "Kim", polarity: "Yin" },
  { idx: 8, name_vi: "Nhâm", element: "Thủy", polarity: "Yang" },
  { idx: 9, name_vi: "Quý", element: "Thủy", polarity: "Yin" },
]);

export const EARTHLY_BRANCHES = Object.freeze([
  { idx: 0, name_vi: "Tý", animal: "Chuột", element: "Thủy", polarity: "Yang", hidden_stems: [9] },
  { idx: 1, name_vi: "Sửu", animal: "Trâu", element: "Thổ", polarity: "Yin", hidden_stems: [5, 9, 7] },
  { idx: 2, name_vi: "Dần", animal: "Hổ", element: "Mộc", polarity: "Yang", hidden_stems: [0, 2, 4] },
  { idx: 3, name_vi: "Mão", animal: "Mèo", element: "Mộc", polarity: "Yin", hidden_stems: [1] },
  { idx: 4, name_vi: "Thìn", animal: "Rồng", element: "Thổ", polarity: "Yang", hidden_stems: [4, 1, 9] },
  { idx: 5, name_vi: "Tỵ", animal: "Rắn", element: "Hỏa", polarity: "Yin", hidden_stems: [2, 6, 4] },
  { idx: 6, name_vi: "Ngọ", animal: "Ngựa", element: "Hỏa", polarity: "Yang", hidden_stems: [3, 5] },
  { idx: 7, name_vi: "Mùi", animal: "Dê", element: "Thổ", polarity: "Yin", hidden_stems: [5, 3, 1] },
  { idx: 8, name_vi: "Thân", animal: "Khỉ", element: "Kim", polarity: "Yang", hidden_stems: [6, 8, 4] },
  { idx: 9, name_vi: "Dậu", animal: "Gà", element: "Kim", polarity: "Yin", hidden_stems: [7] },
  { idx: 10, name_vi: "Tuất", animal: "Chó", element: "Thổ", polarity: "Yang", hidden_stems: [4, 7, 3] },
  { idx: 11, name_vi: "Hợi", animal: "Lợn", element: "Thủy", polarity: "Yin", hidden_stems: [8, 0] },
]);

const ELEMENTS_ORDER = ["Mộc", "Hỏa", "Thổ", "Kim", "Thủy"];

// 12 Life Stages (Vòng Tràng Sinh)
const LIFE_STAGES_12 = [
  "Tràng Sinh", "Mộc Dục", "Quan Đới", "Lâm Quan", "Đế Vượng", "Suy",
  "Bệnh", "Tử", "Mộ", "Tuyệt", "Thai", "Dưỡng",
];
// Starting branch index of Tràng Sinh for each Heavenly Stem (0..9):
// Yang stems go forward (+1), Yin stems go backward (-1)
const TRANG_SINH_START = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];

// Earthly Branch Relationships
const SIX_COMBINATIONS = [[0, 1, "Thổ"], [2, 11, "Mộc"], [3, 10, "Hỏa"], [4, 9, "Kim"], [5, 8, "Thủy"], [6, 7, "Thổ"]];
const SIX_CLASHES = [[0, 6], [1, 7], [2, 8], [3, 9], [4, 10], [5, 11]];
const SIX_HARMS = [[0, 7], [1, 6], [2, 5], [3, 4], [8, 11], [9, 10]];

export function gregorianToJdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const y2 = y + 4800 - a;
  const m2 = m + 12 * a - 3;
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
}

export function getTenGod(dayStemIdx, targetStemIdx) {
  const dm = HEAVENLY_STEMS[dayStemIdx];
  const tg = HEAVENLY_STEMS[targetStemIdx];
  const dmElIdx = ELEMENTS_ORDER.indexOf(dm.element);
  const tgElIdx = ELEMENTS_ORDER.indexOf(tg.element);
  const diff = (tgElIdx - dmElIdx + 5) % 5;
  const samePolarity = dm.polarity === tg.polarity;

  if (diff === 0) return samePolarity ? "Tỷ Kiên" : "Kiếp Tài";
  if (diff === 1) return samePolarity ? "Thực Thần" : "Thương Quan";
  if (diff === 2) return samePolarity ? "Thiên Tài" : "Chính Tài";
  if (diff === 3) return samePolarity ? "Thất Sát" : "Chính Quan";
  return samePolarity ? "Thiên Ấn" : "Chính Ấn";
}

export function getLifeStage12(dayStemIdx, branchIdx) {
  const start = TRANG_SINH_START[dayStemIdx];
  const isYang = dayStemIdx % 2 === 0;
  const offset = isYang ? (branchIdx - start + 12) % 12 : (start - branchIdx + 12) % 12;
  return LIFE_STAGES_12[offset];
}

function buildPillar(stemIdx, branchIdx, dayStemIdx, isDayMaster = false) {
  const s = HEAVENLY_STEMS[(stemIdx % 10 + 10) % 10];
  const b = EARTHLY_BRANCHES[(branchIdx % 12 + 12) % 12];
  return {
    stem: s.name_vi,
    stem_idx: s.idx,
    branch: b.name_vi,
    branch_idx: b.idx,
    can_chi: `${s.name_vi} ${b.name_vi}`,
    element: s.element,
    branch_element: b.element,
    polarity: s.polarity,
    is_day_master: isDayMaster,
    ten_god: isDayMaster ? "Nhật Chủ" : getTenGod(dayStemIdx, s.idx),
    life_stage_12: getLifeStage12(dayStemIdx, b.idx),
    hidden_stems: b.hidden_stems.map((hsIdx, i) => ({
      stem: HEAVENLY_STEMS[hsIdx].name_vi,
      element: HEAVENLY_STEMS[hsIdx].element,
      role: i === 0 ? "bản_khí" : i === 1 ? "trung_khí" : "dư_khí",
      ten_god: getTenGod(dayStemIdx, hsIdx),
    })),
  };
}

function analyzeBranchInteractions(branches) {
  const interactions = [];
  for (let i = 0; i < branches.length; i++) {
    for (let j = i + 1; j < branches.length; j++) {
      const a = branches[i];
      const b = branches[j];
      const pair = [a.idx, b.idx].sort((x, y) => x - y);
      for (const [x, y, el] of SIX_COMBINATIONS) {
        if (pair[0] === x && pair[1] === y) {
          interactions.push({ type: "luc_hop", pillars: [a.pillar, b.pillar], branches: [a.name, b.name], transforms_to: el });
        }
      }
      for (const [x, y] of SIX_CLASHES) {
        if (pair[0] === x && pair[1] === y) {
          interactions.push({ type: "luc_xung", pillars: [a.pillar, b.pillar], branches: [a.name, b.name] });
        }
      }
      for (const [x, y] of SIX_HARMS) {
        if (pair[0] === x && pair[1] === y) {
          interactions.push({ type: "luc_hai", pillars: [a.pillar, b.pillar], branches: [a.name, b.name] });
        }
      }
    }
  }
  return interactions;
}

/**
 * Compute full astronomical BaZi (Four Pillars) chart.
 */
export function computeBaZi({
  birthDate,
  birthTime = null,
  timezone = "Asia/Ho_Chi_Minh",
  latitude = 21.0285,
  longitude = 105.8542,
  gender = "male",
  useTrueSolarTime = true,
  lateRatPolicy = "next_day", // 'next_day' (23:00 starts next Day Pillar) | 'same_day' (Dạ Tý)
  astroContext = null,
}) {
  const ctx =
    astroContext ||
    buildAstroChronoContext({
      birthDate,
      birthTime,
      timezone,
      latitude,
      longitude,
    });

  if (!ctx.solar_terms) {
    throw new Error(`Cannot compute BaZi: unresolved birth timestamp (${ctx.status})`);
  }

  // 1. Year Pillar (Strictly cut over at astronomical Li Chun 315°)
  const baziYear = ctx.solar_terms.bazi_year;
  const yearStemIdx = ((baziYear - 4) % 10 + 10) % 10;
  const yearBranchIdx = ((baziYear - 4) % 12 + 12) % 12;

  // 2. Month Pillar (Strictly cut over at the 12 Jie solar terms; Ngũ Hổ Độn)
  // bazi_month_index: 1 = Dần (branch 2), 2 = Mão (branch 3), ..., 11 = Tý (0), 12 = Sửu (1)
  const baziMonthIndex = ctx.solar_terms.bazi_month_index;
  const monthBranchIdx = (baziMonthIndex + 1) % 12;
  const monthStemIdx = ((yearStemIdx % 5) * 2 + 2 + (baziMonthIndex - 1)) % 10;

  // 3. Day Pillar (True Solar Date or Civil Date + Late Rat 23:00 policy)
  const effYear = useTrueSolarTime && ctx.time_known ? ctx.true_solar_time.solar_year : Number(birthDate.slice(0, 4));
  const effMonth = useTrueSolarTime && ctx.time_known ? ctx.true_solar_time.solar_month : Number(birthDate.slice(5, 7));
  const effDay = useTrueSolarTime && ctx.time_known ? ctx.true_solar_time.solar_day : Number(birthDate.slice(8, 10));
  const effHour = ctx.time_known
    ? useTrueSolarTime
      ? ctx.true_solar_time.solar_hour
      : Number(birthTime.slice(0, 2))
    : null;

  let dayJdn = gregorianToJdn(effYear, effMonth, effDay);
  const isLateRat = effHour !== null && effHour === 23;
  if (isLateRat && lateRatPolicy === "next_day") {
    dayJdn += 1;
  }
  const dayStemIdx = ((dayJdn + 9) % 10 + 10) % 10;
  const dayBranchIdx = ((dayJdn + 1) % 12 + 12) % 12;

  // 4. Hour Pillar (Only computed when birthTime is provided — NEVER fabricated!)
  let hourPillar = null;
  if (effHour !== null) {
    const hourBranchIdx = Math.floor((effHour + 1) / 2) % 12;
    // Ngũ Thử Độn: Giáp/Kỷ khởi Giáp Tý (0), Ất/Canh khởi Bính Tý (2)...
    const hourStemIdx = ((dayStemIdx % 5) * 2 + hourBranchIdx) % 10;
    hourPillar = buildPillar(hourStemIdx, hourBranchIdx, dayStemIdx, false);
  }

  const yearPillar = buildPillar(yearStemIdx, yearBranchIdx, dayStemIdx, false);
  const monthPillar = buildPillar(monthStemIdx, monthBranchIdx, dayStemIdx, false);
  const dayPillar = buildPillar(dayStemIdx, dayBranchIdx, dayStemIdx, true);

  // Weighted Five-Element Balance (including Hidden Stems — Bản khí 1.0, Trung khí 0.5, Dư khí 0.25)
  const elementCounts = { Kim: 0, Mộc: 0, Thủy: 0, Hỏa: 0, Thổ: 0 };
  const weightedElements = { Kim: 0, Mộc: 0, Thủy: 0, Hỏa: 0, Thổ: 0 };
  const activePillars = [yearPillar, monthPillar, dayPillar, ...(hourPillar ? [hourPillar] : [])];

  for (const p of activePillars) {
    elementCounts[p.element] += 1;
    elementCounts[p.branch_element] += 1;
    weightedElements[p.element] += 1.0;
    p.hidden_stems.forEach((hs, idx) => {
      const w = idx === 0 ? 1.0 : idx === 1 ? 0.5 : 0.25;
      weightedElements[hs.element] = Number((weightedElements[hs.element] + w).toFixed(2));
    });
  }

  // Day Master Strength heuristic (Support = Same + Resource vs Drain = Output + Wealth + Power)
  const dm = HEAVENLY_STEMS[dayStemIdx];
  const dmElIdx = ELEMENTS_ORDER.indexOf(dm.element);
  const resourceEl = ELEMENTS_ORDER[(dmElIdx + 4) % 5];
  const outputEl = ELEMENTS_ORDER[(dmElIdx + 1) % 5];
  const wealthEl = ELEMENTS_ORDER[(dmElIdx + 2) % 5];
  const powerEl = ELEMENTS_ORDER[(dmElIdx + 3) % 5];

  const supportWeight = weightedElements[dm.element] + weightedElements[resourceEl];
  const drainWeight = weightedElements[outputEl] + weightedElements[wealthEl] + weightedElements[powerEl];
  const monthBranchSupports = monthPillar.branch_element === dm.element || monthPillar.branch_element === resourceEl;
  const dayMasterStrength =
    supportWeight > drainWeight * 1.15
      ? "strong"
      : supportWeight < drainWeight * 0.85
        ? "weak"
        : "balanced";
  const favorableElements =
    dayMasterStrength === "strong" ? [outputEl, wealthEl, powerEl] : [resourceEl, dm.element];

  // Branch interactions
  const branchList = [
    { pillar: "year", idx: yearPillar.branch_idx, name: yearPillar.branch },
    { pillar: "month", idx: monthPillar.branch_idx, name: monthPillar.branch },
    { pillar: "day", idx: dayPillar.branch_idx, name: dayPillar.branch },
    ...(hourPillar ? [{ pillar: "hour", idx: hourPillar.branch_idx, name: hourPillar.branch }] : []),
  ];
  const interactions = analyzeBranchInteractions(branchList);

  // 5. Luck Pillars (Đại Vận 10 năm) — Forward for Yang Male / Yin Female; Backward otherwise
  const isMale = !["female", "f", "nu", "nữ"].includes(String(gender || "male").toLowerCase());
  const isYangYear = yearStemIdx % 2 === 0;
  const forward = (isMale && isYangYear) || (!isMale && !isYangYear);

  const birthUtcMs = ctx.civil.utc_ms || Date.parse(ctx.civil.reference_noon_utc);
  const targetJieMs = forward ? ctx.solar_terms.next_jie.utc_ms : ctx.solar_terms.prev_jie.utc_ms;
  const diffDays = targetJieMs ? Math.abs(targetJieMs - birthUtcMs) / 86400_000 : 15;
  // Classical formula: 3 days = 1 year, 1 day = 4 months
  const exactStartAgeYears = diffDays / 3.0;
  const startAgeInt = Math.max(1, Math.round(exactStartAgeYears));

  const luckPillars = [];
  for (let i = 1; i <= 9; i++) {
    const step = forward ? i : -i;
    const lpStem = ((monthStemIdx + step) % 10 + 10) % 10;
    const lpBranch = ((monthBranchIdx + step) % 12 + 12) % 12;
    const startAge = startAgeInt + (i - 1) * 10;
    const endAge = startAge + 9;
    const lpPillar = buildPillar(lpStem, lpBranch, dayStemIdx, false);
    const clashesDay = SIX_CLASHES.some(
      ([x, y]) => (x === lpBranch && y === dayBranchIdx) || (y === lpBranch && x === dayBranchIdx)
    );
    const supportsFavorable =
      favorableElements.includes(lpPillar.element) || favorableElements.includes(lpPillar.branch_element);
    luckPillars.push({
      index: i,
      start_age: startAge,
      end_age: endAge,
      start_gregorian_year: baziYear + startAge,
      ...lpPillar,
      clashes_day_branch: clashesDay,
      favorable_alignment: supportsFavorable,
    });
  }

  return {
    method_id: "BAZI",
    method_version: "2026.2.0-vsop87",
    provenance: {
      kernel_version: ctx.kernel_version,
      li_chun_utc: ctx.solar_terms.li_chun_utc,
      solar_term_at_birth: ctx.solar_terms.current_term.name_vi,
      use_true_solar_time: useTrueSolarTime,
      true_solar_time_local: ctx.true_solar_time?.true_solar_iso_local || null,
      late_rat_policy: lateRatPolicy,
      birth_time_known: ctx.time_known,
      luck_direction: forward ? "forward" : "backward",
      luck_start_age_exact: Number(exactStartAgeYears.toFixed(2)),
    },
    four_pillars: {
      year: yearPillar,
      month: monthPillar,
      day: dayPillar,
      hour: hourPillar,
    },
    day_master: {
      stem: dm.name_vi,
      element: dm.element,
      polarity: dm.polarity,
      strength: dayMasterStrength,
      season_supported: monthBranchSupports,
      favorable_elements: favorableElements,
    },
    element_balance: elementCounts,
    weighted_element_balance: weightedElements,
    branch_interactions: interactions,
    luck_pillars: luckPillars,
  };
}
