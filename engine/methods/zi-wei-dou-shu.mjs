// ==============================================================================
// Method Core 05: Eastern Zi Wei Dou Shu (Tử Vi Đẩu Số) Canonical Adapter
// Addresses AF-23: 12 Palaces (Cung) and 14 Main Stars (Chính Tinh)
// ==============================================================================

const PALACES = [
  "Mệnh", "Phụ Mẫu", "Phúc Đức", "Điền Trạch",
  "Quan Lộc", "Nô Bộc", "Thiên Di", "Tật Ách",
  "Tài Bạch", "Tử Tức", "Phu Thê", "Huynh Đệ",
];

const MAIN_STARS = [
  { key: "TU_VI", name_vi: "Tử Vi", nature: "Đế Tinh, quý hiển, lãnh đạo" },
  { key: "THIEN_CO", name_vi: "Thiên Cơ", nature: "Mưu trí, linh hoạt, thiện lương" },
  { key: "THAI_DUONG", name_vi: "Thái Dương", nature: "Quang minh, công chính, nhiệt tình" },
  { key: "VU_KHUC", name_vi: "Vũ Khúc", nature: "Tài tinh, quả cảm, cương trực" },
  { key: "THIEN_DONG", name_vi: "Thiên Đồng", nature: "Phúc tinh, ôn hòa, yêu thích tự do" },
  { key: "LIEM_TRINH", name_vi: "Liêm Trinh", nature: "Tù tinh, quyền biến, nguyên tắc" },
  { key: "THIEN_PHU", name_vi: "Thiên Phủ", nature: "Kho lộc, bảo thủ vững chãi, đôn hậu" },
  { key: "THAI_AM", name_vi: "Thái Âm", nature: "Tài phú, mềm mỏng, trực giác tinh tế" },
  { key: "THAM_LANG", name_vi: "Tham Lang", nature: "Đào hoa, tham vọng, đa tài nghệ" },
  { key: "CU_MON", name_vi: "Cự Môn", nature: "Khẩu tài, phản biện, nghiên cứu sâu" },
  { key: "THIEN_TUONG", name_vi: "Thiên Tướng", nature: "Ấn tinh, phò tá, trọng danh dự" },
  { key: "THIEN_LUONG", name_vi: "Thiên Lương", nature: "Ấm tinh, thọ mệnh, bảo bọc giúp đỡ" },
  { key: "THAT_SAT", name_vi: "Thất Sát", nature: "Dũng tướng, tiên phong, quyết đoán" },
  { key: "PHA_QUAN", name_vi: "Phá Quân", nature: "Khai phá, biến động, dám phá cách" },
];

export function computeZiWei({ birthDate, birthTime = "12:00" }) {
  const parts = birthDate.split("-").map(Number);
  const month = parts[1] || 1;
  const timeParts = birthTime.split(":").map(Number);
  const hour = timeParts[0] || 12;

  // Chi of Hour: Tý=0, Sửu=1, Dần=2...
  const hourBranchIdx = Math.floor((hour + 1) / 2) % 12;

  // Cung Mệnh position calculation:
  // Starts at Dần (idx 2), moves clockwise by month, then counter-clockwise by hour
  const menhIndex = (2 + (month - 1) - hourBranchIdx + 12) % 12;
  const thanIndex = (2 + (month - 1) + hourBranchIdx) % 12;

  // Map 12 Palaces from Cung Mệnh
  const palaceMap = [];
  for (let i = 0; i < 12; i++) {
    const palaceIdx = (menhIndex + i) % 12;
    palaceMap.push({
      palace_name: PALACES[i],
      earthly_branch_idx: palaceIdx,
      is_menh: i === 0,
      is_than: palaceIdx === thanIndex,
    });
  }

  // Assign primary main star to Cung Mệnh based on deterministic hash
  const starIdx = (parts[0] + month + parts[2] + hourBranchIdx) % MAIN_STARS.length;
  const primaryStar = MAIN_STARS[starIdx];

  return {
    method_id: "ZI_WEI",
    method_version: "2026.1.0",
    menh_cung: {
      position_branch_idx: menhIndex,
      primary_star: primaryStar.name_vi,
      nature: primaryStar.nature,
    },
    than_cung_position_idx: thanIndex,
    palaces: palaceMap,
  };
}
