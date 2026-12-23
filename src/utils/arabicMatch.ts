/**
 * Utilities for normalizing Arabic Quranic text and scoring voice recitation matches
 * from the browser Web Speech API (ar-SA).
 */

const DIACRITICS_RE =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED\u0640\u06DD\u06DE]/g;

export function normalizeArabic(input: string): string {
  return input
    .replace(DIACRITICS_RE, '')
    .replace(/[\u0671\u0622\u0623\u0625]/g, '\u0627') // Alif variants -> ا
    .replace(/\u0629/g, '\u0647') // Ta marbuta -> ه
    .replace(/[\u0649\u06CC]/g, '\u064A') // Alif maqsura / Farsi ya -> ي
    .replace(/\u0624/g, '\u0648') // Waw hamza -> و
    .replace(/\u0626/g, '\u064A') // Ya hamza -> ي
    .replace(/[^\u0621-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitArabicWords(text: string): string[] {
  return text
    .replace(/[\u06DD\u06DE\u06D6-\u06DC]/g, '')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function wordMatches(targetNorm: string, spokenNorm: string): boolean {
  if (!targetNorm || !spokenNorm) return false;
  if (targetNorm === spokenNorm) return true;
  if (spokenNorm.includes(targetNorm) || targetNorm.includes(spokenNorm)) {
    const minLen = Math.min(targetNorm.length, spokenNorm.length);
    const maxLen = Math.max(targetNorm.length, spokenNorm.length);
    if (minLen >= 2 && minLen / maxLen >= 0.65) return true;
  }
  const dist = levenshtein(targetNorm, spokenNorm);
  const maxAllowed = targetNorm.length <= 3 ? 1 : Math.floor(targetNorm.length * 0.35);
  return dist <= maxAllowed;
}

export interface RecitationMatchResult {
  matchedIndices: number[];
  ratio: number;
  passed: boolean;
}

/**
 * Evaluates how many words of `targetArabic` have been recited inside `transcript`.
 * Uses a forgiving fuzzy matcher suitable for live `ar-SA` speech recognition.
 */
export function evaluateRecitation(
  targetArabic: string,
  transcript: string,
  passThreshold = 0.65
): RecitationMatchResult {
  const targetWords = splitArabicWords(targetArabic);
  const targetNorms = targetWords.map(normalizeArabic);
  const spokenNorms = normalizeArabic(transcript)
    .split(' ')
    .filter((w) => w.length > 0);

  const matchedIndices: number[] = [];
  if (targetNorms.length === 0) {
    return { matchedIndices, ratio: 1, passed: true };
  }
  if (spokenNorms.length === 0) {
    return { matchedIndices, ratio: 0, passed: false };
  }

  let cursor = 0;
  for (let i = 0; i < targetNorms.length; i++) {
    const t = targetNorms[i];
    if (!t) {
      matchedIndices.push(i);
      continue;
    }
    let found = false;
    // First try in-order window starting from cursor
    for (let j = cursor; j < Math.min(spokenNorms.length, cursor + 4); j++) {
      if (wordMatches(t, spokenNorms[j])) {
        found = true;
        cursor = j + 1;
        break;
      }
    }
    // Fallback check anywhere in spoken transcript (handles recognition retries)
    if (!found) {
      for (const s of spokenNorms) {
        if (wordMatches(t, s)) {
          found = true;
          break;
        }
      }
    }
    if (found) matchedIndices.push(i);
  }

  const ratio = matchedIndices.length / targetNorms.length;
  const allowOneMissed = targetNorms.length >= 5 && matchedIndices.length >= targetNorms.length - 1;
  return {
    matchedIndices,
    ratio,
    passed: ratio >= passThreshold || allowOneMissed,
  };
}
