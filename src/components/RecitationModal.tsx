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
import { normalizeArabic, splitArabicWords } from '../utils/arabicMatch';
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
  onComplete: () => void;
  onCancel: () => void;
}

interface TajwidIssue {
  word: string;
  category: 'makhroj' | 'tajwid' | 'harakat' | 'mad' | 'lafal';
  note: string;
}

interface TajwidEvalResult {
  heardArabic: string;
  makhrojScore: number;
  tajwidScore: number;
  overallScore: number;
  criticalError: boolean;
  passed: boolean;
  matchedWordIndices: number[];
  summaryId: string;
  issues: TajwidIssue[];
}

const MAX_RECORD_SEC = 25;
const NO_SPEECH_TIMEOUT_MS = 7000;
const BASE_SPEECH_RMS = 0.024;

const HINT_TONE_CLASS: Record<TajwidHint['tone'], string> = {
  emerald: 'border-[#059669]/40 bg-[#d1fae5] text-[#065f46]',
  amber: 'border-[#d97706]/40 bg-[#fef3c7] text-[#92400e]',
  sky: 'border-[#0284c7]/40 bg-[#e0f2fe] text-[#075985]',
  rose: 'border-[#e11d48]/40 bg-[#ffe4e6] text-[#9f1239]',
  violet: 'border-[#7c3aed]/40 bg-[#ede9fe] text-[#5b21b6]',
};

const CATEGORY_LABEL: Record<TajwidIssue['category'], string> = {
  makhroj: 'Makhroj',
  tajwid: 'Tajwid',
  harakat: 'Harakat',
  mad: 'Mad',
  lafal: 'Lafal',
};

function canRecordAudio(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof MediaRecorder !== 'undefined'
  );
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // ignore unsupported check
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      resolve(commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl);
    };
    reader.onerror = () => reject(new Error('Gagal membaca rekaman audio.'));
    reader.readAsDataURL(blob);
  });
}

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
  onComplete,
  onCancel,
}: RecitationModalProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [audioState, setAudioState] = useState<AyatAudioState>('idle');
  const [recording, setRecording] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [speechDetected, setSpeechDetected] = useState(false);
  const [pauseProgress, setPauseProgress] = useState(0);
  const [matchedIndices, setMatchedIndices] = useState<number[]>([]);
  const [evalResult, setEvalResult] = useState<TajwidEvalResult | null>(null);
  const [micSupported] = useState(() => canRecordAudio());
  const [micError, setMicError] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [showHint, setShowHint] = useState(true);
  const [inputMode, setInputMode] = useState<'voice' | 'tap'>(() =>
    canRecordAudio() ? 'voice' : 'tap'
  );
  const [tappedOrder, setTappedOrder] = useState<number[]>([]);
  const [wrongTile, setWrongTile] = useState<number | null>(null);
  const [completedIdxSet, setCompletedIdxSet] = useState<number[]>([]);
  const [ayatVerified, setAyatVerified] = useState(false);
  const [timeoutNotice, setTimeoutNotice] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardRecordingRef = useRef(false);
  const recMimeRef = useRef<string>('audio/webm');
  const recTimerRef = useRef<number | null>(null);
  const advancingRef = useRef(false);
  const lastTickSecRef = useRef<number | null>(null);
  const abortEvalRef = useRef<AbortController | null>(null);
  const noSpeechAutoRef = useRef(false);

  const activeAyat = ayatItems[currentIdx] ?? ayatItems[0];
  const arabicWords = useMemo(
    () => (activeAyat ? splitArabicWords(activeAyat.arabic) : []),
    [activeAyat]
  );
  const tajwidHints = useMemo(
    () => (activeAyat ? detectTajwidHints(activeAyat.arabic) : []),
    [activeAyat]
  );

  // Map flagged issue words to word indices for subtle amber underline cues
  const issueNoteByWordIdx = useMemo(() => {
    const map = new Map<number, string>();
    if (!evalResult || evalResult.issues.length === 0) return map;
    const normWords = arabicWords.map(normalizeArabic);
    for (const issue of evalResult.issues) {
      const targetNorm = normalizeArabic(issue.word);
      if (!targetNorm) continue;
      for (let i = 0; i < normWords.length; i++) {
        if (!normWords[i]) continue;
        if (normWords[i] === targetNorm || normWords[i].includes(targetNorm) || targetNorm.includes(normWords[i])) {
          if (!map.has(i)) {
            map.set(i, `${CATEGORY_LABEL[issue.category]}: ${issue.note}`);
          }
        }
      }
    }
    return map;
  }, [evalResult, arabicWords]);

  // Extra gentle gate duration in voice mode so learners can recite with proper mad & tajwid
  const ayatDurationSec = useMemo(
    () => Math.max(18, Math.round(arabicWords.length * 5.2)),
    [arabicWords.length]
  );
  const [timeLeft, setTimeLeft] = useState<number>(ayatDurationSec);

  // Shuffled word indices for accessible tap-to-assemble fallback
  const shuffledIndices = useMemo(() => {
    const arr = arabicWords.map((_, i) => i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = (i * 7 + currentIdx * 3 + 5) % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }, [arabicWords, currentIdx]);

  const clearVad = useCallback(() => {
    if (vadRafRef.current !== null) {
      window.cancelAnimationFrame(vadRafRef.current);
      vadRafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {
        // ignore close errors
      });
      audioCtxRef.current = null;
    }
    setVoiceLevel(0);
    setPauseProgress(0);
    setSpeechDetected(false);
  }, []);

  const clearRecTimer = useCallback(() => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
  }, []);

  const releaseStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const cancelRecordingAndEval = useCallback(() => {
    discardRecordingRef.current = true;
    noSpeechAutoRef.current = false;
    clearVad();
    clearRecTimer();
    if (abortEvalRef.current) {
      abortEvalRef.current.abort();
      abortEvalRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    releaseStream();
    setRecording(false);
    setRecordingSec(0);
    setEvaluating(false);
  }, [clearVad, clearRecTimer, releaseStream]);

  const handleAyatPassed = useCallback(() => {
    if (advancingRef.current) return;
    advancingRef.current = true;
    setAyatVerified(true);
    clearVad();
    clearRecTimer();
    releaseStream();
    setRecording(false);
    sfx.ayatComplete();
    setCompletedIdxSet((prev) => (prev.includes(currentIdx) ? prev : [...prev, currentIdx]));

    window.setTimeout(() => {
      advancingRef.current = false;
      setAyatVerified(false);
      if (currentIdx + 1 < ayatItems.length) {
        setCurrentIdx((i) => i + 1);
        setEvalResult(null);
        setMatchedIndices([]);
        setTappedOrder([]);
        setWrongTile(null);
        setMicError(null);
        setQuotaExceeded(false);
        setRecordingSec(0);
      } else {
        onComplete();
      }
    }, 620);
  }, [currentIdx, ayatItems.length, onComplete, clearVad, clearRecTimer, releaseStream]);

  const evaluateAudioBlob = useCallback(
    async (blob: Blob, rawMime: string) => {
      if (!activeAyat) return;
      if (blob.size < 600) {
        setMicError('Rekaman terlalu singkat. Tekan mikrofon lalu bacakan ayat sampai selesai.');
        return;
      }

      setEvaluating(true);
      setMicError(null);
      setQuotaExceeded(false);
      setEvalResult(null);

      const controller = new AbortController();
      abortEvalRef.current = controller;

      try {
        const audioBase64 = await blobToBase64(blob);
        const cleanMime = (rawMime || blob.type || 'audio/webm').split(';')[0] || 'audio/webm';

        const resp = await fetch('/api/evaluate-tajwid', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            targetArabic: activeAyat.arabic,
            audioBase64,
            mimeType: cleanMime,
            surahName,
            ayatNumber: activeAyat.numberInSurah,
          }),
        });

        const data = (await resp.json().catch(() => null)) as {
          ok?: boolean;
          code?: string;
          error?: string;
          result?: TajwidEvalResult;
        } | null;

        if (!resp.ok || !data?.ok || !data.result) {
          const isQuota = resp.status === 429 || data?.code === 'QUOTA_EXCEEDED';
          setQuotaExceeded(isQuota);
          if (!isQuota) sfx.playerHurt();
          setMicError(
            data?.error ?? 'Penilai makhroj & tajwid tidak dapat dihubungi. Coba rekam ulang.'
          );
          return;
        }

        const result = data.result;
        setEvalResult(result);
        setMatchedIndices(result.matchedWordIndices);

        if (result.passed) {
          handleAyatPassed();
        } else {
          sfx.playerHurt();
        }
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        sfx.playerHurt();
        setMicError('Koneksi terputus saat menilai makhroj & tajwid. Silakan coba lagi.');
      } finally {
        if (abortEvalRef.current === controller) {
          abortEvalRef.current = null;
        }
        setEvaluating(false);
      }
    },
    [activeAyat, surahName, handleAyatPassed]
  );

  const stopAndSubmitRecording = useCallback(
    (discard = false) => {
      clearVad();
      clearRecTimer();
      const rec = mediaRecorderRef.current;
      if (rec && rec.state !== 'inactive') {
        discardRecordingRef.current = discard;
        try {
          rec.stop();
        } catch {
          releaseStream();
          setRecording(false);
        }
      } else {
        releaseStream();
        setRecording(false);
      }
    },
    [clearVad, clearRecTimer, releaseStream]
  );

  const startRecording = useCallback(async () => {
    if (evaluating || ayatVerified) return;
    if (!canRecordAudio()) {
      setMicError('Browser ini belum mendukung rekaman mikrofon. Gunakan tab Susun.');
      setInputMode('tap');
      return;
    }

    setMicError(null);
    setQuotaExceeded(false);
    setEvalResult(null);
    setMatchedIndices([]);
    chunksRef.current = [];
    discardRecordingRef.current = false;
    noSpeechAutoRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const mimeType = pickSupportedMimeType();
      recMimeRef.current = mimeType || 'audio/webm';
      // Lightweight 24kbps bitrate keeps payload small for faster instant upload & evaluation
      const recOptions: MediaRecorderOptions = mimeType
        ? { mimeType, audioBitsPerSecond: 24_000 }
        : { audioBitsPerSecond: 24_000 };
      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(stream, recOptions);
      } catch {
        rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      }

      rec.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      rec.onstop = () => {
        clearVad();
        clearRecTimer();
        releaseStream();
        mediaRecorderRef.current = null;
        setRecording(false);
        const shouldDiscard = discardRecordingRef.current;
        const timedOutNoSpeech = noSpeechAutoRef.current;
        discardRecordingRef.current = false;
        noSpeechAutoRef.current = false;
        const finalMime = rec.mimeType || recMimeRef.current || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        chunksRef.current = [];
        setRecordingSec(0);
        if (timedOutNoSpeech) {
          setMicError('Belum terdengar bacaan. Ketuk mic lalu langsung lafalkan ayat.');
          return;
        }
        if (!shouldDiscard) {
          void evaluateAudioBlob(blob, finalMime);
        }
      };

      rec.onerror = () => {
        clearVad();
        clearRecTimer();
        releaseStream();
        mediaRecorderRef.current = null;
        setRecording(false);
        setRecordingSec(0);
        setMicError('Rekaman suara terganggu. Periksa izin mikrofon lalu ulangi.');
      };

      mediaRecorderRef.current = rec;
      rec.start(180);
      setRecording(true);
      setRecordingSec(0);

      const startedAt = Date.now();
      recTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        setRecordingSec(elapsed);
        if (elapsed >= MAX_RECORD_SEC) {
          stopAndSubmitRecording(false);
        }
      }, 250);

      // Voice Activity & Silence Detection (auto-evaluate right when reciting pauses/ends)
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxCtor) {
        try {
          const ctx = new AudioCtxCtor();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          const samples = new Uint8Array(analyser.fftSize);

          const pauseLimitMs = arabicWords.length >= 10 ? 1500 : 1200;
          let ambientRms = 0.008;
          let ambientSamples = 0;
          let spokeMs = 0;
          let hasSpoken = false;
          let silenceStart: number | null = null;
          let lastFrame = performance.now();
          let lastUiPush = 0;

          const tickVad = (now: number) => {
            if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') {
              return;
            }
            const dt = Math.min(80, now - lastFrame);
            lastFrame = now;

            analyser.getByteTimeDomainData(samples);
            let sumSq = 0;
            for (let i = 0; i < samples.length; i++) {
              const norm = (samples[i] - 128) / 128;
              sumSq += norm * norm;
            }
            const rms = Math.sqrt(sumSq / samples.length);
            const elapsedMs = Date.now() - startedAt;

            // Calibrate room noise during the first 280ms
            if (!hasSpoken && elapsedMs < 280) {
              ambientSamples += 1;
              ambientRms += (rms - ambientRms) / ambientSamples;
            }

            const speechThreshold = Math.max(BASE_SPEECH_RMS, ambientRms * 2.5);
            const isSpeakingNow = rms >= speechThreshold;

            if (isSpeakingNow) {
              spokeMs += dt;
              silenceStart = null;
              if (!hasSpoken && spokeMs >= 260) {
                hasSpoken = true;
                setSpeechDetected(true);
              }
            } else if (hasSpoken) {
              if (silenceStart === null) {
                silenceStart = now;
              }
              const silenceMs = now - silenceStart;
              if (silenceMs >= pauseLimitMs) {
                // Immediately stop & evaluate when the player finishes speaking
                stopAndSubmitRecording(false);
                return;
              }
              if (now - lastUiPush >= 70) {
                setPauseProgress(Math.min(1, silenceMs / pauseLimitMs));
              }
            } else if (elapsedMs >= NO_SPEECH_TIMEOUT_MS) {
              noSpeechAutoRef.current = true;
              stopAndSubmitRecording(true);
              return;
            }

            if (now - lastUiPush >= 70) {
              lastUiPush = now;
              const scaled = Math.min(1, Math.max(0, (rms - ambientRms * 0.8) / 0.14));
              setVoiceLevel(scaled);
              if (isSpeakingNow || !hasSpoken) {
                setPauseProgress(0);
              }
            }

            vadRafRef.current = window.requestAnimationFrame(tickVad);
          };

          vadRafRef.current = window.requestAnimationFrame(tickVad);
        } catch {
          // VAD unavailable on this browser; manual stop still works cleanly
        }
      }
    } catch {
      clearVad();
      releaseStream();
      setMicError('Izin mikrofon ditolak atau tidak tersedia. Aktifkan izin mic atau pilih tab Susun.');
    }
  }, [
    evaluating,
    ayatVerified,
    arabicWords.length,
    clearVad,
    clearRecTimer,
    releaseStream,
    evaluateAudioBlob,
    stopAndSubmitRecording,
  ]);

  const toggleVoice = () => {
    if (evaluating || ayatVerified) return;
    stopAyatAudio();
    if (recording) {
      stopAndSubmitRecording(false);
    } else {
      void startRecording();
    }
  };

  const toggleAyatAudio = () => {
    if (!surahNumber || !activeAyat) return;
    if (audioState === 'playing' || audioState === 'loading') {
      stopAyatAudio();
      return;
    }
    if (recording) {
      stopAndSubmitRecording(true);
    }
    playAyatAudio(surahNumber, activeAyat.numberInSurah, setAudioState);
  };

  useEffect(() => {
    stopAyatAudio();
  }, [currentIdx]);

  useEffect(() => {
    return () => {
      stopAyatAudio();
      cancelRecordingAndEval();
    };
  }, [cancelRecordingAndEval]);

  // Reset timer whenever active ayat changes in gate mode
  useEffect(() => {
    if (mode !== 'gate') return;
    setTimeLeft(ayatDurationSec);
    lastTickSecRef.current = null;
  }, [mode, currentIdx, ayatDurationSec]);

  // Countdown tick (pauses while server is evaluating recitation audio)
  useEffect(() => {
    if (mode !== 'gate' || ayatVerified || evaluating) return;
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
  }, [mode, currentIdx, ayatVerified, evaluating]);

  // Timeout resets back to Ayat 1 at stage gate
  useEffect(() => {
    if (mode !== 'gate' || ayatVerified || evaluating || timeLeft > 0) return;
    sfx.timerFail();
    cancelRecordingAndEval();
    advancingRef.current = false;
    setTimeoutNotice(
      `Waktu habis di Ayat ${activeAyat?.numberInSurah ?? currentIdx + 1}! Mengulang otomatis dari Ayat 1...`
    );
    setCurrentIdx(0);
    setCompletedIdxSet([]);
    setEvalResult(null);
    setMatchedIndices([]);
    setTappedOrder([]);
    setWrongTile(null);
    setMicError(null);
    setQuotaExceeded(false);
    const firstWords = ayatItems[0] ? splitArabicWords(ayatItems[0].arabic).length : 3;
    setTimeLeft(Math.max(18, Math.round(firstWords * 5.2)));
    lastTickSecRef.current = null;
  }, [mode, ayatVerified, evaluating, timeLeft, cancelRecordingAndEval, activeAyat, currentIdx, ayatItems]);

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
    cancelRecordingAndEval();
    setEvalResult(null);
    setMatchedIndices([]);
    setTappedOrder([]);
    setWrongTile(null);
    setMicError(null);
    setQuotaExceeded(false);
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
                    evaluating
                      ? 'text-[#60a5fa]'
                      : timeLeft <= 5
                      ? 'text-[#f87171]'
                      : 'text-[#6ee7b7]'
                  }`}
                />
                <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-[#1e293b] sm:block">
                  <div
                    className={`h-full transition-all duration-100 ${
                      evaluating
                        ? 'bg-[#3b82f6]'
                        : timeLeft <= 5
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
                    evaluating
                      ? 'text-[#93c5fd]'
                      : timeLeft <= 5
                      ? 'text-[#f87171]'
                      : timeLeft <= ayatDurationSec * 0.45
                      ? 'text-[#fbbf24]'
                      : 'text-[#6ee7b7]'
                  }`}
                >
                  {evaluating ? 'Jeda' : `${Math.ceil(timeLeft)}d`}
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
                Tajwid
              </button>
              <button
                type="button"
                onClick={() => {
                  cancelRecordingAndEval();
                  setInputMode('tap');
                }}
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
                cancelRecordingAndEval();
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
            {/* Top row inside verse card: Ayat number + sequence chips */}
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

            {/* Arabic words with makhroj/tajwid emerald or amber underline highlight */}
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto py-1">
              <div
                className={`font-arabic flex flex-wrap items-center justify-center gap-x-2 gap-y-1 ${arabicSizeClass}`}
              >
                {arabicWords.map((w, idx) => {
                  const matched = matchedIndices.includes(idx);
                  const issueTip = issueNoteByWordIdx.get(idx);
                  return (
                    <span
                      key={`${currentIdx}-${idx}`}
                      title={issueTip}
                      className={`rounded px-1 transition-colors duration-150 ${
                        matched && !issueTip
                          ? 'bg-[#10b981]/25 text-[#065f46]'
                          : issueTip && inputMode === 'voice'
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

          {/* RIGHT PANE: Audio Recording & Makhroj/Tajwid Grading OR Tap Tiles */}
          <div className="flex min-h-0 flex-col items-center justify-center overflow-hidden rounded-xl border border-[#d9a441]/30 bg-[#0b1120] p-2.5 sm:p-3">
            {inputMode === 'voice' ? (
              <div className="flex h-full w-full flex-col items-center justify-between gap-1.5 overflow-hidden">
                {/* Mic / Stop / Evaluating Control */}
                <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
                  <div className="relative flex items-center justify-center">
                    {recording && (
                      <span className="animate-pulse-ring absolute h-[74px] w-[74px] rounded-full bg-[#ef4444]/45" />
                    )}
                    <button
                      type="button"
                      disabled={evaluating || ayatVerified}
                      onClick={toggleVoice}
                      className={`relative z-10 flex h-[72px] w-[72px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full font-bold shadow-lg transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-80 landscape:h-[78px] landscape:w-[78px] ${
                        evaluating
                          ? 'bg-[#2563eb] text-white'
                          : recording
                          ? 'bg-[#ef4444] text-white'
                          : ayatVerified
                          ? 'bg-[#10b981] text-[#052e16]'
                          : 'bg-[#f5c451] text-[#141a24] hover:bg-[#fde073]'
                      }`}
                    >
                      {evaluating ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                      ) : recording ? (
                        <Square className="h-6 w-6 fill-current" />
                      ) : ayatVerified ? (
                        <Check className="h-7 w-7" />
                      ) : (
                        <Mic className="h-6 w-6" />
                      )}
                      <span className="text-[9px] font-extrabold leading-none">
                        {evaluating
                          ? 'Menilai...'
                          : recording
                          ? speechDetected
                            ? 'Dengar...'
                            : 'Siap...'
                          : ayatVerified
                          ? 'Tepat!'
                          : 'Lafalkan'}
                      </span>
                    </button>
                  </div>

                  {/* Compact live voice level bars while listening */}
                  {recording && (
                    <div className="flex h-3.5 items-end justify-center gap-0.5">
                      {[0.45, 0.85, 1, 0.78, 0.5].map((weight, idx) => {
                        const h = Math.max(22, Math.min(100, Math.round(voiceLevel * weight * 125)));
                        return (
                          <span
                            key={idx}
                            className={`w-1 rounded-full transition-all duration-75 ${
                              pauseProgress > 0.15 ? 'bg-[#fbbf24]' : 'bg-[#34d399]'
                            }`}
                            style={{ height: `${h}%` }}
                          />
                        );
                      })}
                    </div>
                  )}

                  {/* Auto-evaluate pause progress bar */}
                  {recording && pauseProgress > 0.08 && (
                    <div className="h-1 w-24 overflow-hidden rounded-full bg-[#1e293b]">
                      <div
                        className="h-full bg-[#fbbf24] transition-all duration-75"
                        style={{ width: `${Math.round(pauseProgress * 100)}%` }}
                      />
                    </div>
                  )}

                  <p className="text-center text-[10px] text-[#94a3b8]">
                    {evaluating
                      ? 'Menilai makhroj & tajwid secepatnya...'
                      : recording
                      ? speechDetected
                        ? pauseProgress > 0.08
                          ? 'Berhenti terdeteksi · langsung menilai...'
                          : 'Otomatis menilai saat Anda berhenti'
                        : 'Silakan mulai melafalkan ayat...'
                      : 'Ketuk mic lalu baca — otomatis dinilai saat berhenti'}
                  </p>
                </div>

                {/* Compact Makhroj / Tajwid / Total Score Strip */}
                {evalResult ? (
                  <div className="flex min-h-0 w-full flex-1 flex-col justify-center gap-1.5 overflow-hidden">
                    <div className="grid shrink-0 grid-cols-3 gap-1.5 rounded-lg border border-white/10 bg-[#121a2d] px-2 py-1.5 text-center">
                      <div>
                        <div className="text-[9px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                          Makhroj
                        </div>
                        <div
                          className={`text-sm font-extrabold tabular-nums ${scoreTone(
                            evalResult.makhrojScore,
                            75
                          )}`}
                        >
                          {evalResult.makhrojScore}%
                        </div>
                      </div>
                      <div className="border-x border-white/10">
                        <div className="text-[9px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                          Tajwid
                        </div>
                        <div
                          className={`text-sm font-extrabold tabular-nums ${scoreTone(
                            evalResult.tajwidScore,
                            75
                          )}`}
                        >
                          {evalResult.tajwidScore}%
                        </div>
                      </div>
                      <div>
                        <div className="text-[9px] font-semibold uppercase tracking-wide text-[#94a3b8]">
                          Total
                        </div>
                        <div
                          className={`text-sm font-extrabold tabular-nums ${scoreTone(
                            evalResult.overallScore,
                            78
                          )}`}
                        >
                          {evalResult.overallScore}%
                        </div>
                      </div>
                    </div>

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

                    {/* Specific makhroj / tajwid corrections */}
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
                  <div className="flex w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/15 bg-[#121a2d]/60 px-2.5 py-2 text-center">
                    <div className="text-[10px] font-bold text-[#fde68a]">
                      Standar Lulus: Makhroj ≥75 · Tajwid ≥75 · Total ≥78
                    </div>
                    <p className="text-[10px] leading-snug text-[#94a3b8]">
                      Cek otomatis huruf tertukar (ص/س، ض/د، ط/ت، ح/ه، ع/ء، ق/ك), panjang mad,
                      ghunnah, ikhfa, idgham &amp; qalqalah.
                    </p>
                  </div>
                )}

                {(micError || !micSupported) && (
                  <div
                    className={`flex shrink-0 flex-col gap-1.5 rounded-md border px-2 py-1.5 text-[10px] ${
                      quotaExceeded
                        ? 'border-[#f59e0b]/50 bg-[#78350f]/45 text-[#fde68a]'
                        : 'border-[#ef4444]/40 bg-[#7f1d1d]/35 text-[#fecaca]'
                    }`}
                  >
                    <div className="flex items-start gap-1.5">
                      <AlertCircle
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          quotaExceeded ? 'text-[#fbbf24]' : 'text-[#f87171]'
                        }`}
                      />
                      <span className="line-clamp-3 leading-snug">
                        {micError ?? 'Mikrofon tidak didukung di browser ini. Pilih tab Susun.'}
                      </span>
                    </div>
                    {quotaExceeded && (
                      <button
                        type="button"
                        onClick={() => {
                          cancelRecordingAndEval();
                          setQuotaExceeded(false);
                          setMicError(null);
                          setInputMode('tap');
                        }}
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
                ? 'Hafalkan dengan makhroj & tajwid benar sebelum waktu habis'
                : nextWeaponHint ?? 'Lafalkan sesuai makhroj & tajwid untuk membuka jalan'}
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
