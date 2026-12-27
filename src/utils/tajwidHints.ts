/**
 * Deterministic Utsmani-aware detector for classical tajwid reminder badges
 * displayed with the active Arabic verse (Riwayat Hafsh 'an 'Ashim).
 */

export interface TajwidHint {
  id: string;
  label: string;
  tip: string;
  tone: 'emerald' | 'amber' | 'sky' | 'rose' | 'violet';
}

// Arabic & Utsmani diacritic code points
const SHADDA = '\u0651';
const SUKUN = '[\u0652\u06E1]'; // standard sukun OR Utsmani small high head of khah
const VOWEL = '[\u064E\u064F\u0650]';
const FATHATAN = '\u064B';
const DAMMATAN = '\u064C';
const KASRATAN = '\u064D';
const FATHA = '\u064E';
const DAMMA = '\u064F';
const KASRA = '\u0650';
const MADD_TILDE = '\u0653';
const DAGGER_ALIF = '\u0670';
const TANWIN = `[${FATHATAN}${DAMMATAN}${KASRATAN}\u08F0-\u08F2]`;
const SKIP_BETWEEN = `[\\s\u0627\u0649\u0671\u06D6-\u06DC\u06DF\u06E0\u06E3-\u06ED\u0640]*`;

// Nun sukun (marked sukun OR bare nun before another consonant inside/across words)
const NUN_MATI_NEXT = (letters: string) =>
  new RegExp(`\u0646(?:${SUKUN})?${SKIP_BETWEEN}(?=[${letters}])`);
// Note: for bare nun we must ensure it is NOT followed by a vowel, shadda, or tanwin
const NUN_MATI_STRICT = (letters: string) =>
  new RegExp(
    `\u0646(?:${SUKUN}|(?![\u064B-\u0651\u0670]))${SKIP_BETWEEN}[${letters}]`
  );

const TANWIN_NEXT = (letters: string) =>
  new RegExp(`${TANWIN}${SKIP_BETWEEN}[${letters}]`);

const MIM_MATI_NEXT = (letters: string) =>
  new RegExp(`\u0645(?:${SUKUN}|(?![\u064B-\u0651\u0670]))${SKIP_BETWEEN}[${letters}]`);

// Silence unused-helper lint warning if only strict is used
void NUN_MATI_NEXT;

export function detectTajwidHints(arabic: string): TajwidHint[] {
  const hints: TajwidHint[] = [];
  const compact = arabic
    .replace(/[\u06DD\u06DE\u06D6-\u06DC]/g, '')
    .trim();

  // 1. Ghunnah Musyaddadah (نّ / مّ — handles shadda before OR after harakat)
  if (
    new RegExp(`[\u0646\u0645](?:${SHADDA}|[${FATHA}${DAMMA}${KASRA}]${SHADDA})`).test(compact)
  ) {
    hints.push({
      id: 'ghunnah',
      label: 'Ghunnah',
      tip: 'Dengungkan nun/mim bertasydid dari rongga hidung (khaisyum) 2 harakat.',
      tone: 'emerald',
    });
  }

  // 2. Mad Wajib / Jaiz / Lazim (4–6 harakat) vs Mad Thabi'i (2 harakat)
  if (compact.includes(MADD_TILDE) || compact.includes('\u0622')) {
    hints.push({
      id: 'mad-panjang',
      label: 'Mad 4–6',
      tip: 'Panjangkan tanda mad (~): Wajib/Jaiz 4–5 harakat, Lazim 6 harakat.',
      tone: 'rose',
    });
  } else if (
    compact.includes(DAGGER_ALIF) ||
    new RegExp(`${FATHA}\u0627|${KASRA}\u064A(?![\u064E\u064F\u0650\u0651])|${DAMMA}\u0648(?![\u064E\u064F\u0650\u0651])`).test(compact)
  ) {
    hints.push({
      id: 'mad-thabii',
      label: 'Mad 2',
      tip: 'Jaga panjang mad thabi’i stabil 2 harakat, jangan terlalu pendek/panjang.',
      tone: 'sky',
    });
  }

  // 3. Qalqalah Sughra & Kubra (ق ط ب ج د sukun atau akhir ayat/waqaf)
  const strippedEnd = compact.replace(/[\u064B-\u065F\u0670\u06E1-\u06ED\s]+$/g, '');
  const endsWithQalqalah = /[\u0642\u0637\u0628\u062C\u062F]$/.test(strippedEnd);
  const hasMidQalqalah = new RegExp(`[\u0642\u0637\u0628\u062C\u062F]${SUKUN}`).test(compact);
  if (hasMidQalqalah || endsWithQalqalah) {
    hints.push({
      id: 'qalqalah',
      label: hasMidQalqalah && endsWithQalqalah ? 'Qalqalah' : endsWithQalqalah ? 'Qalqalah Kubra' : 'Qalqalah Sughra',
      tip: 'Pantulkan huruf ق ط ب ج د sukun atau saat waqaf di akhir ayat.',
      tone: 'amber',
    });
  }

  // 4. Iqlab (نْ/tanwin bertemu ب, atau tanda mim kecil ۢ)
  if (
    compact.includes('\u06E2') ||
    compact.includes('\u06ED') ||
    NUN_MATI_STRICT('\u0628').test(compact) ||
    TANWIN_NEXT('\u0628').test(compact)
  ) {
    hints.push({
      id: 'iqlab',
      label: 'Iqlab',
      tip: 'Ubah nun sukun/tanwin menjadi bunyi mim berdengung 2 harakat sebelum ب.',
      tone: 'violet',
    });
  }

  // 5. Idgham Bighunnah (ي ن م و) vs Idgham Bilaghunnah (ل ر)
  const hasIdghamBi =
    NUN_MATI_STRICT('\u064A\u0646\u0645\u0648').test(compact) ||
    TANWIN_NEXT('\u064A\u0646\u0645\u0648').test(compact);
  const hasIdghamBila =
    NUN_MATI_STRICT('\u0644\u0631').test(compact) ||
    TANWIN_NEXT('\u0644\u0631').test(compact);
  if (hasIdghamBi) {
    hints.push({
      id: 'idgham-bi',
      label: 'Idgham Bi',
      tip: 'Leburkan nun sukun/tanwin ke huruf ي ن م و sambil didengungkan 2 harakat.',
      tone: 'violet',
    });
  } else if (hasIdghamBila) {
    hints.push({
      id: 'idgham-bila',
      label: 'Idgham Bila',
      tip: 'Leburkan nun sukun/tanwin ke ل/ر dengan jelas tanpa dengung.',
      tone: 'violet',
    });
  }

  // 6. Ikhfa Haqiqi (15 huruf)
  const IKHFA_LETTERS = '\u062A\u062B\u062C\u062F\u0630\u0632\u0633\u0634\u0635\u0636\u0637\u0638\u0641\u0642\u0643';
  if (
    NUN_MATI_STRICT(IKHFA_LETTERS).test(compact) ||
    TANWIN_NEXT(IKHFA_LETTERS).test(compact)
  ) {
    hints.push({
      id: 'ikhfa',
      label: 'Ikhfa',
      tip: 'Samarkan bunyi nun sukun/tanwin ke huruf berikutnya disertai dengung 2 harakat.',
      tone: 'sky',
    });
  }

  // 7. Hukum Mim Sukun (Ikhfa Syafawi / Idgham Mimi)
  if (MIM_MATI_NEXT('\u0628').test(compact)) {
    hints.push({
      id: 'ikhfa-syafawi',
      label: 'Ikhfa Syafawi',
      tip: 'Samarkan mim sukun saat bertemu ب disertai dengung halus 2 harakat.',
      tone: 'emerald',
    });
  } else if (MIM_MATI_NEXT('\u0645').test(compact)) {
    hints.push({
      id: 'idgham-mimi',
      label: 'Idgham Mimi',
      tip: 'Leburkan mim sukun ke mim berikutnya dengan dengung 2 harakat.',
      tone: 'emerald',
    });
  } else if (new RegExp(`\u0645${SUKUN}`).test(compact)) {
    hints.push({
      id: 'izhar-syafawi',
      label: 'Izhar Syafawi',
      tip: 'Ucapkan mim sukun dengan jelas di kedua bibir tanpa dengung panjang.',
      tone: 'emerald',
    });
  }

  // 8. Izhar Halqi (ء أ إ آ ؤ ئ ه ع ح غ خ)
  const HALQ_LETTERS = '\u0621\u0622\u0623\u0624\u0625\u0626\u0647\u0639\u062D\u063A\u062E';
  if (
    hints.length < 5 &&
    (new RegExp(`\u0646${SUKUN}${SKIP_BETWEEN}[${HALQ_LETTERS}]`).test(compact) ||
      TANWIN_NEXT(HALQ_LETTERS).test(compact))
  ) {
    hints.push({
      id: 'izhar-halqi',
      label: 'Izhar Halqi',
      tip: 'Bacalah nun sukun/tanwin dengan jelas dan pendek tanpa dengung sebelum huruf tenggorokan.',
      tone: 'amber',
    });
  }

  // 9. Lafdzul Jalalah & huruf makhroj khusus
  if (hints.length < 5 && /[\u0635\u0636\u0637\u0638\u0639\u062D\u0642\u063A\u062E\u0630\u062B]/.test(compact)) {
    hints.push({
      id: 'makhroj',
      label: 'Makhroj',
      tip: 'Tebalkan huruf isti’la (ص ض ط ظ ق غ خ) dan bedakan ح/ه، ع/ء، ذ/ز، ث/س.',
      tone: 'amber',
    });
  }

  // Reference check to avoid unused var warning
  void VOWEL;

  return hints.slice(0, 5);
}
