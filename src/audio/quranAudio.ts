/**
 * Zero-quota public CDN murottal audio player for Juz 30 verses.
 * Uses everyayah.com public MP3 streams with in-memory caching, single-instance playback,
 * strict timeout guards, and silent fallback so slow networks never freeze the game.
 */

export type AyatAudioState = 'idle' | 'loading' | 'playing' | 'error';

const MAX_CACHE_SIZE = 24;
const LOAD_TIMEOUT_MS = 8000;

const audioCache = new Map<string, HTMLAudioElement>();
let activeAudio: HTMLAudioElement | null = null;
let activeCallback: ((state: AyatAudioState) => void) | null = null;
let activeTimeoutId: number | null = null;

function pad3(n: number): string {
  return String(Math.max(1, Math.floor(n))).padStart(3, '0');
}

function buildCdnUrls(surahNumber: number, ayatNumber: number): string[] {
  const code = `${pad3(surahNumber)}${pad3(ayatNumber)}`;
  return [
    `https://everyayah.com/data/Alafasy_128kbps/${code}.mp3`,
    `https://everyayah.com/data/Husary_128kbps/${code}.mp3`,
  ];
}

function clearLoadTimeout(): void {
  if (activeTimeoutId !== null) {
    window.clearTimeout(activeTimeoutId);
    activeTimeoutId = null;
  }
}

export function stopAyatAudio(): void {
  clearLoadTimeout();
  try {
    if (activeAudio) {
      activeAudio.onplaying = null;
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio.pause();
      activeAudio.currentTime = 0;
    }
  } catch {
    // Silent fallback: never crash or freeze gameplay on audio cleanup
  }
  activeAudio = null;
  if (activeCallback) {
    try {
      activeCallback('idle');
    } catch {
      // ignore
    }
    activeCallback = null;
  }
}

function getOrCreateAudio(url: string): HTMLAudioElement {
  const existing = audioCache.get(url);
  if (existing) return existing;

  // Keep memory footprint tightly bounded on mobile devices
  if (audioCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey) {
      const oldAudio = audioCache.get(oldestKey);
      if (oldAudio && oldAudio !== activeAudio) {
        try {
          oldAudio.pause();
          oldAudio.src = '';
        } catch {
          // ignore
        }
        audioCache.delete(oldestKey);
      }
    }
  }

  const audio = new Audio();
  audio.preload = 'none';
  audio.crossOrigin = 'anonymous';
  audio.src = url;
  audioCache.set(url, audio);
  return audio;
}

/**
 * Plays a single ayat recitation from the free public CDN.
 * Never throws; calls `onStateChange` cleanly across loading, playing, idle, and error states.
 */
export function playAyatAudio(
  surahNumber: number,
  ayatNumber: number,
  onStateChange?: (state: AyatAudioState) => void
): void {
  stopAyatAudio();
  if (typeof window === 'undefined' || typeof Audio === 'undefined') {
    onStateChange?.('error');
    return;
  }

  const urls = buildCdnUrls(surahNumber, ayatNumber);
  activeCallback = onStateChange ?? null;
  onStateChange?.('loading');

  const tryUrl = (idx: number) => {
    if (idx >= urls.length) {
      stopAyatAudio();
      onStateChange?.('error');
      return;
    }

    try {
      const audio = getOrCreateAudio(urls[idx]);
      activeAudio = audio;
      audio.currentTime = 0;

      clearLoadTimeout();
      activeTimeoutId = window.setTimeout(() => {
        if (activeAudio === audio) {
          tryUrl(idx + 1);
        }
      }, LOAD_TIMEOUT_MS);

      audio.onplaying = () => {
        clearLoadTimeout();
        if (activeAudio === audio) {
          activeCallback?.('playing');
        }
      };

      audio.onended = () => {
        clearLoadTimeout();
        if (activeAudio === audio) {
          activeAudio = null;
          const cb = activeCallback;
          activeCallback = null;
          cb?.('idle');
        }
      };

      audio.onerror = () => {
        clearLoadTimeout();
        if (activeAudio === audio) {
          audioCache.delete(urls[idx]);
          tryUrl(idx + 1);
        }
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          clearLoadTimeout();
          if (activeAudio === audio) {
            tryUrl(idx + 1);
          }
        });
      }
    } catch {
      tryUrl(idx + 1);
    }
  };

  tryUrl(0);
}
