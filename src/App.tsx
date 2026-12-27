import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { ArrowRight, Home, Map, Megaphone, Play, RotateCcw, ShieldCheck, Sparkles, Wrench } from 'lucide-react';
import { sfx } from './audio/sfx';
import { AdminPanel } from './components/AdminPanel';
import { GameHud } from './components/GameHud';
import { PaymentGateModal } from './components/PaymentGateModal';
import { RecitationModal } from './components/RecitationModal';
import { StageMapModal } from './components/StageMapModal';
import { TitleScreen } from './components/TitleScreen';
import { VictoryScreen } from './components/VictoryScreen';
import {
  buildCheckpoints,
  fetchSurahAyat,
  getStageMeta,
  type AyatCheckpoint,
} from './data/juz30';
import { ADMIN_EMAIL, auth, googleProvider, testConnection } from './firebase/config';
import {
  loadLocalGameConfig,
  subscribeGameConfig,
  type GameConfig,
} from './firebase/gameConfigService';
import {
  DEFAULT_PAYMENT_SETTINGS,
  subscribePaymentSettings,
  verifyStoredLicense,
  type PaymentSettings,
} from './firebase/licenseService';
import {
  checkDeviceTrialStatus,
  formatTrialRemaining,
  resetDeviceTrialForAdmin,
  startDeviceFreeTrial,
  type TrialState,
} from './firebase/trialService';
import { GameEngine3D } from './game/engine3d';
import type { AyatItem, GamePhase, HudSnapshot, SavedProgress } from './types/game';
import { getStoredLicenseCode, setStoredLicenseCode } from './utils/deviceId';
import {
  getInitialGraphicsQuality,
  GRAPHICS_ORDER,
  GRAPHICS_PRESETS,
  saveGraphicsQuality,
  type GraphicsQuality,
} from './utils/graphicsQuality';
import { isTouchDevice, tryLockLandscapeFullscreen } from './utils/orientation';
import { loadProgress, saveProgress } from './utils/storage';

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE',
  stage: 1,
  surahName: 'An-Nas',
  surahArabic: 'النَّاس',
  surahNumber: 114,
  hp: 100,
  maxHp: 100,
  weapon: 'none',
  weaponLevel: 1,
  weaponTier: 0,
  ayatCollected: 0,
  ayatTotal: 6,
  defeatedCount: 0,
  totalEnemiesInStage: 0,
  score: 0,
  nearPedestalIndex: null,
  nearGate: false,
  gateUnlocked: false,
  bossHp: 0,
  bossMaxHp: 0,
  bossName: '',
  toastText: null,
  muted: false,
  stageTimerSec: 0,
  progressRatio: 0,
  cityAtmosphere: 'Mekah · Fajar',
  enemyPowerMult: 1,
  shieldActive: false,
  shieldEnergy: 100,
};

function getNextWeaponHint(ayatCollectedAfterThis: number): string {
  if (ayatCollectedAfterThis === 1) return 'Hadiah: Senjata PISAU terbuka!';
  if (ayatCollectedAfterThis === 2) return 'Hadiah: Upgrade ke PEDANG!';
  if (ayatCollectedAfterThis === 3) return 'Hadiah: Upgrade ke PANAH!';
  if (ayatCollectedAfterThis === 4) return 'Hadiah: Upgrade ke PISTOL!';
  return `Hadiah: Pistol meningkat ke Lv.${Math.max(2, ayatCollectedAfterThis - 3)}!`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine3D | null>(null);

  const [progress, setProgress] = useState<SavedProgress>(() => loadProgress());
  const [phase, setPhase] = useState<GamePhase>('TITLE');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [graphicsInit] = useState(() => getInitialGraphicsQuality());
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(graphicsInit.quality);

  const [currentStage, setCurrentStage] = useState<number>(1);
  const [surahAyat, setSurahAyat] = useState<AyatItem[]>([]);
  const [checkpoints, setCheckpoints] = useState<AyatCheckpoint[]>([]);
  const [activeCheckpointIdx, setActiveCheckpointIdx] = useState<number | null>(null);
  const [loadingStage, setLoadingStage] = useState(false);
  const [showMap, setShowMap] = useState(false);

  // Access control: single-device paid license OR verified admin session OR Google admin OR 24-hour free trial
  const [licenseVerified, setLicenseVerified] = useState(false);
  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [trial, setTrial] = useState<TrialState>({
    status: 'loading',
    startedAtMs: null,
    expiresAtMs: null,
    remainingMs: 0,
    serverOffsetMs: 0,
  });
  const [startingTrial, setStartingTrial] = useState(false);
  const [showPaymentGate, setShowPaymentGate] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminInvincible, setAdminInvincible] = useState(false);
  const [adminTrialBypass, setAdminTrialBypass] = useState(false);
  const [gameConfig, setGameConfig] = useState<GameConfig>(() => loadLocalGameConfig());
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(DEFAULT_PAYMENT_SETTINGS);
  const [pendingStageAfterUnlock, setPendingStageAfterUnlock] = useState<number | null>(null);

  const isGoogleAdmin =
    Boolean(authUser?.emailVerified) && authUser?.email === ADMIN_EMAIL;
  const isAdminUser = Boolean(adminSessionToken) || isGoogleAdmin;
  const allStagesCompleted =
    new Set(progress.completedStages.filter((s) => s >= 1 && s <= 37)).size >= 37;
  const canToggleFreePlay = isAdminUser || allStagesCompleted;
  const isPaidOrAdmin = licenseVerified || isAdminUser || (isGoogleAdmin && adminTrialBypass);
  const isTrialActive = trial.status === 'active' && trial.remainingMs > 0;
  const isUnlocked = isPaidOrAdmin || isTrialActive;
  const trialRemainingText = isTrialActive ? formatTrialRemaining(trial.remainingMs) : '';
  const displayHeroName = progress.heroName?.trim() || 'Umar';
  const showMaintenanceOverlay = gameConfig.maintenanceMode && !isAdminUser;

  const checkpointsRef = useRef<AyatCheckpoint[]>([]);
  const stageRef = useRef<number>(1);
  const scoreRef = useRef<number>(0);

  checkpointsRef.current = checkpoints;
  stageRef.current = currentStage;

  // Startup Firestore connection check, live game config & payment sync, auth listener, stored license check, and trial check
  useEffect(() => {
    testConnection();
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
    });
    const unsubGameCfg = subscribeGameConfig((cfg) => {
      setGameConfig(cfg);
      engineRef.current?.setGameConfig(cfg);
    });
    const unsubPaySet = subscribePaymentSettings((pay) => {
      setPaymentSettings(pay);
    });
    const savedCode = getStoredLicenseCode();
    if (savedCode) {
      verifyStoredLicense(savedCode).then((ok) => {
        if (ok) {
          setLicenseVerified(true);
        } else {
          setStoredLicenseCode(null);
          setLicenseVerified(false);
        }
      });
    }
    checkDeviceTrialStatus(loadLocalGameConfig().trialMinutes).then((st) => {
      setTrial(st);
    });
    return () => {
      unsubAuth();
      unsubGameCfg();
      unsubPaySet();
    };
  }, []);

  // Re-apply live gameConfig to Three.js engine whenever updated
  useEffect(() => {
    engineRef.current?.setGameConfig(gameConfig);
  }, [gameConfig]);

  // Live 24-hour trial countdown & automatic lock when expired (even mid-game!)
  const isTrialNearExpiry = trial.remainingMs < 120_000;
  useEffect(() => {
    if (isPaidOrAdmin || trial.status !== 'active' || !trial.expiresAtMs) return;
    const expiresAt = trial.expiresAtMs;
    const offset = trial.serverOffsetMs;
    const tick = () => {
      const rem = Math.max(0, expiresAt - (Date.now() + offset));
      if (rem <= 0) {
        setTrial((prev) => ({ ...prev, status: 'expired', remainingMs: 0 }));
        setShowMap(false);
        setShowPaymentGate(true);
        setPhase((prev) => {
          if (prev !== 'TITLE' && prev !== 'VICTORY') {
            engineRef.current?.setPhase('PAUSED');
            return 'PAUSED';
          }
          return prev;
        });
      } else {
        setTrial((prev) => (prev.status === 'active' ? { ...prev, remainingMs: rem } : prev));
      }
    };
    const intervalMs = isTrialNearExpiry ? 1000 : 15_000;
    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [isPaidOrAdmin, trial.status, trial.expiresAtMs, trial.serverOffsetMs, isTrialNearExpiry]);

  const updateProgress = useCallback((updater: (prev: SavedProgress) => SavedProgress) => {
    setProgress((prev) => {
      const next = updater(prev);
      saveProgress(next);
      return next;
    });
  }, []);

  // Initialize isolated 3D Three.js GameEngine3D once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const engine = new GameEngine3D(
      container,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
          setPhase((prev) => {
            if (snapshot.phase === 'GAME_OVER' && prev !== 'GAME_OVER') {
              return 'GAME_OVER';
            }
            return prev;
          });
        },
        onRequestReciteAyat: (checkpointIdx) => {
          setActiveCheckpointIdx(checkpointIdx);
          setPhase('RECITE_AYAT');
          engine.setPhase('RECITE_AYAT');
        },
        onRequestReciteGate: () => {
          setPhase('RECITE_GATE');
          engine.setPhase('RECITE_GATE');
        },
        onEnemyDefeated: () => {
          updateProgress((p) => ({
            ...p,
            totalCyborgsDefeated: p.totalCyborgsDefeated + 1,
          }));
        },
        onScoreChange: (newScore) => {
          scoreRef.current = newScore;
          updateProgress((p) => ({
            ...p,
            bestScore: Math.max(p.bestScore, newScore),
          }));
        },
        onGraphicsAutoAdjust: (nextTier) => {
          setGraphicsQuality(nextTier);
        },
      },
      graphicsInit.quality,
      graphicsInit.isManual
    );
    engineRef.current = engine;
    engine.setGameConfig(loadLocalGameConfig());
    engine.start();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [graphicsInit.isManual, graphicsInit.quality, updateProgress]);

  const handleSelectGraphics = useCallback((next: GraphicsQuality) => {
    sfx.uiClick();
    setGraphicsQuality(next);
    saveGraphicsQuality(next);
    engineRef.current?.setGraphicsQuality(next, true);
  }, []);

  const handleCycleGraphics = useCallback(() => {
    const idx = GRAPHICS_ORDER.indexOf(graphicsQuality);
    const next = GRAPHICS_ORDER[(idx + 1) % GRAPHICS_ORDER.length];
    handleSelectGraphics(next);
  }, [graphicsQuality, handleSelectGraphics]);

  // Keep invincibility & trial bypass strictly active only for verified Google admin account
  useEffect(() => {
    if (!isGoogleAdmin && adminInvincible) {
      setAdminInvincible(false);
    }
    if (!isGoogleAdmin && adminTrialBypass) {
      setAdminTrialBypass(false);
    }
    engineRef.current?.setAdminInvincible(isGoogleAdmin && adminInvincible);
  }, [isGoogleAdmin, adminInvincible, adminTrialBypass]);

  const handleToggleAdminInvincible = useCallback(
    (next: boolean) => {
      if (!isGoogleAdmin) return;
      sfx.uiClick();
      setAdminInvincible(next);
      engineRef.current?.setAdminInvincible(next);
    },
    [isGoogleAdmin]
  );

  const handleToggleAdminTrialBypass = useCallback(
    (next: boolean) => {
      if (!isGoogleAdmin) return;
      sfx.uiClick();
      setAdminTrialBypass(next);
    },
    [isGoogleAdmin]
  );

  const handleResetTrial = useCallback(async (): Promise<{ cloudCleared: boolean }> => {
    const res = await resetDeviceTrialForAdmin();
    const fresh = await checkDeviceTrialStatus(gameConfig.trialMinutes);
    setTrial(fresh);
    return res;
  }, [gameConfig.trialMinutes]);

  // Global Pause shortcut (Esc / P)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (showMap) {
          setShowMap(false);
          return;
        }
        if (phase === 'PLAYING') {
          e.preventDefault();
          sfx.uiClick();
          setPhase('PAUSED');
          engineRef.current?.setPhase('PAUSED');
        } else if (phase === 'PAUSED') {
          e.preventDefault();
          sfx.uiClick();
          setPhase('PLAYING');
          engineRef.current?.setPhase('PLAYING');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, showMap]);

  const startStage = useCallback(
    async (stageNum: number, resetScore = false, bypassGateCheck = false) => {
      if (!isUnlocked && !bypassGateCheck) {
        sfx.uiClick();
        setPendingStageAfterUnlock(stageNum);
        setShowPaymentGate(true);
        return;
      }
      sfx.unlock();
      sfx.uiClick();
      if (isTouchDevice()) {
        void tryLockLandscapeFullscreen();
      }
      setShowMap(false);
      setLoadingStage(true);
      const meta = getStageMeta(stageNum);
      setCurrentStage(meta.stage);

      const ayatList = await fetchSurahAyat(meta.surahNumber);
      const cps = buildCheckpoints(ayatList);
      setSurahAyat(ayatList);
      setCheckpoints(cps);
      setActiveCheckpointIdx(null);
      setLoadingStage(false);

      setPhase('PLAYING');
      engineRef.current?.loadStage(meta, cps, resetScore);
    },
    [isUnlocked]
  );

  const handleStartTrial = useCallback(async () => {
    if (startingTrial) return;
    sfx.unlock();
    sfx.uiClick();
    setStartingTrial(true);
    try {
      const st = await startDeviceFreeTrial(gameConfig.trialMinutes);
      setTrial(st);
      if (st.status === 'active') {
        setShowPaymentGate(false);
        const target = pendingStageAfterUnlock;
        setPendingStageAfterUnlock(null);
        if (target !== null) {
          startStage(target, false, true);
        }
      }
    } finally {
      setStartingTrial(false);
    }
  }, [startingTrial, pendingStageAfterUnlock, startStage, gameConfig.trialMinutes]);

  const handleSignInAdminGoogle = useCallback(async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.email === ADMIN_EMAIL && cred.user.emailVerified) {
        setShowPaymentGate(false);
        setShowAdminPanel(true);
      }
    } catch {
      // user closed popup
    }
  }, []);

  const handleSignOutAdmin = useCallback(async () => {
    await signOut(auth).catch(() => {});
    setShowAdminPanel(false);
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = sfx.toggleMute();
    setMuted(next);
  }, []);

  const handleAyatComplete = useCallback(() => {
    if (activeCheckpointIdx === null) return;
    const cp = checkpointsRef.current[activeCheckpointIdx];
    const memorizedCount = cp ? cp.items.length : 1;
    updateProgress((p) => ({
      ...p,
      totalAyatMemorized: p.totalAyatMemorized + memorizedCount,
    }));
    engineRef.current?.completeCheckpoint(activeCheckpointIdx);
    setActiveCheckpointIdx(null);
    setPhase('PLAYING');
  }, [activeCheckpointIdx, updateProgress]);

  const handleGateComplete = useCallback(() => {
    const st = stageRef.current;
    // Automatically dissolve Umar's weapons upon clearing the stage!
    engineRef.current?.dissolveWeaponForNextStage();
    sfx.stageClear();

    updateProgress((p) => {
      const completed = p.completedStages.includes(st)
        ? p.completedStages
        : [...p.completedStages, st];
      const nextHighest = Math.min(37, Math.max(p.highestUnlocked, st + 1));
      return {
        ...p,
        completedStages: completed,
        highestUnlocked: nextHighest,
        bestScore: Math.max(p.bestScore, scoreRef.current),
      };
    });

    if (st >= 37) {
      setPhase('VICTORY');
      engineRef.current?.setPhase('VICTORY');
    } else {
      setPhase('STAGE_CLEAR');
      engineRef.current?.setPhase('STAGE_CLEAR');
    }
  }, [updateProgress]);

  const handleCancelRecite = useCallback(() => {
    setActiveCheckpointIdx(null);
    setPhase('PLAYING');
    engineRef.current?.setPhase('PLAYING');
  }, []);

  const handleReturnTitle = useCallback(() => {
    sfx.uiClick();
    setShowMap(false);
    setPhase('TITLE');
    engineRef.current?.setPhase('TITLE');
  }, []);

  const handlePauseFromHud = useCallback(() => {
    sfx.uiClick();
    setPhase('PAUSED');
    engineRef.current?.setPhase('PAUSED');
  }, []);

  const handleOpenMapFromHud = useCallback(() => {
    setPhase('PAUSED');
    engineRef.current?.setPhase('PAUSED');
    setShowMap(true);
  }, []);

  const handleInteractFromHud = useCallback(() => {
    engineRef.current?.triggerInteract();
  }, []);

  const handleVirtualMove = useCallback((dir: 'left' | 'right', active: boolean) => {
    engineRef.current?.setVirtualMove(dir, active);
  }, []);

  const handleVirtualJump = useCallback(() => {
    engineRef.current?.virtualJump();
  }, []);

  const handleVirtualAttack = useCallback(() => {
    engineRef.current?.virtualAttack();
  }, []);

  const handleVirtualDash = useCallback(() => {
    engineRef.current?.virtualDash();
  }, []);

  const handleVirtualShield = useCallback((active: boolean) => {
    engineRef.current?.setVirtualShield(active);
  }, []);

  const currentMeta = getStageMeta(currentStage);
  const activeCheckpoint =
    activeCheckpointIdx !== null ? checkpoints[activeCheckpointIdx] : null;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#0e1525]">
      {/* Isolated full-viewport 3D Three.js WebGL Mount */}
      <div
        ref={mountRef}
        className={`fixed inset-0 h-full w-full touch-none ${
          phase === 'PLAYING' ||
          phase === 'PAUSED' ||
          phase === 'RECITE_AYAT' ||
          phase === 'RECITE_GATE' ||
          phase === 'STAGE_CLEAR' ||
          phase === 'GAME_OVER'
            ? 'opacity-100'
            : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Title Screen */}
      {phase === 'TITLE' && (
        <div className="fixed inset-0 z-30">
          <TitleScreen
            progress={progress}
            muted={muted}
            isUnlocked={isUnlocked}
            isPaidOrAdmin={isPaidOrAdmin}
            trialStatus={trial.status}
            trialRemainingText={trialRemainingText}
            startingTrial={startingTrial}
            isGoogleAdmin={isGoogleAdmin}
            priceIdr={paymentSettings.priceIdr}
            bankName={paymentSettings.bankName}
            accountNumber={paymentSettings.accountNumber}
            trialMinutes={gameConfig.trialMinutes}
            onStartTrial={handleStartTrial}
            onSaveHeroName={(name) =>
              updateProgress((p) => ({ ...p, heroName: name.trim().slice(0, 24) }))
            }
            onStart={(st) => startStage(st, false)}
            onOpenMap={() => {
              if (!isUnlocked) {
                setShowPaymentGate(true);
              } else {
                setShowMap(true);
              }
            }}
            onOpenAccess={() => setShowPaymentGate(true)}
            onOpenAdminPanel={() => setShowAdminPanel(true)}
            onOpenAdminLogin={handleSignInAdminGoogle}
            onToggleMute={handleToggleMute}
            graphicsQuality={graphicsQuality}
            onCycleGraphics={handleCycleGraphics}
          />
        </div>
      )}

      {/* Victory Coronation Finale */}
      {phase === 'VICTORY' && (
        <div className="fixed inset-0 z-30">
          <VictoryScreen
            progress={progress}
            heroName={displayHeroName}
            finalScore={Math.max(hud.score, progress.bestScore)}
            onPlayAgain={() => startStage(1, true)}
            onOpenMap={() => setShowMap(true)}
          />
        </div>
      )}

      {/* Active Gameplay HUD */}
      {phase === 'PLAYING' && (
        <GameHud
          hud={hud}
          onPause={handlePauseFromHud}
          onOpenMap={handleOpenMapFromHud}
          onToggleMute={handleToggleMute}
          onInteract={handleInteractFromHud}
          onVirtualMove={handleVirtualMove}
          onVirtualJump={handleVirtualJump}
          onVirtualAttack={handleVirtualAttack}
          onVirtualDash={handleVirtualDash}
          onVirtualShield={handleVirtualShield}
          trialLabel={!isPaidOrAdmin && isTrialActive ? trialRemainingText : null}
        />
      )}

      {/* Loading Surah Overlay */}
      {loadingStage && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0e1525]/92 text-center">
          <div className="mb-3 h-10 w-10 animate-spin rounded-full border-3 border-[#f5c451]/30 border-t-[#f5c451]" />
          <p className="font-display text-lg font-bold text-[#fde68a]">
            Memuat Surah {currentMeta.nameLatin}
          </p>
          <p className="font-arabic mt-1 text-2xl text-[#fef3c7]">{currentMeta.nameArabic}</p>
        </div>
      )}

      {/* Voice Recitation: Single Ayat / Checkpoint */}
      {phase === 'RECITE_AYAT' && activeCheckpoint && (
        <RecitationModal
          mode="ayat"
          surahNumber={currentMeta.surahNumber}
          surahName={currentMeta.nameLatin}
          surahArabic={currentMeta.nameArabic}
          ayatItems={activeCheckpoint.items}
          nextWeaponHint={getNextWeaponHint(hud.ayatCollected + 1)}
          minPassPct={gameConfig.minRecitationPassPct}
          onComplete={handleAyatComplete}
          onCancel={handleCancelRecite}
        />
      )}

      {/* Voice Recitation: Portal Gate Full Surah */}
      {phase === 'RECITE_GATE' && surahAyat.length > 0 && (
        <RecitationModal
          mode="gate"
          surahNumber={currentMeta.surahNumber}
          surahName={currentMeta.nameLatin}
          surahArabic={currentMeta.nameArabic}
          ayatItems={surahAyat}
          minPassPct={gameConfig.minRecitationPassPct}
          onComplete={handleGateComplete}
          onCancel={handleCancelRecite}
        />
      )}

      {/* Pause Modal */}
      {phase === 'PAUSED' && !showMap && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#080d18]/78 p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#d9a441]/50 bg-[#121a2d] p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-[#fde68a]">Permainan Dijeda</h2>
            <p className="mt-1 text-xs text-[#cbd5e1]">
              Stage {currentMeta.stage}/37 · Surah {currentMeta.nameLatin} ({currentMeta.surahNumber})
            </p>
            <div className="mt-4 rounded-lg border border-white/10 bg-[#0c1322]/75 p-2.5 text-left">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#e2e8f0]">Kualitas Grafik</span>
                <span className="text-[#94a3b8]">
                  Saran {graphicsInit.info.deviceLabel}: {GRAPHICS_PRESETS[graphicsInit.info.recommended].label}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {GRAPHICS_ORDER.map((tier) => {
                  const active = graphicsQuality === tier;
                  return (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => handleSelectGraphics(tier)}
                      className={`cursor-pointer rounded-md border px-2 py-1.5 text-xs font-bold transition-colors ${
                        active
                          ? 'border-[#38bdf8] bg-[#0284c7]/30 text-[#e0f2fe]'
                          : 'border-white/10 bg-[#1e293b]/80 text-[#cbd5e1] hover:border-white/30'
                      }`}
                    >
                      {GRAPHICS_PRESETS[tier].label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[10px] text-[#94a3b8]">
                {GRAPHICS_PRESETS[graphicsQuality].shortDesc}
              </p>
            </div>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                onClick={() => {
                  setPhase('PLAYING');
                  engineRef.current?.setPhase('PLAYING');
                }}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#f5c451] px-4 py-2.5 text-sm font-bold text-[#141a24] hover:bg-[#fde073]"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Lanjutkan</span>
              </button>
              <button
                onClick={() => startStage(currentStage, false)}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#1e293b] px-4 py-2.5 text-sm font-semibold text-[#f5efe4] hover:border-[#f5c451]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Ulangi Stage Ini</span>
              </button>
              <button
                onClick={() => setShowMap(true)}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#1e293b] px-4 py-2.5 text-sm font-semibold text-[#f5efe4] hover:border-[#f5c451]"
              >
                <Map className="h-4 w-4 text-[#f5c451]" />
                <span>Peta 37 Surah</span>
              </button>
              <button
                onClick={handleReturnTitle}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-medium text-[#94a3b8] hover:text-white"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Kembali ke Beranda</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stage Clear Modal (Weapons vanished into light!) */}
      {phase === 'STAGE_CLEAR' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#080d18]/82 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#10b981]/60 bg-[#101c28] p-6 text-center shadow-2xl">
            <Sparkles className="mx-auto mb-2 h-10 w-10 text-[#fde68a]" />
            <h2 className="font-display text-2xl font-bold text-[#fef3c7]">
              Lembaran Surah {currentMeta.nameLatin} Terkumpul!
            </h2>
            <p className="font-arabic mt-1 text-2xl text-[#6ee7b7]">{currentMeta.nameArabic}</p>
            <p className="mt-3 text-xs leading-relaxed text-[#cbd5e1]">
              Seluruh ayat berhasil dilafalkan dengan baik. Senjata {displayHeroName} kini lenyap menjadi cahaya untuk memulai perjalanan suci di stage berikutnya.
            </p>

            <div className="mt-4 flex justify-center gap-5 border-y border-white/10 py-2.5 text-xs text-[#fde68a]">
              <span className="tabular-nums">Lembaran {progress.completedStages.length}/37</span>
              <span className="tabular-nums">Skor {hud.score}</span>
              <span className="tabular-nums">Waktu {hud.stageTimerSec}d</span>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                onClick={() => startStage(Math.min(37, currentStage + 1), false)}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#10b981] px-5 py-3 text-sm font-bold text-[#052e16] hover:bg-[#34d399]"
              >
                <span>
                  Lanjut ke Stage {currentStage + 1}: {getStageMeta(currentStage + 1).nameLatin}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                onClick={() => setShowMap(true)}
                className="cursor-pointer rounded-lg border border-white/15 px-4 py-2 text-xs font-semibold text-[#cbd5e1] hover:border-[#f5c451]"
              >
                Lihat Peta 37 Surah
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {phase === 'GAME_OVER' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#080d18]/86 p-4">
          <div className="w-full max-w-sm rounded-xl border border-[#ef4444]/55 bg-[#1b141a] p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-[#fca5a5]">{displayHeroName} Terluka Parah</h2>
            <p className="mt-2 text-sm text-[#e2d8d5]">
              Jangan menyerah! Kembali hafalkan ayat untuk memperkuat senjata dan kalahkan cyborg di Surah {currentMeta.nameLatin}.
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                onClick={() => startStage(currentStage, false)}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#f5c451] px-5 py-3 text-sm font-bold text-[#141a24] hover:bg-[#fde073]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Coba Lagi Stage {currentStage}</span>
              </button>
              <button
                onClick={handleReturnTitle}
                className="cursor-pointer rounded-lg px-4 py-2 text-xs font-medium text-[#cbd5e1] hover:text-white"
              >
                Kembali ke Beranda
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 37-Stage Map Modal */}
      {showMap && (
        <StageMapModal
          progress={progress}
          currentStage={currentStage}
          canToggleFreePlay={canToggleFreePlay}
          isAdmin={isAdminUser}
          onSelectStage={(st) => {
            const unlockedByProgress =
              st <= progress.highestUnlocked || progress.completedStages.includes(st);
            const unlockedByFreePlay = canToggleFreePlay && progress.freePlay;
            if (!unlockedByProgress && !unlockedByFreePlay) return;
            startStage(st, false);
          }}
          onToggleFreePlay={() => {
            if (!canToggleFreePlay) return;
            updateProgress((p) => ({ ...p, freePlay: !p.freePlay }));
          }}
          onClose={() => setShowMap(false)}
        />
      )}

      {/* Payment & Single-Device Activation Gate */}
      {showPaymentGate && (
        <PaymentGateModal
          trialStatus={trial.status}
          trialMinutes={gameConfig.trialMinutes}
          startingTrial={startingTrial}
          onStartTrial={handleStartTrial}
          isGoogleAdmin={isGoogleAdmin}
          onOpenAdminPanel={() => {
            setShowPaymentGate(false);
            setShowAdminPanel(true);
          }}
          onSignInAdminGoogle={handleSignInAdminGoogle}
          onUnlockedByLicense={() => {
            setLicenseVerified(true);
            setShowPaymentGate(false);
            const target = pendingStageAfterUnlock;
            setPendingStageAfterUnlock(null);
            if (target !== null) startStage(target, false, true);
          }}
          onUnlockedByAdminCode={(token) => {
            setAdminSessionToken(token);
            setShowPaymentGate(false);
            const target = pendingStageAfterUnlock;
            setPendingStageAfterUnlock(null);
            if (target !== null) startStage(target, false, true);
          }}
          onClose={() => {
            setShowPaymentGate(false);
            setPendingStageAfterUnlock(null);
          }}
        />
      )}

      {/* Live Announcement Banner */}
      {gameConfig.liveAnnouncement.trim().length > 0 && !showAdminPanel && (
        <div
          className="pointer-events-none fixed inset-x-0 top-0 z-[38] flex justify-center px-3 pt-2"
          style={{ paddingTop: 'max(0.4rem, env(safe-area-inset-top))' }}
        >
          <div className="flex max-w-xl items-center gap-2 rounded-lg border border-[#38bdf8]/55 bg-[#082f49]/92 px-3.5 py-1.5 text-center text-[11px] font-semibold text-[#e0f2fe] shadow-lg backdrop-blur-sm">
            <Megaphone className="h-3.5 w-3.5 shrink-0 text-[#38bdf8]" />
            <span>{gameConfig.liveAnnouncement}</span>
          </div>
        </div>
      )}

      {/* Maintenance Mode Overlay (non-admin players only) */}
      {showMaintenanceOverlay && (
        <div className="fixed inset-0 z-[48] flex items-center justify-center bg-[#060a14]/95 p-4 text-center">
          <div className="w-full max-w-md rounded-xl border border-[#f59e0b]/55 bg-[#121a2d] p-6 shadow-2xl">
            <Wrench className="mx-auto mb-3 h-10 w-10 text-[#fbbf24]" />
            <h2 className="font-display text-xl font-bold text-[#fde68a]">
              Game Sedang Perawatan
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#cbd5e1]">
              Jejak Juz 30 sedang diperbarui agar pengalaman bermain & menghafal semakin baik.
              Silakan kembali beberapa saat lagi.
            </p>
            {gameConfig.liveAnnouncement.trim() && (
              <p className="mt-3 rounded-lg border border-[#38bdf8]/35 bg-[#082f49]/50 px-3 py-2 text-xs font-medium text-[#e0f2fe]">
                {gameConfig.liveAnnouncement}
              </p>
            )}
            <button
              type="button"
              onClick={handleSignInAdminGoogle}
              className="mt-5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#162138] px-4 py-2 text-xs font-semibold text-[#cbd5e1] hover:border-[#f5c451] hover:text-[#fde68a]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Masuk Admin</span>
            </button>
          </div>
        </div>
      )}

      {/* Admin Panel */}
      {showAdminPanel && isGoogleAdmin && (
        <AdminPanel
          adminEmail={authUser?.email ?? ADMIN_EMAIL}
          adminInvincible={adminInvincible}
          adminTrialBypass={adminTrialBypass}
          onToggleAdminInvincible={handleToggleAdminInvincible}
          onToggleAdminTrialBypass={handleToggleAdminTrialBypass}
          onResetTrial={handleResetTrial}
          onGameConfigApplied={(cfg) => {
            setGameConfig(cfg);
            engineRef.current?.setGameConfig(cfg);
          }}
          onPaymentSettingsApplied={(pay) => setPaymentSettings(pay)}
          onSignOut={handleSignOutAdmin}
          onClose={() => setShowAdminPanel(false)}
        />
      )}
    </div>
  );
}
