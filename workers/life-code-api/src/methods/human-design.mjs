// ==============================================================================
// Method Core 07: Human Design & Gene Keys — True Astronomical Graph Engine (K15)
// Powered by Astro-Chrono Kernel (VSOP87 13-body Ephemeris at Birth + 88° Solar
// Arc Design timestamp). Maps exact longitudes -> 64 I Ching Gates (starting at
// Gate 41 = 302.0° Tropical) -> 36 Channels -> 9 Centers -> Graph BFS derivation
// of Type, Strategy, Inner Authority, Definition, Profile, Incarnation Cross,
// and Gene Keys Hologenetic Sequences. ZERO fake hash mocks.
// Note: Uses original Life Code OS HNH terminology for interpretive descriptions.
// ==============================================================================

import {
  buildAstroChronoContext,
  computePlanetaryEphemeris,
  findDesignTime88Deg,
  normalizeDeg,
} from "../kernels/astro-chrono-kernel.mjs";

// Authentic 64-Gate Rave Mandala sequence starting at 2°00' Aquarius (302.0° Tropical)
export const MANDALA_64_GATES = Object.freeze([
  41, 19, 13, 49, 30, 55, 37, 63, 22, 36, 25, 17, 21, 51, 42, 3,
  27, 24, 2, 23, 8, 20, 16, 35, 45, 12, 15, 52, 39, 53, 62, 56,
  31, 33, 7, 4, 29, 59, 40, 64, 47, 6, 46, 18, 48, 57, 32, 50,
  28, 44, 1, 43, 14, 34, 9, 5, 26, 11, 10, 58, 38, 54, 61, 60,
]);

// Authentic 36 Channels connecting the 9 Centers
export const CHANNELS_36 = Object.freeze([
  [64, 47, "HEAD", "AJNA"], [61, 24, "HEAD", "AJNA"], [63, 4, "HEAD", "AJNA"],
  [17, 62, "AJNA", "THROAT"], [43, 23, "AJNA", "THROAT"], [11, 56, "AJNA", "THROAT"],
  [16, 48, "THROAT", "SPLEEN"], [20, 57, "THROAT", "SPLEEN"],
  [20, 34, "THROAT", "SACRAL"], [20, 10, "THROAT", "G"],
  [31, 7, "THROAT", "G"], [8, 1, "THROAT", "G"], [33, 13, "THROAT", "G"],
  [45, 21, "THROAT", "HEART"],
  [35, 36, "THROAT", "SOLAR_PLEXUS"], [12, 22, "THROAT", "SOLAR_PLEXUS"],
  [10, 57, "G", "SPLEEN"], [10, 34, "G", "SACRAL"],
  [25, 51, "G", "HEART"],
  [15, 5, "G", "SACRAL"], [2, 14, "G", "SACRAL"], [46, 29, "G", "SACRAL"],
  [26, 44, "HEART", "SPLEEN"], [40, 37, "HEART", "SOLAR_PLEXUS"],
  [57, 34, "SPLEEN", "SACRAL"], [50, 27, "SPLEEN", "SACRAL"],
  [48, 16, "SPLEEN", "THROAT"], // covered above, deduplicated below
  [32, 54, "SPLEEN", "ROOT"], [28, 38, "SPLEEN", "ROOT"], [18, 58, "SPLEEN", "ROOT"],
  [59, 6, "SACRAL", "SOLAR_PLEXUS"],
  [42, 53, "SACRAL", "ROOT"], [3, 60, "SACRAL", "ROOT"], [9, 52, "SACRAL", "ROOT"],
  [55, 39, "SOLAR_PLEXUS", "ROOT"], [30, 41, "SOLAR_PLEXUS", "ROOT"], [49, 19, "SOLAR_PLEXUS", "ROOT"],
]).filter((ch, idx, arr) => {
  const key = [Math.min(ch[0], ch[1]), Math.max(ch[0], ch[1])].join("-");
  return arr.findIndex((x) => [Math.min(x[0], x[1]), Math.max(x[0], x[1])].join("-") === key) === idx;
});

const MOTOR_CENTERS = new Set(["SACRAL", "SOLAR_PLEXUS", "HEART", "ROOT"]);
const HD_BODIES = [
  "SUN", "EARTH", "NORTH_NODE", "SOUTH_NODE", "MOON",
  "MERCURY", "VENUS", "MARS", "JUPITER", "SATURN", "URANUS", "NEPTUNE", "PLUTO",
];

const STRATEGY_BY_TYPE = Object.freeze({
  "Generator": { strategy: "To Respond", signature: "Satisfaction", not_self: "Frustration" },
  "Manifesting Generator": { strategy: "To Respond then Inform", signature: "Satisfaction & Peace", not_self: "Frustration & Anger" },
  "Projector": { strategy: "Wait for Recognition & Invitation", signature: "Success", not_self: "Bitterness" },
  "Manifestor": { strategy: "To Inform Before Acting", signature: "Peace", not_self: "Anger" },
  "Reflector": { strategy: "Wait a Full Lunar Cycle (~28.5 days)", signature: "Surprise", not_self: "Disappointment" },
});

const PROFILE_LABELS = Object.freeze({
  "1/3": "1/3 Nghiên cứu & Thử nghiệm thực tế",
  "1/4": "1/4 Nghiên cứu & Kết nối mạng lưới",
  "2/4": "2/4 Tài năng tự nhiên & Cộng đồng",
  "2/5": "2/5 Tài năng tự nhiên & Giải pháp thực tiễn",
  "3/5": "3/5 Thử nghiệm & Khai mở giải pháp",
  "3/6": "3/6 Thử nghiệm & Hình mẫu trưởng thành",
  "4/6": "4/6 Kết nối cộng đồng & Hình mẫu",
  "4/1": "4/1 Kết nối & Nền tảng vững chắc",
  "5/1": "5/1 Giải pháp & Nghiên cứu chiều sâu",
  "5/2": "5/2 Giải pháp & Tài năng tự nhiên",
  "6/2": "6/2 Hình mẫu & Tài năng tự nhiên",
  "6/3": "6/3 Hình mẫu & Thử nghiệm tiên phong",
});

export function longitudeToGateLine(tropicalLonDeg) {
  // Mandala offset: 302.0° = Gate 41 Line 1 (start of Rave New Year)
  const shifted = normalizeDeg(tropicalLonDeg - 302.0);
  const gateSpan = 360.0 / 64.0; // 5.625°
  const lineSpan = gateSpan / 6.0; // 0.9375°
  const gateIdx = Math.floor(shifted / gateSpan) % 64;
  const rem = shifted - gateIdx * gateSpan;
  const line = Math.floor(rem / lineSpan) + 1; // 1..6
  const color = (Math.floor((rem - (line - 1) * lineSpan) / (lineSpan / 6.0)) % 6) + 1;
  return {
    gate: MANDALA_64_GATES[gateIdx],
    line: Math.min(6, Math.max(1, line)),
    color,
    notation: `${MANDALA_64_GATES[gateIdx]}.${Math.min(6, Math.max(1, line))}`,
  };
}

function buildGraphAnalysis(activeGatesSet) {
  const definedChannels = [];
  const definedCenters = new Set();
  const adj = new Map();

  const link = (a, b) => {
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a).add(b);
    adj.get(b).add(a);
  };

  for (const [g1, g2, c1, c2] of CHANNELS_36) {
    if (activeGatesSet.has(g1) && activeGatesSet.has(g2)) {
      definedChannels.push({ channel: `${g1}-${g2}`, gates: [g1, g2], centers: [c1, c2] });
      definedCenters.add(c1);
      definedCenters.add(c2);
      link(c1, c2);
    }
  }

  // BFS reachability helper
  const isConnected = (start, target) => {
    if (!definedCenters.has(start) || !definedCenters.has(target)) return false;
    if (start === target) return true;
    const visited = new Set([start]);
    const queue = [start];
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const next of adj.get(cur) || []) {
        if (next === target) return true;
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    return false;
  };

  // Connected components count -> Definition
  const visitedAll = new Set();
  let components = 0;
  for (const center of definedCenters) {
    if (visitedAll.has(center)) continue;
    components += 1;
    const q = [center];
    visitedAll.add(center);
    while (q.length > 0) {
      const cur = q.shift();
      for (const next of adj.get(cur) || []) {
        if (!visitedAll.has(next)) {
          visitedAll.add(next);
          q.push(next);
        }
      }
    }
  }

  const definitionNames = {
    0: "No Definition (Reflector)",
    1: "Single Definition",
    2: "Split Definition",
    3: "Triple Split Definition",
    4: "Quadruple Split Definition",
  };

  const motorToThroat =
    definedCenters.has("THROAT") &&
    Array.from(MOTOR_CENTERS).some((m) => definedCenters.has(m) && isConnected(m, "THROAT"));

  // Exact Type derivation (mathematically guaranteed consistent!)
  let energyType;
  if (definedCenters.size === 0) {
    energyType = "Reflector";
  } else if (definedCenters.has("SACRAL")) {
    energyType = motorToThroat ? "Manifesting Generator" : "Generator";
  } else if (motorToThroat) {
    energyType = "Manifestor";
  } else {
    energyType = "Projector";
  }

  // Exact Inner Authority hierarchy
  let innerAuthority;
  if (definedCenters.has("SOLAR_PLEXUS")) {
    innerAuthority = "Emotional (Solar Plexus)";
  } else if (definedCenters.has("SACRAL")) {
    innerAuthority = "Sacral";
  } else if (definedCenters.has("SPLEEN")) {
    innerAuthority = "Splenic";
  } else if (definedCenters.has("HEART")) {
    innerAuthority = isConnected("HEART", "THROAT") ? "Ego Manifested" : "Ego Projected";
  } else if (definedCenters.has("G") && isConnected("G", "THROAT")) {
    innerAuthority = "Self-Projected (G-Center)";
  } else if (definedCenters.size > 0) {
    innerAuthority = "Mental / Environmental (Sounding Board)";
  } else {
    innerAuthority = "Lunar (No Inner Authority — 28.5-day Cycle)";
  }

  return {
    energyType,
    innerAuthority,
    definition: definitionNames[components] || `${components}-Split Definition`,
    defined_centers: Array.from(definedCenters).sort(),
    defined_channels: definedChannels,
    motor_to_throat: motorToThroat,
  };
}

/**
 * Compute authentic Human Design BodyGraph & Gene Keys Hologenetic Profile.
 */
export function computeHumanDesign({
  birthDate,
  birthTime = null,
  timezone = "Asia/Ho_Chi_Minh",
  foldChoice = null,
  astroContext = null,
}) {
  const ctx =
    astroContext ||
    buildAstroChronoContext({
      birthDate,
      birthTime,
      timezone,
      foldChoice: foldChoice === 1 ? 1 : 0,
    });

  if (ctx.civil.status === "dst_gap") {
    return {
      method_id: "HUMAN_DESIGN",
      method_version: "2026.2.0-vsop87",
      status: "unresolved_dst_gap",
      reason: ctx.civil.reason,
      utc_candidates: [],
    };
  }
  if (ctx.civil.status === "dst_fold" && foldChoice !== 0 && foldChoice !== 1) {
    return {
      method_id: "HUMAN_DESIGN",
      method_version: "2026.2.0-vsop87",
      status: "ambiguous_dst_fold",
      reason: ctx.civil.reason,
      utc_candidates: ctx.civil.candidates,
    };
  }

  const birthUtc = new Date(ctx.civil.utc_ms || ctx.civil.reference_noon_utc);
  const personalityEph = ctx.ephemeris || computePlanetaryEphemeris(birthUtc);
  const designTime = findDesignTime88Deg(birthUtc);
  const designEph = computePlanetaryEphemeris(designTime.design_utc_date);

  const personalityGates = {};
  const designGates = {};
  const activeGatesSet = new Set();

  for (const bodyKey of HD_BODIES) {
    const pLon = personalityEph.planets[bodyKey].tropical_lon;
    const dLon = designEph.planets[bodyKey].tropical_lon;
    const pGL = longitudeToGateLine(pLon);
    const dGL = longitudeToGateLine(dLon);
    personalityGates[bodyKey] = { ...pGL, tropical_lon: pLon };
    designGates[bodyKey] = { ...dGL, tropical_lon: dLon };
    activeGatesSet.add(pGL.gate);
    activeGatesSet.add(dGL.gate);
  }

  const graph = buildGraphAnalysis(activeGatesSet);
  const profileKey = `${personalityGates.SUN.line}/${designGates.SUN.line}`;
  const strat = STRATEGY_BY_TYPE[graph.energyType];

  // Gene Keys Hologenetic Profile (exact astronomical mapping; original HNH labels)
  const geneKeys = {
    activation_sequence: {
      lifes_work: personalityGates.SUN.notation,
      evolution: personalityGates.EARTH.notation,
      radiance: designGates.SUN.notation,
      purpose: designGates.EARTH.notation,
    },
    venus_sequence: {
      attraction: designGates.MOON.notation,
      iq: personalityGates.VENUS.notation,
      eq: personalityGates.MARS.notation,
      sq: designGates.VENUS.notation,
    },
    pearl_sequence: {
      vocation: designGates.MARS.notation,
      culture: designGates.JUPITER.notation,
      pearl: personalityGates.JUPITER.notation,
    },
  };

  return {
    method_id: "HUMAN_DESIGN",
    method_version: "2026.2.0-vsop87",
    provenance: {
      kernel_version: ctx.kernel_version,
      birth_utc_iso: birthUtc.toISOString(),
      design_utc_iso: designTime.design_utc_iso,
      birth_sun_lon: designTime.birth_sun_lon,
      design_sun_lon: designTime.design_sun_lon,
      time_known: ctx.time_known,
      copyright_notice: "Computed from open astronomical ephemeris + 64-hexagram wheel; interpretive text is original Life Code OS HNH taxonomy.",
    },
    energy_type: graph.energyType,
    strategy: strat.strategy,
    inner_authority: graph.innerAuthority,
    definition: graph.definition,
    profile_code: profileKey,
    profile: PROFILE_LABELS[profileKey] || profileKey,
    signature: strat.signature,
    not_self_theme: strat.not_self,
    incarnation_cross_gates: {
      personality_sun: personalityGates.SUN.gate,
      personality_earth: personalityGates.EARTH.gate,
      design_sun: designGates.SUN.gate,
      design_earth: designGates.EARTH.gate,
    },
    defined_centers: graph.defined_centers,
    defined_channels: graph.defined_channels,
    active_gates: Array.from(activeGatesSet).sort((a, b) => a - b),
    activations: {
      personality: personalityGates,
      design: designGates,
    },
    gene_keys_profile: geneKeys,
  };
}
