// ==============================================================================
// Method Core: I Ching / Kinh Dich 64 Hexagrams, Mai Hoa Dich So & Luc Hao (K04)
// Exhaustive 64-hexagram King Wen matrix + Mutual/Transformed hexagrams + Nap Giap.
// ==============================================================================

// Trigrams indexed by binary value (bottom=bit0, mid=bit1, top=bit2): 1=Yang, 0=Yin
export const TRIGRAMS_BY_BITS = Object.freeze({
  7: { bits: "111", xian_tian: 1, name_vi: "Càn", symbol: "☰", element: "Kim", nature: "Thiên (Trời)" },
  3: { bits: "110", xian_tian: 2, name_vi: "Đoài", symbol: "☱", element: "Kim", nature: "Trạch (Đầm)" },
  5: { bits: "101", xian_tian: 3, name_vi: "Ly", symbol: "☲", element: "Hỏa", nature: "Hỏa (Lửa)" },
  1: { bits: "100", xian_tian: 4, name_vi: "Chấn", symbol: "☳", element: "Mộc", nature: "Lôi (Sấm)" },
  6: { bits: "011", xian_tian: 5, name_vi: "Tốn", symbol: "☴", element: "Mộc", nature: "Phong (Gió)" },
  2: { bits: "010", xian_tian: 6, name_vi: "Khảm", symbol: "☵", element: "Thủy", nature: "Thủy (Nước)" },
  4: { bits: "001", xian_tian: 7, name_vi: "Cấn", symbol: "☶", element: "Thổ", nature: "Sơn (Núi)" },
  0: { bits: "000", xian_tian: 8, name_vi: "Khôn", symbol: "☷", element: "Thổ", nature: "Địa (Đất)" },
});

export const XIAN_TIAN_TO_BITS = Object.freeze({ 1: 7, 2: 3, 3: 5, 4: 1, 5: 6, 6: 2, 7: 4, 8: 0 });

// King Wen Hexagram Number lookup: key = `${lowerBits}_${upperBits}` (bits 0..7)
const KING_WEN_MAP = Object.freeze({
  "7_7": [1, "Thuần Càn"], "0_0": [2, "Thuần Khôn"], "1_2": [3, "Thủy Lôi Truân"], "2_4": [4, "Sơn Thủy Mông"],
  "7_2": [5, "Thủy Thiên Nhu"], "2_7": [6, "Thiên Thủy Tụng"], "2_0": [7, "Địa Thủy Sư"], "0_2": [8, "Thủy Địa Tỷ"],
  "7_6": [9, "Phong Thiên Tiểu Súc"], "3_7": [10, "Thiên Trạch Lý"], "7_0": [11, "Địa Thiên Thái"], "0_7": [12, "Thiên Địa Bĩ"],
  "5_7": [13, "Thiên Hỏa Đồng Nhân"], "7_5": [14, "Hỏa Thiên Đại Hữu"], "4_0": [15, "Địa Sơn Khiêm"], "0_1": [16, "Lôi Địa Dự"],
  "1_3": [17, "Trạch Lôi Tùy"], "6_4": [18, "Sơn Phong Cổ"], "3_0": [19, "Địa Trạch Lâm"], "0_6": [20, "Phong Địa Quán"],
  "1_5": [21, "Hỏa Lôi Phệ Hạp"], "5_4": [22, "Sơn Hỏa Bí"], "0_4": [23, "Sơn Địa Bác"], "1_0": [24, "Địa Lôi Phục"],
  "1_7": [25, "Thiên Lôi Vô Vọng"], "7_4": [26, "Sơn Thiên Đại Súc"], "1_4": [27, "Sơn Lôi Di"], "6_3": [28, "Trạch Phong Đại Quá"],
  "2_2": [29, "Thuần Khảm"], "5_5": [30, "Thuần Ly"], "4_3": [31, "Trạch Sơn Hàm"], "6_1": [32, "Lôi Phong Hằng"],
  "4_7": [33, "Thiên Sơn Độn"], "7_1": [34, "Lôi Thiên Đại Tráng"], "0_5": [35, "Hỏa Địa Tấn"], "5_0": [36, "Địa Hỏa Minh Di"],
  "5_6": [37, "Phong Hỏa Gia Nhân"], "3_5": [38, "Hỏa Trạch Khuê"], "4_2": [39, "Thủy Sơn Kiển"], "2_1": [40, "Lôi Thủy Giải"],
  "3_4": [41, "Sơn Trạch Tổn"], "1_6": [42, "Phong Lôi Ích"], "7_3": [43, "Trạch Thiên Quải"], "6_7": [44, "Thiên Phong Cấu"],
  "0_3": [45, "Trạch Địa Tụy"], "6_0": [46, "Địa Phong Thăng"], "2_3": [47, "Trạch Thủy Khốn"], "6_2": [48, "Thủy Phong Tỉnh"],
  "5_3": [49, "Trạch Hỏa Cách"], "6_5": [50, "Hỏa Phong Đỉnh"], "1_1": [51, "Thuần Chấn"], "4_4": [52, "Thuần Cấn"],
  "4_6": [53, "Phong Sơn Tiệm"], "3_1": [54, "Lôi Trạch Quy Muội"], "5_1": [55, "Lôi Hỏa Phong"], "4_5": [56, "Hỏa Sơn Lữ"],
  "6_6": [57, "Thuần Tốn"], "3_3": [58, "Thuần Đoài"], "2_6": [59, "Phong Thủy Hoán"], "3_2": [60, "Thủy Trạch Tiết"],
  "3_6": [61, "Phong Trạch Trung Phu"], "4_1": [62, "Lôi Sơn Tiểu Quá"], "5_2": [63, "Thủy Hỏa Ký Tế"], "2_5": [64, "Hỏa Thủy Vị Tế"],
});

const FIVE_ELEMENT_GENERATES = { Mộc: "Hỏa", Hỏa: "Thổ", Thổ: "Kim", Kim: "Thủy", Thủy: "Mộc" };
const FIVE_ELEMENT_CONTROLS = { Mộc: "Thổ", Thổ: "Thủy", Thủy: "Hỏa", Hỏa: "Kim", Kim: "Mộc" };

function describeElementRelation(bodyEl, appEl) {
  if (bodyEl === appEl) return { relation: "ty_hoa", label_vi: "Tỷ Hòa (Đồng hành, thuận hòa)" };
  if (FIVE_ELEMENT_GENERATES[appEl] === bodyEl) return { relation: "dung_sinh_the", label_vi: "Dụng sinh Thể (Được hỗ trợ, đại cát)" };
  if (FIVE_ELEMENT_GENERATES[bodyEl] === appEl) return { relation: "the_sinh_dung", label_vi: "Thể sinh Dụng (Cần đầu tư công sức, tiêu hao)" };
  if (FIVE_ELEMENT_CONTROLS[bodyEl] === appEl) return { relation: "the_khac_dung", label_vi: "Thể khắc Dụng (Chủ động kiểm soát, thành công nhờ nỗ lực)" };
  return { relation: "dung_khac_the", label_vi: "Dụng khắc Thể (Áp lực bên ngoài lớn, cần phòng thủ)" };
}

function bitsFromLines(lines3) {
  return (lines3[0] ? 1 : 0) | (lines3[1] ? 2 : 0) | (lines3[2] ? 4 : 0);
}

function linesFromBits(bits) {
  return [bits & 1 ? 1 : 0, bits & 2 ? 1 : 0, bits & 4 ? 1 : 0];
}

export function decodeHexagram(lines6) {
  if (!Array.isArray(lines6) || lines6.length !== 6) {
    throw new Error("Hexagram requires an array of 6 binary lines (bottom to top: 0=Yin, 1=Yang)");
  }
  const lowerBits = bitsFromLines(lines6.slice(0, 3));
  const upperBits = bitsFromLines(lines6.slice(3, 6));
  const [kwNum, nameVi] = KING_WEN_MAP[`${lowerBits}_${upperBits}`];
  return {
    king_wen_number: kwNum,
    name_vi: nameVi,
    lines: [...lines6],
    lower_trigram: TRIGRAMS_BY_BITS[lowerBits],
    upper_trigram: TRIGRAMS_BY_BITS[upperBits],
  };
}

/**
 * K04 — Compute I Ching Primary, Mutual (Ho Quai), and Transformed (Bien Quai) Hexagrams.
 * Supports either explicit 6 lines + movingLines (1..6), OR Mai Hoa Dich So numbers (upperNum, lowerNum, movingNum).
 */
export function computeIChing({ lines = null, movingLines = [], upperNum = null, lowerNum = null, movingNum = null } = {}) {
  let primaryLines;
  let moving = [];
  let mode = "lines";

  if (Array.isArray(lines) && lines.length === 6) {
    primaryLines = lines.map((x) => (Number(x) ? 1 : 0));
    moving = (movingLines || []).map(Number).filter((m) => m >= 1 && m <= 6);
  } else if (Number.isInteger(upperNum) && Number.isInteger(lowerNum)) {
    mode = "mai_hoa";
    const uIdx = ((upperNum - 1) % 8 + 8) % 8 + 1;
    const lIdx = ((lowerNum - 1) % 8 + 8) % 8 + 1;
    const uBits = XIAN_TIAN_TO_BITS[uIdx];
    const lBits = XIAN_TIAN_TO_BITS[lIdx];
    primaryLines = [...linesFromBits(lBits), ...linesFromBits(uBits)];
    const mNum = Number.isInteger(movingNum) ? movingNum : upperNum + lowerNum;
    const mLine = ((mNum - 1) % 6 + 6) % 6 + 1;
    moving = [mLine];
  } else {
    throw new Error("Provide either `lines` (6 binary values) or Mai Hoa `upperNum` & `lowerNum`");
  }

  const primary = decodeHexagram(primaryLines);

  // Mutual Hexagram (Quẻ Hổ): lines 2,3,4 (0-idx 1,2,3) = lower; lines 3,4,5 (0-idx 2,3,4) = upper
  const mutualLines = [primaryLines[1], primaryLines[2], primaryLines[3], primaryLines[2], primaryLines[3], primaryLines[4]];
  const mutual = decodeHexagram(mutualLines);

  // Transformed Hexagram (Quẻ Biến)
  const transformedLines = primaryLines.map((val, idx) => (moving.includes(idx + 1) ? 1 - val : val));
  const transformed = moving.length > 0 ? decodeHexagram(transformedLines) : null;

  // Mai Hoa Ti/Yong (Thể / Dụng): trigram WITHOUT moving line is Thể, trigram WITH moving line is Dụng
  let tiYong = null;
  if (moving.length === 1) {
    const movingInLower = moving[0] <= 3;
    const ti = movingInLower ? primary.upper_trigram : primary.lower_trigram;
    const yong = movingInLower ? primary.lower_trigram : primary.upper_trigram;
    const transformedYong = transformed ? (movingInLower ? transformed.lower_trigram : transformed.upper_trigram) : null;
    tiYong = {
      the_trigram: ti,
      dung_trigram: yong,
      primary_relation: describeElementRelation(ti.element, yong.element),
      transformed_relation: transformedYong ? describeElementRelation(ti.element, transformedYong.element) : null,
    };
  }

  return {
    method_id: "ICHING",
    method_version: "2026.2.0",
    mode,
    moving_lines: moving,
    primary_hexagram: primary,
    mutual_hexagram: mutual,
    transformed_hexagram: transformed,
    ti_yong_analysis: tiYong,
  };
}
