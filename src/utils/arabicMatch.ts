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

export interface LocalRecitationIssue {
  word: string;
  category: 'lafal' | 'tempo';
  note: string;
}

export interface LocalRecitationScore {
  heardArabic: string;
  lafadzScore: number;
  tempoScore: number;
  overallScore: number;
  passed: boolean;
  matchedWordIndices: number[];
  missingWordIndices: number[];
  summaryId: string;
  issues: LocalRecitationIssue[];
}

function charSimilarity(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  const maxLen = Math.max(a.length, b.length);
  return Math.max(0, 1 - levenshtein(a, b) / maxLen);
}

/**
 * 100% local client-side Quranic recitation scorer driven by Web Speech API (ar-SA).
 * Combines normalized Arabic word matching, Levenshtein character similarity,
 * and gentle speaking-tempo evaluation with zero server/API quota usage.
 */
export function scoreLocalRecitation(
  targetArabic: string,
  transcript: string,
  durationSec: number,
  passThresholdPct = 65
): LocalRecitationScore {
  const targetWords = splitArabicWords(targetArabic);
  const targetNorms = targetWords.map(normalizeArabic);
  const spokenNorms = normalizeArabic(transcript)
    .split(' ')
    .filter((w) => w.length > 0);
  const heardArabic = transcript.trim();

  if (targetNorms.length === 0) {
    return {
      heardArabic,
      lafadzScore: 100,
      tempoScore: 100,
      overallScore: 100,
      passed: true,
      matchedWordIndices: [],
      missingWordIndices: [],
      summaryId: 'Bacaan tepat! Lanjutkan ke ayat berikutnya.',
      issues: [],
    };
  }

  if (spokenNorms.length === 0) {
    return {
      heardArabic,
      lafadzScore: 0,
      tempoScore: 0,
      overallScore: 0,
      passed: false,
      matchedWordIndices: [],
      missingWordIndices: targetWords.map((_, i) => i),
      summaryId: 'Belum terdengar bacaan Arab. Dekatkan ke mikrofon lalu ulangi.',
      issues: [],
    };
  }

  const matchedWordIndices: number[] = [];
  const missingWordIndices: number[] = [];
  let wordSimSum = 0;
  let cursor = 0;

  for (let i = 0; i < targetNorms.length; i++) {
    const t = targetNorms[i];
    if (!t) {
      matchedWordIndices.push(i);
      wordSimSum += 1;
      continue;
    }

    let bestSim = 0;
    let bestJ = -1;
    // Prefer sequential in-order matching window
    for (let j = cursor; j < Math.min(spokenNorms.length, cursor + 4); j++) {
      const sim = charSimilarity(t, spokenNorms[j]);
      if (wordMatches(t, spokenNorms[j]) || sim >= 0.65) {
        if (sim > bestSim) {
          bestSim = sim;
          bestJ = j;
        }
      }
    }

    if (bestJ >= 0) {
      cursor = bestJ + 1;
      matchedWordIndices.push(i);
      wordSimSum += Math.max(0.75, bestSim);
      continue;
    }

    // Fallback check anywhere in spoken transcript (handles repeats/corrections)
    let fallbackSim = 0;
    let fallbackMatched = false;
    for (const s of spokenNorms) {
      const sim = charSimilarity(t, s);
      if (wordMatches(t, s) || sim >= 0.68) {
        fallbackMatched = true;
        fallbackSim = Math.max(fallbackSim, sim);
      } else {
        fallbackSim = Math.max(fallbackSim, sim * 0.5);
      }
    }

    if (fallbackMatched) {
      matchedWordIndices.push(i);
      wordSimSum += Math.max(0.7, fallbackSim);
    } else {
      missingWordIndices.push(i);
      wordSimSum += fallbackSim;
    }
  }

  const wordRatio = matchedWordIndices.length / targetNorms.length;
  const avgWordSim = wordSimSum / targetNorms.length;
  const joinedTarget = targetNorms.join(' ');
  const joinedSpoken = spokenNorms.join(' ');
  const globalSim = charSimilarity(joinedTarget, joinedSpoken);

  const lafadzScore = Math.max(
    0,
    Math.min(100, Math.round((wordRatio * 0.5 + avgWordSim * 0.3 + globalSim * 0.2) * 100))
  );

  // Friendly speaking tempo / basic tajwid pacing check based on duration
  const safeDur = Math.max(0, durationSec);
  const minIdealSec = Math.max(0.9, targetWords.length * 0.45);
  const maxIdealSec = Math.max(6.0, targetWords.length * 3.0);
  let tempoScore = 88;
  let tempoNote: string | null = null;

  if (wordRatio < 0.2) {
    tempoScore = Math.round(wordRatio * 100);
  } else if (safeDur <= 0.2) {
    tempoScore = 78;
  } else if (safeDur < minIdealSec) {
    tempoScore = Math.max(50, Math.round(50 + (safeDur / minIdealSec) * 34));
    tempoNote = 'Tempo sedikit terburu-buru. Baca lebih tenang agar mad & huruf lebih jelas.';
  } else if (safeDur > maxIdealSec) {
    tempoScore = Math.max(68, Math.round(85 - Math.min(17, (safeDur - maxIdealSec) * 2)));
    tempoNote = 'Tempo cukup pelan. Usahakan bacaan mengalir lebih stabil.';
  } else {
    tempoScore = Math.min(100, Math.round(86 + wordRatio * 14));
  }

  const overallScore = Math.max(
    0,
    Math.min(100, Math.round(lafadzScore * 0.78 + tempoScore * 0.22))
  );

  const threshold = Math.max(30, Math.min(100, Math.round(passThresholdPct)));
  const lafadzThreshold = Math.max(25, threshold - 3);
  const requiredMatched = Math.max(
    1,
    Math.ceil(targetWords.length * (threshold / 100))
  );
  const allowOneMissed =
    targetWords.length >= 4 &&
    matchedWordIndices.length >= targetWords.length - 1 &&
    lafadzScore >= Math.max(25, threshold - 5);
  const passed =
    allowOneMissed ||
    (matchedWordIndices.length >= requiredMatched &&
      lafadzScore >= lafadzThreshold &&
      overallScore >= threshold);

  const issues: LocalRecitationIssue[] = [];
  if (!passed) {
    for (const idx of missingWordIndices.slice(0, 2)) {
      issues.push({
        word: targetWords[idx],
        category: 'lafal',
        note: 'Kata belum cocok/terdengar jelas. Ucapkan perlahan sesuai harakatnya.',
      });
    }
  }
  if (tempoNote && issues.length < 3) {
    issues.push({
      word: '',
      category: 'tempo',
      note: tempoNote,
    });
  }

  const summaryId = passed
    ? 'MasyaAllah, bacaan cocok! Lanjutkan ke ayat berikutnya.'
    : wordRatio >= 0.5
    ? 'Hampir tepat! Perjelas kata yang diberi garis kuning lalu ulangi.'
    : 'Belum sesuai ayat target. Dengarkan contoh bacaan lalu lafalkan ulang.';

  return {
    heardArabic,
    lafadzScore,
    tempoScore,
    overallScore,
    passed,
    matchedWordIndices,
    missingWordIndices,
    summaryId,
    issues,
  };
}
