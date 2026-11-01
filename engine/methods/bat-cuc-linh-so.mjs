// ==============================================================================
// Method Core 03: Bat Cuc Linh So Canonical Adapter
// Addresses AF-12 (Closes V2-AUD-04: Ban global /5/g replace, preserve 0/5 and spans)
// ==============================================================================

export const STAR_DEFINITIONS = {
  SINH_KHI: {
    name_vi: "Sinh Khí",
    type: "auspicious",
    description: "Tài vận, quý nhân phù trợ, sức sống dồi dào",
    pairs: {
      14: 1, 41: 1,
      67: 2, 76: 2,
      39: 3, 93: 3,
      28: 4, 82: 4,
    },
  },
  DIEN_NIEN: {
    name_vi: "Diên Niên",
    type: "auspicious",
    description: "Sự nghiệp vững chắc, lãnh đạo, gia đạo bình an",
    pairs: {
      19: 1, 91: 1,
      78: 2, 87: 2,
      34: 3, 43: 3,
      26: 4, 62: 4,
    },
  },
  THIEN_Y: {
    name_vi: "Thiên Y",
    type: "auspicious",
    description: "Tài lộc chính tông, sức khỏe, trí tuệ",
    pairs: {
      13: 1, 31: 1,
      68: 2, 86: 2,
      49: 3, 94: 3,
      27: 4, 72: 4,
    },
  },
  PHUC_VI: {
    name_vi: "Phục Vị",
    type: "auspicious",
    description: "Tích lũy, chờ thời, an toàn, ổn định",
    pairs: {
      11: 1, 22: 1,
      88: 2, 99: 2,
      66: 3, 77: 3,
      33: 4, 44: 4,
    },
  },
  TUYET_MENH: {
    name_vi: "Tuyệt Mệnh",
    type: "inauspicious",
    description: "Biến động mạnh, đầu tư mạo hiểm, rủi ro hao tổn",
    pairs: {
      12: 1, 21: 1,
      69: 2, 96: 2,
      48: 3, 84: 3,
      37: 4, 73: 4,
    },
  },
  HOA_HAI: {
    name_vi: "Họa Hại",
    type: "inauspicious",
    description: "Khẩu thiệt thị phi, tranh cãi, suy giảm sức đề kháng",
    pairs: {
      17: 1, 71: 1,
      89: 2, 98: 2,
      46: 3, 64: 3,
      23: 4, 32: 4,
    },
  },
  LUC_SAT: {
    name_vi: "Lục Sát",
    type: "inauspicious",
    description: "Đa đoan tình cảm, áp lực tinh thần, tài vận bất ổn",
    pairs: {
      16: 1, 61: 1,
      47: 2, 74: 2,
      38: 3, 83: 3,
      29: 4, 92: 4,
    },
  },
  NGU_QUY: {
    name_vi: "Ngũ Quỷ",
    type: "inauspicious",
    description: "Thông minh xuất chúng nhưng tâm tính bất định, tài đến tài đi",
    pairs: {
      18: 1, 81: 1,
      79: 2, 97: 2,
      36: 3, 63: 3,
      24: 4, 42: 4,
    },
  },
};

// Build inverted lookup map: "14" -> { starKey: "SINH_KHI", intensity: 1 }
const PAIR_LOOKUP = {};
for (const [starKey, def] of Object.entries(STAR_DEFINITIONS)) {
  for (const [pairStr, intensity] of Object.entries(def.pairs)) {
    PAIR_LOOKUP[pairStr] = {
      star_key: starKey,
      star_name: def.name_vi,
      type: def.type,
      intensity,
      description: def.description,
    };
  }
}

/**
 * Evaluates digit sequence under canonical Bat Cuc rules.
 * Strictly preserves 0 and 5 without global strip (closes V2-AUD-04).
 */
export function computeBatCucLinhSo({ digits, label = "generic" }) {
  if (!digits || typeof digits !== "string") {
    throw new Error("digits string is required");
  }

  const cleanDigits = digits.replace(/\D/g, "");
  if (cleanDigits.length < 2) {
    throw new Error(`digits must contain at least 2 numeric characters: received "${digits}"`);
  }

  const segments = [];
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

  // Sliding window across raw digits
  for (let i = 0; i < cleanDigits.length - 1; i++) {
    const d1 = cleanDigits[i];
    const d2 = cleanDigits[i + 1];
    const rawSpan = cleanDigits.slice(i, i + 2);

    // Direct standard pair check
    const matched = PAIR_LOOKUP[rawSpan];
    if (matched) {
      segments.push({
        start_index: i,
        end_index: i + 2,
        raw_span: rawSpan,
        star_key: matched.star_key,
        star_name: matched.star_name,
        energy_type: matched.type,
        intensity: matched.intensity,
        modifier: null,
      });

      starCounts[matched.star_key] += 1;
      if (matched.type === "auspicious") auspiciousCount++;
      else inauspiciousCount++;
      continue;
    }

    // Handle 0 and 5 modifier roles:
    // 0: Latent/Internalized (Ẩn tàng)
    // 5: Amplified/Bridged (Khuếch đại / Trung gian)
    if (d1 === "0" || d2 === "0" || d1 === "5" || d2 === "5") {
      // Find underlying core non-0/5 pair if part of a bridge (e.g. 104, 154)
      let modifier = "latent";
      if (rawSpan.includes("5")) modifier = "amplified";
      if (rawSpan.includes("0") && rawSpan.includes("5")) modifier = "amplified_latent";

      // Look ahead for bridge resolving (e.g. i: d1, i+1: 0/5, i+2: d3)
      if ((d2 === "0" || d2 === "5") && i + 2 < cleanDigits.length) {
        const d3 = cleanDigits[i + 2];
        const bridgeCandidate = `${d1}${d3}`;
        const bridgedMatch = PAIR_LOOKUP[bridgeCandidate];
        if (bridgedMatch) {
          segments.push({
            start_index: i,
            end_index: i + 3,
            raw_span: cleanDigits.slice(i, i + 3),
            star_key: bridgedMatch.star_key,
            star_name: bridgedMatch.star_name,
            energy_type: bridgedMatch.type,
            intensity: bridgedMatch.intensity,
            modifier: d2 === "0" ? "latent" : "amplified",
          });

          starCounts[bridgedMatch.star_key] += 1;
          if (bridgedMatch.type === "auspicious") auspiciousCount++;
          else inauspiciousCount++;
          continue;
        }
      }

      // Record modifier span without silently deleting digits
      segments.push({
        start_index: i,
        end_index: i + 2,
        raw_span: rawSpan,
        star_key: null,
        star_name: modifier === "latent" ? "Ẩn Tàng (0)" : "Khuếch Đại (5)",
        energy_type: "neutral_modifier",
        intensity: 0,
        modifier,
      });
      starCounts.UNRESOLVED_MODIFIER += 1;
    }
  }

  const totalEvaluated = auspiciousCount + inauspiciousCount;
  const energyBalanceRatio = totalEvaluated > 0 ? Math.round((auspiciousCount / totalEvaluated) * 100) / 100 : 0.5;

  return {
    method_id: "BAT_CUC",
    method_version: "2026.1.0",
    label,
    provenance: {
      input_digits: cleanDigits,
      total_digits: cleanDigits.length,
      ban_global_5_strip: true,
    },
    summary: {
      total_segments: segments.length,
      auspicious_count: auspiciousCount,
      inauspicious_count: inauspiciousCount,
      energy_balance_ratio: energyBalanceRatio,
      dominant_energy: auspiciousCount >= inauspiciousCount ? "auspicious" : "inauspicious",
      star_distribution: starCounts,
    },
    segments,
  };
}
