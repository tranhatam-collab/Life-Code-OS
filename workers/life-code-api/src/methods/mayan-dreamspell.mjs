// ==============================================================================
// Method Core 06: Mayan Calendars & Regional Cycle Systems (K09)
// Implements BOTH:
//   1. Mayan Dreamspell (José Argüelles) with strict Feb 29 (0.0 Hunab Ku) skip,
//      Wavespell, Castle, and 5-part Oracle (Guide/Analog/Antipode/Occult).
//   2. Traditional Maya Tzolkin (GMT 584283 correlation) separated cleanly.
//   3. Javanese Weton (Saptawara x Pasaran 35-day Neptu cycle) & Myanmar Mahabote.
// ==============================================================================

import { parseStrictIsoDate } from "../kernels/astro-chrono-kernel.mjs";
import { gregorianToJdn } from "./bazi-solar-lunar.mjs";

const SOLAR_SEALS = Object.freeze([
  { num: 1, color: "Red", name: "Red Dragon", maya: "Imix" },
  { num: 2, color: "White", name: "White Wind", maya: "Ik" },
  { num: 3, color: "Blue", name: "Blue Night", maya: "Akbal" },
  { num: 4, color: "Yellow", name: "Yellow Seed", maya: "Kan" },
  { num: 5, color: "Red", name: "Red Serpent", maya: "Chicchan" },
  { num: 6, color: "White", name: "White World-Bridger", maya: "Cimi" },
  { num: 7, color: "Blue", name: "Blue Hand", maya: "Manik" },
  { num: 8, color: "Yellow", name: "Yellow Star", maya: "Lamat" },
  { num: 9, color: "Red", name: "Red Moon", maya: "Muluc" },
  { num: 10, color: "White", name: "White Dog", maya: "Oc" },
  { num: 11, color: "Blue", name: "Blue Monkey", maya: "Chuen" },
  { num: 12, color: "Yellow", name: "Yellow Human", maya: "Eb" },
  { num: 13, color: "Red", name: "Red Skywalker", maya: "Ben" },
  { num: 14, color: "White", name: "White Wizard", maya: "Ix" },
  { num: 15, color: "Blue", name: "Blue Eagle", maya: "Men" },
  { num: 16, color: "Yellow", name: "Yellow Warrior", maya: "Cib" },
  { num: 17, color: "Red", name: "Red Earth", maya: "Caban" },
  { num: 18, color: "White", name: "White Mirror", maya: "Etznab" },
  { num: 19, color: "Blue", name: "Blue Storm", maya: "Cauac" },
  { num: 20, color: "Yellow", name: "Yellow Sun", maya: "Ahau" },
]);

const GALACTIC_TONES = Object.freeze([
  "Magnetic (1)", "Lunar (2)", "Electric (3)", "Self-Existing (4)",
  "Overtone (5)", "Rhythmic (6)", "Resonant (7)", "Galactic (8)",
  "Solar (9)", "Planetary (10)", "Spectral (11)", "Crystal (12)", "Cosmic (13)",
]);

const CASTLES = Object.freeze([
  "Red Eastern Castle of Turning (Kin 1–52)",
  "White Northern Castle of Crossing (Kin 53–104)",
  "Blue Western Castle of Burning (Kin 105–156)",
  "Yellow Southern Castle of Giving (Kin 157–208)",
  "Green Central Castle of Enchantment (Kin 209–260)",
]);

// Non-leap day-of-year (1..365); Feb 29 handled separately as 0.0 Hunab Ku in Dreamspell
const NON_LEAP_MONTH_STARTS = [0, 0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

function dreamspellDayIndex(year, month, day) {
  // Exact 365-day Dreamspell count (skipping all Feb 29 leap days!)
  return year * 365 + NON_LEAP_MONTH_STARTS[month] + day;
}

function modPositive(n, m) {
  const r = n % m;
  return r <= 0 ? r + m : r;
}

/**
 * Compute authentic Mayan Dreamspell (skipping Feb 29) AND Traditional Maya Tzolkin (GMT 584283),
 * plus Southeast Asian Regional Cycles (Javanese Weton & Myanmar Mahabote).
 */
export function computeMayanKin({ birthDate }) {
  const { year, month, day } = parseStrictIsoDate(birthDate);

  // 1. Authentic Dreamspell (Anchor: July 26, 1987 = Kin 34 White Galactic Wizard)
  const isHunabKuLeapDay = month === 2 && day === 29;
  const effMonth = isHunabKuLeapDay ? 2 : month;
  const effDay = isHunabKuLeapDay ? 28 : day;

  const baseIdx = dreamspellDayIndex(1987, 7, 26);
  const targetIdx = dreamspellDayIndex(year, effMonth, effDay);
  const diff365 = targetIdx - baseIdx;
  const kin = modPositive(34 + diff365, 260);

  const sealIdx = (kin - 1) % 20;
  const toneIdx = (kin - 1) % 13;
  const seal = SOLAR_SEALS[sealIdx];
  const toneNum = toneIdx + 1;

  // Wavespell (block of 13 kins) & Castle (block of 52 kins)
  const wavespellStartKin = Math.floor((kin - 1) / 13) * 13 + 1;
  const wavespellSeal = SOLAR_SEALS[(wavespellStartKin - 1) % 20];
  const castle = CASTLES[Math.floor((kin - 1) / 52)];

  // 5-part Dreamspell Oracle
  const analogSealNum = modPositive(19 - seal.num, 20);
  const antipodeSealNum = modPositive(seal.num + 10, 20);
  const occultKin = 261 - kin;
  const occultSeal = SOLAR_SEALS[(occultKin - 1) % 20];
  // Guide seal offset by Galactic Tone (1/6/11: +0, 2/7/12: +12, 3/8/13: +4, 4/9: +16, 5/10: +8)
  const guideOffsets = [0, 12, 4, 16, 8];
  const guideSealNum = modPositive(seal.num + guideOffsets[(toneNum - 1) % 5], 20);

  // 2. Traditional Maya Tzolkin (GMT 584283 correlation — continuous day count including leap days)
  // Verified anchor: 2012-12-21 (JDN 2456283) = 4 Ahau (Tone 4, Seal 20 Ahau) -> Kin 160
  const jdn = gregorianToJdn(year, month, day);
  const tradKin = modPositive(160 + (jdn - 2456283), 260);
  const tradSeal = SOLAR_SEALS[(tradKin - 1) % 20];
  const tradTone = ((tradKin - 1) % 13) + 1;

  // 3. Javanese Weton (Saptawara 7-day x Pasaran 5-day = 35-day Neptu)
  const saptaNames = ["Senin (Monday)", "Selasa (Tuesday)", "Rabu (Wednesday)", "Kamis (Thursday)", "Jumat (Friday)", "Sabtu (Saturday)", "Minggu (Sunday)"];
  const saptaNeptu = [4, 3, 7, 8, 6, 9, 5];
  const pasaranNames = ["Legi", "Pahing", "Pon", "Wage", "Kliwon"];
  const pasaranNeptu = [5, 9, 7, 4, 8];
  // JDN 2451545 (2000-01-01) = Sabtu (idx 5) Pahing (idx 1)
  const sIdx = ((jdn - 2451545 + 5) % 7 + 7) % 7;
  const pIdx = ((jdn - 2451545 + 1) % 5 + 5) % 5;

  // 4. Myanmar Mahabote (Burmese Year mod 7 & Weekday 0=Sun..6=Sat)
  const burmeseYear = month < 4 || (month === 4 && day < 16) ? year - 639 : year - 638;
  const mahaboteRem = ((burmeseYear % 7) + 7) % 7;
  const mahaboteHouses = ["Binga (Tổn/Khai phá)", "Atun (Uy tín)", "Yaza (Lãnh đạo)", "Adipati (Đỉnh cao)", "Marana (Chuyển hóa)", "Thike (Tích lũy)", "Puti (Bình ổn)"];
  const weekdaySun0 = (jdn + 1) % 7;
  const mahaboteHouse = mahaboteHouses[(weekdaySun0 + mahaboteRem) % 7];

  return {
    method_id: "MAYAN",
    method_version: "2026.2.0-authentic",
    provenance: {
      birth_date: birthDate,
      dreamspell_leap_policy: "skip_feb29_hunab_ku",
      is_hunab_ku_leap_day: isHunabKuLeapDay,
      traditional_correlation: "GMT_584283",
    },
    kin,
    solar_seal: `${seal.name} (${seal.maya})`,
    galactic_tone: GALACTIC_TONES[toneIdx],
    signature: `${GALACTIC_TONES[toneIdx].split(" ")[0]} ${seal.name}`,
    wavespell: `Wavespell of ${wavespellSeal.name} (Kin ${wavespellStartKin}–${wavespellStartKin + 12})`,
    castle,
    oracle: {
      guide: SOLAR_SEALS[guideSealNum - 1].name,
      analog: SOLAR_SEALS[analogSealNum - 1].name,
      antipode: SOLAR_SEALS[antipodeSealNum - 1].name,
      occult: `${GALACTIC_TONES[(occultKin - 1) % 13].split(" ")[0]} ${occultSeal.name}`,
    },
    traditional_maya_gmt: {
      tzolkin_kin: tradKin,
      day_sign: `${tradTone} ${tradSeal.maya} (${tradSeal.name})`,
    },
    regional_sea: {
      javanese_weton: {
        day: `${saptaNames[sIdx]} ${pasaranNames[pIdx]}`,
        neptu: saptaNeptu[sIdx] + pasaranNeptu[pIdx],
      },
      myanmar_mahabote: {
        burmese_year: burmeseYear,
        remainder_mod7: mahaboteRem,
        birth_house: mahaboteHouse,
      },
    },
  };
}
