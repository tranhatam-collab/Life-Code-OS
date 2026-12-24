// ==============================================================================
// Method Core 01: Western Pythagorean Numerology NUM23 Canonical Adapter
// Addresses AF-10, AF-11 (Closes V2-AUD-05, V2-AUD-06)
// ==============================================================================

const PYTHAGOREAN_TABLE = {
  a: 1, j: 1, s: 1,
  b: 2, k: 2, t: 2,
  c: 3, l: 3, u: 3,
  d: 4, m: 4, v: 4,
  e: 5, n: 5, w: 5,
  f: 6, o: 6, x: 6,
  g: 7, p: 7, y: 7,
  h: 8, q: 8, z: 8,
  i: 9, r: 9,
};

const MASTER_NUMBERS = new Set([11, 22, 33]);
const KARMIC_DEBT_NUMBERS = [13, 14, 16, 19];

export function removeVietnameseDiacritics(str) {
  if (!str) return "";
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, (m) => (m === "đ" ? "d" : "D"));
}

export function reduceToSingleOrMaster(num, allowMaster = true) {
  if (num <= 0) return 0;
  let cur = num;
  while (cur > 9) {
    if (allowMaster && MASTER_NUMBERS.has(cur)) {
      return cur;
    }
    cur = String(cur)
      .split("")
      .reduce((acc, digit) => acc + Number(digit), 0);
  }
  return cur;
}

export function reduceToSingleDigit(num) {
  let cur = num;
  while (cur > 9) {
    cur = String(cur)
      .split("")
      .reduce((acc, digit) => acc + Number(digit), 0);
  }
  return cur;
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

  if (month < 1 || month > 12) {
    throw new Error(`Invalid month: ${month}`);
  }
  if (year < 1800 || year > 2200) {
    throw new Error(`Year out of supported range (1800-2200): ${year}`);
  }

  // Strict impossible date check (e.g. Feb 30, Apr 31)
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() + 1 !== month || d.getUTCDate() !== day) {
    throw new Error(`Impossible date specified: ${birthDateStr}`);
  }

  return { year, month, day };
}

/**
 * Evaluates whether letter at index is a vowel according to dynamic y_policy (closes V2-AUD-05).
 */
export function isVowel(char, index, word, yPolicy = "auto") {
  const c = char.toLowerCase();
  if (["a", "e", "i", "o", "u"].includes(c)) return true;
  if (c !== "y") return false;

  // c === 'y'
  if (yPolicy === "vowel") return true;
  if (yPolicy === "consonant") return false;

  // 'auto': Y is vowel if:
  // 1. It is the only vowel-like sound in the word (e.g. "My", "Lynn", "Thuy")
  // 2. It is at the end of word preceded by consonant ("Mary", "Tammy")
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
  referenceDate = null,
}) {
  const { year, month, day } = parseAndValidateBirthDate(birthDate);

  const cleanName = removeVietnameseDiacritics(fullName || "")
    .replace(/[^a-zA-Z\s]/g, "")
    .trim();
  const words = cleanName.split(/\s+/).filter(Boolean);

  // 1. Life Path
  const dayRed = reduceToSingleOrMaster(day, true);
  const monthRed = reduceToSingleOrMaster(month, true);
  const yearRed = reduceToSingleOrMaster(year, true);
  const lifePath = reduceToSingleOrMaster(dayRed + monthRed + yearRed, true);
  const lifePathSingle = reduceToSingleDigit(lifePath);

  // Analyze Name Letters
  const allLetters = [];
  const letterCounts = {};
  for (let i = 1; i <= 9; i++) letterCounts[i] = 0;

  let totalDestinySum = 0;
  let totalSoulUrgeSum = 0;
  let totalPersonalitySum = 0;
  const initialLetters = [];

  for (const word of words) {
    if (word.length > 0) {
      initialLetters.push(word[0].toLowerCase());
    }
    for (let idx = 0; idx < word.length; idx++) {
      const char = word[idx].toLowerCase();
      const val = PYTHAGOREAN_TABLE[char];
      if (!val) continue;

      allLetters.push({ char, val, index: idx });
      letterCounts[val] = (letterCounts[val] || 0) + 1;
      totalDestinySum += val;

      const vowel = isVowel(char, idx, word, yPolicy);
      if (vowel) {
        totalSoulUrgeSum += val;
      } else {
        totalPersonalitySum += val;
      }
    }
  }

  // 2. Destiny / Expression
  const destinyExpression = reduceToSingleOrMaster(totalDestinySum, true);

  // 3. Soul Urge
  const soulUrge = reduceToSingleOrMaster(totalSoulUrgeSum, true);

  // 4. Personality
  const personality = reduceToSingleOrMaster(totalPersonalitySum, true);

  // 5. Birthday Number
  const birthdayNumber = reduceToSingleOrMaster(day, true);

  // 6. Maturity Number
  const maturityNumber = reduceToSingleOrMaster(lifePath + destinyExpression, true);

  // 7. Attitude / Sun Number
  const attitudeNumber = reduceToSingleOrMaster(day + month, false);

  // 8. Balance Number
  const balanceSum = initialLetters.reduce((acc, c) => acc + (PYTHAGOREAN_TABLE[c] || 0), 0);
  const balanceNumber = reduceToSingleOrMaster(balanceSum, false);

  // 9. Karmic Lessons (missing numbers 1..9)
  const karmicLessons = [];
  for (let i = 1; i <= 9; i++) {
    if ((letterCounts[i] || 0) === 0) {
      karmicLessons.push(i);
    }
  }

  // 10. Karmic Debts
  const karmicDebts = [];
  const checkedSums = [day, totalDestinySum, totalSoulUrgeSum, totalPersonalitySum, dayRed + monthRed + yearRed];
  for (const kd of KARMIC_DEBT_NUMBERS) {
    if (checkedSums.includes(kd)) {
      karmicDebts.push(kd);
    }
  }

  // 11. Hidden Passion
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

  // 12. Subconscious Confidence
  const subconsciousConfidence = 9 - karmicLessons.length;

  // 13-16. Pinnacles (1 to 4)
  const daySingle = reduceToSingleDigit(day);
  const monthSingle = reduceToSingleDigit(month);
  const yearSingle = reduceToSingleDigit(year);

  const pinnacle1 = reduceToSingleOrMaster(monthSingle + daySingle, true);
  const pinnacle2 = reduceToSingleOrMaster(daySingle + yearSingle, true);
  const pinnacle3 = reduceToSingleOrMaster(pinnacle1 + pinnacle2, true);
  const pinnacle4 = reduceToSingleOrMaster(monthSingle + yearSingle, true);

  const p1EndAge = 36 - lifePathSingle;
  const p2EndAge = p1EndAge + 9;
  const p3EndAge = p2EndAge + 9;

  // 17-20. Challenges (1 to 4)
  const challenge1 = Math.abs(monthSingle - daySingle);
  const challenge2 = Math.abs(daySingle - yearSingle);
  const challenge3 = Math.abs(challenge1 - challenge2);
  const challenge4 = Math.abs(monthSingle - yearSingle);

  // 21-23. Personal Cycles
  const ref = referenceDate ? new Date(referenceDate) : new Date();
  const refYear = ref.getUTCFullYear();
  const refMonth = ref.getUTCMonth() + 1;
  const refDay = ref.getUTCDate();

  const personalYear = reduceToSingleOrMaster(
    reduceToSingleDigit(refYear) + monthSingle + daySingle,
    true
  );
  const personalMonth = reduceToSingleOrMaster(personalYear + refMonth, true);
  const personalDay = reduceToSingleOrMaster(personalMonth + refDay, true);

  return {
    method_id: "NUM23",
    method_version: "2026.1.0",
    provenance: {
      y_policy: yPolicy,
      birth_date: birthDate,
      full_name_clean: cleanName,
    },
    components: {
      // Core 6
      life_path: lifePath,
      destiny_expression: destinyExpression,
      soul_urge: soulUrge,
      personality: personality,
      birthday_number: birthdayNumber,
      maturity_number: maturityNumber,

      // Secondary Traits
      attitude_number: attitudeNumber,
      balance_number: balanceNumber,
      karmic_lessons: karmicLessons,
      karmic_debts: karmicDebts,
      hidden_passion: hiddenPassion,
      subconscious_confidence: subconsciousConfidence,

      // 4 Pinnacles
      pinnacles: [
        { phase: 1, value: pinnacle1, start_age: 0, end_age: p1EndAge },
        { phase: 2, value: pinnacle2, start_age: p1EndAge + 1, end_age: p2EndAge },
        { phase: 3, value: pinnacle3, start_age: p2EndAge + 1, end_age: p3EndAge },
        { phase: 4, value: pinnacle4, start_age: p3EndAge + 1, end_age: null },
      ],

      // 4 Challenges
      challenges: [
        { phase: 1, value: challenge1 },
        { phase: 2, value: challenge2 },
        { phase: 3, value: challenge3 },
        { phase: 4, value: challenge4 },
      ],

      // Current Time Cycles
      cycles: {
        reference_year: refYear,
        personal_year: personalYear,
        personal_month: personalMonth,
        personal_day: personalDay,
      },
    },
  };
}
