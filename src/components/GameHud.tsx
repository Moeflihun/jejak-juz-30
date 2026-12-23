import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Gamepad2,
  Heart,
  Map,
  Maximize2,
  Mic,
  Pause,
  RotateCw,
  Shield,
  Sword,
  Swords,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { ASSET_PATHS, WEAPON_LABELS, type HudSnapshot, type WeaponKind } from '../types/game';
import { isTouchDevice, toggleFullscreenLandscape, tryLockLandscapeFullscreen } from '../utils/orientation';

interface GameHudProps {
  hud: HudSnapshot;
  onPause: () => void;
  onOpenMap: () => void;
  onToggleMute: () => void;
  onInteract: () => void;
  onVirtualMove: (dir: 'left' | 'right', active: boolean) => void;
  onVirtualJump: () => void;
  onVirtualAttack: () => void;
  onVirtualDash: () => void;
  onVirtualShield: (active: boolean) => void;
  trialLabel?: string | null;
}

function WeaponIcon({ kind }: { kind: WeaponKind }) {
  if (kind === 'pisau') return <Zap className="h-3.5 w-3.5 text-[#e2e8f0]" />;
  if (kind === 'pedang') return <Sword className="h-3.5 w-3.5 text-[#fde68a]" />;
  if (kind === 'panah') return <Crosshair className="h-3.5 w-3.5 text-[#fbbf24]" />;
  if (kind === 'pistol') return <Shield className="h-3.5 w-3.5 text-[#6ee7b7]" />;
  return <BookOpen className="h-3.5 w-3.5 text-[#94a3b8]" />;
}

function triggerHaptic(ms = 10): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // ignore
  }
}

export function GameHud({
  hud,
  onPause,
  onOpenMap,
  onToggleMute,
  onInteract,
  onVirtualMove,
  onVirtualJump,
  onVirtualAttack,
  onVirtualDash,
  onVirtualShield,
  trialLabel,
}: GameHudProps) {
  const [forceTouchPad, setForceTouchPad] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [activeDir, setActiveDir] = useState<'left' | 'right' | null>(null);
  const activeDirRef = useRef<'left' | 'right' | null>(null);
  const onVirtualMoveRef = useRef(onVirtualMove);
  const onVirtualShieldRef = useRef(onVirtualShield);
  const dpadRef = useRef<HTMLDivElement | null>(null);
  const dpadPointerId = useRef<number | null>(null);

  useEffect(() => {
    onVirtualMoveRef.current = onVirtualMove;
  }, [onVirtualMove]);

  useEffect(() => {
    onVirtualShieldRef.current = onVirtualShield;
  }, [onVirtualShield]);

  useEffect(() => {
    const check = () => {
      setIsPortraitMobile(isTouchDevice() && window.innerHeight > window.innerWidth);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  // Ensure movement & shield stop cleanly ONLY when GameHud actually unmounts
  useEffect(() => {
    return () => {
      onVirtualMoveRef.current('left', false);
      onVirtualMoveRef.current('right', false);
      onVirtualShieldRef.current(false);
    };
  }, []);

  const applyDpadFromClientX = (clientX: number) => {
    const el = dpadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mid = rect.left + rect.width * 0.5;
    const nextDir: 'left' | 'right' = clientX < mid ? 'left' : 'right';
    if (activeDirRef.current === nextDir) return;
    activeDirRef.current = nextDir;
    setActiveDir(nextDir);
    onVirtualMoveRef.current('left', nextDir === 'left');
    onVirtualMoveRef.current('right', nextDir === 'right');
  };

  const releaseDpad = () => {
    dpadPointerId.current = null;
    if (activeDirRef.current === null) return;
    activeDirRef.current = null;
    setActiveDir(null);
    onVirtualMoveRef.current('left', false);
    onVirtualMoveRef.current('right', false);
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const shieldPct = Math.max(0, Math.min(100, hud.shieldEnergy ?? 100));
  const shieldOn = Boolean(hud.shieldActive);
  const bossPct = hud.bossMaxHp > 0 ? Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100) : 0;
  const canInteract = hud.nearPedestalIndex !== null || (hud.nearGate && hud.gateUnlocked);
  const showTouchControls = forceTouchPad || isTouchDevice();

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between select-none"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.6rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
    >
      {/* Ultra-slim Single-Row Top Edge HUD — leaves >90% of the 3D scene completely open */}
      <div className="flex items-center justify-between gap-2">
        {/* Top-Left Compact Status Pill */}
        <div
          className={`flex items-center gap-2 rounded-full border px-2.5 py-1.5 transition-colors ${
            shieldOn
              ? 'border-[#38bdf8] bg-[#082f49]/90 shadow-[0_0_12px_rgba(56,189,248,0.45)]'
              : 'border-[#d9a441]/40 bg-[#0c1322]/82'
          }`}
        >
          <Heart className="h-3.5 w-3.5 shrink-0 fill-[#ef4444] text-[#ef4444]" />
          <div className="h-2 w-16 overflow-hidden rounded-full bg-[#1f2937] sm:w-24">
            <div
              className="h-full bg-gradient-to-r from-[#dc2626] to-[#f97316] transition-all duration-150"
              style={{ width: `${hpPct}%` }}
            />
          </div>
          <span className="h-3 w-px bg-white/15" aria-hidden="true" />
          <div className="flex items-center gap-1 text-[11px] font-bold text-[#fde68a]">
            <WeaponIcon kind={hud.weapon} />
            <span className="hidden sm:inline">{WEAPON_LABELS[hud.weapon]}</span>
            <span className="tabular-nums text-[#6ee7b7]">T{hud.weaponTier}</span>
          </div>
          <span className="h-3 w-px bg-white/15" aria-hidden="true" />
          <span className="text-[11px] font-bold text-[#f5efe4] tabular-nums">
            {hud.stage}/37
          </span>
          <span className="hidden text-[11px] font-semibold text-[#6ee7b7] tabular-nums sm:inline">
            {hud.ayatCollected}/{hud.ayatTotal}
          </span>
          {trialLabel && (
            <span className="rounded-full bg-[#451a03]/90 px-1.5 py-0.5 text-[10px] font-bold text-[#fde68a] tabular-nums">
              {trialLabel}
            </span>
          )}
        </div>

        {/* Center Minimal Cue (only 1-2 words, never blocking gameplay) */}
        <div className="flex flex-1 justify-center">
          {hud.toastText ? (
            <div className="rounded-full border border-[#f5c451]/60 bg-[#0c1322]/90 px-3 py-1 text-xs font-bold text-[#fef3c7] shadow">
              {hud.toastText}
            </div>
          ) : isPortraitMobile ? (
            <button
              type="button"
              onClick={() => tryLockLandscapeFullscreen()}
              className="pointer-events-auto flex cursor-pointer items-center gap-1.5 rounded-full border border-[#10b981]/60 bg-[#06322b]/90 px-3 py-1 text-[11px] font-bold text-[#a7f3d0] active:scale-95"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>Landscape</span>
            </button>
          ) : null}
        </div>

        {/* Top-Right Compact Icon Bar */}
        <div className="pointer-events-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => toggleFullscreenLandscape()}
            title="Layar Penuh Landscape"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#d9a441]/35 bg-[#0c1322]/82 text-[#6ee7b7] active:scale-95"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          {!isTouchDevice() && (
            <button
              type="button"
              onClick={() => setForceTouchPad((v) => !v)}
              title="Kontrol Sentuh"
              className={`hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full border md:flex ${
                forceTouchPad
                  ? 'border-[#10b981] bg-[#064e3b]/90 text-[#6ee7b7]'
                  : 'border-[#d9a441]/35 bg-[#0c1322]/82 text-[#fde68a]'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMap}
            title="Peta"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#d9a441]/35 bg-[#0c1322]/82 text-[#fde68a] active:scale-95"
          >
            <Map className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            title={hud.muted ? 'Suara' : 'Senyap'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#d9a441]/35 bg-[#0c1322]/82 text-[#fde68a] active:scale-95"
          >
            {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            title="Jeda"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#d9a441]/35 bg-[#0c1322]/82 text-[#fde68a] active:scale-95"
          >
            <Pause className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Dragon Boss Slim HP Bar (only on Stage 37 when Dragon is alive) */}
      {hud.bossMaxHp > 0 && hud.bossHp > 0 && (
        <div className="mx-auto mt-1.5 flex w-full max-w-sm items-center gap-2 rounded-full border border-[#f97316]/60 bg-[#1a0f12]/88 px-2.5 py-1">
          <img
            src={ASSET_PATHS.dragonEmblem}
            alt="Naga"
            referrerPolicy="no-referrer"
            className="h-6 w-6 shrink-0 rounded-full border border-[#f59e0b]/60 object-cover"
          />
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#2a1714]">
            <div
              className="h-full bg-gradient-to-r from-[#dc2626] via-[#f97316] to-[#facc15] transition-all duration-150"
              style={{ width: `${bossPct}%` }}
            />
          </div>
          <span className="text-[10px] font-bold text-[#fdba74] tabular-nums">{hud.bossHp}</span>
        </div>
      )}

      {/* Clear Open 3D Center */}
      <div className="flex-1" />

      {/* Precision Ergonomic Bottom Touch Deck */}
      {showTouchControls ? (
        <div className="pointer-events-auto touch-none flex w-full items-end justify-between px-1 sm:px-3">
          {/* Left Thumb: Seamless Hold & Slide-Responsive D-Pad */}
          <div
            ref={dpadRef}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              dpadPointerId.current = e.pointerId;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore browsers without pointer capture
              }
              applyDpadFromClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (dpadPointerId.current !== e.pointerId) return;
              e.preventDefault();
              applyDpadFromClientX(e.clientX);
            }}
            onPointerUp={(e) => {
              if (dpadPointerId.current === e.pointerId) releaseDpad();
            }}
            onPointerCancel={() => releaseDpad()}
            onLostPointerCapture={() => releaseDpad()}
            style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
            className="touch-none select-none flex h-16 w-40 items-center justify-between rounded-full border border-[#f5c451]/40 bg-[#0c1322]/72 p-1.5 shadow-lg"
            aria-label="Arah gerak"
          >
            <div
              className={`pointer-events-none flex h-full w-1/2 items-center justify-center rounded-full transition-colors ${
                activeDir === 'left'
                  ? 'bg-[#f5c451]/90 text-[#111827]'
                  : 'text-[#fde68a]/90'
              }`}
            >
              <ChevronLeft className="h-8 w-8" />
            </div>
            <div
              className={`pointer-events-none flex h-full w-1/2 items-center justify-center rounded-full transition-colors ${
                activeDir === 'right'
                  ? 'bg-[#f5c451]/90 text-[#111827]'
                  : 'text-[#fde68a]/90'
              }`}
            >
              <ChevronRight className="h-8 w-8" />
            </div>
          </div>

          {/* Right Thumb: Ergonomic Arcade Action Arc */}
          <div className="relative flex items-end gap-2.5">
            {/* Contextual Ayat / Gate Button anchored right above right thumb */}
            {canInteract && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  triggerHaptic(14);
                  onInteract();
                }}
                className="touch-none absolute right-0 bottom-20 flex h-12 cursor-pointer items-center gap-1.5 rounded-full border border-[#10b981] bg-[#064e3b]/94 px-4 text-xs font-extrabold text-[#ecfdf5] shadow-lg active:scale-95"
              >
                <Mic className="h-4 w-4 text-[#6ee7b7]" />
                <span>{hud.nearPedestalIndex !== null ? 'Ayat' : 'Gerbang'}</span>
              </button>
            )}

            {/* Shield / Armor Hold Button (Tameng) */}
            <button
              type="button"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.preventDefault();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // ignore
                }
                triggerHaptic(10);
                onVirtualShieldRef.current(true);
              }}
              onPointerUp={() => onVirtualShieldRef.current(false)}
              onPointerCancel={() => onVirtualShieldRef.current(false)}
              onLostPointerCapture={() => onVirtualShieldRef.current(false)}
              style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
              aria-label="Tameng"
              className={`touch-none select-none relative mb-1 flex h-13 w-13 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-full border-2 shadow-lg transition-transform active:scale-95 ${
                shieldOn
                  ? 'border-[#7dd3fc] bg-[#0284c7]/90 text-white shadow-[0_0_16px_rgba(56,189,248,0.65)]'
                  : 'border-[#38bdf8]/75 bg-[#082f49]/80 text-[#bae6fd]'
              }`}
            >
              <span
                className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#38bdf8]/28 transition-all duration-100"
                style={{ height: `${shieldPct}%` }}
              />
              <Shield className="relative z-10 h-5 w-5" />
              <span className="relative z-10 text-[8px] font-extrabold leading-none">
                {Math.round(shieldPct)}
              </span>
            </button>

            {/* Dash button (lower-left of right thumb) */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                triggerHaptic(8);
                onVirtualDash();
              }}
              aria-label="Dash"
              className="touch-none mb-1 flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-[#10b981]/65 bg-[#064e3b]/76 text-[#a7f3d0] shadow active:scale-90 active:bg-[#059669]"
            >
              <Wind className="h-5 w-5" />
            </button>

            {/* Primary Attack button (center anchor for right thumb) */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                triggerHaptic(12);
                onVirtualAttack();
              }}
              aria-label="Serang"
              className="touch-none flex h-16 w-16 cursor-pointer items-center justify-center rounded-full border-2 border-[#fde68a]/85 bg-[#b45309]/82 text-[#fef3c7] shadow-lg active:scale-90 active:bg-[#d97706]"
            >
              <Swords className="h-7 w-7" />
            </button>

            {/* Jump button (slightly elevated on the outer edge for natural thumb roll) */}
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                triggerHaptic(10);
                onVirtualJump();
              }}
              aria-label="Lompat"
              className="touch-none mb-4 flex h-15 w-15 cursor-pointer items-center justify-center rounded-full border-2 border-white/45 bg-[#0c1322]/78 text-[#f5efe4] shadow-lg active:scale-90 active:bg-[#1e293b]"
            >
              <ArrowUp className="h-7 w-7" />
            </button>
          </div>
        </div>
      ) : (
        // Desktop non-touch: show interact prompt when near pedestal/gate + compact Tameng (C) hold button
        <div className="flex items-end justify-between">
          <div className="w-28" />
          <div className="flex justify-center">
            {canInteract && (
              <button
                type="button"
                onClick={onInteract}
                className="pointer-events-auto flex h-11 cursor-pointer items-center gap-2 rounded-full border border-[#f5c451] bg-[#0c1322]/92 px-5 text-sm font-bold text-[#fef3c7] shadow-lg hover:scale-[1.03]"
              >
                <Mic className="h-4 w-4 text-[#10b981]" />
                <span>{hud.nearPedestalIndex !== null ? 'Ayat (E)' : 'Gerbang (E)'}</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              onVirtualShieldRef.current(true);
            }}
            onPointerUp={() => onVirtualShieldRef.current(false)}
            onPointerCancel={() => onVirtualShieldRef.current(false)}
            onLostPointerCapture={() => onVirtualShieldRef.current(false)}
            className={`pointer-events-auto flex h-11 cursor-pointer items-center gap-2 rounded-full border-2 px-4 text-xs font-bold shadow-lg transition-colors select-none ${
              shieldOn
                ? 'border-[#7dd3fc] bg-[#0284c7] text-white'
                : 'border-[#38bdf8]/70 bg-[#082f49]/90 text-[#bae6fd] hover:border-[#7dd3fc]'
            }`}
          >
            <Shield className="h-4 w-4" />
            <span>Tameng (C)</span>
            <span className="tabular-nums text-[11px] opacity-90">{Math.round(shieldPct)}%</span>
          </button>
        </div>
      )}
    </div>
  );
}
