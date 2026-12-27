import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  KeyRound,
  Lock,
  Map,
  Pencil,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ASSET_PATHS, type SavedProgress } from '../types/game';
import { getStageMeta } from '../data/juz30';
import { formatTrialDurationLabel, type TrialPhase } from '../firebase/trialService';
import { GRAPHICS_PRESETS, type GraphicsQuality } from '../utils/graphicsQuality';

interface TitleScreenProps {
  progress: SavedProgress;
  muted: boolean;
  isUnlocked: boolean; // paid or admin OR active trial
  isPaidOrAdmin: boolean;
  trialStatus: TrialPhase;
  trialRemainingText: string;
  startingTrial: boolean;
  isGoogleAdmin: boolean;
  priceIdr?: number;
  bankName?: string;
  accountNumber?: string;
  trialMinutes?: number;
  onStartTrial: () => void;
  onSaveHeroName: (name: string) => void;
  onStart: (stage: number) => void;
  onOpenMap: () => void;
  onOpenAccess: () => void;
  onOpenAdminPanel: () => void;
  onOpenAdminLogin?: () => void;
  onToggleMute: () => void;
  graphicsQuality: GraphicsQuality;
  onCycleGraphics: () => void;
}

export function TitleScreen({
  progress,
  muted,
  isUnlocked,
  isPaidOrAdmin,
  trialStatus,
  trialRemainingText,
  startingTrial,
  isGoogleAdmin,
  priceIdr = 20000,
  bankName = 'BSI',
  accountNumber = '7345927586',
  trialMinutes = 1440,
  onStartTrial,
  onSaveHeroName,
  onStart,
  onOpenMap,
  onOpenAccess,
  onOpenAdminPanel,
  onOpenAdminLogin,
  onToggleMute,
  graphicsQuality,
  onCycleGraphics,
}: TitleScreenProps) {
  const trialDurationLabel = formatTrialDurationLabel(trialMinutes);
  const shortPriceLabel =
    priceIdr >= 1000 && priceIdr % 1000 === 0
      ? `Rp ${priceIdr / 1000}rb`
      : `Rp ${priceIdr.toLocaleString('id-ID')}`;
  const nextStage = Math.min(37, progress.highestUnlocked || 1);
  const nextMeta = getStageMeta(nextStage);
  const hasProgress = progress.completedStages.length > 0;

  const savedHeroName = (progress.heroName ?? '').trim();
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(savedHeroName);

  useEffect(() => {
    setDraftName(savedHeroName);
  }, [savedHeroName]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.closest('[role="dialog"]'))
      ) {
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStart(nextStage);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nextStage, onStart]);

  const handleSubmitName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim().slice(0, 24);
    onSaveHeroName(cleaned);
    setEditingName(false);
  };

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden bg-[#0e1525]"
      style={{
        paddingTop: 'max(0.65rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.85rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.85rem, env(safe-area-inset-right))',
      }}
    >
      {/* Full-Bleed Key Art Backdrop */}
      <img
        src={ASSET_PATHS.titleKeyArt}
        alt="Petualangan mengumpulkan lembaran Juz 30 di atas kota kuno padang pasir"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[74%_22%] sm:object-[68%_center] lg:object-center"
      />
      {/* Responsive contrast scrims for both portrait and landscape */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b1222]/95 via-[#0b1222]/64 to-[#0b1222]/32 landscape:bg-gradient-to-r landscape:from-[#0b1222]/92 landscape:via-[#0b1222]/66 landscape:to-transparent" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0b1222]/35 via-transparent to-[#0b1222]/78 landscape:from-[#0b1222]/22 landscape:to-[#0b1222]/58" />

      {/* Top Row (in flow so it never overlaps the title on small phones) */}
      <header className="relative z-20 flex shrink-0 items-center justify-end gap-2 px-1 sm:px-3 md:px-6">
        {isGoogleAdmin ? (
          <button
            onClick={onOpenAdminPanel}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#10b981]/50 bg-[#06322b]/90 px-3 text-[11px] font-bold text-[#a7f3d0] transition-colors hover:border-[#34d399] sm:h-10 sm:px-3.5 sm:text-xs"
          >
            <ShieldCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>Panel Admin</span>
          </button>
        ) : (
          <>
            <button
              onClick={onOpenAccess}
              className={`flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[11px] font-bold transition-colors sm:h-10 sm:px-3.5 sm:text-xs ${
                isPaidOrAdmin
                  ? 'border-[#10b981]/45 bg-[#06322b]/85 text-[#a7f3d0]'
                  : trialStatus === 'active'
                  ? 'border-[#f59e0b]/60 bg-[#451a03]/88 text-[#fde68a] hover:border-[#facc15]'
                  : trialStatus === 'expired'
                  ? 'border-[#ef4444]/60 bg-[#450a0a]/88 text-[#fecaca] hover:border-[#f87171]'
                  : 'border-[#d9a441]/55 bg-[#0e1525]/88 text-[#fde68a] hover:border-[#f5c451]'
              }`}
            >
              {trialStatus === 'active' && !isPaidOrAdmin ? (
                <Clock className="h-3.5 w-3.5 text-[#fbbf24] sm:h-4 sm:w-4" />
              ) : (
                <KeyRound className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              )}
              <span className="whitespace-nowrap">
                {isPaidOrAdmin
                  ? 'Aktif'
                  : trialStatus === 'active'
                  ? `Trial · ${trialRemainingText}`
                  : trialStatus === 'expired'
                  ? 'Trial Habis · Aktivasi'
                  : `Aktivasi / ${shortPriceLabel}`}
              </span>
            </button>
            {onOpenAdminLogin && (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                title="Masuk Panel Admin"
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#0e1525]/80 px-2.5 text-[11px] font-semibold text-[#cbd5e1] transition-colors hover:border-[#f5c451] hover:text-[#fde68a] sm:h-10 sm:px-3 sm:text-xs"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#94a3b8] sm:h-4 sm:w-4" />
                <span>Admin</span>
              </button>
            )}
          </>
        )}
        <button
          type="button"
          onClick={onCycleGraphics}
          title={`Grafik: ${GRAPHICS_PRESETS[graphicsQuality].label} — ${GRAPHICS_PRESETS[graphicsQuality].shortDesc}`}
          aria-label={`Ubah kualitas grafik (${GRAPHICS_PRESETS[graphicsQuality].label})`}
          className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d9a441]/40 bg-[#0e1525]/85 px-2.5 text-[11px] font-bold text-[#fde68a] transition-colors hover:border-[#f5c451] hover:bg-[#162138] sm:h-10 sm:px-3 sm:text-xs"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#38bdf8] sm:h-4 sm:w-4" />
          <span className="whitespace-nowrap">{GRAPHICS_PRESETS[graphicsQuality].label}</span>
        </button>
        <button
          onClick={onToggleMute}
          aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#d9a441]/40 bg-[#0e1525]/85 text-[#fde68a] transition-colors hover:border-[#f5c451] hover:bg-[#162138] sm:h-10 sm:w-10"
        >
          {muted ? <VolumeX className="h-4 w-4 sm:h-5 sm:w-5" /> : <Volume2 className="h-4 w-4 sm:h-5 sm:w-5" />}
        </button>
      </header>

      {/* Main Content Lockup: fits completely above the fold in portrait & landscape */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col justify-end overflow-y-auto px-2 pb-2 sm:justify-center sm:px-6 md:px-10 lg:px-14 landscape:justify-center landscape:pb-0">
        <div className="w-full max-w-xl landscape:max-w-[min(70vw,540px)] lg:max-w-2xl">
          {/* Bespoke inline SVG Title Crest */}
          <svg
            viewBox="0 0 460 108"
            className="mb-1 h-auto w-[min(86vw,340px)] drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)] sm:w-[min(70vw,420px)] landscape:max-h-[clamp(48px,16dvh,96px)] landscape:w-auto"
            role="img"
            aria-label="Jejak Juz 30"
          >
            <defs>
              <linearGradient id="goldTitle" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fef3c7" />
                <stop offset="50%" stopColor="#f5c451" />
                <stop offset="100%" stopColor="#b4741c" />
              </linearGradient>
            </defs>
            <path
              d="M12 24 H178 M282 24 H448"
              stroke="#d9a441"
              strokeWidth="1.5"
              strokeOpacity="0.65"
            />
            <circle cx="230" cy="24" r="14" fill="none" stroke="#f5c451" strokeWidth="1.5" />
            <path
              d="M234 15 a9 9 0 1 0 0 18 a7 7 0 1 1 0 -18 z"
              fill="#f5c451"
            />
            <text
              x="12"
              y="88"
              fontFamily="Cinzel, Georgia, serif"
              fontWeight="800"
              fontSize="58"
              fill="url(#goldTitle)"
              letterSpacing="2"
            >
              JEJAK JUZ 30
            </text>
          </svg>

          {/* Editable "PETUALANGAN .........." Subtitle */}
          <div className="mb-3 max-w-[440px] border-b-2 border-[#10b981]/55 pb-2 sm:mb-4 sm:pb-2.5 landscape:mb-2 landscape:pb-1.5">
            {editingName && isUnlocked ? (
              <form onSubmit={handleSubmitName} className="flex items-center gap-2">
                <span className="shrink-0 text-xs font-bold tracking-[0.18em] text-[#a7f3d0] sm:text-sm md:text-base">
                  PETUALANGAN
                </span>
                <input
                  type="text"
                  autoFocus
                  maxLength={24}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Isi nama..."
                  className="min-w-0 flex-1 rounded-md border border-[#f5c451] bg-[#0b1120]/90 px-2 py-1 text-xs font-bold uppercase tracking-wider text-[#fef3c7] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#64748b] focus:outline-none sm:px-2.5 sm:text-sm md:text-base"
                />
                <button
                  type="submit"
                  aria-label="Simpan nama"
                  className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md bg-[#10b981] text-[#052e16] hover:bg-[#34d399] sm:h-8 sm:w-8"
                >
                  <Check className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold tracking-[0.18em] text-[#a7f3d0] sm:text-lg sm:tracking-[0.22em] md:text-xl">
                  PETUALANGAN{' '}
                  {savedHeroName ? (
                    <span className="text-[#fef3c7]">{savedHeroName.toUpperCase()}</span>
                  ) : (
                    <span className="tracking-[0.12em] text-[#6ee7b7]/80">..........</span>
                  )}
                </span>

                {isUnlocked ? (
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#10b981]/50 bg-[#06322b]/85 px-2 py-0.5 text-[10px] font-semibold text-[#a7f3d0] transition-colors hover:border-[#34d399] hover:text-white sm:px-2.5 sm:py-1 sm:text-[11px]"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>{savedHeroName ? 'Ubah Nama' : 'Isi Nama'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenAccess}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#d9a441]/45 bg-[#0e1525]/85 px-2 py-0.5 text-[10px] font-medium text-[#fde68a] transition-colors hover:border-[#f5c451] sm:px-2.5 sm:py-1 sm:text-[11px]"
                  >
                    <Lock className="h-3 w-3" />
                    <span>Aktifkan untuk isi nama</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <p className="mb-3 max-w-md text-xs leading-relaxed text-[#e8dfd0] sm:mb-5 sm:text-sm md:text-base landscape:mb-2.5 landscape:line-clamp-2 landscape:text-xs lg:landscape:line-clamp-none lg:landscape:text-base">
            Kumpulkan 37 lembaran surah dari An-Nas hingga An-Naba dengan hafalan suara, hadapi rintangan cyborg, dan raih tahta sebagai raja.
          </p>

          {/* Quiet unboxed progress metadata */}
          {hasProgress && (
            <div className="mb-2.5 flex items-center gap-2.5 text-xs font-medium text-[#fde68a] sm:mb-4 sm:gap-3 sm:text-sm landscape:mb-2">
              <span className="tabular-nums">
                {progress.completedStages.length}/37 Lembaran
              </span>
              <span aria-hidden="true" className="text-[#d9a441]/60">·</span>
              <span className="tabular-nums">Skor Terbaik {progress.bestScore}</span>
            </div>
          )}

          {/* Primary & Secondary Actions */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              onClick={() => onStart(nextStage)}
              className="flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-[#f5c451] px-5 py-2.5 text-sm font-bold text-[#141a24] shadow-[0_8px_28px_rgba(245,196,81,0.3)] transition-transform hover:scale-[1.02] hover:bg-[#fde073] active:scale-[0.98] sm:gap-2.5 sm:px-7 sm:py-3.5 sm:text-base landscape:px-5 landscape:py-2.5 landscape:text-sm lg:landscape:px-7 lg:landscape:py-3.5 lg:landscape:text-base"
            >
              <Play className="h-4 w-4 fill-current sm:h-5 sm:w-5" />
              <span>
                {isUnlocked
                  ? hasProgress
                    ? `Lanjutkan Stage ${nextStage}`
                    : 'Mulai Petualangan'
                  : trialStatus === 'expired'
                  ? 'Aktivasi untuk Main Lagi'
                  : 'Mulai Petualangan'}
              </span>
            </button>

            {!isPaidOrAdmin && trialStatus === 'none' && (
              <button
                type="button"
                disabled={startingTrial}
                onClick={onStartTrial}
                className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#10b981]/65 bg-[#064e3b]/92 px-3.5 py-2.5 text-xs font-bold text-[#a7f3d0] transition-colors hover:border-[#34d399] hover:bg-[#047857] disabled:opacity-60 sm:gap-2 sm:px-5 sm:py-3.5 sm:text-sm landscape:py-2.5 lg:landscape:py-3.5"
              >
                <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                <span>{startingTrial ? 'Membuka Trial...' : `Coba Gratis ${trialDurationLabel}`}</span>
              </button>
            )}

            <button
              onClick={onOpenMap}
              className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#d9a441]/45 bg-[#10192c]/90 px-3.5 py-2.5 text-xs font-semibold text-[#f5efe4] transition-colors hover:border-[#f5c451] hover:bg-[#192642] sm:gap-2 sm:px-5 sm:py-3.5 sm:text-sm landscape:py-2.5 lg:landscape:py-3.5"
            >
              <Map className="h-3.5 w-3.5 text-[#f5c451] sm:h-4 sm:w-4" />
              <span>Peta 37 Surah</span>
            </button>
          </div>

          {!isPaidOrAdmin && trialStatus === 'expired' && (
            <p className="mt-2 max-w-md rounded-lg border border-[#ef4444]/45 bg-[#450a0a]/75 px-3 py-1.5 text-[11px] font-medium text-[#fecaca] sm:mt-3 sm:px-3.5 sm:py-2 sm:text-xs">
              Masa trial gratis {trialDurationLabel.toLowerCase()} sudah berakhir dan game terkunci otomatis. Lakukan aktivasi Rp {priceIdr.toLocaleString('id-ID')} ke {bankName} {accountNumber} untuk bermain kembali.
            </p>
          )}

          <p className="mt-2.5 text-[11px] text-[#cbd5e1]/90 sm:mt-3.5 sm:text-xs landscape:mt-2">
            Stage tujuan: <span className="font-semibold text-[#fde68a]">{nextMeta.nameLatin}</span> ({nextMeta.surahNumber}) · {nextMeta.ayatCount} ayat
          </p>

          {/* Compact control hint line */}
          <div className="mt-3 hidden border-t border-white/15 pt-2.5 text-[11px] tracking-wide text-[#cbd5e1] sm:block sm:mt-5 sm:pt-3 sm:text-xs landscape:mt-2 landscape:pt-2 landscape:text-[10px] lg:landscape:mt-6 lg:landscape:pt-3.5 lg:landscape:text-xs">
            WASD / Panah Gerak · Spasi Lompat (×2) · J Serang · Shift Dash · C Tameng · E Hafal Ayat · Esc Jeda
          </div>
        </div>
      </main>
    </div>
  );
}
