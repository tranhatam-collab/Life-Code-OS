// ==============================================================================
// Method Core: Western Tropical Astrology (K08) & Vedic Jyotish / Dasha (K07)
// Powered by Astro-Chrono Kernel (VSOP87 Tropical + Lahiri Ayanamsa Sidereal).
// Computes Natal Chart, Whole-Sign/Equal Houses, Major Aspects, Key Transit Ages,
// Vedic Rashi (D1), Navamsha (D9), 27 Nakshatras, and 120-year Vimshottari Dasha.
// ==============================================================================

import { buildAstroChronoContext, normalizeDeg } from "../kernels/astro-chrono-kernel.mjs";

const WESTERN_SIGNS = Object.freeze([
  { idx: 0, en: "Aries", vi: "Bạch Dương", element: "Fire", modality: "Cardinal" },
  { idx: 1, en: "Taurus", vi: "Kim Ngưu", element: "Earth", modality: "Fixed" },
  { idx: 2, en: "Gemini", vi: "Song Tử", element: "Air", modality: "Mutable" },
  { idx: 3, en: "Cancer", vi: "Cự Giải", element: "Water", modality: "Cardinal" },
  { idx: 4, en: "Leo", vi: "Sư Tử", element: "Fire", modality: "Fixed" },
  { idx: 5, en: "Virgo", vi: "Xử Nữ", element: "Earth", modality: "Mutable" },
  { idx: 6, en: "Libra", vi: "Thiên Bình", element: "Air", modality: "Cardinal" },
  { idx: 7, en: "Scorpio", vi: "Bọ Cạp", element: "Water", modality: "Fixed" },
  { idx: 8, en: "Sagittarius", vi: "Nhân Mã", element: "Fire", modality: "Mutable" },
  { idx: 9, en: "Capricorn", vi: "Ma Kết", element: "Earth", modality: "Cardinal" },
  { idx: 10, en: "Aquarius", vi: "Bảo Bình", element: "Air", modality: "Fixed" },
  { idx: 11, en: "Pisces", vi: "Song Ngư", element: "Water", modality: "Mutable" },
]);

const VEDIC_RASHIS = Object.freeze([
  "Mesha (Aries)", "Vrishabha (Taurus)", "Mithuna (Gemini)", "Karka (Cancer)",
  "Simha (Leo)", "Kanya (Virgo)", "Tula (Libra)", "Vrishchika (Scorpio)",
  "Dhanu (Sagittarius)", "Makara (Capricorn)", "Kumbha (Aquarius)", "Meena (Pisces)",
]);

const NAKSHATRAS_27 = Object.freeze([
  { idx: 0, name: "Ashwini", ruler: "Ketu" },
  { idx: 1, name: "Bharani", ruler: "Venus" },
  { idx: 2, name: "Krittika", ruler: "Sun" },
  { idx: 3, name: "Rohini", ruler: "Moon" },
  { idx: 4, name: "Mrigashira", ruler: "Mars" },
  { idx: 5, name: "Ardra", ruler: "Rahu" },
  { idx: 6, name: "Punarvasu", ruler: "Jupiter" },
  { idx: 7, name: "Pushya", ruler: "Saturn" },
  { idx: 8, name: "Ashlesha", ruler: "Mercury" },
  { idx: 9, name: "Magha", ruler: "Ketu" },
  { idx: 10, name: "Purva Phalguni", ruler: "Venus" },
  { idx: 11, name: "Uttara Phalguni", ruler: "Sun" },
  { idx: 12, name: "Hasta", ruler: "Moon" },
  { idx: 13, name: "Chitra", ruler: "Mars" },
  { idx: 14, name: "Swati", ruler: "Rahu" },
  { idx: 15, name: "Vishakha", ruler: "Jupiter" },
  { idx: 16, name: "Anuradha", ruler: "Saturn" },
  { idx: 17, name: "Jyeshtha", ruler: "Mercury" },
  { idx: 18, name: "Mula", ruler: "Ketu" },
  { idx: 19, name: "Purva Ashadha", ruler: "Venus" },
  { idx: 20, name: "Uttara Ashadha", ruler: "Sun" },
  { idx: 21, name: "Shravana", ruler: "Moon" },
  { idx: 22, name: "Dhanishta", ruler: "Mars" },
  { idx: 23, name: "Shatabhisha", ruler: "Rahu" },
  { idx: 24, name: "Purva Bhadrapada", ruler: "Jupiter" },
  { idx: 25, name: "Uttara Bhadrapada", ruler: "Saturn" },
  { idx: 26, name: "Revati", ruler: "Mercury" },
]);

// Vimshottari Dasha cycle (120 years exact total)
const DASHA_SEQUENCE = Object.freeze([
  { lord: "Ketu", years: 7, theme: "Chuyển hóa nội tâm, buông bỏ cấu trúc cũ" },
  { lord: "Venus", years: 20, theme: "Sáng tạo, quan hệ, tài lộc, thẩm mỹ" },
  { lord: "Sun", years: 6, theme: "Khẳng định bản thể, vị thế, trách nhiệm" },
  { lord: "Moon", years: 10, theme: "Cảm xúc, gia đình, trực giác, nuôi dưỡng" },
  { lord: "Mars", years: 7, theme: "Hành động quyết liệt, tiên phong, vượt cản" },
  { lord: "Rahu", years: 18, theme: "Mở rộng đột phá, tham vọng, thay đổi lớn" },
  { lord: "Jupiter", years: 16, theme: "Trí tuệ, mở rộng quy mô, cố vấn, tăng trưởng" },
  { lord: "Saturn", years: 19, theme: "Kỷ luật, thử thách cấu trúc, xây nền bền vững" },
  { lord: "Mercury", years: 17, theme: "Tri thức, giao tiếp, thương mại, hệ thống hóa" },
]);

const MAJOR_ASPECTS = Object.freeze([
  { name: "Conjunction", angle: 0, orb: 8, harmony: "fusion" },
  { name: "Sextile", angle: 60, orb: 5, harmony: "harmonious" },
  { name: "Square", angle: 90, orb: 7, harmony: "dynamic_tension" },
  { name: "Trine", angle: 120, orb: 7, harmony: "harmonious" },
  { name: "Opposition", angle: 180, orb: 8, harmony: "polarity_tension" },
]);

function signPosition(lonDeg) {
  const n = normalizeDeg(lonDeg);
  const idx = Math.floor(n / 30) % 12;
  const degInSign = Number((n - idx * 30).toFixed(4));
  return { ...WESTERN_SIGNS[idx], degree_in_sign: degInSign, longitude: Number(n.toFixed(4)) };
}

/**
 * K08 — Western Tropical Astrology (Natal Chart, Houses, Aspects, Outer-Planet Life Transits)
 */
export function computeWesternAstrology({
  birthDate,
  birthTime = null,
  timezone = "Asia/Ho_Chi_Minh",
  latitude = 21.0285,
  longitude = 105.8542,
  coordsProvided = false,
  astroContext = null,
}) {
  const ctx =
    astroContext ||
    buildAstroChronoContext({
      birthDate,
      birthTime,
      timezone,
      latitude,
      longitude,
      coordsProvided: coordsProvided || Boolean(birthTime),
    });

  const eph = ctx.ephemeris;
  if (!eph) throw new Error(`Cannot compute Astrology: unresolved timestamp (${ctx.status})`);

  const bodyKeys = ["SUN", "MOON", "MERCURY", "VENUS", "MARS", "JUPITER", "SATURN", "URANUS", "NEPTUNE", "PLUTO", "NORTH_NODE"];
  const ascSignIdx = eph.angles ? Math.floor(normalizeDeg(eph.angles.ascendant) / 30) % 12 : null;

  const placements = {};
  const elements = { Fire: 0, Earth: 0, Air: 0, Water: 0 };
  const modalities = { Cardinal: 0, Fixed: 0, Mutable: 0 };

  for (const key of bodyKeys) {
    const p = eph.planets[key];
    const sp = signPosition(p.tropical_lon);
    const wholeSignHouse = ascSignIdx !== null ? ((sp.idx - ascSignIdx + 12) % 12) + 1 : null;
    placements[key] = {
      sign_en: sp.en,
      sign_vi: sp.vi,
      element: sp.element,
      modality: sp.modality,
      degree_in_sign: sp.degree_in_sign,
      tropical_lon: sp.longitude,
      retrograde: Boolean(p.retrograde),
      whole_sign_house: wholeSignHouse,
    };
    if (key !== "NORTH_NODE") {
      elements[sp.element] += 1;
      modalities[sp.modality] += 1;
    }
  }

  // Compute Major Aspects among primary 10 planets
  const planetList = bodyKeys.slice(0, 10);
  const aspects = [];
  for (let i = 0; i < planetList.length; i++) {
    for (let j = i + 1; j < planetList.length; j++) {
      const a = planetList[i];
      const b = planetList[j];
      let diff = Math.abs(placements[a].tropical_lon - placements[b].tropical_lon);
      if (diff > 180) diff = 360 - diff;
      for (const asp of MAJOR_ASPECTS) {
        const orbDiff = Math.abs(diff - asp.angle);
        if (orbDiff <= asp.orb) {
          aspects.push({
            planet_a: a,
            planet_b: b,
            aspect: asp.name,
            harmony: asp.harmony,
            exact_angle: Number(diff.toFixed(2)),
            orb: Number(orbDiff.toFixed(2)),
          });
          break;
        }
      }
    }
  }

  // Canonical Outer-Planet Life Transit Milestones (universal astronomical cycles used in Timeline 0–99)
  const transitWindows = [
    { age: 12, cycle: "Jupiter Return #1", kind: "opportunity", planet: "JUPITER" },
    { age: 14, cycle: "Saturn Opposition #1", kind: "pressure", planet: "SATURN" },
    { age: 21, cycle: "Saturn Closing Square #1", kind: "pressure", planet: "SATURN" },
    { age: 24, cycle: "Jupiter Return #2", kind: "opportunity", planet: "JUPITER" },
    { age: 29, cycle: "Saturn Return #1 (Trưởng thành cấu trúc)", kind: "transformation", planet: "SATURN" },
    { age: 30, cycle: "Saturn Return #1 Completion", kind: "transformation", planet: "SATURN" },
    { age: 36, cycle: "Jupiter Return #3 + Nodal Return #2", kind: "opportunity", planet: "JUPITER" },
    { age: 37, cycle: "Saturn Opening Square #2", kind: "pressure", planet: "SATURN" },
    { age: 42, cycle: "Uranus Opposition (Midlife Breakthrough)", kind: "transformation", planet: "URANUS" },
    { age: 44, cycle: "Saturn Opposition #2", kind: "pressure", planet: "SATURN" },
    { age: 48, cycle: "Jupiter Return #4", kind: "opportunity", planet: "JUPITER" },
    { age: 50, cycle: "Chiron Return (Chữa lành & Sứ mệnh)", kind: "mission", planet: "CHIRON" },
    { age: 58, cycle: "Saturn Return #2 (Tổng kết di sản)", kind: "transformation", planet: "SATURN" },
    { age: 59, cycle: "Saturn Return #2 Completion", kind: "transformation", planet: "SATURN" },
    { age: 60, cycle: "Jupiter Return #5", kind: "opportunity", planet: "JUPITER" },
    { age: 72, cycle: "Jupiter Return #6", kind: "opportunity", planet: "JUPITER" },
    { age: 84, cycle: "Uranus Return + Jupiter Return #7", kind: "mission", planet: "URANUS" },
    { age: 88, cycle: "Saturn Return #3", kind: "transformation", planet: "SATURN" },
  ];

  return {
    method_id: "ASTROLOGY",
    method_version: "2026.2.0-vsop87",
    provenance: {
      kernel_version: ctx.kernel_version,
      zodiac: "Tropical (Equinox of Date)",
      house_system: ascSignIdx !== null ? "Whole Sign" : "Unavailable (missing birth time/coords)",
    },
    big_three: {
      sun: placements.SUN.sign_vi,
      moon: placements.MOON.sign_vi,
      rising: eph.angles ? signPosition(eph.angles.ascendant).vi : null,
    },
    angles: eph.angles
      ? {
          ascendant: signPosition(eph.angles.ascendant),
          midheaven: signPosition(eph.angles.midheaven),
        }
      : null,
    placements,
    element_distribution: elements,
    modality_distribution: modalities,
    aspects,
    life_transit_windows: transitWindows,
  };
}

/**
 * K07 — Vedic Jyotish (Sidereal Lahiri Rashi D1, Navamsha D9, 27 Nakshatras, 120-Year Vimshottari Dasha)
 */
export function computeJyotish({
  birthDate,
  birthTime = null,
  timezone = "Asia/Ho_Chi_Minh",
  latitude = 21.0285,
  longitude = 105.8542,
  coordsProvided = false,
  astroContext = null,
}) {
  const ctx =
    astroContext ||
    buildAstroChronoContext({
      birthDate,
      birthTime,
      timezone,
      latitude,
      longitude,
      coordsProvided: coordsProvided || Boolean(birthTime),
    });

  const eph = ctx.ephemeris;
  if (!eph) throw new Error(`Cannot compute Jyotish: unresolved timestamp (${ctx.status})`);

  const ayanamsa = eph.ayanamsa_lahiri_deg;
  const grahaKeys = ["SUN", "MOON", "MARS", "MERCURY", "JUPITER", "VENUS", "SATURN", "NORTH_NODE", "SOUTH_NODE"];
  const rashiD1 = {};
  const navamshaD9 = {};

  for (const key of grahaKeys) {
    const sid = eph.planets[key].sidereal_lon;
    const d1Idx = Math.floor(sid / 30) % 12;
    // Navamsha (D9): each sign divided into 9 parts of 3°20' (3.333333°), total 108 padas cycling 0..11
    const d9Idx = Math.floor(sid / (360 / 108)) % 12;
    rashiD1[key] = {
      sidereal_lon: Number(sid.toFixed(4)),
      rashi_idx: d1Idx,
      rashi_name: VEDIC_RASHIS[d1Idx],
      degree_in_rashi: Number((sid - d1Idx * 30).toFixed(4)),
    };
    navamshaD9[key] = {
      navamsha_idx: d9Idx,
      navamsha_name: VEDIC_RASHIS[d9Idx],
    };
  }

  // Janma Nakshatra (Moon's Sidereal Nakshatra: 27 divisions of 13°20' = 13.333333°)
  const moonSid = eph.planets.MOON.sidereal_lon;
  const nakSpan = 360 / 27;
  const nakIdx = Math.floor(moonSid / nakSpan) % 27;
  const degInNak = moonSid - nakIdx * nakSpan;
  const pada = Math.floor(degInNak / (nakSpan / 4)) + 1;
  const fractionRemaining = 1 - degInNak / nakSpan;
  const janmaNakshatra = { ...NAKSHATRAS_27[nakIdx], pada, degree_in_nakshatra: Number(degInNak.toFixed(4)) };

  // Compute exact 120-year Vimshottari Mahadasha timeline from birth
  const startSeqIdx = DASHA_SEQUENCE.findIndex((d) => d.lord === janmaNakshatra.ruler);
  const birthYear = Number(birthDate.slice(0, 4));
  const mahadashas = [];
  let cursorAge = 0;

  for (let i = 0; i < 9; i++) {
    const item = DASHA_SEQUENCE[(startSeqIdx + i) % 9];
    const duration = i === 0 ? item.years * fractionRemaining : item.years;
    const startAge = Number(cursorAge.toFixed(2));
    const endAge = Number((cursorAge + duration).toFixed(2));
    mahadashas.push({
      order: i + 1,
      lord: item.lord,
      duration_years: Number(duration.toFixed(2)),
      start_age: startAge,
      end_age: endAge,
      start_year: Math.floor(birthYear + startAge),
      end_year: Math.floor(birthYear + endAge),
      theme: item.theme,
    });
    cursorAge += duration;
    if (cursorAge >= 100) break;
  }

  let lagna = null;
  if (eph.angles) {
    const lagnaSid = normalizeDeg(eph.angles.ascendant - ayanamsa);
    const lIdx = Math.floor(lagnaSid / 30) % 12;
    lagna = { sidereal_lon: Number(lagnaSid.toFixed(4)), rashi_idx: lIdx, rashi_name: VEDIC_RASHIS[lIdx] };
  }

  return {
    method_id: "JYOTISH",
    method_version: "2026.2.0-lahiri",
    provenance: {
      kernel_version: ctx.kernel_version,
      ayanamsa_system: "Lahiri (Chitrapaksha)",
      ayanamsa_deg: ayanamsa,
    },
    lagna,
    janma_nakshatra: janmaNakshatra,
    rashi_d1: rashiD1,
    navamsha_d9: navamshaD9,
    vimshottari_mahadashas: mahadashas,
  };
}
