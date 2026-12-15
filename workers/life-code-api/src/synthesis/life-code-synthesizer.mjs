// ==============================================================================
// Life Code OS — Unified Life Synthesis Engine ("Life Code Đúng Nghĩa")
//   1. Runs shared Astro-Chrono Kernel ONCE and dispatches all eligible methods
//   2. Maps heterogeneous method results into the 12-Layer Universal Signal Ontology
//   3. Computes Cross-Method Convergence Index & Divergence Notes
//   4. Builds REAL Multi-System Life Timeline 0–99 (ZERO Math.sin pseudo-randomness!)
//      by overlaying BaZi Luck Pillars + Zi Wei Major Cycles + NUM23 Pinnacles/Personal
//      Year + Western Astro Outer Transits + Jyotish Vimshottari Mahadasha
//   5. Event Calibration Engine & Multi-Subject Synastry Engine
// ==============================================================================

import { buildAstroChronoContext } from "../kernels/astro-chrono-kernel.mjs";
import { computeNUM23, reduceToSingleDigit } from "../methods/numerology-num23.mjs";
import { computeBatCucLinhSo } from "../methods/bat-cuc-linh-so.mjs";
import { computePsychomatrix17, computeTail80 } from "../methods/psychomatrix-tail80.mjs";
import { computeNameLinguistics } from "../methods/name-linguistics.mjs";
import { computeBaZi } from "../methods/bazi-solar-lunar.mjs";
import { computeZiWei } from "../methods/zi-wei-dou-shu.mjs";
import { computeWesternAstrology, computeJyotish } from "../methods/astrology-jyotish.mjs";
import { computeHumanDesign } from "../methods/human-design.mjs";
import { computeMayanKin } from "../methods/mayan-dreamspell.mjs";
import { computeFengShui, computeQiMen } from "../methods/tam-thuc-fengshui.mjs";
import { computeIpipBigFive, computeResonance12 } from "../methods/empirical-psychometrics.mjs";
import { computeProvenanceHash } from "../orchestrator/level1-orchestrator.mjs";

const TWELVE_LAYER_WEIGHTS = Object.freeze({
  chrono_code: 0.15,
  name_code: 0.08,
  birth_matrix: 0.15,
  face_code: 0.08,
  hand_code: 0.10,
  foot_code: 0.05,
  behavior_code: 0.12,
  social_fate_code: 0.07,
  relationship_code: 0.05,
  wealth_code: 0.05,
  health_risk_code: 0.05,
  mission_code: 0.05,
});

/**
 * REAL Multi-System Life Timeline 0–99 (replaces Math.sin pseudo-noise permanently).
 * Overlays astronomical & numerological cycles year-by-year from age 0 to 99.
 */
export function buildRealTimeline0to99({ birthYear, birthMonth, birthDay, num23, bazi, ziWei, astrology, jyotish }) {
  const years = [];
  const peakWindows = [];
  const transformationWindows = [];
  const pressureWindows = [];
  const missionWindows = [];

  const mRoot = reduceToSingleDigit(birthMonth);
  const dRoot = reduceToSingleDigit(birthDay);
  const pinnacles = num23?.components?.pinnacles || [];
  const luckPillars = bazi?.luck_pillars || [];
  const ziWeiCycles = ziWei?.major_cycles || [];
  const transits = astrology?.life_transit_windows || [];
  const dashas = jyotish?.vimshottari_mahadashas || [];

  // Map transit lookup by age
  const transitByAge = new Map();
  for (const tr of transits) {
    if (!transitByAge.has(tr.age)) transitByAge.set(tr.age, []);
    transitByAge.get(tr.age).push(tr);
  }

  for (let age = 0; age <= 99; age++) {
    const gregYear = birthYear + age;
    const contributors = [];
    let oppCount = 0;
    let pressCount = 0;
    let transCount = 0;
    let missCount = 0;

    // 1. NUM23 Personal Year & Pinnacle Transitions
    const personalYear = reduceToSingleDigit(reduceToSingleDigit(gregYear) + mRoot + dRoot);
    const activePinnacle = pinnacles.find((p) => age >= p.start_age && (p.end_age === null || age <= p.end_age));
    const isPinnacleTransition = pinnacles.some((p) => p.end_age === age || (p.start_age === age && age > 0));
    if (isPinnacleTransition) {
      transCount += 1;
      contributors.push({ system: "NUM23", kind: "transformation", detail: `Chuyển giao Đỉnh cao (Pinnacle ${activePinnacle?.phase || ""})` });
    }
    if ([1, 3, 8].includes(personalYear)) {
      oppCount += 1;
      contributors.push({ system: "NUM23", kind: "opportunity", detail: `Personal Year ${personalYear} (Khởi tạo / Mở rộng)` });
    } else if ([4, 7].includes(personalYear)) {
      pressCount += 1;
      contributors.push({ system: "NUM23", kind: "pressure", detail: `Personal Year ${personalYear} (Củng cố cấu trúc / Nội soi)` });
    } else if ([5, 9].includes(personalYear)) {
      transCount += 1;
      contributors.push({ system: "NUM23", kind: "transformation", detail: `Personal Year ${personalYear} (Chuyển pha / Khép chu kỳ)` });
    }

    // 2. BaZi 10-Year Luck Pillar (Đại Vận)
    const lp = luckPillars.find((l) => age >= l.start_age && age <= l.end_age);
    if (lp) {
      if (lp.start_age === age) {
        transCount += 1;
        contributors.push({ system: "BAZI", kind: "transformation", detail: `Khởi Đại Vận ${lp.can_chi} (${lp.ten_god})` });
      }
      if (lp.favorable_alignment) {
        oppCount += 1;
        contributors.push({ system: "BAZI", kind: "opportunity", detail: `Đại Vận ${lp.can_chi} trợ Hỷ/Dụng thần` });
      }
      if (lp.clashes_day_branch) {
        pressCount += 1;
        transCount += 1;
        contributors.push({ system: "BAZI", kind: "pressure", detail: `Đại Vận ${lp.can_chi} Lục Xung Trụ Ngày` });
      }
    }

    // 3. Zi Wei 10-Year Major Cycle (Đại Hạn — when birth_time known)
    const zwc = ziWeiCycles.find((c) => age >= c.start_age && age <= c.end_age);
    if (zwc) {
      if (zwc.start_age === age) {
        transCount += 1;
        contributors.push({ system: "ZI_WEI", kind: "transformation", detail: `Chuyển Đại Hạn cung ${zwc.palace_name} (${zwc.earthly_branch})` });
      }
      const hasLocQuyenKhoa = zwc.transformations.some((t) => /Hóa Lộc|Hóa Quyền|Hóa Khoa/.test(t));
      const hasKy = zwc.transformations.some((t) => /Hóa Kỵ/.test(t));
      if (hasLocQuyenKhoa) {
        oppCount += 1;
        contributors.push({ system: "ZI_WEI", kind: "opportunity", detail: `Đại Hạn ${zwc.palace_name} hội Tứ Hóa cát` });
      }
      if (hasKy || zwc.has_tuan_or_triet) {
        pressCount += 1;
        contributors.push({ system: "ZI_WEI", kind: "pressure", detail: `Đại Hạn ${zwc.palace_name} gặp Hóa Kỵ / Tuần-Triệt` });
      }
    }

    // 4. Western Astrology Major Outer-Planet Transits
    const ageTransits = transitByAge.get(age) || [];
    for (const tr of ageTransits) {
      contributors.push({ system: "ASTROLOGY", kind: tr.kind, detail: tr.cycle });
      if (tr.kind === "opportunity") oppCount += 1;
      if (tr.kind === "pressure") pressCount += 1;
      if (tr.kind === "transformation") transCount += 1;
      if (tr.kind === "mission") missCount += 1;
    }

    // 5. Jyotish Vimshottari Mahadasha Transition & Ruler Theme
    const dasha = dashas.find((d) => age >= Math.floor(d.start_age) && age < Math.ceil(d.end_age));
    if (dasha) {
      if (Math.round(dasha.start_age) === age && age > 0) {
        transCount += 1;
        contributors.push({ system: "JYOTISH", kind: "transformation", detail: `Chuyển Vimshottari Mahadasha sang ${dasha.lord}` });
      }
      if (["Jupiter", "Venus"].includes(dasha.lord)) oppCount += 0.5;
      if (["Saturn", "Rahu"].includes(dasha.lord)) pressCount += 0.5;
      if (["Ketu", "Sun", "Jupiter"].includes(dasha.lord) && age >= 35) missCount += 0.5;
    }

    const uniqueSystems = new Set(contributors.map((c) => c.system));
    const convergenceLevel =
      uniqueSystems.size >= 3 ? "high_convergence" : uniqueSystems.size === 2 ? "moderate_convergence" : "single_system";

    if (oppCount >= 2.5 && uniqueSystems.size >= 2) peakWindows.push({ age, year: gregYear, systems: Array.from(uniqueSystems) });
    if (transCount >= 2 && uniqueSystems.size >= 2) transformationWindows.push({ age, year: gregYear, systems: Array.from(uniqueSystems) });
    if (pressCount >= 2 && uniqueSystems.size >= 2) pressureWindows.push({ age, year: gregYear, systems: Array.from(uniqueSystems) });
    if (missCount >= 1 || (activePinnacle?.phase === 3 && personalYear === 9)) {
      missionWindows.push({ age, year: gregYear, systems: Array.from(uniqueSystems) });
    }

    years.push({
      age,
      gregorian_year: gregYear,
      personal_year: personalYear,
      bazi_luck_pillar: lp ? lp.can_chi : null,
      zi_wei_major_palace: zwc ? zwc.palace_name : null,
      jyotish_mahadasha: dasha ? dasha.lord : null,
      opportunity_score: Number(oppCount.toFixed(2)),
      pressure_score: Number(pressCount.toFixed(2)),
      transformation_score: Number(transCount.toFixed(2)),
      convergence_level: convergenceLevel,
      contributing_systems: Array.from(uniqueSystems),
      signals: contributors,
    });
  }

  return {
    timeline_version: "2026.2.0-multi-system-real",
    pseudo_random_math_sin_used: false,
    birth_year: birthYear,
    years,
    peak_windows: peakWindows,
    transformation_windows: transformationWindows,
    pressure_windows: pressureWindows,
    mission_windows: missionWindows,
  };
}

/**
 * Calibrate Real Timeline 0–99 against user's actual historical life events.
 */
export function calibrateWithPastEvents({ timeline, pastEvents = [] }) {
  if (!Array.isArray(pastEvents) || pastEvents.length === 0) {
    return { status: "no_events_provided", event_count: 0, matched_count: 0, alignment_ratio: null, comparisons: [] };
  }
  const comparisons = [];
  let matched = 0;

  for (const ev of pastEvents) {
    const yearNum = Number(ev.year);
    const ageNum = Number.isInteger(ev.age) ? ev.age : yearNum - timeline.birth_year;
    const row = timeline.years.find((y) => y.age === ageNum);
    if (!row) continue;

    // Check +/- 1 year tolerance around major cycle boundaries
    const windowRows = timeline.years.filter((y) => Math.abs(y.age - ageNum) <= 1);
    const maxTrans = Math.max(...windowRows.map((r) => r.transformation_score));
    const maxOpp = Math.max(...windowRows.map((r) => r.opportunity_score));
    const maxPress = Math.max(...windowRows.map((r) => r.pressure_score));

    const cat = String(ev.category || "change").toLowerCase();
    let aligned = false;
    if (["crisis", "loss", "health", "challenge", "pressure"].includes(cat)) aligned = maxPress >= 1.5 || maxTrans >= 1.5;
    else if (["career_peak", "wealth", "breakthrough", "opportunity", "marriage"].includes(cat)) aligned = maxOpp >= 1.5 || maxTrans >= 1.5;
    else aligned = maxTrans >= 1.5 || maxOpp >= 1.5 || maxPress >= 1.5;

    if (aligned) matched += 1;
    comparisons.push({
      label: ev.label || ev.category,
      year: row.gregorian_year,
      age: ageNum,
      category: cat,
      aligned_within_1y: aligned,
      timeline_snapshot: {
        convergence_level: row.convergence_level,
        bazi_luck_pillar: row.bazi_luck_pillar,
        zi_wei_major_palace: row.zi_wei_major_palace,
        jyotish_mahadasha: row.jyotish_mahadasha,
        personal_year: row.personal_year,
        signals_count: row.signals.length,
      },
    });
  }

  return {
    status: "calibrated",
    event_count: comparisons.length,
    matched_count: matched,
    alignment_ratio: comparisons.length > 0 ? Number((matched / comparisons.length).toFixed(4)) : null,
    comparisons,
  };
}

/**
 * Full Multi-Method Synthesis ("Life Code Đúng Nghĩa"):
 * Executes shared Astro-Chrono Kernel + 12+ authentic adapters -> 12 Life Layers ->
 * Cross-Method Convergence -> Real Timeline 0–99 -> Event Calibration -> Deep Provenance Hash.
 */
export async function synthesizeFullLifeCode({
  fullName,
  birthDate,
  birthTime = null,
  timezone = "Asia/Ho_Chi_Minh",
  latitude = 21.0285,
  longitude = 105.8542,
  coordsProvided = false,
  gender = "male",
  digits = null,
  yPolicy = "auto",
  lifePathVariant = "all_digits",
  ipipResponses = null,
  resonanceScores = null,
  pastEvents = [],
  referenceDate = null,
}) {
  const astroCtx = buildAstroChronoContext({
    birthDate,
    birthTime,
    timezone,
    latitude,
    longitude,
    coordsProvided,
  });

  const birthYear = Number(birthDate.slice(0, 4));
  const birthMonth = Number(birthDate.slice(5, 7));
  const birthDay = Number(birthDate.slice(8, 10));

  // Execute all eligible adapters cleanly (ZERO fabricated data)
  const methods = {};
  methods.NUM23 = computeNUM23({ fullName, birthDate, yPolicy, lifePathVariant, referenceDate });
  methods.PSYCHO17 = computePsychomatrix17({ birthDate });
  methods.NAME_LINGUISTICS = computeNameLinguistics({ fullName });
  methods.BAT_CUC = computeBatCucLinhSo({ digits: digits || birthDate.replace(/\D/g, ""), label: digits ? "user_digits" : "birth_date_digits" });
  methods.TAIL80 = computeTail80({ digits: digits || birthDate.replace(/\D/g, "") });
  methods.MAYAN = computeMayanKin({ birthDate });
  methods.FENGSHUI = computeFengShui({ birthYear, gender });

  if (astroCtx.status !== "dst_gap") {
    methods.BAZI = computeBaZi({ birthDate, birthTime, timezone, latitude, longitude, gender, astroContext: astroCtx });
    methods.ZI_WEI = computeZiWei({ birthDate, birthTime, timezone, gender, astroContext: astroCtx });
    methods.ASTROLOGY = computeWesternAstrology({ birthDate, birthTime, timezone, latitude, longitude, coordsProvided, astroContext: astroCtx });
    methods.JYOTISH = computeJyotish({ birthDate, birthTime, timezone, latitude, longitude, coordsProvided, astroContext: astroCtx });
    methods.HUMAN_DESIGN = computeHumanDesign({ birthDate, birthTime, timezone, astroContext: astroCtx });
    methods.QI_MEN = computeQiMen({ birthDate, birthTime, timezone, astroContext: astroCtx });
  }

  if (ipipResponses) {
    methods.PSYCHOMETRICS_IPIP = computeIpipBigFive({ responses: ipipResponses });
  }
  if (resonanceScores) {
    methods.RESONANCE_12 = computeResonance12({ scores: resonanceScores });
  }

  // Build 12 Life Layers coverage & ontology summary (NO fabricated scores for missing layers!)
  const layers = {
    chrono_code: {
      status: methods.BAZI ? "available" : "missing",
      weight: TWELVE_LAYER_WEIGHTS.chrono_code,
      sources: ["CAL-TERMS", "BAZI", "ASTROLOGY", "JYOTISH"],
      key_signals: methods.BAZI
        ? [
            `DayMaster:${methods.BAZI.day_master.stem}(${methods.BAZI.day_master.element}/${methods.BAZI.day_master.strength})`,
            `Sun:${methods.ASTROLOGY?.big_three?.sun || "N/A"}`,
            `Nakshatra:${methods.JYOTISH?.janma_nakshatra?.name || "N/A"}`,
          ]
        : [],
    },
    name_code: {
      status: "available",
      weight: TWELVE_LAYER_WEIGHTS.name_code,
      sources: ["NUM23", "NAME_LINGUISTICS"],
      key_signals: [
        `Destiny:${methods.NUM23.components.destiny_expression}`,
        `ToneBalance:${methods.NAME_LINGUISTICS.summary.tone_balance}`,
      ],
    },
    birth_matrix: {
      status: "available",
      weight: TWELVE_LAYER_WEIGHTS.birth_matrix,
      sources: ["NUM23", "PSYCHO17", "ZI_WEI", "HUMAN_DESIGN"],
      key_signals: [
        `LifePath:${methods.NUM23.components.life_path}`,
        `ZiWei:${methods.ZI_WEI?.menh_cung?.primary_star || methods.ZI_WEI?.status || "missing"}`,
        `HD:${methods.HUMAN_DESIGN?.energy_type || "missing"}/${methods.HUMAN_DESIGN?.profile_code || ""}`,
      ],
    },
    face_code: { status: "missing_optional_level7", weight: TWELVE_LAYER_WEIGHTS.face_code, sources: [], key_signals: [] },
    hand_code: { status: "missing_optional_level7", weight: TWELVE_LAYER_WEIGHTS.hand_code, sources: [], key_signals: [] },
    foot_code: { status: "missing_optional_level7", weight: TWELVE_LAYER_WEIGHTS.foot_code, sources: [], key_signals: [] },
    behavior_code: {
      status: methods.PSYCHOMETRICS_IPIP ? "available_empirical" : "missing",
      weight: TWELVE_LAYER_WEIGHTS.behavior_code,
      sources: methods.PSYCHOMETRICS_IPIP ? ["PSYCHOMETRICS_IPIP"] : [],
      key_signals: methods.PSYCHOMETRICS_IPIP
        ? Object.entries(methods.PSYCHOMETRICS_IPIP.traits).map(([k, v]) => `${k}:${v.mean_1_to_5 ?? "null"}`)
        : [],
    },
    social_fate_code: {
      status: methods.FENGSHUI ? "partial_symbolic" : "missing",
      weight: TWELVE_LAYER_WEIGHTS.social_fate_code,
      sources: ["FENGSHUI", "MAYAN"],
      key_signals: [`Kua:${methods.FENGSHUI.ba_zhai.kua_number}(${methods.FENGSHUI.ba_zhai.group})`, `MayanKin:${methods.MAYAN.kin}`],
    },
    relationship_code: {
      status: methods.HUMAN_DESIGN ? "partial_symbolic" : "missing",
      weight: TWELVE_LAYER_WEIGHTS.relationship_code,
      sources: ["HUMAN_DESIGN", "ASTROLOGY"],
      key_signals: methods.HUMAN_DESIGN?.inner_authority ? [`Authority:${methods.HUMAN_DESIGN.inner_authority}`] : [],
    },
    wealth_code: {
      status: methods.BAT_CUC ? "partial_symbolic" : "missing",
      weight: TWELVE_LAYER_WEIGHTS.wealth_code,
      sources: ["BAT_CUC", "TAIL80", "BAZI"],
      key_signals: [`BCLC_Coverage:${methods.BAT_CUC.summary.strict_coverage}`, `Tail80:${methods.TAIL80.index_80}(${methods.TAIL80.polarity})`],
    },
    health_risk_code: {
      status: methods.RESONANCE_12 ? "available_self_reported" : "missing",
      weight: TWELVE_LAYER_WEIGHTS.health_risk_code,
      sources: methods.RESONANCE_12 ? ["RESONANCE_12"] : [],
      key_signals: methods.RESONANCE_12 ? [`ResonanceMean:${methods.RESONANCE_12.mean_score}`] : [],
    },
    mission_code: {
      status: "available",
      weight: TWELVE_LAYER_WEIGHTS.mission_code,
      sources: ["NUM23", "MAYAN", "HUMAN_DESIGN"],
      key_signals: [
        `Maturity:${methods.NUM23.components.maturity_number}`,
        `MayanWavespell:${methods.MAYAN.wavespell}`,
        ...(methods.HUMAN_DESIGN?.incarnation_cross_gates
          ? [`HD_Cross:${methods.HUMAN_DESIGN.incarnation_cross_gates.personality_sun}/${methods.HUMAN_DESIGN.incarnation_cross_gates.personality_earth}`]
          : []),
      ],
    },
  };

  // Compute exact data coverage from valid available layers
  let validWeight = 0;
  for (const layer of Object.values(layers)) {
    if (layer.status.startsWith("available") || layer.status.startsWith("partial")) {
      validWeight += layer.weight;
    }
  }
  const dataCoverage = Number(validWeight.toFixed(4));
  const coverageStatus = dataCoverage < 0.25 ? "insufficient" : dataCoverage < 0.55 ? "partial" : dataCoverage < 0.8 ? "strong" : "full";

  // Build Real Multi-System Timeline 0–99
  const timeline = buildRealTimeline0to99({
    birthYear,
    birthMonth,
    birthDay,
    num23: methods.NUM23,
    bazi: methods.BAZI,
    ziWei: methods.ZI_WEI,
    astrology: methods.ASTROLOGY,
    jyotish: methods.JYOTISH,
  });

  // Calibrate with historical past events if provided
  const calibration = calibrateWithPastEvents({ timeline, pastEvents });

  // Cross-Method Convergence & Divergence Summary
  const convergenceNotes = [];
  const divergenceNotes = [];
  if (methods.BAZI && methods.ASTROLOGY) {
    const baziEl = methods.BAZI.day_master.element;
    const astroEl = methods.ASTROLOGY.placements.SUN.element;
    convergenceNotes.push(`Bát Tự Nhật Chủ ${methods.BAZI.day_master.stem} (${baziEl}) đối chiếu Mặt Trời Chiêm Tinh ${methods.ASTROLOGY.big_three.sun} (${astroEl}).`);
  }
  if (!astroCtx.time_known) {
    divergenceNotes.push("Thiếu giờ sinh: Trụ Giờ Bát Tự, 12 Cung Tử Vi, Cung Mọc Chiêm Tinh và Lagna Jyotish được giữ trống (không tự bịa).");
  }
  if (methods.NUM23.components.life_path_variants.all_digits.value !== methods.NUM23.components.life_path_variants.reduced_components.value) {
    divergenceNotes.push(
      `NUM23 có 2 biến thể Đường Đời khác nhau: all_digits=${methods.NUM23.components.life_path_variants.all_digits.value} vs reduced_components=${methods.NUM23.components.life_path_variants.reduced_components.value}.`
    );
  }

  const executedAt = new Date().toISOString();
  const provenanceHash = await computeProvenanceHash({
    schema: "lifecode.synthesis.v2",
    input: { fullName, birthDate, birthTime, timezone, gender, digits, yPolicy, lifePathVariant },
    methods_executed: Object.keys(methods).sort(),
    data_coverage: dataCoverage,
  });

  return {
    synthesis_version: "2026.2.0-unified",
    executed_at: executedAt,
    provenance_hash: provenanceHash,
    astro_chrono_context: {
      kernel_version: astroCtx.kernel_version,
      status: astroCtx.status,
      time_known: astroCtx.time_known,
      lunar: astroCtx.lunar,
      solar_term: astroCtx.solar_terms?.current_term?.name_vi || null,
      true_solar_time: astroCtx.true_solar_time,
    },
    data_coverage: dataCoverage,
    coverage_status: coverageStatus,
    layers,
    convergence_summary: {
      methods_executed_count: Object.keys(methods).length,
      methods_executed: Object.keys(methods),
      convergence_notes: convergenceNotes,
      divergence_notes: divergenceNotes,
    },
    methods,
    timeline_0_99: timeline,
    event_calibration: calibration,
  };
}

/**
 * K18 — Multi-Subject Relationship Synastry (compares 2 subjects across BaZi, Astrology, HD & NUM23).
 */
export async function computeMultiSubjectSynastry({ subjectA, subjectB }) {
  const synA = await synthesizeFullLifeCode(subjectA);
  const synB = await synthesizeFullLifeCode(subjectB);

  const signals = [];
  // 1. BaZi Day Branch & Element Comparison
  if (synA.methods.BAZI && synB.methods.BAZI) {
    const dmA = synA.methods.BAZI.day_master;
    const dmB = synB.methods.BAZI.day_master;
    signals.push({
      system: "BAZI",
      summary: `Nhật Chủ ${dmA.stem} (${dmA.element}) × ${dmB.stem} (${dmB.element})`,
      complementary: dmA.favorable_elements.includes(dmB.element) || dmB.favorable_elements.includes(dmA.element),
    });
  }

  // 2. Western Astrology Sun-Moon Element Resonance
  if (synA.methods.ASTROLOGY && synB.methods.ASTROLOGY) {
    const sunA = synA.methods.ASTROLOGY.placements.SUN;
    const sunB = synB.methods.ASTROLOGY.placements.SUN;
    const compatibleElements =
      sunA.element === sunB.element ||
      (["Fire", "Air"].includes(sunA.element) && ["Fire", "Air"].includes(sunB.element)) ||
      (["Earth", "Water"].includes(sunA.element) && ["Earth", "Water"].includes(sunB.element));
    signals.push({
      system: "ASTROLOGY",
      summary: `Mặt Trời ${sunA.sign_vi} (${sunA.element}) × ${sunB.sign_vi} (${sunB.element})`,
      complementary: compatibleElements,
    });
  }

  // 3. Human Design Composite Channels (Electromagnetic bridging gates!)
  if (synA.methods.HUMAN_DESIGN?.active_gates && synB.methods.HUMAN_DESIGN?.active_gates) {
    const sharedGates = synA.methods.HUMAN_DESIGN.active_gates.filter((g) => synB.methods.HUMAN_DESIGN.active_gates.includes(g));
    signals.push({
      system: "HUMAN_DESIGN",
      summary: `${synA.methods.HUMAN_DESIGN.energy_type} × ${synB.methods.HUMAN_DESIGN.energy_type} (${sharedGates.length} cổng cộng hưởng chung)`,
      shared_gates: sharedGates,
    });
  }

  // 4. NUM23 Life Path Bridge
  const lpDiff = Math.abs(synA.methods.NUM23.components.life_path_root - synB.methods.NUM23.components.life_path_root);
  signals.push({
    system: "NUM23",
    summary: `Life Path ${synA.methods.NUM23.components.life_path} × ${synB.methods.NUM23.components.life_path} (khoảng cách trục: ${lpDiff})`,
    axis_distance: lpDiff,
  });

  return {
    synastry_version: "2026.2.0",
    disclaimer: "Phân tích cấu trúc tương tác đa hệ để gợi mở đối thoại — không dùng để kết luận hợp/khắc tuyệt đối hay chấm điểm tuyển dụng.",
    subject_a: { name: subjectA.fullName, provenance_hash: synA.provenance_hash },
    subject_b: { name: subjectB.fullName, provenance_hash: synB.provenance_hash },
    cross_system_signals: signals,
  };
}
