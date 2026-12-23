export type GamePhase =
  | 'TITLE'
  | 'PLAYING'
  | 'PAUSED'
  | 'RECITE_AYAT'
  | 'RECITE_GATE'
  | 'STAGE_CLEAR'
  | 'GAME_OVER'
  | 'VICTORY';

export type WeaponKind = 'none' | 'pisau' | 'pedang' | 'panah' | 'pistol';

export type EnemyKind =
  | 'dog'
  | 'boar'
  | 'bull'
  | 'scorpion'
  | 'snake'
  | 'bat'
  | 'crow'
  | 'vulture'
  | 'dragon';

export type BiomeId = 'senja' | 'pasir' | 'zamrud' | 'bintang' | 'naga';

export type EnvBiome = 'desert' | 'river' | 'lake' | 'canyon' | 'forest' | 'ice';

export interface AyatItem {
  numberInSurah: number;
  arabic: string;
  transliteration: string;
  translation: string;
}

export interface SurahStageMeta {
  stage: number; // 1 (An-Nas, 114) .. 37 (An-Naba, 78)
  surahNumber: number; // 114 .. 78
  nameLatin: string;
  nameArabic: string;
  meaningId: string;
  ayatCount: number;
  biome: BiomeId;
  enemies: EnemyKind[];
  hasBoss?: boolean;
  revelation: 'Makkiyah' | 'Madaniyah';
}

export interface HudSnapshot {
  phase: GamePhase;
  stage: number;
  surahName: string;
  surahArabic: string;
  surahNumber: number;
  hp: number;
  maxHp: number;
  weapon: WeaponKind;
  weaponLevel: number;
  weaponTier: number;
  ayatCollected: number;
  ayatTotal: number;
  defeatedCount: number;
  totalEnemiesInStage: number;
  score: number;
  nearPedestalIndex: number | null;
  nearGate: boolean;
  gateUnlocked: boolean;
  bossHp: number;
  bossMaxHp: number;
  bossName: string;
  toastText: string | null;
  muted: boolean;
  stageTimerSec: number;
  progressRatio: number;
  cityAtmosphere?: string;
  enemyPowerMult?: number;
  shieldActive?: boolean;
  shieldEnergy?: number;
}

export interface SavedProgress {
  completedStages: number[]; // stage numbers 1..37
  highestUnlocked: number; // 1..37
  bestScore: number;
  totalAyatMemorized: number;
  totalCyborgsDefeated: number;
  freePlay: boolean;
  heroName?: string;
}

export const WEAPON_LABELS: Record<WeaponKind, string> = {
  none: 'Tanpa Senjata',
  pisau: 'Pisau',
  pedang: 'Pedang',
  panah: 'Panah',
  pistol: 'Pistol',
};

export const ASSET_PATHS = {
  titleKeyArt: '/src/assets/images/title_key_art_1797941181412.jpg',
  crownVictory: '/src/assets/images/crown_victory_1797941181293.jpg',
  biomeDesert: '/src/assets/images/biome_desert_1797941181385.jpg',
  biomeCitadel: '/src/assets/images/biome_citadel_1797941183307.jpg',
  dragonEmblem: '/src/assets/images/dragon_emblem_1797941182363.jpg',
} as const;
