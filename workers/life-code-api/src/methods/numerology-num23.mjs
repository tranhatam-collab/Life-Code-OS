// ==============================================================================
// Method Core 01: Western Pythagorean Numerology NUM23 Canonical Adapter (LOCK-03)
// Implements both `all_digits` and `reduced_components` variants, explicit `y_policy`,
// full reduction paths, Unicode NFC preservation, and 23 components + Period Cycles.
// ==============================================================================

const PYTHAGOREAN_TABLE = Object.freeze({
  a: 1, j: 1, s: 1,
  b: 2, k: 2, t: 2,
  c: 3, l: 3, u: 3,
  d: 4, m: 4, v: 4,
  e: 5, n: 5, w: 5,
  f: 6, o: 6, x: 6,
  g: 7, p: 7, y: 7,
  h: 8, q: 8, z: 8,
  i: 9, r: 9,
});

const MASTER_NUMBERS = new Set([11, 22, 33]);
const KARMIC_DEBT_NUMBERS = [13, 14, 16, 19];

export function removeVietnameseDiacritics(str) {
  if (!str) return "";
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, (m) => (m === "đ" ? "d" : "D"));
}

export function reduceWithTrace(num, allowMaster = true) {
  if (!Number.isFinite(num) || num <= 0) {
    return { value: 0, root: 0, path: [0] };
  }
  let cur = Math.trunc(num);
  const path = [cur];
  let stoppedValue = null;
  while (cur > 9) {
    if (allowMaster && stoppedValue === null && MASTER_NUMBERS.has(cur)) {
      stoppedValue = cur;
    }
    cur = String(cur)
      .split("")
      .reduce((acc, d) => acc + Number(d), 0);
    path.push(cur);
  }
  return {
    value: stoppedValue !== null ? stoppedValue : cur,
    root: cur,
    path,
  };
}

export function reduceToSingleOrMaster(num, allowMaster = true) {
  return reduceWithTrace(num, allowMaster).value;
}

export function reduceToSingleDigit(num) {
  return reduceWithTrace(num, false).root;
}

export function parseAndValidateBirthDate(birthDateStr) {
  if (!birthDateStr || typeof birthDateStr !== "string") {
    throw new Error("birth_date is required and must be an ISO string YYYY-MM-DD");
  }
  const match = birthDateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    throw new Error(`birth_date must follow exact YYYY-MM-DD format: received "${birthDateStr}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12) throw new Error(`Invalid month: ${month}`);
  if (year < 1800 || year > 2200) throw new Error(`Year out of supported range (1800-2200): ${year}`);

  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() + 1 !== month || d.getUTCDate() !== day) {
    throw new Error(`Impossible date specified: ${birthDateStr}`);
  }
  return { year, month, day };
}

/**
 * Evaluates whether letter at index is a vowel according to explicit `yPolicy` (LOCK-03).
 * Returns true | false | null (when yPolicy === 'unknown' and char === 'y').
 */
export function isVowel(char, index, word, yPolicy = "auto") {
  const c = char.toLowerCase();
  if (["a", "e", "i", "o", "u"].includes(c)) return true;
  if (c !== "y") return false;

  if (yPolicy === "unknown") return null;
  if (yPolicy === "vowel") return true;
  if (yPolicy === "consonant") return false;

  // 'auto' heuristic (explicitly opted-in):
  const standardVowels = ["a", "e", "i", "o", "u"];
  const hasOtherVowels = word
    .toLowerCase()
    .split("")
    .some((letter) => standardVowels.includes(letter));
  if (!hasOtherVowels) return true;

  if (index === word.length - 1 && index > 0) {
    const prevChar = word[index - 1].toLowerCase();
    if (!standardVowels.includes(prevChar)) return true;
  }
  return false;
}

export function computeNUM23({
  fullName,
  birthDate,
  yPolicy = "auto",
  lifePathVariant = "reduced_components", // 'reduced_components' | 'all_digits'
  allowMaster = true,
  referenceDate = null,
}) {
  const { year, month, day } = parseAndValidateBirthDate(birthDate);

  const rawName = String(fullName || "");
  const nfcName = rawName.normalize("NFC");
  const transliterated = removeVietnameseDiacritics(nfcName);
  const cleanName = transliterated.replace(/[^a-zA-Z\s]/g, "").trim();
  const words = cleanName.split(/\s+/).filter(Boolean);

  // 1. Life Path — compute BOTH variants cleanly (LOCK-03 / NUM23_SPEC.md)
  const dayRed = reduceWithTrace(day, allowMaster);
  const monthRed = reduceWithTrace(month, allowMaster);
  const yearRed = reduceWithTrace(year, allowMaster);
  const lpReducedComponents = reduceWithTrace(dayRed.value + monthRed.value + yearRed.value, allowMaster);

  const allDigitsSum = `${year}${String(month).padStart(2, "0")}${String(day).padStart(2, "0")}`
    .split("")
    .reduce((acc, d) => acc + Number(d), 0);
  const lpAllDigits = reduceWithTrace(allDigitsSum, allowMaster);

  const activeLifePath = lifePathVariant === "all_digits" ? lpAllDigits : lpReducedComponents;
  const lifePath = activeLifePath.value;
  const lifePathSingle = activeLifePath.root;

  // Analyze Name Letters
  const letterCounts = {};
  for (let i = 1; i <= 9; i++) letterCounts[i] = 0;

  let totalDestinySum = 0;
  let totalSoulUrgeSum = 0;
  let totalPersonalitySum = 0;
  let hasUnresolvedY = false;
  const initialLetters = [];

  for (const word of words) {
    if (word.length > 0) initialLetters.push(word[0].toLowerCase());
    for (let idx = 0; idx < word.length; idx++) {
      const char = word[idx].toLowerCase();
      const val = PYTHAGOREAN_TABLE[char];
      if (!val) continue;

      letterCounts[val] = (letterCounts[val] || 0) + 1;
      totalDestinySum += val;

      const vowel = isVowel(char, idx, word, yPolicy);
      if (vowel === null) {
        hasUnresolvedY = true;
      } else if (vowel) {
        totalSoulUrgeSum += val;
      } else {
        totalPersonalitySum += val;
      }
    }
  }

  // 2. Destiny / Expression
  const destinyTrace = reduceWithTrace(totalDestinySum, allowMaster);
  const destinyExpression = destinyTrace.value;

  // 3 & 4. Soul Urge & Personality (strict LOCK-03 null when Y is unresolved)
  const soulTrace = hasUnresolvedY ? null : reduceWithTrace(totalSoulUrgeSum, allowMaster);
  const persTrace = hasUnresolvedY ? null : reduceWithTrace(totalPersonalitySum, allowMaster);
  const soulUrge = soulTrace ? soulTrace.value : null;
  const personality = persTrace ? persTrace.value : null;

  // 5. Birthday Number
  const birthdayTrace = reduceWithTrace(day, allowMaster);
  const birthdayNumber = birthdayTrace.value;

  // 6. Maturity Number
  const maturityTrace = reduceWithTrace(lifePath + destinyExpression, allowMaster);
  const maturityNumber = maturityTrace.value;

  // 7. Attitude / Sun Number
  const attitudeTrace = reduceWithTrace(day + month, false);
  const attitudeNumber = attitudeTrace.value;

  // 8. Balance Number
  const balanceSum = initialLetters.reduce((acc, c) => acc + (PYTHAGOREAN_TABLE[c] || 0), 0);
  const balanceTrace = reduceWithTrace(balanceSum, false);
  const balanceNumber = balanceTrace.value;

  // 9. Karmic Lessons (missing numbers 1..9)
  const karmicLessons = [];
  for (let i = 1; i <= 9; i++) {
    if ((letterCounts[i] || 0) === 0) karmicLessons.push(i);
  }

  // 10. Karmic Debts (historic symbolic labels checked along reduction paths)
  const karmicDebts = [];
  const checkedNums = new Set([
    day,
    totalDestinySum,
    ...(hasUnresolvedY ? [] : [totalSoulUrgeSum, totalPersonalitySum]),
    ...activeLifePath.path,
    ...destinyTrace.path,
  ]);
  for (const kd of KARMIC_DEBT_NUMBERS) {
    if (checkedNums.has(kd)) karmicDebts.push(kd);
  }

  // 11. Hidden Passion (retains all ties)
  let maxCount = 0;
  let hiddenPassion = [];
  for (let i = 1; i <= 9; i++) {
    const c = letterCounts[i] || 0;
    if (c > maxCount) {
      maxCount = c;
      hiddenPassion = [i];
    } else if (c === maxCount && maxCount > 0) {
      hiddenPassion.push(i);
    }
  }

  // 12. Distinct letter values count (legacy alias: subconscious_confidence)
  const distinctLetterValuesCount = 9 - karmicLessons.length;

  // 13-16. Pinnacles (1 to 4) & 17-20. Challenges (1 to 4)
  const daySingle = reduceToSingleDigit(day);
  const monthSingle = reduceToSingleDigit(month);
  const yearSingle = reduceToSingleDigit(year);

  const pinnacle1 = reduceWithTrace(monthSingle + daySingle, allowMaster);
  const pinnacle2 = reduceWithTrace(daySingle + yearSingle, allowMaster);
  const pinnacle3 = reduceWithTrace(pinnacle1.value + pinnacle2.value, allowMaster);
  const pinnacle4 = reduceWithTrace(monthSingle + yearSingle, allowMaster);

  const p1EndAge = 36 - lifePathSingle;
  const p2EndAge = p1EndAge + 9;
  const p3EndAge = p2EndAge + 9;

  const challenge1 = Math.abs(monthSingle - daySingle);
  const challenge2 = Math.abs(daySingle - yearSingle);
  const challenge3 = Math.abs(challenge1 - challenge2);
  const challenge4 = Math.abs(monthSingle - yearSingle);

  // Period Cycles (3 major life eras: Youth / Productive / Harvest)
  const periodCycles = [
    { phase: 1, name: "Formative (Month)", value: monthRed.value, root: monthSingle, approx_end_age: 27 },
    { phase: 2, name: "Productive (Day)", value: dayRed.value, root: daySingle, approx_start_age: 28, approx_end_age: 55 },
    { phase: 3, name: "Harvest (Year)", value: yearRed.value, root: yearSingle, approx_start_age: 56, approx_end_age: null },
  ];

  // 21-23. Personal Cycles
  const ref = referenceDate ? new Date(referenceDate) : new Date();
  const refYear = ref.getUTCFullYear();
  const refMonth = ref.getUTCMonth() + 1;
  const refDay = ref.getUTCDate();

  const personalYear = reduceToSingleOrMaster(reduceToSingleDigit(refYear) + monthSingle + daySingle, allowMaster);
  const personalMonth = reduceToSingleOrMaster(personalYear + refMonth, allowMaster);
  const personalDay = reduceToSingleOrMaster(personalMonth + refDay, allowMaster);

  // Bridges (null if dependent Soul/Personality unresolved)
  const lifePathDestinyBridge = Math.abs(lifePathSingle - destinyTrace.root);
  const soulPersonalityBridge =
    soulTrace && persTrace ? Math.abs(soulTrace.root - persTrace.root) : null;

  return {
    method_id: "NUM23",
    method_version: "2026.2.0",
    provenance: {
      y_policy: yPolicy,
      y_policy_status: hasUnresolvedY ? "Y_POLICY_UNRESOLVED" : "RESOLVED",
      life_path_variant: lifePathVariant,
      allow_master: allowMaster,
      birth_date: birthDate,
      name_raw: rawName,
      name_nfc: nfcName,
      full_name_clean: cleanName,
      letter_distribution: letterCounts,
    },
    components: {
      life_path: lifePath,
      life_path_root: lifePathSingle,
      life_path_path: activeLifePath.path,
      life_path_variants: {
        reduced_components: lpReducedComponents,
        all_digits: lpAllDigits,
      },
      destiny_expression: destinyExpression,
      destiny_path: destinyTrace.path,
      soul_urge: soulUrge,
      soul_urge_path: soulTrace ? soulTrace.path : null,
      personality: personality,
      personality_path: persTrace ? persTrace.path : null,
      unresolved_reason: hasUnresolvedY ? "Y_POLICY_UNRESOLVED" : null,
      birthday_number: birthdayNumber,
      maturity_number: maturityNumber,
      attitude_number: attitudeNumber,
      balance_number: balanceNumber,
      karmic_lessons: karmicLessons,
      karmic_debts: karmicDebts,
      hidden_passion: hiddenPassion,
      distinct_letter_values_count: distinctLetterValuesCount,
      subconscious_confidence: distinctLetterValuesCount,
      bridges: {
        life_path_destiny: lifePathDestinyBridge,
        soul_personality: soulPersonalityBridge,
      },
      pinnacles: [
        { phase: 1, value: pinnacle1.value, root: pinnacle1.root, path: pinnacle1.path, start_age: 0, end_age: p1EndAge },
        { phase: 2, value: pinnacle2.value, root: pinnacle2.root, path: pinnacle2.path, start_age: p1EndAge + 1, end_age: p2EndAge },
        { phase: 3, value: pinnacle3.value, root: pinnacle3.root, path: pinnacle3.path, start_age: p2EndAge + 1, end_age: p3EndAge },
        { phase: 4, value: pinnacle4.value, root: pinnacle4.root, path: pinnacle4.path, start_age: p3EndAge + 1, end_age: null },
      ],
      challenges: [
        { phase: 1, value: challenge1 },
        { phase: 2, value: challenge2 },
        { phase: 3, value: challenge3 },
        { phase: 4, value: challenge4 },
      ],
      period_cycles: periodCycles,
      cycles: {
        reference_year: refYear,
        personal_year: personalYear,
        personal_month: personalMonth,
        personal_day: personalDay,
      },
    },
  };
}
