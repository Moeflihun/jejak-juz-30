/**
 * Lightweight deterministic detector for visual tajwid reminder badges
 * displayed beneath the active Arabic verse so learners know which rules
 * to apply before recording.
 */

export interface TajwidHint {
  id: string;
  label: string;
  tip: string;
  tone: 'emerald' | 'amber' | 'sky' | 'rose' | 'violet';
}

// Arabic diacritics helpers
const SHADDA = '\u0651';
const SUKUN = '\u0652';
const FATHATAN = '\u064B';
const DAMMATAN = '\u064C';
const KASRATAN = '\u064D';
const FATHA = '\u064E';
const DAMMA = '\u064F';
const KASRA = '\u0650';
const MADD_TILDE = '\u0653';
const DAGGER_ALIF = '\u0670';
const TANWIN_RE = new RegExp(`[${FATHATAN}${DAMMATAN}${KASRATAN}]`);
const NUN_MATI_RE = new RegExp(`\u0646${SUKUN}`);
const MIM_MATI_RE = new RegExp(`\u0645${SUKUN}`);

export function detectTajwidHints(arabic: string): TajwidHint[] {
  const hints: TajwidHint[] = [];
  const compact = arabic.replace(/[\u06DD\u06DE\u06D6-\u06DC]/g, '');

  // 1. Ghunnah Musyaddadah (نّ / مّ)
  if (
    new RegExp(`[\u0646\u0645][${FATHA}${DAMMA}${KASRA}${FATHATAN}${DAMMATAN}${KASRATAN}]?${SHADDA}`).test(compact) ||
    new RegExp(`[\u0646\u0645]${SHADDA}`).test(compact)
  ) {
    hints.push({
      id: 'ghunnah',
      label: 'Ghunnah',
      tip: 'Dengungkan nun/mim bertasydid selama 2 harakat.',
      tone: 'emerald',
    });
  }

  // 2. Mad Wajib/Jaiz/Lazim (tanda panjang ~)
  if (compact.includes(MADD_TILDE) || compact.includes('\u0622')) {
    hints.push({
      id: 'mad-panjang',
      label: 'Mad 4–6',
      tip: 'Panjangkan tanda mad 4 sampai 6 harakat.',
      tone: 'rose',
    });
  } else if (
    compact.includes(DAGGER_ALIF) ||
    new RegExp(`${FATHA}\u0627|${KASRA}\u064A|${DAMMA}\u0648`).test(compact)
  ) {
    hints.push({
      id: 'mad-thabii',
      label: 'Mad 2',
      tip: 'Jaga panjang mad thabi’i stabil 2 harakat.',
      tone: 'sky',
    });
  }

  // 3. Qalqalah (ق ط ب ج د sukun atau akhir ayat)
  if (new RegExp(`[\u0642\u0637\u0628\u062C\u062F]${SUKUN}`).test(compact)) {
    hints.push({
      id: 'qalqalah',
      label: 'Qalqalah',
      tip: 'Pantulkan huruf ق ط ب ج د sukun dengan jelas.',
      tone: 'amber',
    });
  }

  // 4. Iqlab (nun mati / tanwin bertemu ب)
  if (
    compact.includes('\u06E2') ||
    new RegExp(`(${NUN_MATI_RE.source}|${TANWIN_RE.source})\\s*\u0628`).test(compact)
  ) {
    hints.push({
      id: 'iqlab',
      label: 'Iqlab',
      tip: 'Ubah nun sukun/tanwin menjadi bunyi mim berdengung sebelum ب.',
      tone: 'violet',
    });
  }

  // 5. Idgham (nun mati / tanwin bertemu ي ر م ل و ن)
  if (
    new RegExp(`(${NUN_MATI_RE.source}|${TANWIN_RE.source})\\s*[\u064A\u0631\u0645\u0644\u0648\u0646]`).test(
      compact
    )
  ) {
    hints.push({
      id: 'idgham',
      label: 'Idgham',
      tip: 'Leburkan nun sukun/tanwin ke huruf berikutnya (ي ن م و berdengung).',
      tone: 'violet',
    });
  }

  // 6. Ikhfa (nun mati / tanwin bertemu huruf ikhfa)
  if (
    new RegExp(
      `(${NUN_MATI_RE.source}|${TANWIN_RE.source})\\s*[\u062A\u062B\u062C\u062F\u0630\u0632\u0633\u0634\u0635\u0636\u0637\u0638\u0641\u0642\u0643]`
    ).test(compact)
  ) {
    hints.push({
      id: 'ikhfa',
      label: 'Ikhfa',
      tip: 'Samarkan bunyi nun sukun/tanwin disertai dengung ringan 2 harakat.',
      tone: 'sky',
    });
  }

  // 7. Mim mati rule hint if no more than 4 badges yet
  if (hints.length < 4 && MIM_MATI_RE.test(compact)) {
    hints.push({
      id: 'mim-sukun',
      label: 'Mim Sukun',
      tip: 'Jaga kejelasan mim sukun (dengung bila bertemu م atau ب).',
      tone: 'emerald',
    });
  }

  // 8. Makhroj berat/khusus cue
  if (hints.length < 4 && /[\u0635\u0636\u0637\u0638\u0639\u062D\u0642]/.test(compact)) {
    hints.push({
      id: 'makhroj',
      label: 'Makhroj',
      tip: 'Bedakan huruf tebal/tenggorokan (ص ض ط ظ ق ع ح).',
      tone: 'amber',
    });
  }

  return hints.slice(0, 4);
}
