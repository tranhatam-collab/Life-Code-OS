// ==============================================================================
// Method Core 04: Eastern BaZi (Four Pillars / Tứ Trụ) Canonical Adapter
// Addresses AF-23: Solar / Lunar BaZi computation, Can Chi and 5 Elements
// ==============================================================================

const HEAVENLY_STEMS = [
  { name_vi: "Giáp", element: "Mộc", polarity: "Yang" },
  { name_vi: "Ất", element: "Mộc", polarity: "Yin" },
  { name_vi: "Bính", element: "Hỏa", polarity: "Yang" },
  { name_vi: "Đinh", element: "Hỏa", polarity: "Yin" },
  { name_vi: "Mậu", element: "Thổ", polarity: "Yang" },
  { name_vi: "Kỷ", element: "Thổ", polarity: "Yin" },
  { name_vi: "Canh", element: "Kim", polarity: "Yang" },
  { name_vi: "Tân", element: "Kim", polarity: "Yin" },
  { name_vi: "Nhâm", element: "Thủy", polarity: "Yang" },
  { name_vi: "Quý", element: "Thủy", polarity: "Yin" },
];

const EARTHLY_BRANCHES = [
  { name_vi: "Tý", animal: "Chuột", element: "Thủy" },
  { name_vi: "Sửu", animal: "Trâu", element: "Thổ" },
  { name_vi: "Dần", animal: "Hổ", element: "Mộc" },
  { name_vi: "Mão", animal: "Mèo", element: "Mộc" },
  { name_vi: "Thìn", animal: "Rồng", element: "Thổ" },
  { name_vi: "Tỵ", animal: "Rắn", element: "Hỏa" },
  { name_vi: "Ngọ", animal: "Ngựa", element: "Hỏa" },
  { name_vi: "Mùi", animal: "Dê", element: "Thổ" },
  { name_vi: "Thân", animal: "Khỉ", element: "Kim" },
  { name_vi: "Dậu", animal: "Gà", element: "Kim" },
  { name_vi: "Tuất", animal: "Chó", element: "Thổ" },
  { name_vi: "Hợi", animal: "Lợn", element: "Thủy" },
];

export function computeBaZi({ birthDate, birthTime = "12:00" }) {
  const parts = birthDate.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];

  const timeParts = birthTime.split(":").map(Number);
  const hour = timeParts[0] || 12;

  // 1. Year Pillar (Trụ Năm)
  // Base year 1984 is Giáp Tý (Stem index 0, Branch index 0)
  const stemYearIdx = (year - 4) % 10;
  const branchYearIdx = (year - 4) % 12;
  const yearStem = HEAVENLY_STEMS[(stemYearIdx + 10) % 10];
  const yearBranch = EARTHLY_BRANCHES[(branchYearIdx + 12) % 12];

  // 2. Month Pillar (Trụ Tháng)
  const branchMonthIdx = (month + 1) % 12;
  const stemMonthIdx = (yearStem ? (stemYearIdx % 5) * 2 + month : month) % 10;
  const monthStem = HEAVENLY_STEMS[stemMonthIdx % 10];
  const monthBranch = EARTHLY_BRANCHES[branchMonthIdx];

  // 3. Day Pillar (Trụ Ngày)
  const d = new Date(Date.UTC(year, month - 1, day));
  const epochDay = Math.floor(d.getTime() / (24 * 3600 * 1000));
  const stemDayIdx = (epochDay + 9) % 10;
  const branchDayIdx = (epochDay + 1) % 12;
  const dayStem = HEAVENLY_STEMS[(stemDayIdx + 10) % 10];
  const dayBranch = EARTHLY_BRANCHES[(branchDayIdx + 12) % 12];

  // 4. Hour Pillar (Trụ Giờ)
  const branchHourIdx = Math.floor((hour + 1) / 2) % 12;
  const stemHourIdx = ((dayStem ? (stemDayIdx % 5) * 2 : 0) + branchHourIdx) % 10;
  const hourStem = HEAVENLY_STEMS[stemHourIdx];
  const hourBranch = EARTHLY_BRANCHES[branchHourIdx];

  // Element Balance
  const elementCounts = { Kim: 0, Mộc: 0, Thủy: 0, Hỏa: 0, Thổ: 0 };
  const allElements = [
    yearStem.element, yearBranch.element,
    monthStem.element, monthBranch.element,
    dayStem.element, dayBranch.element,
    hourStem.element, hourBranch.element,
  ];
  for (const el of allElements) {
    elementCounts[el] = (elementCounts[el] || 0) + 1;
  }

  return {
    method_id: "BAZI",
    method_version: "2026.1.0",
    four_pillars: {
      year: { stem: yearStem.name_vi, branch: yearBranch.name_vi, element: yearStem.element },
      month: { stem: monthStem.name_vi, branch: monthBranch.name_vi, element: monthStem.element },
      day: { stem: dayStem.name_vi, branch: dayBranch.name_vi, element: dayStem.element, is_day_master: true },
      hour: { stem: hourStem.name_vi, branch: hourBranch.name_vi, element: hourStem.element },
    },
    day_master: {
      stem: dayStem.name_vi,
      element: dayStem.element,
      polarity: dayStem.polarity,
    },
    element_balance: elementCounts,
  };
}
