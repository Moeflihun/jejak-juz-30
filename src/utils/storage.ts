import type { SavedProgress } from '../types/game';

const STORAGE_KEY = 'jejak_juz30_progress_v1';

const DEFAULT_PROGRESS: SavedProgress = {
  completedStages: [],
  highestUnlocked: 1,
  bestScore: 0,
  totalAyatMemorized: 0,
  totalCyborgsDefeated: 0,
  freePlay: false,
  heroName: '',
};

export function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      completedStages: Array.isArray(parsed.completedStages) ? parsed.completedStages : [],
      highestUnlocked:
        typeof parsed.highestUnlocked === 'number'
          ? Math.max(1, Math.min(37, parsed.highestUnlocked))
          : 1,
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      totalAyatMemorized:
        typeof parsed.totalAyatMemorized === 'number' ? parsed.totalAyatMemorized : 0,
      totalCyborgsDefeated:
        typeof parsed.totalCyborgsDefeated === 'number' ? parsed.totalCyborgsDefeated : 0,
      freePlay: Boolean(parsed.freePlay),
      heroName: typeof parsed.heroName === 'string' ? parsed.heroName.trim().slice(0, 24) : '',
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(progress: SavedProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage errors
  }
}
