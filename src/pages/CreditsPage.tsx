import { ArrowLeft } from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { useGameStore } from '../store/gameStore';
import { AudioSystem } from '../game/systems/AudioSystem';

export function CreditsPage() {
  const navigate = useGameStore((s) => s.navigate);

  return (
    <div className="h-full w-full bg-[#171C24] text-[#F1EEE5] overflow-y-auto qt-grid-bg">
      <div className="max-w-3xl mx-auto px-6 sm:px-10 py-8 sm:py-12">
        <button
          onClick={() => {
            AudioSystem.play('click');
            navigate('menu');
          }}
          className="flex items-center gap-2 text-sm font-medium text-[#C8C4B8] hover:text-[#F1EEE5] transition-colors cursor-pointer pb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Menu
        </button>

        <div className="border-t border-[#F1EEE5]/10 pt-10">
          <BrandLogo />
          <p className="mt-6 text-[#C8C4B8] leading-relaxed max-w-2xl">
            Every day, millions of students and citizens lose hours choosing queues by appearance
            rather than throughput. QUEUE THEORY turns queuing intuition into a tactile isometric
            strategy game with transparent, zero-hindsight decision replay.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 mt-10 pt-8 border-t border-[#F1EEE5]/10 text-sm">
            <div>
              <h2 className="font-mono-stat text-xs text-[#8C929B] mb-2">Core Systems</h2>
              <p className="text-[#F1EEE5]">Deterministic Queue Simulation Engine</p>
              <p className="text-[#C8C4B8] mt-1">
                Seeded Mulberry32 PRNG, pure waiting-time estimator, transparent scoring weights,
                and zero-hindsight replay analysis.
              </p>
            </div>
            <div>
              <h2 className="font-mono-stat text-xs text-[#8C929B] mb-2">Technology Stack</h2>
              <p className="text-[#F1EEE5]">React 19 · TypeScript · Phaser 3</p>
              <p className="text-[#C8C4B8] mt-1">
                Tailwind CSS v4, Zustand, Framer Motion, Howler.js procedural Web Audio, and
                LocalStorage persistence.
              </p>
            </div>
            <div>
              <h2 className="font-mono-stat text-xs text-[#8C929B] mb-2">Typography</h2>
              <p className="text-[#F1EEE5]">Space Grotesk · IBM Plex Mono · Manrope</p>
              <p className="text-[#C8C4B8] mt-1">Loaded via Google Fonts with tabular numerals.</p>
            </div>
            <div>
              <h2 className="font-mono-stat text-xs text-[#8C929B] mb-2">Environment</h2>
              <p className="text-[#F1EEE5]">Room 104 · Administrative Office</p>
              <p className="text-[#C8C4B8] mt-1">
                Custom illustrated 2.5D isometric architecture built natively in Phaser 3.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
