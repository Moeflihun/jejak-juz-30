import { Crown, Map, RotateCcw } from 'lucide-react';
import { ASSET_PATHS, type SavedProgress } from '../types/game';

interface VictoryScreenProps {
  progress: SavedProgress;
  heroName: string;
  finalScore: number;
  onPlayAgain: () => void;
  onOpenMap: () => void;
}

export function VictoryScreen({
  progress,
  heroName,
  finalScore,
  onPlayAgain,
  onOpenMap,
}: VictoryScreenProps) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0e1525]">
      <img
        src={ASSET_PATHS.crownVictory}
        alt={`Raja ${heroName} dengan mahkota emas dan 37 lembaran Juz 30`}
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0b1222]/95 via-[#0b1222]/45 to-[#0b1222]/25" />

      <div className="relative z-10 flex h-full flex-col items-center justify-end px-6 pb-12 text-center md:pb-16">
        <Crown className="mb-3 h-12 w-12 text-[#f5c451] drop-shadow-[0_4px_16px_rgba(245,196,81,0.5)]" />
        <h1 className="font-display text-3xl font-extrabold tracking-wide text-[#fef3c7] md:text-5xl">
          Raja {heroName} Telah Dinobatkan
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#e8dfd0] md:text-base">
          Seluruh 37 lembaran surah Juz 30 dari An-Nas hingga An-Naba berhasil dihafal, dan Naga Cyborg telah tumbang. {heroName} kini memimpin kerajaan dengan cahaya ilmu dan kebijaksanaan.
        </p>

        {/* Clean unboxed summary stats */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-6 border-y border-[#d9a441]/35 py-3 text-sm text-[#fde68a]">
          <div>
            <span className="font-bold tabular-nums">{progress.completedStages.length}/37</span>
            <span className="ml-1.5 text-[#cbd5e1]">Surah</span>
          </div>
          <div>
            <span className="font-bold tabular-nums">{finalScore}</span>
            <span className="ml-1.5 text-[#cbd5e1]">Skor Akhir</span>
          </div>
          <div>
            <span className="font-bold tabular-nums">{progress.totalAyatMemorized}</span>
            <span className="ml-1.5 text-[#cbd5e1]">Ayat Dihafal</span>
          </div>
          <div>
            <span className="font-bold tabular-nums">{progress.totalCyborgsDefeated}</span>
            <span className="ml-1.5 text-[#cbd5e1]">Cyborg Dikalahkan</span>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onPlayAgain}
            className="flex cursor-pointer items-center gap-2 rounded-lg bg-[#f5c451] px-6 py-3 text-sm font-bold text-[#141a24] hover:bg-[#fde073]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Mulai dari Stage 1</span>
          </button>
          <button
            onClick={onOpenMap}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#d9a441]/50 bg-[#0e1525]/90 px-5 py-3 text-sm font-semibold text-[#fef3c7] hover:border-[#f5c451]"
          >
            <Map className="h-4 w-4 text-[#f5c451]" />
            <span>Pilih Stage</span>
          </button>
        </div>
      </div>
    </div>
  );
}
