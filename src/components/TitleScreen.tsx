import { useEffect, useState } from 'react';
import { Check, Clock, KeyRound, Lock, Map, Pencil, Play, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { ASSET_PATHS, type SavedProgress } from '../types/game';
import { getStageMeta } from '../data/juz30';
import type { TrialPhase } from '../firebase/trialService';

interface TitleScreenProps {
  progress: SavedProgress;
  muted: boolean;
  isUnlocked: boolean; // paid or admin OR active trial
  isPaidOrAdmin: boolean;
  trialStatus: TrialPhase;
  trialRemainingText: string;
  startingTrial: boolean;
  isGoogleAdmin: boolean;
  onStartTrial: () => void;
  onSaveHeroName: (name: string) => void;
  onStart: (stage: number) => void;
  onOpenMap: () => void;
  onOpenAccess: () => void;
  onOpenAdminPanel: () => void;
  onToggleMute: () => void;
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
  onStartTrial,
  onSaveHeroName,
  onStart,
  onOpenMap,
  onOpenAccess,
  onOpenAdminPanel,
  onToggleMute,
}: TitleScreenProps) {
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
    <div className="relative h-full w-full overflow-hidden bg-[#0e1525]">
      {/* Key Art Backdrop */}
      <img
        src={ASSET_PATHS.titleKeyArt}
        alt="Petualangan mengumpulkan lembaran Juz 30 di atas kota kuno padang pasir"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover object-right md:object-center"
      />
      {/* Left calm contrast scrim preserving the right hero composition */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#0b1222]/92 via-[#0b1222]/68 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0b1222]/80 via-transparent to-[#0b1222]/25" />

      {/* Top right minimal access + audio buttons */}
      <div className="absolute top-5 right-5 z-20 flex items-center gap-2">
        {isGoogleAdmin ? (
          <button
            onClick={onOpenAdminPanel}
            className="flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-[#10b981]/50 bg-[#06322b]/90 px-3.5 text-xs font-bold text-[#a7f3d0] transition-colors hover:border-[#34d399]"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Panel Admin</span>
          </button>
        ) : (
          <button
            onClick={onOpenAccess}
            className={`flex h-11 cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 text-xs font-bold transition-colors ${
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
              <Clock className="h-4 w-4 text-[#fbbf24]" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            <span>
              {isPaidOrAdmin
                ? 'Aktif'
                : trialStatus === 'active'
                ? `Trial · ${trialRemainingText}`
                : trialStatus === 'expired'
                ? 'Trial Habis · Aktivasi'
                : 'Aktivasi / Rp 20rb'}
            </span>
          </button>
        )}
        <button
          onClick={onToggleMute}
          aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-[#d9a441]/40 bg-[#0e1525]/85 text-[#fde68a] transition-colors hover:border-[#f5c451] hover:bg-[#162138]"
        >
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
      </div>

      {/* Main Left-Aligned Title Lockup */}
      <div className="relative z-10 flex h-full max-w-2xl flex-col justify-center px-6 sm:px-8 md:px-14">
        {/* Bespoke inline SVG Title Crest */}
        <svg
          viewBox="0 0 460 108"
          className="mb-1 w-full max-w-[440px] drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)]"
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
          {/* Ornamental Islamic crescent & geometric frame */}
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

        {/* Editable "PETUALANGAN .........." Subtitle (unlocked players can fill any name) */}
        <div className="mb-5 border-b-2 border-[#10b981]/55 pb-3 max-w-[440px]">
          {editingName && isUnlocked ? (
            <form onSubmit={handleSubmitName} className="flex items-center gap-2">
              <span className="shrink-0 text-sm font-bold tracking-[0.22em] text-[#a7f3d0] sm:text-base">
                PETUALANGAN
              </span>
              <input
                type="text"
                autoFocus
                maxLength={24}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Isi nama..."
                className="min-w-0 flex-1 rounded-md border border-[#f5c451] bg-[#0b1120]/90 px-2.5 py-1 text-sm font-bold uppercase tracking-wider text-[#fef3c7] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#64748b] focus:outline-none sm:text-base"
              />
              <button
                type="submit"
                aria-label="Simpan nama"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md bg-[#10b981] text-[#052e16] hover:bg-[#34d399]"
              >
                <Check className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-lg font-bold tracking-[0.22em] text-[#a7f3d0] sm:text-xl">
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
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#10b981]/50 bg-[#06322b]/85 px-2.5 py-1 text-[11px] font-semibold text-[#a7f3d0] transition-colors hover:border-[#34d399] hover:text-white"
                >
                  <Pencil className="h-3 w-3" />
                  <span>{savedHeroName ? 'Ubah Nama' : 'Isi Nama'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAccess}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#d9a441]/45 bg-[#0e1525]/85 px-2.5 py-1 text-[11px] font-medium text-[#fde68a] transition-colors hover:border-[#f5c451]"
                >
                  <Lock className="h-3 w-3" />
                  <span>Aktifkan untuk isi nama</span>
                </button>
              )}
            </div>
          )}
        </div>

        <p className="mb-8 max-w-md text-base leading-relaxed text-[#e8dfd0]">
          Kumpulkan 37 lembaran surah dari An-Nas hingga An-Naba dengan hafalan suara, hadapi rintangan cyborg, dan raih tahta sebagai raja.
        </p>

        {/* Quiet unboxed progress metadata */}
        {hasProgress && (
          <div className="mb-5 flex items-center gap-3 text-sm font-medium text-[#fde68a]">
            <span className="tabular-nums">
              {progress.completedStages.length}/37 Lembaran
            </span>
            <span aria-hidden="true" className="text-[#d9a441]/60">·</span>
            <span className="tabular-nums">Skor Terbaik {progress.bestScore}</span>
          </div>
        )}

        {/* Primary & Secondary Actions */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => onStart(nextStage)}
            className="flex cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-lg bg-[#f5c451] px-7 py-3.5 text-base font-bold text-[#141a24] shadow-[0_8px_28px_rgba(245,196,81,0.3)] transition-transform hover:scale-[1.02] hover:bg-[#fde073] active:scale-[0.98]"
          >
            <Play className="h-5 w-5 fill-current" />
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
              className="flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-[#10b981]/65 bg-[#064e3b]/92 px-5 py-3.5 text-sm font-bold text-[#a7f3d0] transition-colors hover:border-[#34d399] hover:bg-[#047857] disabled:opacity-60"
            >
              <Clock className="h-4 w-4" />
              <span>{startingTrial ? 'Membuka Trial...' : 'Coba Gratis 1 Hari'}</span>
            </button>
          )}

          <button
            onClick={onOpenMap}
            className="flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-[#d9a441]/45 bg-[#10192c]/90 px-5 py-3.5 text-sm font-semibold text-[#f5efe4] transition-colors hover:border-[#f5c451] hover:bg-[#192642]"
          >
            <Map className="h-4 w-4 text-[#f5c451]" />
            <span>Peta 37 Surah</span>
          </button>
        </div>

        {!isPaidOrAdmin && trialStatus === 'expired' && (
          <p className="mt-3 max-w-md rounded-lg border border-[#ef4444]/45 bg-[#450a0a]/75 px-3.5 py-2 text-xs font-medium text-[#fecaca]">
            Masa trial gratis 1 hari sudah berakhir dan game terkunci otomatis. Lakukan aktivasi Rp 20.000 ke BSI 7345927586 untuk bermain kembali.
          </p>
        )}

        <p className="mt-4 text-xs text-[#cbd5e1]/85">
          Stage tujuan: <span className="font-semibold text-[#fde68a]">{nextMeta.nameLatin}</span> ({nextMeta.surahNumber}) · {nextMeta.ayatCount} ayat
        </p>

        {/* Single flat control hint line */}
        <div className="mt-8 border-t border-white/15 pt-4 text-xs tracking-wide text-[#cbd5e1]">
          WASD / Panah Gerak · Spasi Lompat (×2) · J Serang · Shift Dash · E Hafal Ayat · Esc Jeda
        </div>
      </div>
    </div>
  );
}
