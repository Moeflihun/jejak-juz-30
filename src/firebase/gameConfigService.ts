import { doc, getDoc, onSnapshot, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';

export type EditableWeaponKey = 'pisau' | 'pedang' | 'panah' | 'pistol';

export interface WeaponConfig {
  name: string;
  damage: number;
  cooldown: number;
  rangeOrSpeed: number;
  description: string;
}

export interface GameConfig {
  trialMinutes: number;
  healPerAyatPercent: number;
  minRecitationPassPct: number;
  playerHpMult: number;
  playerDamageMult: number;
  enemyHpMult: number;
  enemyDamageMult: number;
  dragonShieldMult: number;
  maintenanceMode: boolean;
  liveAnnouncement: string;
  weapons: Record<EditableWeaponKey, WeaponConfig>;
  updatedAt?: Timestamp;
}

export const LOCAL_GAME_CONFIG_KEY = 'jejak_juz30_game_config_v1';

export const DEFAULT_WEAPONS_CONFIG: Record<EditableWeaponKey, WeaponConfig> = {
  pisau: {
    name: 'Pisau',
    damage: 24,
    cooldown: 0.25,
    rangeOrSpeed: 2.8,
    description: 'Senjata jarak dekat cepat setelah menghafal Ayat 1.',
  },
  pedang: {
    name: 'Pedang',
    damage: 42,
    cooldown: 0.32,
    rangeOrSpeed: 3.7,
    description: 'Tebasan jarak menengah kuat dengan kilatan zamrud-emas.',
  },
  panah: {
    name: 'Panah',
    damage: 36,
    cooldown: 0.32,
    rangeOrSpeed: 27,
    description: 'Serangan jarak jauh melesat cepat mengenai cyborg terbang.',
  },
  pistol: {
    name: 'Pistol',
    damage: 42,
    cooldown: 0.25,
    rangeOrSpeed: 33,
    description: 'Tembakan energi cepat dengan daya tembus tinggi.',
  },
};

export const DEFAULT_GAME_CONFIG: GameConfig = {
  trialMinutes: 1440,
  healPerAyatPercent: 20,
  minRecitationPassPct: 65,
  playerHpMult: 1,
  playerDamageMult: 1,
  enemyHpMult: 1,
  enemyDamageMult: 1,
  dragonShieldMult: 1,
  maintenanceMode: false,
  liveAnnouncement: '',
  weapons: {
    pisau: { ...DEFAULT_WEAPONS_CONFIG.pisau },
    pedang: { ...DEFAULT_WEAPONS_CONFIG.pedang },
    panah: { ...DEFAULT_WEAPONS_CONFIG.panah },
    pistol: { ...DEFAULT_WEAPONS_CONFIG.pistol },
  },
};

function clampNum(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeWeapon(raw: unknown, key: EditableWeaponKey): WeaponConfig {
  const def = DEFAULT_WEAPONS_CONFIG[key];
  if (!raw || typeof raw !== 'object') return { ...def };
  const obj = raw as Partial<WeaponConfig>;
  return {
    name: (typeof obj.name === 'string' ? obj.name.trim() : def.name).slice(0, 40) || def.name,
    damage: Math.round(clampNum(obj.damage, def.damage, 1, 1000)),
    cooldown: Number(clampNum(obj.cooldown, def.cooldown, 0.05, 5).toFixed(2)),
    rangeOrSpeed: Number(clampNum(obj.rangeOrSpeed, def.rangeOrSpeed, 0.5, 120).toFixed(1)),
    description: (typeof obj.description === 'string' ? obj.description.trim() : def.description).slice(0, 160),
  };
}

export function normalizeGameConfig(raw: unknown): GameConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_GAME_CONFIG,
      weapons: {
        pisau: { ...DEFAULT_WEAPONS_CONFIG.pisau },
        pedang: { ...DEFAULT_WEAPONS_CONFIG.pedang },
        panah: { ...DEFAULT_WEAPONS_CONFIG.panah },
        pistol: { ...DEFAULT_WEAPONS_CONFIG.pistol },
      },
    };
  }
  const obj = raw as Partial<GameConfig>;
  const rawWeapons = (obj.weapons && typeof obj.weapons === 'object' ? obj.weapons : {}) as Record<
    string,
    unknown
  >;
  return {
    trialMinutes: Math.round(clampNum(obj.trialMinutes, DEFAULT_GAME_CONFIG.trialMinutes, 1, 10080)),
    healPerAyatPercent: Math.round(
      clampNum(obj.healPerAyatPercent, DEFAULT_GAME_CONFIG.healPerAyatPercent, 0, 100)
    ),
    minRecitationPassPct: Math.round(
      clampNum(obj.minRecitationPassPct, DEFAULT_GAME_CONFIG.minRecitationPassPct, 30, 100)
    ),
    playerHpMult: Number(clampNum(obj.playerHpMult, DEFAULT_GAME_CONFIG.playerHpMult, 0.25, 10).toFixed(2)),
    playerDamageMult: Number(
      clampNum(obj.playerDamageMult, DEFAULT_GAME_CONFIG.playerDamageMult, 0.25, 10).toFixed(2)
    ),
    enemyHpMult: Number(clampNum(obj.enemyHpMult, DEFAULT_GAME_CONFIG.enemyHpMult, 0.25, 10).toFixed(2)),
    enemyDamageMult: Number(
      clampNum(obj.enemyDamageMult, DEFAULT_GAME_CONFIG.enemyDamageMult, 0.25, 10).toFixed(2)
    ),
    dragonShieldMult: Number(
      clampNum(obj.dragonShieldMult, DEFAULT_GAME_CONFIG.dragonShieldMult, 0.25, 10).toFixed(2)
    ),
    maintenanceMode: Boolean(obj.maintenanceMode),
    liveAnnouncement:
      typeof obj.liveAnnouncement === 'string' ? obj.liveAnnouncement.trim().slice(0, 240) : '',
    weapons: {
      pisau: sanitizeWeapon(rawWeapons.pisau, 'pisau'),
      pedang: sanitizeWeapon(rawWeapons.pedang, 'pedang'),
      panah: sanitizeWeapon(rawWeapons.panah, 'panah'),
      pistol: sanitizeWeapon(rawWeapons.pistol, 'pistol'),
    },
  };
}

export function loadLocalGameConfig(): GameConfig {
  try {
    const raw = localStorage.getItem(LOCAL_GAME_CONFIG_KEY);
    if (!raw) return normalizeGameConfig(null);
    return normalizeGameConfig(JSON.parse(raw));
  } catch {
    return normalizeGameConfig(null);
  }
}

export function saveLocalGameConfig(cfg: GameConfig): void {
  try {
    const clean = normalizeGameConfig(cfg);
    localStorage.setItem(LOCAL_GAME_CONFIG_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
}

export async function fetchGameConfig(): Promise<GameConfig> {
  try {
    const snap = await getDoc(doc(db, 'appSettings', 'gameConfig'));
    if (!snap.exists()) return loadLocalGameConfig();
    const clean = normalizeGameConfig(snap.data());
    saveLocalGameConfig(clean);
    return clean;
  } catch {
    return loadLocalGameConfig();
  }
}

export async function saveGameConfig(
  cfg: Omit<GameConfig, 'updatedAt'>
): Promise<{ syncedCloud: boolean; config: GameConfig }> {
  const clean = normalizeGameConfig(cfg);
  saveLocalGameConfig(clean);
  const path = 'appSettings/gameConfig';
  try {
    await setDoc(doc(db, 'appSettings', 'gameConfig'), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
    return { syncedCloud: true, config: clean };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeGameConfig(
  onData: (cfg: GameConfig) => void,
  onStatus?: (status: 'live' | 'local') => void
): () => void {
  return onSnapshot(
    doc(db, 'appSettings', 'gameConfig'),
    (snap) => {
      if (snap.exists()) {
        const clean = normalizeGameConfig(snap.data());
        saveLocalGameConfig(clean);
        onData(clean);
      } else {
        onData(loadLocalGameConfig());
      }
      onStatus?.('live');
    },
    (err) => {
      console.warn('Live gameConfig listener fallback to local:', err);
      onData(loadLocalGameConfig());
      onStatus?.('local');
    }
  );
}
