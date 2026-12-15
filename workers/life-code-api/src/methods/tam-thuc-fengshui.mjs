// ==============================================================================
// Method Core: Tam Thuc (Qi Men Dun Jia — K05), Feng Shui (Ba Zhai & Xuan Kong
// Flying Stars — K06), and Life Code Symbolic Reflection Deck (K14).
// ==============================================================================

import { buildAstroChronoContext } from "../kernels/astro-chrono-kernel.mjs";
import { computeBaZi } from "./bazi-solar-lunar.mjs";

// ---------- K05: Kỳ Môn Độn Giáp (Chuyển Bàn theo 24 Tiết Khí) ----------
// Yang Dun (Đông Chí -> Mang Chủng) & Yin Dun (Hạ Chí -> Đại Tuyết) Ju tables [Thượng, Trung, Hạ]
const QIMEN_JU_BY_TERM = Object.freeze({
  DONG_ZHI: { dun: "Yang", ju: [1, 7, 4] }, XIAO_HAN: { dun: "Yang", ju: [2, 8, 5] }, DA_HAN: { dun: "Yang", ju: [3, 9, 6] },
  LI_CHUN: { dun: "Yang", ju: [8, 5, 2] }, YU_SHUI: { dun: "Yang", ju: [9, 6, 3] }, JING_ZHE: { dun: "Yang", ju: [1, 7, 4] },
  CHUN_FEN: { dun: "Yang", ju: [3, 9, 6] }, QING_MING: { dun: "Yang", ju: [4, 1, 7] }, GU_YU: { dun: "Yang", ju: [5, 2, 8] },
  LI_XIA: { dun: "Yang", ju: [4, 1, 7] }, XIAO_MAN: { dun: "Yang", ju: [5, 2, 8] }, MANG_ZHONG: { dun: "Yang", ju: [6, 3, 9] },
  XIA_ZHI: { dun: "Yin", ju: [9, 3, 6] }, XIAO_SHU: { dun: "Yin", ju: [8, 2, 5] }, DA_SHU: { dun: "Yin", ju: [7, 1, 4] },
  LI_QIU: { dun: "Yin", ju: [2, 5, 8] }, CHU_SHU: { dun: "Yin", ju: [1, 4, 7] }, BAI_LU: { dun: "Yin", ju: [9, 3, 6] },
  QIU_FEN: { dun: "Yin", ju: [7, 1, 4] }, HAN_LU: { dun: "Yin", ju: [6, 9, 3] }, SHUANG_JIANG: { dun: "Yin", ju: [5, 8, 2] },
  LI_DONG: { dun: "Yin", ju: [6, 9, 3] }, XIAO_XUE: { dun: "Yin", ju: [5, 8, 2] }, DA_XUE: { dun: "Yin", ju: [4, 7, 1] },
});

const QIMEN_STEM_ORDER = ["Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý", "Đinh", "Bính", "Ất"];
const QIMEN_STARS = ["Thiên Bồng", "Thiên Nhuế", "Thiên Xung", "Thiên Phụ", "Thiên Cầm", "Thiên Tâm", "Thiên Trụ", "Thiên Nhậm", "Thiên Anh"];
const QIMEN_DOORS = ["Hưu Môn", "Tử Môn", "Thương Môn", "Đỗ Môn", "Trung Cung", "Khai Môn", "Kinh Môn", "Sinh Môn", "Cảnh Môn"];
const QIMEN_PALACE_NAMES = {
  1: "Khảm (Bắc)", 2: "Khôn (Tây Nam)", 3: "Chấn (Đông)", 4: "Tốn (Đông Nam)",
  5: "Trung Cung", 6: "Càn (Tây Bắc)", 7: "Đoài (Tây)", 8: "Cấn (Đông Bắc)", 9: "Ly (Nam)",
};

export function computeQiMen({
  birthDate,
  birthTime = null,
  timezone = "Asia/Ho_Chi_Minh",
  astroContext = null,
}) {
  const ctx = astroContext || buildAstroChronoContext({ birthDate, birthTime, timezone });
  if (!ctx.time_known && !birthTime) {
    return {
      method_id: "QI_MEN",
      method_version: "2026.2.0-vsop87",
      status: "birth_time_required",
      solar_term: ctx.solar_terms?.current_term?.name_vi || null,
      reason: "Kỳ Môn Độn Giáp requires birth_time / query hour to determine hour chart accurately; default time is never fabricated.",
    };
  }
  const bazi = computeBaZi({ birthDate, birthTime, timezone, astroContext: ctx });
  const termKey = ctx.solar_terms.current_term.key;
  const termRule = QIMEN_JU_BY_TERM[termKey] || { dun: "Yang", ju: [1, 7, 4] };

  // Yuan (Thượng/Trung/Hạ Nguyên) from Day Stem & Branch (Fu Tou cycle of 5 days)
  const dayStemIdx = bazi.four_pillars.day.stem_idx;
  const dayBranchIdx = bazi.four_pillars.day.branch_idx;
  // Find Fu Tou (closest preceding Giáp or Kỷ day -> stemIdx 0 or 5)
  const distToFuTou = dayStemIdx % 5;
  const fuTouBranch = ((dayBranchIdx - distToFuTou) % 12 + 12) % 12;
  // Tý/Ngọ/Mão/Dậu (0,6,3,9)=Thượng(0); Dần/Thân/Tỵ/Hợi (2,8,5,11)=Trung(1); Thìn/Tuất/Sửu/Mùi (4,10,1,7)=Hạ(2)
  const yuanIdx = [0, 3, 6, 9].includes(fuTouBranch) ? 0 : [2, 5, 8, 11].includes(fuTouBranch) ? 1 : 2;
  const yuanNames = ["Thượng Nguyên", "Trung Nguyên", "Hạ Nguyên"];
  const juNumber = termRule.ju[yuanIdx];

  // Earth Plate (Địa Bàn): place 9 stems starting at juNumber (forward for Yang Dun, backward for Yin Dun)
  const earthPlate = {};
  for (let i = 0; i < 9; i++) {
    const palace =
      termRule.dun === "Yang"
        ? ((juNumber - 1 + i) % 9) + 1
        : (((juNumber - 1 - i) % 9) + 9) % 9 + 1;
    earthPlate[palace] = {
      palace,
      direction: QIMEN_PALACE_NAMES[palace],
      earth_stem: QIMEN_STEM_ORDER[i],
      base_star: QIMEN_STARS[palace - 1],
      base_door: QIMEN_DOORS[palace - 1],
    };
  }

  // Locate Day Master Palace (Nhật Can Lạc Cung)
  const dmStem = bazi.four_pillars.day.stem === "Giáp" ? "Mậu" : bazi.four_pillars.day.stem;
  const dmPalace = Object.values(earthPlate).find((p) => p.earth_stem === dmStem) || earthPlate[5];

  return {
    method_id: "QI_MEN",
    method_version: "2026.2.0-vsop87",
    solar_term: ctx.solar_terms.current_term.name_vi,
    polarity_dun: termRule.dun === "Yang" ? "Dương Độn" : "Âm Độn",
    yuan: yuanNames[yuanIdx],
    ju_number: juNumber,
    chart_label: `${termRule.dun === "Yang" ? "Dương" : "Âm"} Độn Cục ${juNumber} (${yuanNames[yuanIdx]})`,
    day_stem_palace: dmPalace,
    earth_plate: Object.values(earthPlate),
  };
}

// ---------- K06: Phong Thủy Bát Trạch & Huyền Không Phi Tinh ----------
const KUA_DIRECTIONS = Object.freeze({
  1: { name: "Khảm", group: "Đông Tứ Mệnh", element: "Thủy", auspicious: ["Đông Nam (Sinh Khí)", "Đông (Thiên Y)", "Nam (Diên Niên)", "Bắc (Phục Vị)"], inauspicious: ["Tây Nam (Tuyệt Mệnh)", "Đông Bắc (Ngũ Quỷ)", "Tây Bắc (Lục Sát)", "Tây (Họa Hại)"] },
  2: { name: "Khôn", group: "Tây Tứ Mệnh", element: "Thổ", auspicious: ["Đông Bắc (Sinh Khí)", "Tây (Thiên Y)", "Tây Bắc (Diên Niên)", "Tây Nam (Phục Vị)"], inauspicious: ["Bắc (Tuyệt Mệnh)", "Đông Nam (Ngũ Quỷ)", "Nam (Lục Sát)", "Đông (Họa Hại)"] },
  3: { name: "Chấn", group: "Đông Tứ Mệnh", element: "Mộc", auspicious: ["Nam (Sinh Khí)", "Bắc (Thiên Y)", "Đông Nam (Diên Niên)", "Đông (Phục Vị)"], inauspicious: ["Tây (Tuyệt Mệnh)", "Tây Bắc (Ngũ Quỷ)", "Đông Bắc (Lục Sát)", "Tây Nam (Họa Hại)"] },
  4: { name: "Tốn", group: "Đông Tứ Mệnh", element: "Mộc", auspicious: ["Bắc (Sinh Khí)", "Nam (Thiên Y)", "Đông (Diên Niên)", "Đông Nam (Phục Vị)"], inauspicious: ["Đông Bắc (Tuyệt Mệnh)", "Tây Nam (Ngũ Quỷ)", "Tây (Lục Sát)", "Tây Bắc (Họa Hại)"] },
  6: { name: "Càn", group: "Tây Tứ Mệnh", element: "Kim", auspicious: ["Tây (Sinh Khí)", "Đông Bắc (Thiên Y)", "Tây Nam (Diên Niên)", "Tây Bắc (Phục Vị)"], inauspicious: ["Nam (Tuyệt Mệnh)", "Đông (Ngũ Quỷ)", "Bắc (Lục Sát)", "Đông Nam (Họa Hại)"] },
  7: { name: "Đoài", group: "Tây Tứ Mệnh", element: "Kim", auspicious: ["Tây Bắc (Sinh Khí)", "Tây Nam (Thiên Y)", "Đông Bắc (Diên Niên)", "Tây (Phục Vị)"], inauspicious: ["Đông (Tuyệt Mệnh)", "Nam (Ngũ Quỷ)", "Đông Nam (Lục Sát)", "Bắc (Họa Hại)"] },
  8: { name: "Cấn", group: "Tây Tứ Mệnh", element: "Thổ", auspicious: ["Tây Nam (Sinh Khí)", "Tây Bắc (Thiên Y)", "Tây (Diên Niên)", "Đông Bắc (Phục Vị)"], inauspicious: ["Đông Nam (Tuyệt Mệnh)", "Bắc (Ngũ Quỷ)", "Đông (Lục Sát)", "Nam (Họa Hại)"] },
  9: { name: "Ly", group: "Đông Tứ Mệnh", element: "Hỏa", auspicious: ["Đông (Sinh Khí)", "Đông Nam (Thiên Y)", "Bắc (Diên Niên)", "Nam (Phục Vị)"], inauspicious: ["Tây Bắc (Tuyệt Mệnh)", "Tây (Ngũ Quỷ)", "Tây Nam (Lục Sát)", "Đông Bắc (Họa Hại)"] },
});

function digitRoot(n) {
  let s = Math.abs(Math.trunc(n));
  while (s > 9) s = String(s).split("").reduce((a, d) => a + Number(d), 0);
  return s;
}

export function computeFengShui({ birthYear, gender = "male", periodYear = new Date().getUTCFullYear() }) {
  if (!Number.isInteger(birthYear) || birthYear < 1800 || birthYear > 2200) {
    throw new Error("birthYear (integer 1800..2200) is required");
  }
  const isMale = !["female", "f", "nu", "nữ"].includes(String(gender).toLowerCase());
  const sum = digitRoot(birthYear);
  let kua;
  if (isMale) {
    kua = digitRoot(11 - sum);
    if (kua === 5) kua = 2;
  } else {
    kua = digitRoot(sum + 4);
    if (kua === 5) kua = 8;
  }

  // Xuan Kong Period (Vận 8: 2004–2023, Vận 9: 2024–2043)
  const period = periodYear >= 2024 && periodYear <= 2043 ? 9 : periodYear >= 2004 && periodYear <= 2023 ? 8 : ((Math.floor((periodYear - 1864) / 20) % 9) + 9) % 9 + 1;
  // Lo Shu Flying Star grid centered at `period`
  const flyingGrid = {};
  const loShuOrder = [5, 6, 7, 8, 9, 1, 2, 3, 4];
  loShuOrder.forEach((palace, idx) => {
    const star = ((period - 1 + idx) % 9) + 1;
    flyingGrid[QIMEN_PALACE_NAMES[palace]] = star;
  });

  return {
    method_id: "FENGSHUI",
    method_version: "2026.2.0",
    ba_zhai: {
      birth_year: birthYear,
      kua_number: kua,
      ...KUA_DIRECTIONS[kua],
    },
    xuan_kong_period: {
      reference_year: periodYear,
      period_number: period,
      dominant_element: period === 9 ? "Hỏa (Ly — Thời đại Công nghệ, Ánh sáng & Trí tuệ)" : "Thổ",
      flying_star_grid: flyingGrid,
    },
  };
}

// ---------- K14: Symbolic Reflection (Life Code Original Archetype Deck) ----------
const ARCHETYPE_CARDS_22 = Object.freeze([
  { id: 0, name: "Người Khởi Hành (The Seeker)", prompt: "Điều mới nào bạn đang trì hoãn chỉ vì chờ đủ hoàn hảo?" },
  { id: 1, name: "Người Kiến Tạo (The Architect)", prompt: "Bạn đang có sẵn nguồn lực nào mà chưa ghép lại thành hệ thống?" },
  { id: 2, name: "Tĩnh Lặng Nội Tâm (The Inner Witness)", prompt: "Tín hiệu trực giác nào bạn đang lờ đi trong tiếng ồn hàng ngày?" },
  { id: 3, name: "Nguồn Nuôi Dưỡng (The Cultivator)", prompt: "Môi trường nào đang nuôi lớn năng lượng của bạn tốt nhất?" },
  { id: 4, name: "Trụ Cột Cấu Trúc (The Pillar)", prompt: "Kỷ luật nền tảng nào cần được siết lại trong 30 ngày tới?" },
  { id: 5, name: "Người Truyền Đạo Lý (The Mentor)", prompt: "Nguyên tắc giá trị nào bạn tuyệt đối không thỏa hiệp?" },
  { id: 6, name: "Ngã Rẽ Đồng Thuận (The Alignment)", prompt: "Lựa chọn hiện tại xuất phát từ giá trị thật hay nỗi sợ bị đánh giá?" },
  { id: 7, name: "Chiến Xa Định Hướng (The Vector)", prompt: "Đâu là 1 mục tiêu duy nhất xứng đáng dồn 80% tốc lực?" },
  { id: 8, name: "Nội Lực Bền Bỉ (The Resilience)", prompt: "Điều gì giúp bạn giữ bình tĩnh khi áp lực lên đỉnh?" },
  { id: 9, name: "Ngọn Đèn Soi Chiếu (The Lantern)", prompt: "Bạn cần khoảng lặng bao lâu để nhìn rõ bước tiếp theo?" },
  { id: 10, name: "Bánh Xe Chu Kỳ (The Cycle)", prompt: "Pha hiện tại yêu cầu bạn tiến công hay tích lũy chờ thời?" },
  { id: 11, name: "Cán Cân Minh Bạch (The Equilibrium)", prompt: "Sự thật khách quan nào cần được đối diện không né tránh?" },
  { id: 12, name: "Góc Nhìn Đảo Chiều (The Reframe)", prompt: "Nếu dừng cố gắng kiểm soát vấn đề này, góc nhìn mới là gì?" },
  { id: 13, name: "Chuyển Hóa Tái Sinh (The Renewal)", prompt: "Thói quen hoặc cam kết cũ nào đã hết vai trò và cần khép lại?" },
  { id: 14, name: "Điều Hòa Đồng Nhịp (The Synthesis)", prompt: "Làm sao dung hòa hai cực đang kéo giằng trong lịch sống của bạn?" },
  { id: 15, name: "Chiếc Bóng Ràng Buộc (The Attachment)", prompt: "Nỗi lo hoặc thói quen ngắn hạn nào đang tiêu hao tự do của bạn?" },
  { id: 16, name: "Cú Chấn Tỉnh (The Disruption)", prompt: "Cấu trúc mong manh nào cần chủ động nâng cấp trước khi bị ép đổi?" },
  { id: 17, name: "Ngôi Sao Hy Vọng (The North Star)", prompt: "Tầm nhìn dài hạn 3 năm tới truyền cảm hứng lớn nhất cho bạn là gì?" },
  { id: 18, name: "Vùng Mờ Sương (The Unknown)", prompt: "Giả định nào bạn cần kiểm chứng bằng dữ kiện thực tế thay vì đoán?" },
  { id: 19, name: "Ánh Sáng Minh Định (The Clarity)", prompt: "Thành tựu hoặc thế mạnh rõ ràng nhất bạn cần nhân rộng ngay?" },
  { id: 20, name: "Tiếng Gọi Sứ Mệnh (The Calling)", prompt: "Bài học lặp lại trong quá khứ đang mời bạn bước lên vai trò nào?" },
  { id: 21, name: "Vòng Tròn Viên Mãn (The Integration)", prompt: "Điều gì cần hoàn tất dứt điểm để khép lại trọn vẹn chu kỳ này?" },
]);

export function computeSymbolicReflection({ seed = 1, drawCount = 3 } = {}) {
  const count = Math.min(5, Math.max(1, Number(drawCount) || 3));
  let s = Math.abs(Math.trunc(Number(seed) || 1)) + 17;
  const pool = [...ARCHETYPE_CARDS_22];
  const drawn = [];
  const positions = ["Bối cảnh hiện tại", "Điểm mù / Ràng buộc", "Hướng hành động chuyển hóa", "Nguồn lực hỗ trợ", "Kết quả dài hạn"];
  for (let i = 0; i < count; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const idx = s % pool.length;
    const card = pool.splice(idx, 1)[0];
    drawn.push({ position: positions[i], ...card });
  }
  return {
    method_id: "SYMBOLIC_REFLECTION",
    method_version: "2026.2.0-original",
    provenance: {
      deck: "Life Code OS Original HNH Archetypes (22)",
      seed,
      disclaimer: "Reflective psychology prompt only (K14); never a historical fact or event prediction.",
    },
    drawn,
  };
}
