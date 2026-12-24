// ==============================================================================
// Life Code OS — Shared Astronomical & Calendar Kernel (K01: CAL-CIVIL / CAL-TERMS / CAL-LUNAR)
// High-precision VSOP87 / ELP2000 astronomical engine via `astronomy-engine`.
// Single mathematical source of truth feeding BaZi, Zi Wei, Astrology, Jyotish,
// Human Design, Gene Keys, Tam Thuc, and Regional Calendar engines.
// ==============================================================================

import * as Astronomy from "astronomy-engine";

export const KERNEL_VERSION = "2026.2.0-vsop87";

export const SOLAR_TERMS_24 = Object.freeze([
  { index: 0, lon: 315, key: "LI_CHUN", name_vi: "Lập Xuân", is_jie: true, bazi_month: 1 },
  { index: 1, lon: 330, key: "YU_SHUI", name_vi: "Vũ Thủy", is_jie: false, bazi_month: 1 },
  { index: 2, lon: 345, key: "JING_ZHE", name_vi: "Kinh Trập", is_jie: true, bazi_month: 2 },
  { index: 3, lon: 0, key: "CHUN_FEN", name_vi: "Xuân Phân", is_jie: false, bazi_month: 2 },
  { index: 4, lon: 15, key: "QING_MING", name_vi: "Thanh Minh", is_jie: true, bazi_month: 3 },
  { index: 5, lon: 30, key: "GU_YU", name_vi: "Cốc Vũ", is_jie: false, bazi_month: 3 },
  { index: 6, lon: 45, key: "LI_XIA", name_vi: "Lập Hạ", is_jie: true, bazi_month: 4 },
  { index: 7, lon: 60, key: "XIAO_MAN", name_vi: "Tiểu Mãn", is_jie: false, bazi_month: 4 },
  { index: 8, lon: 75, key: "MANG_ZHONG", name_vi: "Mang Chủng", is_jie: true, bazi_month: 5 },
  { index: 9, lon: 90, key: "XIA_ZHI", name_vi: "Hạ Chí", is_jie: false, bazi_month: 5 },
  { index: 10, lon: 105, key: "XIAO_SHU", name_vi: "Tiểu Thử", is_jie: true, bazi_month: 6 },
  { index: 11, lon: 120, key: "DA_SHU", name_vi: "Đại Thử", is_jie: false, bazi_month: 6 },
  { index: 12, lon: 135, key: "LI_QIU", name_vi: "Lập Thu", is_jie: true, bazi_month: 7 },
  { index: 13, lon: 150, key: "CHU_SHU", name_vi: "Xử Thử", is_jie: false, bazi_month: 7 },
  { index: 14, lon: 165, key: "BAI_LU", name_vi: "Bạch Lộ", is_jie: true, bazi_month: 8 },
  { index: 15, lon: 180, key: "QIU_FEN", name_vi: "Thu Phân", is_jie: false, bazi_month: 8 },
  { index: 16, lon: 195, key: "HAN_LU", name_vi: "Hàn Lộ", is_jie: true, bazi_month: 9 },
  { index: 17, lon: 210, key: "SHUANG_JIANG", name_vi: "Sương Giáng", is_jie: false, bazi_month: 9 },
  { index: 18, lon: 225, key: "LI_DONG", name_vi: "Lập Đông", is_jie: true, bazi_month: 10 },
  { index: 19, lon: 240, key: "XIAO_XUE", name_vi: "Tiểu Tuyết", is_jie: false, bazi_month: 10 },
  { index: 20, lon: 255, key: "DA_XUE", name_vi: "Đại Tuyết", is_jie: true, bazi_month: 11 },
  { index: 21, lon: 270, key: "DONG_ZHI", name_vi: "Đông Chí", is_jie: false, bazi_month: 11 },
  { index: 22, lon: 285, key: "XIAO_HAN", name_vi: "Tiểu Hàn", is_jie: true, bazi_month: 12 },
  { index: 23, lon: 300, key: "DA_HAN", name_vi: "Đại Hàn", is_jie: false, bazi_month: 12 },
]);

export function normalizeDeg(deg) {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

export function parseStrictIsoDate(dateStr) {
  if (!dateStr || typeof dateStr !== "string") {
    throw new Error("birth_date is required (YYYY-MM-DD)");
  }
  const m = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) throw new Error(`Invalid ISO date format: "${dateStr}"`);
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1800 || year > 2200) throw new Error(`Year out of astronomical range (1800-2200): ${year}`);
  if (month < 1 || month > 12) throw new Error(`Invalid month: ${month}`);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() + 1 !== month || check.getUTCDate() !== day) {
    throw new Error(`Impossible calendar date: "${dateStr}"`);
  }
  return { year, month, day };
}

export function parseStrictTime(timeStr) {
  if (timeStr == null || timeStr === "") return null;
  if (typeof timeStr !== "string") throw new Error("birth_time must be HH:MM or HH:MM:SS");
  const m = timeStr.trim().match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) throw new Error(`Invalid time format: "${timeStr}"`);
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  const second = m[3] ? Number(m[3]) : 0;
  if (hour > 23 || minute > 59 || second > 59) {
    throw new Error(`Out-of-range time: "${timeStr}"`);
  }
  return { hour, minute, second };
}

function getZoneParts(utcMs, timeZone) {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = fmt.formatToParts(new Date(utcMs));
  const map = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = Number(p.value);
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

function zoneOffsetMs(utcMs, timeZone) {
  const p = getZoneParts(utcMs, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - utcMs;
}

/**
 * CAL-CIVIL: Resolve local civil date/time + IANA timezone into exact UTC candidate(s).
 * Explicitly detects DST spring-forward GAP (0 candidates) and fall-back FOLD (2 candidates).
 */
export function resolveLocalDateTimeToUtc({ date, time = null, timezone = "Asia/Ho_Chi_Minh" }) {
  const { year, month, day } = parseStrictIsoDate(date);
  const parsedTime = parseStrictTime(time);

  // Validate IANA timezone
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date(0));
  } catch {
    throw new Error(`Invalid IANA timezone: "${timezone}"`);
  }

  if (!parsedTime) {
    // Missing birth_time: keep precision as date_only; reference noon local for non-hour methods only
    const probeMs = Date.UTC(year, month - 1, day, 12, 0, 0);
    const off = zoneOffsetMs(probeMs, timezone);
    const noonUtc = new Date(probeMs - off);
    return {
      status: "date_only",
      time_precision: "date_only",
      timezone,
      utc_offset_minutes: Math.round(off / 60000),
      candidates: [],
      reference_noon_utc: noonUtc.toISOString(),
    };
  }

  const { hour, minute, second } = parsedTime;
  const targetWallMs = Date.UTC(year, month - 1, day, hour, minute, second);

  // Probe full global UTC offset range [-12h .. +14h] + transition neighbors to catch every DST fold cleanly
  const seenOffsets = new Set();
  const candidates = [];
  for (let deltaHours = -14; deltaHours <= 14; deltaHours += 1) {
    const guessUtc = targetWallMs - deltaHours * 3600_000;
    const off = zoneOffsetMs(guessUtc, timezone);
    if (seenOffsets.has(off)) continue;
    seenOffsets.add(off);
    const candidateUtc = targetWallMs - off;
    const check = getZoneParts(candidateUtc, timezone);
    if (
      check.year === year &&
      check.month === month &&
      check.day === day &&
      check.hour === hour &&
      check.minute === minute &&
      check.second === second
    ) {
      candidates.push({
        utc_iso: new Date(candidateUtc).toISOString(),
        utc_ms: candidateUtc,
        utc_offset_minutes: Math.round(off / 60000),
      });
    }
  }

  candidates.sort((a, b) => a.utc_ms - b.utc_ms);

  if (candidates.length === 0) {
    return {
      status: "dst_gap",
      time_precision: "unresolved_gap",
      timezone,
      candidates: [],
      reason: `Local time ${date} ${time} does not exist in ${timezone} due to DST spring-forward transition.`,
    };
  }

  if (candidates.length > 1) {
    return {
      status: "dst_fold",
      time_precision: "ambiguous_fold",
      timezone,
      candidates,
      reason: `Local time ${date} ${time} occurred twice in ${timezone} due to DST fall-back transition.`,
    };
  }

  return {
    status: "exact",
    time_precision: "exact_minute",
    timezone,
    utc_offset_minutes: candidates[0].utc_offset_minutes,
    utc_iso: candidates[0].utc_iso,
    utc_ms: candidates[0].utc_ms,
    candidates,
  };
}

/**
 * Apparent Tropical Ecliptic Longitude (Equinox of Date) for any planet/Sun/Moon.
 * Accuracy < 0.01 deg (VSOP87 / ELP2000).
 */
export function getTropicalLongitude(body, utcDate) {
  if (body === Astronomy.Body.Sun) {
    return normalizeDeg(Astronomy.SunPosition(utcDate).elon);
  }
  if (body === Astronomy.Body.Moon) {
    return normalizeDeg(Astronomy.EclipticGeoMoon(utcDate).lon);
  }
  const vecJ2000 = Astronomy.GeoVector(body, utcDate, true);
  const rot = Astronomy.Rotation_EQJ_EQD(utcDate);
  const vecEqd = Astronomy.RotateVector(rot, vecJ2000);
  const tilt = Astronomy.e_tilt(Astronomy.MakeTime(utcDate));
  const eps = (tilt.tobl * Math.PI) / 180;
  const x = vecEqd.x;
  const y = vecEqd.y * Math.cos(eps) + vecEqd.z * Math.sin(eps);
  return normalizeDeg((Math.atan2(y, x) * 180) / Math.PI);
}

/**
 * Mean & True Lunar North Node (Rahu / La Hau) via Meeus Astronomical Algorithms Ch. 47.
 */
export function getLunarNodes(utcDate) {
  const astroTime = Astronomy.MakeTime(utcDate);
  const T = astroTime.tt / 36525.0; // Julian centuries from J2000.0 (TT)
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T3 * T;

  // Mean longitude of ascending node of Moon (Meeus eq. 47.7)
  const meanNode = normalizeDeg(
    125.0445479 - 1934.1362891 * T + 0.0020754 * T2 + T3 / 467441.0 - T4 / 60616000.0
  );

  // Mean anomaly of Sun (M), Moon (M'), argument of latitude (F), elongation (D)
  const D = normalizeDeg(297.8501921 + 445267.1114034 * T - 0.0018819 * T2);
  const M = normalizeDeg(357.5291092 + 35999.0502909 * T - 0.0001536 * T2);
  const Mp = normalizeDeg(134.9633964 + 477198.8675055 * T + 0.0087414 * T2);
  const F = normalizeDeg(93.272095 + 483202.0175233 * T - 0.0036539 * T2);
  const toRad = Math.PI / 180;

  // Periodic perturbation terms for True Node
  const trueNode = normalizeDeg(
    meanNode -
      1.4979 * Math.sin(2 * (D - F) * toRad) -
      0.15 * Math.sin(M * toRad) -
      0.1226 * Math.sin(2 * D * toRad) +
      0.1176 * Math.sin(2 * F * toRad) -
      0.0801 * Math.sin(2 * (Mp - F) * toRad)
  );

  return {
    mean_north_node: Number(meanNode.toFixed(6)),
    mean_south_node: Number(normalizeDeg(meanNode + 180).toFixed(6)),
    true_north_node: Number(trueNode.toFixed(6)),
    true_south_node: Number(normalizeDeg(trueNode + 180).toFixed(6)),
  };
}

/**
 * Lahiri (Chitrapaksha) Ayanamsa for Sidereal Vedic / Jyotish calculations.
 */
export function getLahiriAyanamsa(utcDate) {
  const astroTime = Astronomy.MakeTime(utcDate);
  const yearsSinceJ2000 = astroTime.tt / 365.25;
  // IAU / Indian Astronomical Ephemeris Chitrapaksha reference at J2000.0 = 23° 51' 25.5324" = 23.857092°
  const ayanamsa = 23.857092 + (50.2879695 / 3600) * yearsSinceJ2000 + (0.000111 / 3600) * yearsSinceJ2000 * yearsSinceJ2000;
  return Number(ayanamsa.toFixed(6));
}

/**
 * Compute Equation of Time (minutes) and True Solar Time at observer's longitude.
 */
export function computeTrueSolarTime({ utcDate, longitudeDeg = 105.85 }) {
  const astroTime = Astronomy.MakeTime(utcDate);
  // Apparent Sun right ascension in hours
  const sunVec = Astronomy.GeoVector(Astronomy.Body.Sun, astroTime, true);
  const eqd = Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(astroTime), sunVec);
  let raHours = (Math.atan2(eqd.y, eqd.x) * 12) / Math.PI;
  if (raHours < 0) raHours += 24;

  // Greenwich Mean Sidereal Time in hours
  const gmst = Astronomy.SiderealTime(astroTime);
  // Greenwich Hour Angle of Apparent Sun (in hours): GHA = GMST - RA
  let ghaHours = gmst - raHours;
  // Mean Solar Time at Greenwich (in hours from noon): UT - 12
  const utHours =
    utcDate.getUTCHours() +
    utcDate.getUTCMinutes() / 60 +
    utcDate.getUTCSeconds() / 3600 +
    utcDate.getUTCMilliseconds() / 3600000;
  let meanGha = utHours - 12;

  // Equation of Time = Apparent GHA - Mean GHA (wrapped to [-12, +12] hours)
  let eotHours = ghaHours - meanGha;
  while (eotHours > 12) eotHours -= 24;
  while (eotHours < -12) eotHours += 24;
  const eotMinutes = eotHours * 60;

  // Local Apparent Solar Time = UT + longitude/15 + EoT
  const lonOffsetMinutes = longitudeDeg * 4;
  const totalSolarMs = utcDate.getTime() + (lonOffsetMinutes + eotMinutes) * 60_000;
  const solarDate = new Date(totalSolarMs);

  return {
    longitude_deg: longitudeDeg,
    equation_of_time_minutes: Number(eotMinutes.toFixed(3)),
    true_solar_iso_local: solarDate.toISOString().replace("Z", ""),
    solar_year: solarDate.getUTCFullYear(),
    solar_month: solarDate.getUTCMonth() + 1,
    solar_day: solarDate.getUTCDate(),
    solar_hour: solarDate.getUTCHours(),
    solar_minute: solarDate.getUTCMinutes(),
    solar_second: solarDate.getUTCSeconds(),
  };
}

/**
 * CAL-TERMS: Find exact UTC instant of a Solar Term (0..23) in a given Gregorian year.
 */
export function findSolarTermUtc(gregorianYear, targetLonDeg) {
  // On Jan 1, Sun longitude is ~280°. Estimate day-of-year directly and bracket +/- 18 days.
  const jan1Ms = Date.UTC(gregorianYear, 0, 1);
  const offsetDeg = normalizeDeg(targetLonDeg - 280);
  const approxDayOfYear = (offsetDeg / 360) * 365.2422;
  const searchFrom = new Date(jan1Ms + (approxDayOfYear - 18) * 86400_000);
  const res = Astronomy.SearchSunLongitude(targetLonDeg, searchFrom, 40);
  if (!res) {
    throw new Error(`Failed to locate solar term ${targetLonDeg}° in year ${gregorianYear}`);
  }
  return res.date;
}

/**
 * CAL-TERMS: Exact current Solar Term, surrounding Jie (major BaZi month boundaries),
 * and Li Chun (Start of Spring) boundary for the given UTC instant.
 */
export function getSolarTermContext(utcDate) {
  const year = utcDate.getUTCFullYear();
  const sunLon = getTropicalLongitude(Astronomy.Body.Sun, utcDate);

  // Li Chun (315°) of this Gregorian year
  const liChunThisYear = findSolarTermUtc(year, 315);
  const baziYear = utcDate.getTime() >= liChunThisYear.getTime() ? year : year - 1;

  // Map sunLon into SOLAR_TERMS_24 (starting at 315° = index 0)
  const shifted = normalizeDeg(sunLon - 315);
  const termIdx = Math.floor(shifted / 15) % 24;
  const currentTerm = SOLAR_TERMS_24[termIdx];

  // Find surrounding Jie terms (even indices in SOLAR_TERMS_24: 315, 345, 15, 45, ..., 285)
  const prevJieIdx = termIdx % 2 === 0 ? termIdx : termIdx - 1;
  const nextJieIdx = (prevJieIdx + 2) % 24;
  const prevJieLon = SOLAR_TERMS_24[prevJieIdx].lon;
  const nextJieLon = SOLAR_TERMS_24[nextJieIdx].lon;

  // Search backward for prevJie and forward for nextJie
  const prevJieSearchStart = new Date(utcDate.getTime() - 35 * 86400_000);
  const prevJieRes = Astronomy.SearchSunLongitude(prevJieLon, prevJieSearchStart, 40);
  const nextJieRes = Astronomy.SearchSunLongitude(nextJieLon, utcDate, 40);

  return {
    sun_longitude_deg: Number(sunLon.toFixed(6)),
    bazi_year: baziYear,
    bazi_month_index: currentTerm.bazi_month, // 1 = Dần (Lập Xuân) .. 12 = Sửu (Tiểu Hàn)
    li_chun_utc: liChunThisYear.toISOString(),
    current_term: currentTerm,
    prev_jie: {
      ...SOLAR_TERMS_24[prevJieIdx],
      utc_iso: prevJieRes ? prevJieRes.date.toISOString() : null,
      utc_ms: prevJieRes ? prevJieRes.date.getTime() : null,
    },
    next_jie: {
      ...SOLAR_TERMS_24[nextJieIdx],
      utc_iso: nextJieRes ? nextJieRes.date.toISOString() : null,
      utc_ms: nextJieRes ? nextJieRes.date.getTime() : null,
    },
  };
}

// ------------------------------------------------------------------------------
// CAL-LUNAR: High-precision Astronomical Vietnamese Lunar Calendar (UTC+7)
// Based on true astronomical New Moons (SearchMoonPhase 0°) and Major Solar Terms
// (Trung Khí / multiples of 30° ecliptic longitude, anchored at Dong Chi 270°).
// ------------------------------------------------------------------------------

function localDayNumber(utcDate, tzOffsetHours) {
  return Math.floor((utcDate.getTime() + tzOffsetHours * 3600_000) / 86400_000);
}

function getMajorSolarTermIndexAtLocalDayStart(dayNum, tzOffsetHours) {
  // Moment at 00:00:00 local time on `dayNum`
  const utcMs = dayNum * 86400_000 - tzOffsetHours * 3600_000;
  const lon = getTropicalLongitude(Astronomy.Body.Sun, new Date(utcMs));
  return Math.floor(lon / 30); // 0=[0..30), ..., 9=[270..300) (Đông Chí)
}

function findNewMoonDayNumbersBetween(startUtc, endUtc, tzOffsetHours) {
  const days = [];
  let cursor = new Date(startUtc.getTime());
  while (cursor.getTime() <= endUtc.getTime()) {
    const nm = Astronomy.SearchMoonPhase(0, cursor, 35);
    if (!nm || nm.date.getTime() > endUtc.getTime()) break;
    const dn = localDayNumber(nm.date, tzOffsetHours);
    if (days.length === 0 || dn > days[days.length - 1]) {
      days.push(dn);
    }
    cursor = new Date(nm.date.getTime() + 25 * 86400_000);
  }
  return days;
}

function getMonth11StartDay(gregorianYear, tzOffsetHours) {
  // Month 11 always contains Winter Solstice (Dong Chi, Sun longitude = 270°)
  const dongChi = findSolarTermUtc(gregorianYear, 270);
  const dongChiDay = localDayNumber(dongChi, tzOffsetHours);
  // Find the New Moon on or immediately before dongChiDay
  const searchStart = new Date(dongChi.getTime() - 32 * 86400_000);
  const newMoons = findNewMoonDayNumbersBetween(searchStart, new Date(dongChi.getTime() + 5 * 86400_000), tzOffsetHours);
  let m11 = newMoons[0];
  for (const dn of newMoons) {
    if (dn <= dongChiDay) m11 = dn;
  }
  return m11;
}

/**
 * Convert Gregorian civil date (year, month, day) to Astronomical Lunar Date
 * at the specified timezone (default UTC+7 for Vietnam).
 */
export function solarToLunarVN(year, month, day, tzOffsetHours = 7) {
  // Verify date
  parseStrictIsoDate(`${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  const targetDayNum = Math.floor(Date.UTC(year, month - 1, day) / 86400_000);

  // Locate surrounding Month-11 (Winter Solstice) anchors
  let a11 = getMonth11StartDay(year, tzOffsetHours);
  let b11;
  let lunarYear;
  if (a11 > targetDayNum) {
    b11 = a11;
    a11 = getMonth11StartDay(year - 1, tzOffsetHours);
    lunarYear = year;
  } else {
    b11 = getMonth11StartDay(year + 1, tzOffsetHours);
    lunarYear = year + 1;
  }

  // Enumerate all New Moons from a11 through b11
  const a11Utc = new Date(a11 * 86400_000 - tzOffsetHours * 3600_000 - 2 * 86400_000);
  const b11Utc = new Date(b11 * 86400_000 - tzOffsetHours * 3600_000 + 2 * 86400_000);
  const rawMoons = findNewMoonDayNumbersBetween(a11Utc, b11Utc, tzOffsetHours);
  const moons = rawMoons.filter((dn) => dn >= a11 && dn <= b11);

  // Locate lunar month containing targetDayNum
  let monthIdx = 0;
  for (let i = 0; i < moons.length - 1; i++) {
    if (targetDayNum >= moons[i] && targetDayNum < moons[i + 1]) {
      monthIdx = i;
      break;
    }
  }

  const lunarDay = targetDayNum - moons[monthIdx] + 1;
  const monthDays = moons[monthIdx + 1] - moons[monthIdx];
  const hasLeap = moons.length - 1 === 13; // 13 synodic months between two Dong Chi anchors

  let leapIndex = -1;
  if (hasLeap) {
    // First lunar month whose start and next start share the same major solar term (contains no Trung Khi)
    for (let i = 1; i < moons.length - 1; i++) {
      const zStart = getMajorSolarTermIndexAtLocalDayStart(moons[i], tzOffsetHours);
      const zEnd = getMajorSolarTermIndexAtLocalDayStart(moons[i + 1], tzOffsetHours);
      if (zStart === zEnd) {
        leapIndex = i;
        break;
      }
    }
  }

  let effectiveOffset = monthIdx;
  let isLeapMonth = false;
  if (hasLeap && leapIndex !== -1) {
    if (monthIdx === leapIndex) {
      isLeapMonth = true;
      effectiveOffset = monthIdx - 1;
    } else if (monthIdx > leapIndex) {
      effectiveOffset = monthIdx - 1;
    }
  }

  // Offset 0 = Month 11 of (lunarYear - 1), Offset 1 = Month 12, Offset 2 = Month 1 of lunarYear
  let lunarMonth = effectiveOffset + 11;
  let finalYear = lunarYear - 1;
  if (lunarMonth > 12) {
    lunarMonth -= 12;
    finalYear = lunarYear;
  }

  return {
    calendar: tzOffsetHours === 7 ? "VIETNAMESE_LUNAR_UTC7" : `EAST_ASIAN_LUNAR_UTC${tzOffsetHours >= 0 ? "+" : ""}${tzOffsetHours}`,
    lunar_year: finalYear,
    lunar_month: lunarMonth,
    lunar_day: lunarDay,
    is_leap_month: isLeapMonth,
    month_length_days: monthDays,
    timezone_offset_hours: tzOffsetHours,
  };
}

/**
 * Compute Ascendant (ASC) and Midheaven (MC) in Tropical Ecliptic Longitude (degrees).
 */
export function computeAngles(utcDate, { latitude, longitude }) {
  const astroTime = Astronomy.MakeTime(utcDate);
  const gmstHours = Astronomy.SiderealTime(astroTime);
  const lstDeg = normalizeDeg(gmstHours * 15 + longitude);
  const tilt = Astronomy.e_tilt(astroTime);
  const eps = (tilt.tobl * Math.PI) / 180;
  const lstRad = (lstDeg * Math.PI) / 180;
  const latRad = (latitude * Math.PI) / 180;

  // Midheaven (MC): tan(MC) = tan(LST) / cos(eps)
  const mcRad = Math.atan2(Math.sin(lstRad), Math.cos(lstRad) * Math.cos(eps));
  const mc = normalizeDeg((mcRad * 180) / Math.PI);

  // Ascendant (ASC): tan(ASC) = cos(LST) / -(sin(LST)*cos(eps) + tan(lat)*sin(eps))
  const ascRad = Math.atan2(Math.cos(lstRad), -(Math.sin(lstRad) * Math.cos(eps) + Math.tan(latRad) * Math.sin(eps)));
  const asc = normalizeDeg((ascRad * 180) / Math.PI);

  return {
    local_sidereal_time_deg: Number(lstDeg.toFixed(6)),
    obliquity_deg: Number(tilt.tobl.toFixed(6)),
    ascendant: Number(asc.toFixed(6)),
    midheaven: Number(mc.toFixed(6)),
    descendant: Number(normalizeDeg(asc + 180).toFixed(6)),
    imum_coeli: Number(normalizeDeg(mc + 180).toFixed(6)),
  };
}

/**
 * Compute full 13-body Tropical + Sidereal (Lahiri) Planetary Ephemeris with daily motion & retrograde flag.
 */
export function computePlanetaryEphemeris(utcDate, { latitude = null, longitude = null, includeAngles = false } = {}) {
  const bodies = [
    { key: "SUN", body: Astronomy.Body.Sun },
    { key: "MOON", body: Astronomy.Body.Moon },
    { key: "MERCURY", body: Astronomy.Body.Mercury },
    { key: "VENUS", body: Astronomy.Body.Venus },
    { key: "MARS", body: Astronomy.Body.Mars },
    { key: "JUPITER", body: Astronomy.Body.Jupiter },
    { key: "SATURN", body: Astronomy.Body.Saturn },
    { key: "URANUS", body: Astronomy.Body.Uranus },
    { key: "NEPTUNE", body: Astronomy.Body.Neptune },
    { key: "PLUTO", body: Astronomy.Body.Pluto },
  ];

  const dtHours = 1;
  const nextUtc = new Date(utcDate.getTime() + dtHours * 3600_000);
  const ayanamsa = getLahiriAyanamsa(utcDate);

  const planets = {};
  for (const { key, body } of bodies) {
    const lon = getTropicalLongitude(body, utcDate);
    const lonNext = getTropicalLongitude(body, nextUtc);
    let delta = lonNext - lon;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    const speedDegPerDay = delta * (24 / dtHours);

    planets[key] = {
      tropical_lon: Number(lon.toFixed(6)),
      sidereal_lon: Number(normalizeDeg(lon - ayanamsa).toFixed(6)),
      speed_deg_per_day: Number(speedDegPerDay.toFixed(5)),
      retrograde: key !== "SUN" && key !== "MOON" && speedDegPerDay < 0,
    };
  }

  // Earth (heliocentric/geocentric opposite of Sun — required by Human Design & Gene Keys)
  const earthTrop = normalizeDeg(planets.SUN.tropical_lon + 180);
  planets.EARTH = {
    tropical_lon: Number(earthTrop.toFixed(6)),
    sidereal_lon: Number(normalizeDeg(earthTrop - ayanamsa).toFixed(6)),
    speed_deg_per_day: planets.SUN.speed_deg_per_day,
    retrograde: false,
  };

  const nodes = getLunarNodes(utcDate);
  planets.NORTH_NODE = {
    tropical_lon: nodes.true_north_node,
    mean_tropical_lon: nodes.mean_north_node,
    sidereal_lon: Number(normalizeDeg(nodes.true_north_node - ayanamsa).toFixed(6)),
    retrograde: true,
  };
  planets.SOUTH_NODE = {
    tropical_lon: nodes.true_south_node,
    mean_tropical_lon: nodes.mean_south_node,
    sidereal_lon: Number(normalizeDeg(nodes.true_south_node - ayanamsa).toFixed(6)),
    retrograde: true,
  };

  let angles = null;
  if (includeAngles && Number.isFinite(latitude) && Number.isFinite(longitude)) {
    angles = computeAngles(utcDate, { latitude, longitude });
  }

  return {
    utc_iso: utcDate.toISOString(),
    ayanamsa_lahiri_deg: ayanamsa,
    planets,
    angles,
  };
}

/**
 * Find exact UTC instant when the Sun was exactly 88.0° ecliptic longitude prior to birthUtcDate.
 * Required by Human Design & Gene Keys (Design / Unconscious calculation).
 */
export function findDesignTime88Deg(birthUtcDate) {
  const birthSunLon = getTropicalLongitude(Astronomy.Body.Sun, birthUtcDate);
  const targetLon = normalizeDeg(birthSunLon - 88.0);
  // Sun moves ~0.95° to 1.02°/day -> 88° occurs ~85 to 92 days before birth
  const searchStart = new Date(birthUtcDate.getTime() - 96 * 86400_000);
  const found = Astronomy.SearchSunLongitude(targetLon, searchStart, 18);
  if (!found) {
    throw new Error(`Failed to compute 88° solar arc design time for ${birthUtcDate.toISOString()}`);
  }
  return {
    birth_sun_lon: Number(birthSunLon.toFixed(6)),
    design_sun_lon: Number(targetLon.toFixed(6)),
    design_utc_iso: found.date.toISOString(),
    design_utc_date: found.date,
  };
}

/**
 * Unified entry point producing complete Astro-Chrono Context for all downstream engines.
 */
export function buildAstroChronoContext({
  birthDate,
  birthTime = null,
  timezone = "Asia/Ho_Chi_Minh",
  latitude = 21.0285, // Default Hanoi if user only supplies VN timezone; marked as default_coords
  longitude = 105.8542,
  coordsProvided = false,
  lunarTzOffsetHours = 7,
  foldChoice = 0, // 0 = earlier UTC candidate, 1 = later UTC candidate on DST fold
}) {
  const civil = resolveLocalDateTimeToUtc({ date: birthDate, time: birthTime, timezone });
  const { year, month, day } = parseStrictIsoDate(birthDate);

  let primaryUtcDate = null;
  if (civil.status === "exact") {
    primaryUtcDate = new Date(civil.utc_ms);
  } else if (civil.status === "dst_fold") {
    const idx = foldChoice === 1 && civil.candidates[1] ? 1 : 0;
    primaryUtcDate = new Date(civil.candidates[idx].utc_ms);
  } else if (civil.status === "date_only") {
    primaryUtcDate = new Date(civil.reference_noon_utc);
  }

  const lunar = solarToLunarVN(year, month, day, lunarTzOffsetHours);

  if (!primaryUtcDate) {
    return {
      kernel_version: KERNEL_VERSION,
      status: civil.status,
      civil,
      lunar,
      true_solar_time: null,
      solar_terms: null,
      ephemeris: null,
    };
  }

  const trueSolarTime = computeTrueSolarTime({ utcDate: primaryUtcDate, longitudeDeg: longitude });
  const solarTerms = getSolarTermContext(primaryUtcDate);
  const ephemeris = computePlanetaryEphemeris(primaryUtcDate, {
    latitude,
    longitude,
    includeAngles: civil.status !== "date_only" && coordsProvided,
  });

  return {
    kernel_version: KERNEL_VERSION,
    status: civil.status,
    time_known: civil.status === "exact" || civil.status === "dst_fold",
    coords_provided: coordsProvided,
    civil,
    lunar,
    true_solar_time: trueSolarTime,
    solar_terms: solarTerms,
    ephemeris,
  };
}
