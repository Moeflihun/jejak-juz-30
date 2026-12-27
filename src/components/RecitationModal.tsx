import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mic,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type { AyatItem } from '../types/game';
import {
  scoreLocalRecitation,
  splitArabicWords,
  type LocalRecitationScore,
} from '../utils/arabicMatch';
import { detectTajwidHints, type TajwidHint } from '../utils/tajwidHints';
import { playAyatAudio, stopAyatAudio, type AyatAudioState } from '../audio/quranAudio';
import { sfx } from '../audio/sfx';

interface RecitationModalProps {
  mode: 'ayat' | 'gate';
  surahNumber?: number;
  surahName: string;
  surahArabic: string;
  ayatItems: AyatItem[];
  nextWeaponHint?: string;
  minPassPct?: number;
  onComplete: () => void;
  onCancel: () => void;
}

// Minimal Web Speech API typings for strict TypeScript compilation across browsers
interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}
interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onspeechend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const HINT_TONE_CLASS: Record<TajwidHint['tone'], string> = {
  emerald: 'border-[#059669]/40 bg-[#d1fae5] text-[#065f46]',
  amber: 'border-[#d97706]/40 bg-[#fef3c7] text-[#92400e]',
  sky: 'border-[#0284c7]/40 bg-[#e0f2fe] text-[#075985]',
  rose: 'border-[#e11d48]/40 bg-[#ffe4e6] text-[#9f1239]',
  violet: 'border-[#7c3aed]/40 bg-[#ede9fe] text-[#5b21b6]',
};

const CATEGORY_LABEL: Record<'lafal' | 'tempo', string> = {
  lafal: 'Lafadz',
  tempo: 'Tempo',
};

const NO_SPEECH_TIMEOUT_MS = 8500;
const MAX_LISTEN_MS = 28_000;

function scoreTone(score: number, threshold: number): string {
  if (score >= threshold) return 'text-[#34d399]';
  if (score >= threshold - 15) return 'text-[#fbbf24]';
  return 'text-[#f87171]';
}

export function RecitationModal({
  mode,
  surahNumber,
  surahName,
  surahArabic,
  ayatItems,
  nextWeaponHint,
  minPassPct = 65,
  onComplete,
  onCancel,
}: RecitationModalProps) {
  const safeMinPassPct = Math.max(30, Math.min(100, Math.round(minPassPct)));
  const safeLafadzPassPct = Math.max(25, safeMinPassPct - 3);
  const speechSupported = useMemo(() => getSpeechRecognitionCtor() !== null, []);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [audioState, setAudioState] = useState<AyatAudioState>('idle');
  const [listening, setListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [pauseProgress, setPauseProgress] = useState(0);
  const [matchedIndices, setMatchedIndices] = useState<number[]>([]);
  const [evalResult, setEvalResult] = useState<LocalRecitationScore | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [suggestSusun, setSuggestSusun] = useState(false);
  const [showHint, setShowHint] = useState(true);
  const [inputMode, setInputMode] = useState<'voice' | 'tap'>(() =>
    getSpeechRecognitionCtor() ? 'voice' : 'tap'
  );
  const [tappedOrder, setTappedOrder] = useState<number[]>([]);
  const [wrongTile, setWrongTile] = useState<number | null>(null);
  const [completedIdxSet, setCompletedIdxSet] = useState<number[]>([]);
  const [ayatVerified, setAyatVerified] = useState(false);
  const [timeoutNotice, setTimeoutNotice] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalCandidatesRef = useRef<string[]>([]);
  const bestTranscriptRef = useRef<string>('');
  const speechStartedAtRef = useRef<number | null>(null);
  const lastResultAtRef = useRef<number | null>(null);
  const listenStartedAtRef = useRef<number>(0);
  const silenceIntervalRef = useRef<number | null>(null);
  const discardOnEndRef = useRef<boolean>(false);
  const hadFatalErrorRef = useRef<boolean>(false);
  const advancingRef = useRef(false);
  const lastTickSecRef = useRef<number | null>(null);

  const activeAyat = ayatItems[currentIdx] ?? ayatItems[0];
  const arabicWords = useMemo(
    () => (activeAyat ? splitArabicWords(activeAyat.arabic) : []),
    [activeAyat]
  );
  const tajwidHints = useMemo(
    () => (activeAyat ? detectTajwidHints(activeAyat.arabic) : []),
    [activeAyat]
  );

  // Subtle amber highlight on unmatched words after local grading
  const missingWordSet = useMemo(
    () => new Set(evalResult && !evalResult.passed ? evalResult.missingWordIndices : []),
    [evalResult]
  );

  // Generous gate duration so young learners can recite calmly
  const ayatDurationSec = useMemo(
    () => Math.max(18, Math.round(arabicWords.length * 5.2)),
    [arabicWords.length]
  );
  const [timeLeft, setTimeLeft] = useState<number>(ayatDurationSec);

  // Shuffled word indices for Mode Susun
  const shuffledIndices = useMemo(() => {
    const arr = arabicWords.map((_, i) => i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = (i * 7 + currentIdx * 3 + 5) % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [arabicWords, currentIdx]);

  const clearSilenceTimer = useCallback(() => {
    if (silenceIntervalRef.current !== null) {
      window.clearInterval(silenceIntervalRef.current);
      silenceIntervalRef.current = null;
    }
    setPauseProgress(0);
  }, []);

  const stopRecognition = useCallback(
    (discard = false) => {
      discardOnEndRef.current = discard;
      clearSilenceTimer();
      const rec = recognitionRef.current;
      if (rec) {
        try {
          if (discard) rec.abort();
          else rec.stop();
        } catch {
          // ignore if already stopped
        }
        if (discard) {
          recognitionRef.current = null;
          setListening(false);
        }
      } else {
        setListening(false);
      }
    },
    [clearSilenceTimer]
  );

  const handleAyatPassed = useCallback(() => {
    if (advancingRef.current) return;
    advancingRef.current = true;
    setAyatVerified(true);
    clearSilenceTimer();
    const rec = recognitionRef.current;
    if (rec) {
      discardOnEndRef.current = true;
      try {
        rec.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setListening(false);
    sfx.ayatComplete();
    setCompletedIdxSet((prev) => (prev.includes(currentIdx) ? prev : [...prev, currentIdx]));

    window.setTimeout(() => {
      advancingRef.current = false;
      setAyatVerified(false);
      if (currentIdx + 1 < ayatItems.length) {
        setCurrentIdx((i) => i + 1);
        setEvalResult(null);
        setLiveTranscript('');
        setMatchedIndices([]);
        setTappedOrder([]);
        setWrongTile(null);
        setMicError(null);
        setSuggestSusun(false);
      } else {
        onComplete();
      }
    }, 620);
  }, [currentIdx, ayatItems.length, onComplete, clearSilenceTimer]);

  const finalizeLocalEvaluation = useCallback(() => {
    if (!activeAyat) return;
    const rawCandidateList = Array.from(
      new Set([...finalCandidatesRef.current, bestTranscriptRef.current].filter((s) => s.trim().length > 0))
    );
    if (rawCandidateList.length === 0) {
      setMicError('Belum terdengar bacaan Arab. Ketuk mic lalu lafalkan ayat dengan jelas.');
      return;
    }

    const durationSec = speechStartedAtRef.current
      ? Math.max(0.4, (Date.now() - speechStartedAtRef.current) / 1000)
      : Math.max(0.4, (Date.now() - listenStartedAtRef.current) / 1000);

    // Pick the alternative transcript with the highest local score against target ayat
    let bestScore = scoreLocalRecitation(
      activeAyat.arabic,
      rawCandidateList[0],
      durationSec,
      safeMinPassPct
    );
    for (let i = 1; i < rawCandidateList.length; i++) {
      const candidate = scoreLocalRecitation(
        activeAyat.arabic,
        rawCandidateList[i],
        durationSec,
        safeMinPassPct
      );
      if (candidate.overallScore > bestScore.overallScore) {
        bestScore = candidate;
      }
    }

    setEvalResult(bestScore);
    setLiveTranscript(bestScore.heardArabic);
    setMatchedIndices(bestScore.matchedWordIndices);

    if (bestScore.passed) {
      handleAyatPassed();
    } else {
      sfx.playerHurt();
    }
  }, [activeAyat, handleAyatPassed, safeMinPassPct]);

  const startListening = useCallback(() => {
    if (ayatVerified || !activeAyat) return;

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setMicError(
        'Browser ini belum mendukung pengenalan suara otomatis. Silakan gunakan tombol "Pakai Mode Susun".'
      );
      setSuggestSusun(true);
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setMicError(
        'Perangkat sedang offline. Pengenalan suara browser butuh koneksi ringan — gunakan "Pakai Mode Susun".'
      );
      setSuggestSusun(true);
      return;
    }

    stopAyatAudio();
    stopRecognition(true);

    setMicError(null);
    setSuggestSusun(false);
    setEvalResult(null);
    setLiveTranscript('');
    setMatchedIndices([]);
    finalCandidatesRef.current = [];
    bestTranscriptRef.current = '';
    speechStartedAtRef.current = null;
    lastResultAtRef.current = null;
    listenStartedAtRef.current = Date.now();
    discardOnEndRef.current = false;
    hadFatalErrorRef.current = false;

    try {
      const rec = new SpeechCtor();
      rec.lang = 'ar-SA';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        const now = Date.now();
        if (speechStartedAtRef.current === null) {
          speechStartedAtRef.current = now - 350;
        }
        lastResultAtRef.current = now;

        const finalizedParts: string[] = [];
        const altJoined: string[] = ['', '', ''];
        let interimCombined = '';

        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          const primaryText = result[0]?.transcript?.trim() ?? '';
          if (result.isFinal) {
            finalizedParts.push(primaryText);
            for (let a = 0; a < Math.min(3, result.length); a++) {
              const altText = result[a]?.transcript?.trim() ?? '';
              if (altText) altJoined[a] = `${altJoined[a]} ${altText}`.trim();
            }
          } else if (primaryText) {
            interimCombined = `${interimCombined} ${primaryText}`.trim();
          }
        }

        const combinedPrimary = `${finalizedParts.join(' ')} ${interimCombined}`.trim();
        bestTranscriptRef.current = combinedPrimary;
        finalCandidatesRef.current = altJoined
          .map((t) => `${t} ${interimCombined}`.trim())
          .filter((t) => t.length > 0);

        setLiveTranscript(combinedPrimary);

        // Real-time word highlight feedback while reciting
        const durSoFar = Math.max(0.5, (now - (speechStartedAtRef.current ?? now)) / 1000);
        const liveScore = scoreLocalRecitation(
          activeAyat.arabic,
          combinedPrimary,
          durSoFar,
          safeMinPassPct
        );
        setMatchedIndices(liveScore.matchedWordIndices);
      };

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const code = event.error;
        if (code === 'aborted') return;
        if (code === 'no-speech') {
          if (!bestTranscriptRef.current.trim()) {
            hadFatalErrorRef.current = true;
            setMicError('Belum terdengar suara. Tekan tombol mic lalu lafalkan ayat dengan jelas.');
          }
          return;
        }
        hadFatalErrorRef.current = true;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setMicError(
            'Izin mikrofon ditolak atau diblokir browser. Izinkan mic di pengaturan browser atau pakai Mode Susun.'
          );
          setSuggestSusun(true);
        } else if (code === 'audio-capture') {
          setMicError(
            'Mikrofon tidak ditemukan di perangkat ini. Silakan lanjutkan lewat tombol "Pakai Mode Susun".'
          );
          setSuggestSusun(true);
        } else if (code === 'network') {
          setMicError(
            'Layanan suara browser tidak terjangkau (offline/jaringan). Lanjutkan dengan "Pakai Mode Susun".'
          );
          setSuggestSusun(true);
        } else {
          setMicError(
            'Pengenalan suara sedang tidak tersedia di perangkat ini. Silakan pakai Mode Susun.'
          );
          setSuggestSusun(true);
        }
      };

      rec.onend = () => {
        clearSilenceTimer();
        recognitionRef.current = null;
        setListening(false);
        const wasDiscarded = discardOnEndRef.current;
        const hadError = hadFatalErrorRef.current;
        discardOnEndRef.current = false;
        hadFatalErrorRef.current = false;
        if (!wasDiscarded && !hadError) {
          finalizeLocalEvaluation();
        }
      };

      recognitionRef.current = rec;
      rec.start();
      setListening(true);

      // Auto-stop right after the player finishes speaking (or hits timeout)
      const pauseLimitMs = arabicWords.length >= 10 ? 2000 : 1600;
      silenceIntervalRef.current = window.setInterval(() => {
        const now = Date.now();
        const totalElapsed = now - listenStartedAtRef.current;
        if (totalElapsed >= MAX_LISTEN_MS) {
          stopRecognition(false);
          return;
        }
        if (lastResultAtRef.current !== null) {
          const idleMs = now - lastResultAtRef.current;
          setPauseProgress(Math.min(1, idleMs / pauseLimitMs));
          if (idleMs >= pauseLimitMs) {
            stopRecognition(false);
          }
        } else if (totalElapsed >= NO_SPEECH_TIMEOUT_MS) {
          hadFatalErrorRef.current = true;
          stopRecognition(true);
          setMicError('Belum terdengar bacaan Arab. Ketuk mic lalu langsung lafalkan ayat.');
        }
      }, 120);
    } catch {
      clearSilenceTimer();
      recognitionRef.current = null;
      setListening(false);
      setMicError(
        'Gagal mengaktifkan pengenalan suara di perangkat ini. Gunakan tombol "Pakai Mode Susun".'
      );
      setSuggestSusun(true);
    }
  }, [
    ayatVerified,
    activeAyat,
    arabicWords.length,
    stopRecognition,
    clearSilenceTimer,
    finalizeLocalEvaluation,
  ]);

  const toggleVoice = () => {
    if (ayatVerified) return;
    stopAyatAudio();
    if (listening) {
      stopRecognition(false);
    } else {
      startListening();
    }
  };

  const toggleAyatAudio = () => {
    if (!surahNumber || !activeAyat) return;
    if (audioState === 'playing' || audioState === 'loading') {
      stopAyatAudio();
      return;
    }
    if (listening) {
      stopRecognition(true);
    }
    playAyatAudio(surahNumber, activeAyat.numberInSurah, setAudioState);
  };

  useEffect(() => {
    stopAyatAudio();
  }, [currentIdx]);

  useEffect(() => {
    return () => {
      stopAyatAudio();
      stopRecognition(true);
    };
  }, [stopRecognition]);

  // Reset timer whenever active ayat changes in gate mode
  useEffect(() => {
    if (mode !== 'gate') return;
    setTimeLeft(ayatDurationSec);
    lastTickSecRef.current = null;
  }, [mode, currentIdx, ayatDurationSec]);

  // Countdown tick for gate mode
  useEffect(() => {
    if (mode !== 'gate' || ayatVerified) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        const next = Math.max(0, +(prev - 0.1).toFixed(1));
        const whole = Math.ceil(next);
        if (whole > 0 && whole <= 5 && whole !== lastTickSecRef.current) {
          lastTickSecRef.current = whole;
          sfx.timerTick();
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [mode, currentIdx, ayatVerified]);

  // Timeout resets back to Ayat 1 at stage gate
  useEffect(() => {
    if (mode !== 'gate' || ayatVerified || timeLeft > 0) return;
    sfx.timerFail();
    stopRecognition(true);
    advancingRef.current = false;
    setTimeoutNotice(
      `Waktu habis di Ayat ${activeAyat?.numberInSurah ?? currentIdx + 1}! Mengulang otomatis dari Ayat 1...`
    );
    setCurrentIdx(0);
    setCompletedIdxSet([]);
    setEvalResult(null);
    setLiveTranscript('');
    setMatchedIndices([]);
    setTappedOrder([]);
    setWrongTile(null);
    setMicError(null);
    setSuggestSusun(false);
    const firstWords = ayatItems[0] ? splitArabicWords(ayatItems[0].arabic).length : 3;
    setTimeLeft(Math.max(18, Math.round(firstWords * 5.2)));
    lastTickSecRef.current = null;
  }, [mode, ayatVerified, timeLeft, stopRecognition, activeAyat, currentIdx, ayatItems]);

  useEffect(() => {
    if (!timeoutNotice) return;
    const t = window.setTimeout(() => setTimeoutNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [timeoutNotice]);

  const handleTapWord = (wordIndex: number) => {
    if (tappedOrder.includes(wordIndex) || ayatVerified) return;
    const expected = tappedOrder.length;
    if (wordIndex === expected) {
      sfx.wordMatch();
      setWrongTile(null);
      const next = [...tappedOrder, wordIndex];
      setTappedOrder(next);
      setMatchedIndices(next);
      if (next.length >= arabicWords.length) {
        handleAyatPassed();
      }
    } else {
      sfx.playerHurt();
      setWrongTile(wordIndex);
      window.setTimeout(() => setWrongTile((w) => (w === wordIndex ? null : w)), 450);
    }
  };

  const handleReset = () => {
    stopRecognition(true);
    setEvalResult(null);
    setLiveTranscript('');
    setMatchedIndices([]);
    setTappedOrder([]);
    setWrongTile(null);
    setMicError(null);
    setSuggestSusun(false);
  };

  const switchToSusun = () => {
    stopRecognition(true);
    setMicError(null);
    setSuggestSusun(false);
    setInputMode('tap');
  };

  const matchRatio =
    inputMode === 'voice'
      ? evalResult?.overallScore ?? 0
      : arabicWords.length > 0
      ? Math.round((tappedOrder.length / arabicWords.length) * 100)
      : 0;

  // Dynamic Arabic typography so both short and long verses fit cleanly without scrolling
  const arabicSizeClass =
    arabicWords.length >= 16
      ? 'text-lg leading-[1.82] sm:text-xl lg:text-2xl'
      : arabicWords.length >= 10
      ? 'text-xl leading-[1.88] sm:text-2xl lg:text-3xl'
      : 'text-2xl leading-[1.92] sm:text-3xl lg:text-4xl';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#080d18]/86"
      style={{
        paddingTop: 'max(0.4rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.4rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
      }}
    >
      <div className="relative flex h-full max-h-[96dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#d9a441]/60 bg-[#121a2d] shadow-2xl landscape:h-[calc(100dvh-0.8rem)]">
        {/* Compact Single-Row Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#d9a441]/25 bg-[#0e1525] px-3 py-1.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-md bg-[#064e3b] px-2 py-0.5 text-[10px] font-bold text-[#6ee7b7]">
              {mode === 'gate' ? 'Gerbang' : 'Ayat'}
            </span>
            <h2 className="truncate font-display text-sm font-bold text-[#fde68a] sm:text-base">
              {surahName}
            </h2>
            <span className="font-arabic shrink-0 text-base text-[#fef3c7] sm:text-lg">
              {surahArabic}
            </span>
            {mode === 'gate' && (
              <div className="ml-1 flex items-center gap-1.5 rounded-full border border-[#d9a441]/40 bg-[#0b1120] px-2 py-0.5">
                <Clock
                  className={`h-3 w-3 ${
                    timeLeft <= 5 ? 'text-[#f87171]' : 'text-[#6ee7b7]'
                  }`}
                />
                <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-[#1e293b] sm:block">
                  <div
                    className={`h-full transition-all duration-100 ${
                      timeLeft <= 5
                        ? 'bg-[#ef4444]'
                        : timeLeft <= ayatDurationSec * 0.45
                        ? 'bg-[#f59e0b]'
                        : 'bg-[#10b981]'
                    }`}
                    style={{
                      width: `${Math.max(0, Math.min(100, (timeLeft / ayatDurationSec) * 100))}%`,
                    }}
                  />
                </div>
                <span
                  className={`text-[11px] font-bold tabular-nums ${
                    timeLeft <= 5
                      ? 'text-[#f87171]'
                      : timeLeft <= ayatDurationSec * 0.45
                      ? 'text-[#fbbf24]'
                      : 'text-[#6ee7b7]'
                  }`}
                >
                  {Math.ceil(timeLeft)}d
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {/* Compact Mode Switch */}
            <div className="flex items-center gap-0.5 rounded-lg bg-[#0b1120] p-0.5">
              <button
                type="button"
                onClick={() => setInputMode('voice')}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  inputMode === 'voice'
                    ? 'bg-[#f5c451] text-[#141a24]'
                    : 'text-[#cbd5e1] hover:text-white'
                }`}
              >
                Suara
              </button>
              <button
                type="button"
                onClick={switchToSusun}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  inputMode === 'tap'
                    ? 'bg-[#f5c451] text-[#141a24]'
                    : 'text-[#cbd5e1] hover:text-white'
                }`}
              >
                Susun
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowHint((h) => !h)}
              title={showHint ? 'Sembunyikan Bantuan' : 'Tampilkan Bantuan'}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/15 text-[#fde68a] hover:border-[#f5c451]"
            >
              {showHint ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                stopRecognition(true);
                onCancel();
              }}
              aria-label="Tutup"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/15 text-[#cbd5e1] hover:border-[#f5c451] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Full-Width No-Scroll Body: Two Columns in Landscape, Stacked in Portrait */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden p-2 sm:p-2.5 landscape:grid landscape:grid-cols-[1.22fr_0.78fr] landscape:gap-2.5">
          {/* LEFT PANE: Warm Parchment Verse Card */}
          <div className="flex min-h-0 flex-col justify-between overflow-hidden rounded-xl border border-[#d9a441]/55 bg-[#fbf4e4] px-3 py-2 text-center text-[#1f1b16] shadow-inner sm:px-4 sm:py-2.5">
            {/* Top row inside verse card: Ayat number + CDN murottal + Tajwid hint badges */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-[#d9a441]/25 pb-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#92400e] tabular-nums">
                  Ayat ke-{activeAyat.numberInSurah}
                  {ayatItems.length > 1 ? ` / ${ayatItems.length}` : ''}
                </span>
                {surahNumber && inputMode === 'voice' && (
                  <button
                    type="button"
                    onClick={toggleAyatAudio}
                    title={
                      audioState === 'playing'
                        ? 'Hentikan murottal'
                        : audioState === 'error'
                        ? 'Audio CDN tidak tersedia, coba lagi'
                        : 'Dengar contoh bacaan (CDN gratis)'
                    }
                    className={`flex h-5 cursor-pointer items-center gap-1 rounded-full border px-2 text-[9px] font-bold transition-colors ${
                      audioState === 'playing'
                        ? 'border-[#059669] bg-[#10b981] text-[#052e16]'
                        : audioState === 'error'
                        ? 'border-[#dc2626]/40 bg-[#fee2e2] text-[#991b1b]'
                        : 'border-[#d9a441]/60 bg-[#fef3c7] text-[#92400e] hover:bg-[#fde68a]'
                    }`}
                  >
                    {audioState === 'loading' ? (
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    ) : audioState === 'playing' ? (
                      <Square className="h-2.5 w-2.5 fill-current" />
                    ) : (
                      <Volume2 className="h-2.5 w-2.5" />
                    )}
                    <span>
                      {audioState === 'loading'
                        ? 'Muat...'
                        : audioState === 'playing'
                        ? 'Henti'
                        : audioState === 'error'
                        ? 'Coba Lagi'
                        : 'Dengar'}
                    </span>
                  </button>
                )}
                {inputMode === 'voice' && tajwidHints.length > 0 && (
                  <div className="hidden flex-wrap items-center gap-1 sm:flex">
                    {tajwidHints.map((h) => (
                      <span
                        key={h.id}
                        title={h.tip}
                        className={`rounded border px-1.5 py-0 text-[9px] font-bold leading-4 ${HINT_TONE_CLASS[h.tone]}`}
                      >
                        {h.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {ayatItems.length > 1 && (
                <div className="flex max-w-[65%] flex-wrap items-center justify-end gap-1">
                  {ayatItems.map((it, idx) => {
                    const done = completedIdxSet.includes(idx);
                    const active = idx === currentIdx;
                    return (
                      <span
                        key={it.numberInSurah}
                        className={`flex h-5 min-w-[20px] items-center justify-center rounded px-1 text-[10px] font-bold tabular-nums ${
                          done
                            ? 'bg-[#10b981] text-[#052e16]'
                            : active
                            ? 'border border-[#b45309] bg-[#f5c451]/45 text-[#78350f]'
                            : 'bg-[#e7dcc5] text-[#78716c]'
                        }`}
                      >
                        {done ? <Check className="h-3 w-3" /> : it.numberInSurah}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Timeout reset inline notice */}
            {timeoutNotice && (
              <div className="mt-1 shrink-0 rounded-md border border-[#ef4444]/60 bg-[#fee2e2] px-2.5 py-1 text-[11px] font-bold text-[#991b1b]">
                {timeoutNotice}
              </div>
            )}

            {/* Arabic words with live emerald match & amber unmatched highlights */}
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto py-1">
              <div
                className={`font-arabic flex flex-wrap items-center justify-center gap-x-2 gap-y-1 ${arabicSizeClass}`}
              >
                {arabicWords.map((w, idx) => {
                  const matched = matchedIndices.includes(idx);
                  const missing = inputMode === 'voice' && missingWordSet.has(idx);
                  return (
                    <span
                      key={`${currentIdx}-${idx}`}
                      className={`rounded px-1 transition-colors duration-150 ${
                        matched
                          ? 'bg-[#10b981]/25 text-[#065f46]'
                          : missing
                          ? 'bg-[#fef3c7] text-[#92400e] underline decoration-[#d97706] decoration-2 underline-offset-4'
                          : inputMode === 'tap'
                          ? 'text-[#cbd5e1]'
                          : 'text-[#1c1917]'
                      }`}
                    >
                      {inputMode === 'tap' && !matched ? '••••' : w}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Compact Transliteration & Translation */}
            {showHint && (activeAyat.transliteration || activeAyat.translation) && (
              <div className="shrink-0 border-t border-[#d9a441]/25 pt-1">
                {activeAyat.transliteration && (
                  <p className="line-clamp-1 text-xs font-semibold italic text-[#92400e] sm:line-clamp-2 sm:text-sm">
                    {activeAyat.transliteration}
                  </p>
                )}
                {activeAyat.translation && (
                  <p className="mt-0.5 line-clamp-1 text-[10px] text-[#4b433a] sm:text-[11px]">
                    “{activeAyat.translation}”
                  </p>
                )}
              </div>
            )}
          </div>

          {/* RIGHT PANE: Local Web Speech API Recitation OR Mode Susun Tiles */}
          <div className="flex min-h-0 flex-col items-center justify-center overflow-hidden rounded-xl border border-[#d9a441]/30 bg-[#0b1120] p-2.5 sm:p-3">
            {inputMode === 'voice' ? (
              <div className="flex h-full w-full flex-col items-center justify-between gap-1.5 overflow-hidden">
                {/* Mic / Stop Control */}
                <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
                  <div className="relative flex items-center justify-center">
                    {listening && (
                      <span className="animate-pulse-ring absolute h-[74px] w-[74px] rounded-full bg-[#ef4444]/45" />
                    )}
                    <button
                      type="button"
                      disabled={ayatVerified}
                      onClick={toggleVoice}
                      className={`relative z-10 flex h-[72px] w-[72px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full font-bold shadow-lg transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-80 landscape:h-[78px] landscape:w-[78px] ${
                        listening
                          ? 'bg-[#ef4444] text-white'
                          : ayatVerified
                          ? 'bg-[#10b981] text-[#052e16]'
                          : 'bg-[#f5c451] text-[#141a24] hover:bg-[#fde073]'
                      }`}
                    >
                      {listening ? (
                        <Square className="h-6 w-6 fill-current" />
                      ) : ayatVerified ? (
                        <Check className="h-7 w-7" />
                      ) : (
                        <Mic className="h-6 w-6" />
                      )}
                      <span className="text-[9px] font-extrabold leading-none">
                        {listening ? 'Henti' : ayatVerified ? 'Tepat!' : 'Lafalkan'}
                      </span>
                    </button>
                  </div>

                  {/* Auto-finish pause progress bar */}
                  {listening && pauseProgress > 0.08 && (
                    <div className="h-1 w-24 overflow-hidden rounded-full bg-[#1e293b]">
                      <div
                        className="h-full bg-[#fbbf24] transition-all duration-75"
                        style={{ width: `${Math.round(pauseProgress * 100)}%` }}
                      />
                    </div>
                  )}

                  <p className="text-center text-[10px] text-[#94a3b8]">
                    {listening
                      ? pauseProgress > 0.08
                        ? 'Jeda terdeteksi · langsung dinilai...'
                        : 'Mendengarkan langsung di perangkat (ar-SA)...'
                      : 'Ketuk mic lalu baca · dinilai otomatis di perangkat'}
                  </p>
                </div>

                {/* Live Arabic transcript preview while listening */}
                {listening && (
                  <div className="w-full rounded-lg border border-white/10 bg-[#121a2d] px-2.5 py-2 text-center">
                    <div className="mb-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                      Suara Terdengar
                    </div>
                    <div className="font-arabic line-clamp-2 min-h-[26px] text-base text-[#fef3c7]">
                      {liveTranscript || '…'}
                    </div>
                  </div>
                )}

                {/* Local Evaluation Result Strip */}
                {!listening && evalResult ? (
                  <div className="flex min-h-0 w-full flex-1 flex-col justify-center gap-1.5 overflow-hidden">
                    <div className="grid shrink-0 grid-cols-3 gap-1.5 rounded-lg border border-white/10 bg-[#121a2d] px-2 py-1.5 text-center">
                      <div>
                        <div className="text-[9px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                          Lafadz
                        </div>
                        <div
                          className={`text-sm font-extrabold tabular-nums ${scoreTone(
                            evalResult.lafadzScore,
                            safeLafadzPassPct
                          )}`}
                        >
                          {evalResult.lafadzScore}%
                        </div>
                      </div>
                      <div className="border-x border-white/10">
                        <div className="text-[9px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                          Tempo
                        </div>
                        <div
                          className={`text-sm font-extrabold tabular-nums ${scoreTone(
                            evalResult.tempoScore,
                            safeMinPassPct
                          )}`}
                        >
                          {evalResult.tempoScore}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                          Total
                        </div>
                        <div
                          className={`text-sm font-extrabold tabular-nums ${scoreTone(
                            evalResult.overallScore,
                            safeMinPassPct
                          )}`}
                        >
                          {evalResult.overallScore}%
                        </div>
                      </div>
                    </div>

                    {/* Recognized Arabic transcript */}
                    {evalResult.heardArabic && (
                      <div className="shrink-0 rounded-md border border-white/10 bg-[#121a2d] px-2 py-1 text-center">
                        <div className="text-[9px] font-semibold text-[#94a3b8]">
                          Terdengar di Mikrofon
                        </div>
                        <div className="font-arabic line-clamp-2 text-sm text-[#fde68a]">
                          {evalResult.heardArabic}
                        </div>
                      </div>
                    )}

                    {/* Short verdict */}
                    <p
                      className={`shrink-0 rounded-md px-2 py-1 text-center text-[10px] font-semibold leading-snug ${
                        evalResult.passed
                          ? 'border border-[#10b981]/40 bg-[#064e3b]/50 text-[#6ee7b7]'
                          : 'border border-[#f59e0b]/40 bg-[#78350f]/40 text-[#fde68a]'
                      }`}
                    >
                      {evalResult.summaryId}
                    </p>

                    {/* Specific unmatched word / tempo feedback */}
                    {evalResult.issues.length > 0 && (
                      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
                        {evalResult.issues.slice(0, 3).map((issue, idx) => (
                          <div
                            key={`${issue.word}-${idx}`}
                            className="flex items-start gap-1.5 rounded-md border border-white/10 bg-[#121a2d] px-2 py-1 text-left text-[10px] leading-snug text-[#e2e8f0]"
                          >
                            <span className="shrink-0 rounded bg-[#f59e0b]/20 px-1 py-0.5 text-[9px] font-bold text-[#fbbf24]">
                              {CATEGORY_LABEL[issue.category]}
                            </span>
                            <div className="min-w-0 flex-1">
                              {issue.word && (
                                <span className="font-arabic mr-1 text-xs font-bold text-[#fde68a]">
                                  {issue.word}
                                </span>
                              )}
                              <span className="text-[#cbd5e1]">{issue.note}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  !listening && (
                    <div className="flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-white/15 bg-[#121a2d]/60 px-2.5 py-2 text-center">
                      <div className="text-[10px] font-bold text-[#fde68a]">
                        Penilaian Lokal Perangkat (Tanpa Kuota)
                      </div>
                      <p className="text-[10px] leading-snug text-[#94a3b8]">
                        Standar lulus ramah anak: Lafadz ≥{safeLafadzPassPct}% · Total ≥
                        {safeMinPassPct}%. Kata yang cocok langsung berubah hijau saat Anda
                        melafalkan.
                      </p>
                    </div>
                  )
                )}

                {(micError || !speechSupported) && (
                  <div className="flex shrink-0 flex-col gap-1.5 rounded-md border border-[#f59e0b]/50 bg-[#78350f]/45 px-2 py-1.5 text-[10px] text-[#fde68a]">
                    <div className="flex items-start gap-1.5">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#fbbf24]" />
                      <span className="line-clamp-3 leading-snug">
                        {micError ??
                          'Browser ini belum mendukung Web Speech API bahasa Arab. Gunakan Mode Susun untuk melanjutkan.'}
                      </span>
                    </div>
                    {(suggestSusun || !speechSupported) && (
                      <button
                        type="button"
                        onClick={switchToSusun}
                        className="w-full cursor-pointer rounded-md bg-[#f5c451] px-2 py-1 text-[10px] font-extrabold text-[#141a24] transition-colors hover:bg-[#fde073] active:scale-[0.98]"
                      >
                        Pakai Mode Susun
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center overflow-hidden">
                <div className="mb-1.5 shrink-0 text-center text-[11px] font-semibold text-[#cbd5e1]">
                  Susun berurutan ({tappedOrder.length}/{arabicWords.length})
                </div>
                {wrongTile !== null && (
                  <p className="mb-1 shrink-0 text-center text-[10px] font-semibold text-[#fca5a5]">
                    Urutan belum tepat
                  </p>
                )}
                <div className="font-arabic flex min-h-0 flex-1 flex-wrap content-center items-center justify-center gap-1.5 overflow-y-auto px-1">
                  {shuffledIndices.map((wordIdx) => {
                    const used = tappedOrder.includes(wordIdx);
                    const isWrong = wrongTile === wordIdx;
                    return (
                      <button
                        type="button"
                        key={`tile-${wordIdx}`}
                        disabled={used || ayatVerified}
                        onClick={() => handleTapWord(wordIdx)}
                        className={`min-h-[38px] cursor-pointer rounded-lg border px-2.5 py-1 text-lg transition-transform ${
                          used
                            ? 'border-[#10b981]/30 bg-[#064e3b]/40 text-[#6ee7b7]/50 line-through'
                            : isWrong
                            ? 'scale-95 border-[#ef4444] bg-[#7f1d1d]/70 text-[#fecaca]'
                            : 'border-[#d9a441]/50 bg-[#1e293b] text-[#fef3c7] hover:border-[#f5c451] active:scale-95'
                        }`}
                      >
                        {arabicWords[wordIdx]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Ultra-Compact Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#d9a441]/25 bg-[#0e1525] px-3 py-1.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-[#fde68a]">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#f5c451]" />
            <span className="truncate">
              {mode === 'gate'
                ? 'Hafalkan dengan jelas sebelum waktu habis'
                : nextWeaponHint ?? 'Lafalkan ayat untuk membuka jalan'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleReset}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-[#cbd5e1] hover:border-[#f5c451] hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Ulang</span>
            </button>
            <div
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                ayatVerified
                  ? 'bg-[#10b981] text-[#052e16]'
                  : 'border border-white/15 bg-[#1e293b] text-[#cbd5e1]'
              }`}
            >
              {ayatVerified ? (
                <>
                  <Check className="h-3 w-3" />
                  <span>Lulus!</span>
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3 text-[#f5c451]" />
                  <span>
                    {inputMode === 'voice'
                      ? `${matchRatio}%`
                      : `${tappedOrder.length}/${arabicWords.length}`}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
