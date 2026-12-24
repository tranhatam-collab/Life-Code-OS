// ==============================================================================
// Method Core 03: Bat Cuc Linh So Canonical Adapter (LOCK-04 Compliant)
// Strictly separates base 64 pairs (`strict_adjacent`) from diagnostic 0/5 bridges.
// NEVER deletes digits via `/5/g` and NEVER inflates strict coverage with bridges.
// ==============================================================================

export const STAR_DEFINITIONS = Object.freeze({
  SINH_KHI: {
    name_vi: "Sinh Khí",
    type: "auspicious",
    description: "Quý nhân, kết nối xã hội, sinh lực tích cực",
    pairs: { 14: 1, 41: 1, 67: 2, 76: 2, 39: 3, 93: 3, 28: 4, 82: 4 },
  },
  DIEN_NIEN: {
    name_vi: "Diên Niên",
    type: "auspicious",
    description: "Tổ chức, trách nhiệm, lãnh đạo, tính kỷ luật",
    pairs: { 19: 1, 91: 1, 78: 2, 87: 2, 34: 3, 43: 3, 26: 4, 62: 4 },
  },
  THIEN_Y: {
    name_vi: "Thiên Y",
    type: "auspicious",
    description: "Tài chính chính đạo, trí tuệ, sự chín chắn",
    pairs: { 13: 1, 31: 1, 68: 2, 86: 2, 49: 3, 94: 3, 27: 4, 72: 4 },
  },
  PHUC_VI: {
    name_vi: "Phục Vị",
    type: "auspicious",
    description: "Tích lũy, bền bỉ, chờ thời, ổn định",
    pairs: { 11: 1, 22: 1, 88: 2, 99: 2, 66: 3, 77: 3, 33: 4, 44: 4 },
  },
  TUYET_MENH: {
    name_vi: "Tuyệt Mệnh",
    type: "inauspicious",
    description: "Biến động cực đoan, mạo hiểm cao, quyết đoán sắc bén",
    pairs: { 12: 1, 21: 1, 69: 2, 96: 2, 48: 3, 84: 3, 37: 4, 73: 4 },
  },
  HOA_HAI: {
    name_vi: "Họa Hại",
    type: "inauspicious",
    description: "Khẩu tài, tranh luận, dễ hao tổn năng lượng vì lời nói",
    pairs: { 17: 1, 71: 1, 89: 2, 98: 2, 46: 3, 64: 3, 23: 4, 32: 4 },
  },
  LUC_SAT: {
    name_vi: "Lục Sát",
    type: "inauspicious",
    description: "Cảm xúc tinh tế, nhạy cảm, dễ phân tâm quan hệ",
    pairs: { 16: 1, 61: 1, 47: 2, 74: 2, 38: 3, 83: 3, 29: 4, 92: 4 },
  },
  NGU_QUY: {
    name_vi: "Ngũ Quỷ",
    type: "inauspicious",
    description: "Tư duy đột phá, biến hóa nhanh, thiếu tính ổn định dài hạn",
    pairs: { 18: 1, 81: 1, 79: 2, 97: 2, 36: 3, 63: 3, 24: 4, 42: 4 },
  },
});

const PAIR_LOOKUP = Object.create(null);
for (const [starKey, def] of Object.entries(STAR_DEFINITIONS)) {
  for (const [pairStr, tier] of Object.entries(def.pairs)) {
    PAIR_LOOKUP[pairStr] = Object.freeze({
      star_key: starKey,
      star_name: def.name_vi,
      type: def.type,
      table_tier: tier,
      description: def.description,
    });
  }
}

export function computeBatCucLinhSo({ digits, label = "generic_sequence" }) {
  if (!digits || typeof digits !== "string") {
    throw new Error("digits string is required");
  }
  const cleanDigits = digits.replace(/\D/g, "");
  if (cleanDigits.length < 2) {
    throw new Error(`digits must contain at least 2 numeric characters: received "${digits}"`);
  }

  const segments = [];
  const diagnosticBridges = [];
  const transitions = [];
  const starCounts = {
    SINH_KHI: 0,
    DIEN_NIEN: 0,
    THIEN_Y: 0,
    PHUC_VI: 0,
    TUYET_MENH: 0,
    HOA_HAI: 0,
    LUC_SAT: 0,
    NGU_QUY: 0,
    UNRESOLVED_MODIFIER: 0,
  };

  let auspiciousCount = 0;
  let inauspiciousCount = 0;
  let unresolvedCount = 0;

  // 1. Strict adjacent sliding window: exactly n-1 pairs, NEVER inflated by 0/5 bridges (LOCK-04)
  for (let i = 0; i < cleanDigits.length - 1; i++) {
    const d1 = cleanDigits[i];
    const d2 = cleanDigits[i + 1];
    const rawSpan = cleanDigits.slice(i, i + 2);
    const matched = PAIR_LOOKUP[rawSpan];

    if (matched) {
      segments.push({
        pair_index: i,
        start_index: i,
        end_index: i + 2,
        raw_span: rawSpan,
        star_key: matched.star_key,
        star_name: matched.star_name,
        energy_type: matched.type,
        table_tier: matched.table_tier,
        status: "resolved_base_64",
        modifier: null,
      });
      starCounts[matched.star_key] += 1;
      if (matched.type === "auspicious") auspiciousCount += 1;
      else inauspiciousCount += 1;
    } else {
      const has0 = rawSpan.includes("0");
      const has5 = rawSpan.includes("5");
      const modifier = has0 && has5 ? "amplified_latent" : has5 ? "amplified" : "latent";
      const modifierDetail = has0 && has5 ? "contains_0_and_5" : has5 ? "amplified_5" : "latent_0";
      segments.push({
        pair_index: i,
        start_index: i,
        end_index: i + 2,
        raw_span: rawSpan,
        star_key: null,
        star_name: "Chưa giải (chứa 0/5)",
        energy_type: "unresolved",
        table_tier: null,
        status: "unresolved_0_5",
        modifier,
        modifier_detail: modifierDetail,
      });
      starCounts.UNRESOLVED_MODIFIER += 1;
      unresolvedCount += 1;
    }

    // 2. Diagnostic single 0/5 bridge table (SEPARATE from strict counts & coverage — LOCK-04)
    if ((d2 === "0" || d2 === "5") && i + 2 < cleanDigits.length) {
      const d3 = cleanDigits[i + 2];
      const bridgePair = `${d1}${d3}`;
      const bridged = PAIR_LOOKUP[bridgePair];
      if (bridged) {
        diagnosticBridges.push({
          start_index: i,
          end_index: i + 3,
          raw_span: cleanDigits.slice(i, i + 3),
          bridged_pair: bridgePair,
          mediator_digit: d2,
          star_key: bridged.star_key,
          star_name: bridged.star_name,
          energy_type: bridged.type,
          policy: "bridge_single_0_5_diagnostic_only",
        });
      }
    }
  }

  // 3. Three-digit transitions (n - 2 transitions)
  for (let i = 0; i < segments.length - 1; i++) {
    transitions.push({
      start_index: i,
      end_index: i + 3,
      raw_span: cleanDigits.slice(i, i + 3),
      from_star: segments[i].star_key,
      to_star: segments[i + 1].star_key,
    });
  }

  const totalPairs = segments.length;
  const resolvedPairs = auspiciousCount + inauspiciousCount;
  const strictCoverage = totalPairs > 0 ? Number((resolvedPairs / totalPairs).toFixed(4)) : 0;
  const energyBalanceRatio = resolvedPairs > 0 ? Number((auspiciousCount / resolvedPairs).toFixed(4)) : null;

  return {
    method_id: "BAT_CUC",
    method_version: "2026.2.0-lock04",
    label,
    provenance: {
      input_digits: cleanDigits,
      total_digits: cleanDigits.length,
      ban_global_5_strip: true,
      bridge_excluded_from_coverage: true,
      policy_id: "LOCK-04-STRICT-64",
    },
    summary: {
      total_segments: totalPairs,
      resolved_base_pairs: resolvedPairs,
      unresolved_0_5_pairs: unresolvedCount,
      strict_coverage: strictCoverage,
      auspicious_count: auspiciousCount,
      inauspicious_count: inauspiciousCount,
      energy_balance_ratio: energyBalanceRatio,
      dominant_energy:
        energyBalanceRatio === null
          ? "unresolved"
          : auspiciousCount >= inauspiciousCount
            ? "auspicious"
            : "inauspicious",
      ending_pair: segments[segments.length - 1] || null,
      star_distribution: starCounts,
      diagnostic_bridge_count: diagnosticBridges.length,
    },
    segments,
    transitions,
    diagnostic_bridges: diagnosticBridges,
  };
}
