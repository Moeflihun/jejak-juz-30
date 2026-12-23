import { Check, Crown, Lock, X } from 'lucide-react';
import { JUZ_30_STAGES } from '../data/juz30';
import type { SavedProgress } from '../types/game';

interface StageMapModalProps {
  progress: SavedProgress;
  currentStage: number;
  onSelectStage: (stage: number) => void;
  onToggleFreePlay: () => void;
  onClose: () => void;
}

const BIOME_LABEL: Record<string, string> = {
  senja: 'Lembah Senja',
  pasir: 'Kota Pasir',
  zamrud: 'Ngarai Zamrud',
  bintang: 'Menara Bintang',
  naga: 'Istana Naga',
};

export function StageMapModal({
  progress,
  currentStage,
  onSelectStage,
  onToggleFreePlay,
  onClose,
}: StageMapModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#080d18]/86 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#d9a441]/55 bg-[#121a2d] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d9a441]/25 bg-[#0e1525] px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[#fde68a]">
              Peta 37 Lembaran Juz 30
            </h2>
            <p className="text-xs text-[#cbd5e1]">
              Dimulai dari Surah An-Nas (114) hingga Surah An-Naba (78) ·{' '}
              <span className="font-semibold text-[#6ee7b7] tabular-nums">
                {progress.completedStages.length}/37 selesai
              </span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onToggleFreePlay}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                progress.freePlay
                  ? 'border-[#10b981] bg-[#064e3b] text-[#a7f3d0]'
                  : 'border-white/20 bg-[#1e293b] text-[#cbd5e1]'
              }`}
            >
              {progress.freePlay ? 'Pilih Bebas: Aktif' : 'Pilih Bebas: Mati'}
            </button>
            <button
              onClick={onClose}
              aria-label="Tutup peta"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/15 text-[#cbd5e1] hover:border-[#f5c451]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Grid of 37 Surahs */}
        <div className="scroll-gold grid flex-1 grid-cols-2 gap-2.5 overflow-y-auto p-5 sm:grid-cols-3 md:grid-cols-4">
          {JUZ_30_STAGES.map((s) => {
            const done = progress.completedStages.includes(s.stage);
            const unlocked = progress.freePlay || s.stage <= progress.highestUnlocked || done;
            const active = s.stage === currentStage;
            return (
              <button
                key={s.stage}
                disabled={!unlocked}
                onClick={() => onSelectStage(s.stage)}
                className={`group flex flex-col justify-between rounded-lg border p-3 text-left transition-colors ${
                  active
                    ? 'cursor-pointer border-[#f5c451] bg-[#2a2416]'
                    : done
                    ? 'cursor-pointer border-[#10b981]/50 bg-[#0d2621] hover:border-[#34d399]'
                    : unlocked
                    ? 'cursor-pointer border-[#d9a441]/30 bg-[#172138] hover:border-[#f5c451]'
                    : 'cursor-not-allowed border-white/5 bg-[#0f1626] opacity-55'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="text-[11px] font-bold text-[#f5c451] tabular-nums">
                    Stage {s.stage}
                  </span>
                  {done ? (
                    <Check className="h-4 w-4 text-[#34d399]" />
                  ) : s.hasBoss ? (
                    <Crown className="h-4 w-4 text-[#f97316]" />
                  ) : !unlocked ? (
                    <Lock className="h-3.5 w-3.5 text-[#64748b]" />
                  ) : null}
                </div>

                <div className="my-1.5 flex items-baseline justify-between gap-1">
                  <span className="truncate text-sm font-bold text-[#f5efe4]">{s.nameLatin}</span>
                  <span className="font-arabic text-base text-[#fde68a]">{s.nameArabic}</span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#94a3b8]">
                  <span className="tabular-nums">QS {s.surahNumber} · {s.ayatCount} ayat</span>
                  <span className="truncate">{s.hasBoss ? 'Boss Naga' : BIOME_LABEL[s.biome]}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
