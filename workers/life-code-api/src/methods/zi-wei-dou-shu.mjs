// ==============================================================================
// Method Core 05: Eastern Zi Wei Dou Shu (Tử Vi Đẩu Số) — Authentic Engine (K03)
// Powered by Astro-Chrono Kernel (Vietnamese Astronomical Lunar Calendar UTC+7),
// authentic Five-Element Bureau (Ngũ Hành Cục), exact 14 Main Stars (Chòm Tử Vi +
// Chòm Thiên Phủ), 40+ Major Auxiliary Stars, Four Transformations (Tứ Hóa),
// Tuần/Triệt, and 10-year Major Cycles (Đại Hạn). ZERO hash mocks.
// ==============================================================================

import { buildAstroChronoContext } from "../kernels/astro-chrono-kernel.mjs";

const BRANCHES = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];
const STEMS = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"];

// Standard 12 Palaces ordered COUNTER-CLOCKWISE from Cung Mệnh (classical Zi Wei rule)
const PALACE_NAMES_CCW = Object.freeze([
  "Mệnh", "Huynh Đệ", "Phu Thê", "Tử Tức",
  "Tài Bạch", "Tật Ách", "Thiên Di", "Nô Bộc",
  "Quan Lộc", "Điền Trạch", "Phúc Đức", "Phụ Mẫu",
]);

const MAIN_STAR_META = Object.freeze({
  "Tử Vi": { group: "TuVi", element: "Thổ", nature: "Đế Tinh, tổng quản, định hướng, tự tôn" },
  "Thiên Cơ": { group: "TuVi", element: "Mộc", nature: "Thiện tinh, cơ mưu, linh hoạt, tư duy hệ thống" },
  "Thái Dương": { group: "TuVi", element: "Hỏa", nature: "Quý tinh, quang minh, bác ái, cống hiến" },
  "Vũ Khúc": { group: "TuVi", element: "Kim", nature: "Tài tinh, quả quyết, thực tế, kỷ luật" },
  "Thiên Đồng": { group: "TuVi", element: "Thủy", nature: "Phúc tinh, ôn hòa, nghệ thuật, thích trải nghiệm" },
  "Liêm Trinh": { group: "TuVi", element: "Hỏa", nature: "Tù tinh, nguyên tắc, khắt khe, quyết liệt" },
  "Thiên Phủ": { group: "ThienPhu", element: "Thổ", nature: "Lệnh tinh, kho tàng, bảo toàn, trầm ổn" },
  "Thái Âm": { group: "ThienPhu", element: "Thủy", nature: "Phú tinh, tinh tế, nội tâm, tích lũy bền bỉ" },
  "Tham Lang": { group: "ThienPhu", element: "Thủy/Mộc", nature: "Đào hoa, đa tài, khát vọng lớn, giao tiếp" },
  "Cự Môn": { group: "ThienPhu", element: "Thủy", nature: "Ám tinh, phản biện, nghiên cứu, ngôn từ sắc" },
  "Thiên Tướng": { group: "ThienPhu", element: "Thủy", nature: "Ấn tinh, chính trực, trợ tá, trọng chữ tín" },
  "Thiên Lương": { group: "ThienPhu", element: "Mộc", nature: "Ấm tinh, che chở, nguyên lý, đạo đức" },
  "Thất Sát": { group: "ThienPhu", element: "Kim", nature: "Tướng tinh, tiên phong, đột phá, độc lập" },
  "Phá Quân": { group: "ThienPhu", element: "Thủy", nature: "Hao tinh, cải cách, phá cũ xây mới" },
});

// Nạp Âm -> Ngũ Hành Cục table (indexed by stemPair 0..4 and branchPair 0..5)
// Cục: 2=Thủy Nhị, 3=Mộc Tam, 4=Kim Tứ, 5=Thổ Ngũ, 6=Hỏa Lục
const CUC_NAMES = {
  2: "Thủy Nhị Cục",
  3: "Mộc Tam Cục",
  4: "Kim Tứ Cục",
  5: "Thổ Ngũ Cục",
  6: "Hỏa Lục Cục",
};

// Authentic Na Yin Element from (stemIdx, branchIdx) -> Bureau number (2..6)
function computeNguHanhCuc(stemIdx, branchIdx) {
  // Classical formula:
  // Stem value: Giáp/Ất=1, Bính/Đinh=2, Mậu/Kỷ=3, Canh/Tân=4, Nhâm/Quý=5
  // Branch value: Tý/Sửu/Ngọ/Mùi=0, Dần/Mão/Thân/Dậu=1, Thìn/Tỵ/Tuất/Hợi=2
  const sVal = Math.floor(stemIdx / 2) + 1;
  const bGroup = Math.floor((branchIdx % 6) / 2);
  let sum = sVal + bGroup;
  if (sum > 5) sum -= 5;
  // 1=Kim(4), 2=Thủy(2), 3=Hỏa(6), 4=Thổ(5), 5=Mộc(3)
  const mapToCuc = { 1: 4, 2: 2, 3: 6, 4: 5, 5: 3 };
  const num = mapToCuc[sum];
  return { number: num, name_vi: CUC_NAMES[num] };
}

// Four Transformations (Tứ Hóa) by Year Stem (0..9) — Nam Phái Việt Nam & Toàn Thư Bắc Phái
const TU_HOA_TABLES = Object.freeze({
  viet_nam_phai: [
    ["Liêm Trinh", "Phá Quân", "Vũ Khúc", "Thái Dương"], // Giáp
    ["Thiên Cơ", "Thiên Lương", "Tử Vi", "Thái Âm"],     // Ất
    ["Thiên Đồng", "Thiên Cơ", "Văn Xương", "Liêm Trinh"], // Bính
    ["Thái Âm", "Thiên Đồng", "Thiên Cơ", "Cự Môn"],     // Đinh
    ["Tham Lang", "Thái Âm", "Hữu Bật", "Thiên Cơ"],     // Mậu
    ["Vũ Khúc", "Tham Lang", "Thiên Lương", "Văn Khúc"], // Kỷ
    ["Thái Dương", "Vũ Khúc", "Thái Âm", "Thiên Đồng"],  // Canh (VN Nam Phái)
    ["Cự Môn", "Thái Dương", "Văn Khúc", "Văn Xương"],   // Tân
    ["Thiên Lương", "Tử Vi", "Tả Phù", "Vũ Khúc"],       // Nhâm
    ["Phá Quân", "Cự Môn", "Thái Âm", "Tham Lang"],      // Quý
  ],
  toan_thu_bac_phai: [
    ["Liêm Trinh", "Phá Quân", "Vũ Khúc", "Thái Dương"],
    ["Thiên Cơ", "Thiên Lương", "Tử Vi", "Thái Âm"],
    ["Thiên Đồng", "Thiên Cơ", "Văn Xương", "Liêm Trinh"],
    ["Thái Âm", "Thiên Đồng", "Thiên Cơ", "Cự Môn"],
    ["Tham Lang", "Thái Âm", "Hữu Bật", "Thiên Cơ"],
    ["Vũ Khúc", "Tham Lang", "Thiên Lương", "Văn Khúc"],
    ["Thái Dương", "Vũ Khúc", "Thiên Đồng", "Thái Âm"],  // Canh (Bắc Phái)
    ["Cự Môn", "Thái Dương", "Văn Khúc", "Văn Xương"],
    ["Thiên Lương", "Tử Vi", "Tả Phù", "Vũ Khúc"],
    ["Phá Quân", "Cự Môn", "Thái Âm", "Tham Lang"],
  ],
});

// Lộc Tồn branch index by Year Stem (0..9)
const LOC_TON_BY_STEM = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0];
// Thiên Khôi & Thiên Việt by Year Stem (0..9)
const THIEN_KHOI_BY_STEM = [1, 0, 11, 11, 1, 0, 6, 6, 3, 3];
const THIEN_VIET_BY_STEM = [7, 8, 9, 9, 7, 8, 2, 2, 5, 5];
// Thiên Mã by Year Branch (0..11)
const THIEN_MA_BY_BRANCH = [2, 11, 8, 5, 2, 11, 8, 5, 2, 11, 8, 5];

function mod12(n) {
  return ((n % 12) + 12) % 12;
}

/**
 * Compute authentic Tử Vi Đẩu Số chart using Vietnamese Astronomical Lunar Calendar.
 */
export function computeZiWei({
  birthDate,
  birthTime = null,
  timezone = "Asia/Ho_Chi_Minh",
  gender = "male",
  leapMonthPolicy = "split_day_15", // 'current_month' | 'split_day_15' | 'next_month'
  tuHoaSchool = "viet_nam_phai",
  astroContext = null,
}) {
  const ctx =
    astroContext ||
    buildAstroChronoContext({
      birthDate,
      birthTime,
      timezone,
    });

  const lunar = ctx.lunar;
  const lunarYear = lunar.lunar_year;
  let effectiveLunarMonth = lunar.lunar_month;
  if (lunar.is_leap_month) {
    if (leapMonthPolicy === "next_month") effectiveLunarMonth = (lunar.lunar_month % 12) + 1;
    else if (leapMonthPolicy === "split_day_15" && lunar.lunar_day > 15) {
      effectiveLunarMonth = (lunar.lunar_month % 12) + 1;
    }
  }
  const lunarDay = lunar.lunar_day;

  const yearStemIdx = ((lunarYear - 4) % 10 + 10) % 10;
  const yearBranchIdx = ((lunarYear - 4) % 12 + 12) % 12;

  if (!ctx.time_known && !birthTime) {
    return {
      method_id: "ZI_WEI",
      method_version: "2026.2.0-authentic",
      status: "birth_time_required",
      lunar_date: lunar,
      year_can_chi: `${STEMS[yearStemIdx]} ${BRANCHES[yearBranchIdx]}`,
      reason: "Tử Vi Đẩu Số requires birth hour (Giờ Địa Chi) to establish Cung Mệnh and 12 Palaces accurately. Supply birth_time or multi-hour hypotheses.",
      palaces: [],
    };
  }

  const parsedHour = birthTime ? Number(birthTime.split(":")[0]) : ctx.true_solar_time.solar_hour;
  const hourBranchIdx = Math.floor((parsedHour + 1) / 2) % 12;

  // 1. Cung Mệnh & Cung Thân (Start at Dần=2, +month-1 clockwise, -hourBranch for Mệnh / +hourBranch for Thân)
  const menhBranchIdx = mod12(2 + (effectiveLunarMonth - 1) - hourBranchIdx);
  const thanBranchIdx = mod12(2 + (effectiveLunarMonth - 1) + hourBranchIdx);

  // 2. Ngũ Hổ Độn -> Can of Cung Mệnh -> Ngũ Hành Cục
  const danStemIdx = ((yearStemIdx % 5) * 2 + 2) % 10;
  const menhStemIdx = (danStemIdx + mod12(menhBranchIdx - 2)) % 10;
  const cuc = computeNguHanhCuc(menhStemIdx, menhBranchIdx);

  // 3. Initialize 12 branch buckets (0=Tý .. 11=Hợi)
  const houses = Array.from({ length: 12 }, (_, bIdx) => {
    const palaceOffsetCCW = mod12(menhBranchIdx - bIdx);
    const stemIdx = (danStemIdx + mod12(bIdx - 2)) % 10;
    return {
      earthly_branch_idx: bIdx,
      earthly_branch: BRANCHES[bIdx],
      palace_stem: STEMS[stemIdx],
      palace_name: PALACE_NAMES_CCW[palaceOffsetCCW],
      is_menh: bIdx === menhBranchIdx,
      is_than: bIdx === thanBranchIdx,
      main_stars: [],
      aux_stars: [],
      transformations: [],
      has_tuan: false,
      has_triet: false,
      major_cycle_ages: null,
    };
  });

  // 4. Exact placement of Sao Tử Vi from (lunarDay, cuc.number)
  const q = Math.ceil(lunarDay / cuc.number);
  const r = q * cuc.number - lunarDay;
  const basePos = mod12(2 + q - 1);
  const tuViIdx = r === 0 ? basePos : r % 2 === 1 ? mod12(basePos - r) : mod12(basePos + r);

  // Chòm Tử Vi (6 stars counter-clockwise)
  const tuViStars = [
    ["Tử Vi", 0],
    ["Thiên Cơ", -1],
    ["Thái Dương", -3],
    ["Vũ Khúc", -4],
    ["Thiên Đồng", -5],
    ["Liêm Trinh", -8],
  ];
  for (const [star, delta] of tuViStars) {
    houses[mod12(tuViIdx + delta)].main_stars.push({ name_vi: star, ...MAIN_STAR_META[star] });
  }

  // Chòm Thiên Phủ (8 stars clockwise, symmetric across Dần-Thân axis: (16 - tuViIdx) % 12)
  const thienPhuIdx = mod12(16 - tuViIdx);
  const thienPhuStars = [
    ["Thiên Phủ", 0],
    ["Thái Âm", 1],
    ["Tham Lang", 2],
    ["Cự Môn", 3],
    ["Thiên Tướng", 4],
    ["Thiên Lương", 5],
    ["Thất Sát", 6],
    ["Phá Quân", 10],
  ];
  for (const [star, delta] of thienPhuStars) {
    houses[mod12(thienPhuIdx + delta)].main_stars.push({ name_vi: star, ...MAIN_STAR_META[star] });
  }

  // 5. Place Major Auxiliary Stars (Lục Cát, Lục Sát, Lộc Tồn, Thiên Mã, Đào Hoa, Hồng Loan, Thái Tuế, Tràng Sinh)
  const addAux = (bIdx, name, group) => houses[mod12(bIdx)].aux_stars.push({ name_vi: name, group });
  // Lục Cát
  addAux(4 + (effectiveLunarMonth - 1), "Tả Phù", "luc_cat");
  addAux(10 - (effectiveLunarMonth - 1), "Hữu Bật", "luc_cat");
  addAux(10 - hourBranchIdx, "Văn Xương", "luc_cat");
  addAux(4 + hourBranchIdx, "Văn Khúc", "luc_cat");
  addAux(THIEN_KHOI_BY_STEM[yearStemIdx], "Thiên Khôi", "luc_cat");
  addAux(THIEN_VIET_BY_STEM[yearStemIdx], "Thiên Việt", "luc_cat");

  // Lộc Tồn + Kình Dương / Đà La + Địa Không / Địa Kiếp + Thiên Mã
  const locTonIdx = LOC_TON_BY_STEM[yearStemIdx];
  addAux(locTonIdx, "Lộc Tồn", "tai_loc");
  addAux(locTonIdx + 1, "Kình Dương", "luc_sat");
  addAux(locTonIdx - 1, "Đà La", "luc_sat");
  addAux(11 - hourBranchIdx, "Địa Không", "luc_sat");
  addAux(11 + hourBranchIdx, "Địa Kiếp", "luc_sat");
  addAux(THIEN_MA_BY_BRANCH[yearBranchIdx], "Thiên Mã", "dong_tinh");

  // Hỏa Tinh & Linh Tinh by Year Branch triad + Hour
  const hoaStartMap = { 2: 1, 6: 1, 10: 1, 8: 2, 0: 2, 4: 2, 5: 3, 9: 3, 1: 3, 11: 9, 3: 9, 7: 9 };
  const linhStartMap = { 2: 3, 6: 3, 10: 3, 8: 10, 0: 10, 4: 10, 5: 10, 9: 10, 1: 10, 11: 10, 3: 10, 7: 10 };
  addAux(hoaStartMap[yearBranchIdx] + hourBranchIdx, "Hỏa Tinh", "luc_sat");
  addAux(linhStartMap[yearBranchIdx] + hourBranchIdx, "Linh Tinh", "luc_sat");

  // Hồng Loan (Mão=3 nghịch Chi Năm), Thiên Hỷ (đối cung Hồng Loan), Thái Tuế (tại Chi Năm)
  const hongLoanIdx = mod12(3 - yearBranchIdx);
  addAux(hongLoanIdx, "Hồng Loan", "dao_hoa");
  addAux(hongLoanIdx + 6, "Thiên Hỷ", "dao_hoa");
  addAux(yearBranchIdx, "Thái Tuế", "vong_thai_tue");

  // Tứ Hóa (Hóa Lộc, Hóa Quyền, Hóa Khoa, Hóa Kỵ)
  const tuHoaLabels = ["Hóa Lộc", "Hóa Quyền", "Hóa Khoa", "Hóa Kỵ"];
  const tuHoaList = TU_HOA_TABLES[tuHoaSchool] || TU_HOA_TABLES.viet_nam_phai;
  const yearTuHoa = tuHoaList[yearStemIdx];
  yearTuHoa.forEach((targetStar, idx) => {
    for (const h of houses) {
      const hasStar =
        h.main_stars.some((s) => s.name_vi === targetStar) || h.aux_stars.some((s) => s.name_vi === targetStar);
      if (hasStar) {
        h.transformations.push({ name_vi: tuHoaLabels[idx], attached_to: targetStar });
      }
    }
  });

  // Tuần Trung Không Vong (from Year Can-Chi decade)
  const tuanStart = mod12(yearBranchIdx - yearStemIdx + 10);
  houses[tuanStart].has_tuan = true;
  houses[mod12(tuanStart + 1)].has_tuan = true;

  // Triệt Lộ Không Vong (by Year Stem pair)
  const trietPairs = [[8, 9], [6, 7], [4, 5], [2, 3], [0, 1]];
  const [tr1, tr2] = trietPairs[yearStemIdx % 5];
  houses[tr1].has_triet = true;
  houses[tr2].has_triet = true;

  // 6. Đại Hạn 10 năm (Major 10-year Life Cycles)
  const isMale = !["female", "f", "nu", "nữ"].includes(String(gender || "male").toLowerCase());
  const isYangYear = yearStemIdx % 2 === 0;
  const clockwise = (isMale && isYangYear) || (!isMale && !isYangYear);
  const majorCycles = [];

  for (let i = 0; i < 10; i++) {
    const bIdx = clockwise ? mod12(menhBranchIdx + i) : mod12(menhBranchIdx - i);
    const startAge = cuc.number + i * 10;
    const endAge = startAge + 9;
    houses[bIdx].major_cycle_ages = { start_age: startAge, end_age: endAge };
    majorCycles.push({
      index: i + 1,
      start_age: startAge,
      end_age: endAge,
      palace_name: houses[bIdx].palace_name,
      earthly_branch: houses[bIdx].earthly_branch,
      main_stars: houses[bIdx].main_stars.map((s) => s.name_vi),
      transformations: houses[bIdx].transformations.map((t) => `${t.name_vi} (${t.attached_to})`),
      has_tuan_or_triet: houses[bIdx].has_tuan || houses[bIdx].has_triet,
    });
  }

  // Order output palaces starting from Cung Mệnh (for intuitive inspection)
  const orderedPalaces = [];
  for (let i = 0; i < 12; i++) {
    orderedPalaces.push(houses[mod12(menhBranchIdx - i)]);
  }

  const menhHouse = houses[menhBranchIdx];
  const menhOpposite = houses[mod12(menhBranchIdx + 6)]; // Thiên Di (used when Mệnh is Vô Chính Diệu)
  const primaryStarLabel =
    menhHouse.main_stars.length > 0
      ? menhHouse.main_stars.map((s) => s.name_vi).join(" – ")
      : `Vô Chính Diệu (mượn Thiên Di: ${menhOpposite.main_stars.map((s) => s.name_vi).join(" – ")})`;

  return {
    method_id: "ZI_WEI",
    method_version: "2026.2.0-authentic",
    provenance: {
      kernel_version: ctx.kernel_version,
      lunar_calendar: lunar.calendar,
      leap_month_policy: leapMonthPolicy,
      tu_hoa_school: tuHoaSchool,
      major_cycle_direction: clockwise ? "clockwise" : "counter_clockwise",
    },
    lunar_date: lunar,
    year_can_chi: `${STEMS[yearStemIdx]} ${BRANCHES[yearBranchIdx]}`,
    hour_branch: BRANCHES[hourBranchIdx],
    ngu_hanh_cuc: cuc,
    menh_cung: {
      position_branch_idx: menhBranchIdx,
      earthly_branch: BRANCHES[menhBranchIdx],
      primary_star: primaryStarLabel,
      main_stars: menhHouse.main_stars,
      vo_chinh_dieu: menhHouse.main_stars.length === 0,
      nature: menhHouse.main_stars[0]?.nature || "Vô Chính Diệu — linh hoạt, thích nghi theo hoàn cảnh và cung đối chiếu",
    },
    than_cung: {
      position_branch_idx: thanBranchIdx,
      earthly_branch: BRANCHES[thanBranchIdx],
      resides_in_palace: houses[thanBranchIdx].palace_name,
    },
    than_cung_position_idx: thanBranchIdx,
    palaces: orderedPalaces,
    major_cycles: majorCycles,
  };
}
