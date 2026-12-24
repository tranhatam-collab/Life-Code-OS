// ==============================================================================
// Method Core: Vietnamese & Unicode Name Linguistics (K12: NAME-UNICODE / SEMANTICS)
// Preserves raw Unicode NFC, analyzes Vietnamese tones (Bang/Trac), phonetic
// Five-Element resonance (Ngu Hanh Thanh Am), and structural balance.
// ==============================================================================

const TONE_MARKS = Object.freeze({
  "\u0300": { tone: "huyen", group: "bang", polarity: "Yin", name_vi: "Thanh Huyền" },
  "\u0301": { tone: "sac", group: "trac", polarity: "Yang", name_vi: "Thanh Sắc" },
  "\u0309": { tone: "hoi", group: "trac", polarity: "Yin", name_vi: "Thanh Hỏi" },
  "\u0303": { tone: "nga", group: "trac", polarity: "Yang", name_vi: "Thanh Ngã" },
  "\u0323": { tone: "nang", group: "trac", polarity: "Yin", name_vi: "Thanh Nặng" },
});

// Phonetic Five Elements by initial consonant articulation (Cổ âm Ngũ hành)
function phoneticElement(syllableAscii) {
  const s = syllableAscii.toLowerCase();
  if (/^(ng|ngh|g|gh|k|c|q|kh)/.test(s)) return "Mộc"; // Nha âm (răng hàm)
  if (/^(t|th|d|n|l|r|tr)/.test(s)) return "Hỏa";     // Thiệt âm (lưỡi)
  if (/^(b|p|ph|m|v)/.test(s)) return "Thủy";         // Thần âm (môi)
  if (/^(s|x|ch|gi)/.test(s)) return "Kim";           // Xỉ âm (đầu răng)
  return "Thổ";                                       // Hầu âm (họng / nguyên âm đầu / h)
}

function detectTone(syllable) {
  const nfd = syllable.normalize("NFD");
  for (const ch of nfd) {
    if (TONE_MARKS[ch]) return TONE_MARKS[ch];
  }
  return { tone: "ngang", group: "bang", polarity: "Yang", name_vi: "Thanh Ngang (Không dấu)" };
}

export function computeNameLinguistics({ fullName }) {
  if (!fullName || typeof fullName !== "string" || !fullName.trim()) {
    throw new Error("full_name is required");
  }
  const raw = fullName;
  const nfc = raw.normalize("NFC").trim();
  const tokens = nfc.split(/\s+/).filter(Boolean);

  const elementCounts = { Kim: 0, Mộc: 0, Thủy: 0, Hỏa: 0, Thổ: 0 };
  let bangCount = 0;
  let tracCount = 0;
  let yangToneCount = 0;
  let yinToneCount = 0;

  const syllables = tokens.map((tok, idx) => {
    const tone = detectTone(tok);
    const ascii = tok
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, (m) => (m === "đ" ? "d" : "D"));
    const el = phoneticElement(ascii);
    elementCounts[el] += 1;
    if (tone.group === "bang") bangCount += 1;
    else tracCount += 1;
    if (tone.polarity === "Yang") yangToneCount += 1;
    else yinToneCount += 1;

    const role =
      tokens.length === 1
        ? "single_name"
        : idx === 0
          ? "family_name_candidate"
          : idx === tokens.length - 1
            ? "given_name_candidate"
            : "middle_name_candidate";

    return {
      index: idx,
      token_nfc: tok,
      ascii_transliteration: ascii,
      role_hint: role,
      tone,
      phonetic_element: el,
    };
  });

  const toneBalance =
    bangCount > 0 && tracCount > 0
      ? "balanced_bang_trac"
      : bangCount === 0
        ? "all_trac_high_tension"
        : "all_bang_smooth_flow";

  return {
    method_id: "NAME_LINGUISTICS",
    method_version: "2026.2.0",
    provenance: {
      raw_name: raw,
      nfc_name: nfc,
      syllable_count: syllables.length,
    },
    syllables,
    summary: {
      bang_count: bangCount,
      trac_count: tracCount,
      yang_tone_count: yangToneCount,
      yin_tone_count: yinToneCount,
      tone_balance: toneBalance,
      phonetic_elements: elementCounts,
    },
  };
}
