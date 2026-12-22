import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Play, BookOpen, Settings, Info, Volume2, VolumeX, BarChart3 } from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { GameCanvas } from '../game/GameCanvas';
import { QueueSimulation } from '../game/simulation/QueueSimulation';
import { getLevelById } from '../game/data/levels';
import { useGameStore } from '../store/gameStore';
import { useSettingsStore } from '../store/settingsStore';
import { AudioSystem } from '../game/systems/AudioSystem';

export function HomePage() {
  const navigate = useGameStore((s) => s.navigate);
  const lastSummary = useGameStore((s) => s.lastSummary);
  const muted = useSettingsStore((s) => s.muted);
  const toggleMute = useSettingsStore((s) => s.toggleMute);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);

  const demoSim = useMemo(() => {
    const s = new QueueSimulation(getLevelById(1), { ambientDemo: true });
    s.setSimSpeed(2);
    s.start();
    return s;
  }, []);

  const handleNav = (screen: 'level_select' | 'how_to_play' | 'settings' | 'credits' | 'replay') => {
    AudioSystem.play('click');
    navigate(screen);
  };

  return (
    <div className="h-full w-full bg-[#171C24] text-[#F1EEE5] flex flex-col overflow-hidden">
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* LEFT: Indie Game Identity & Menu */}
        <motion.aside
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5 xl:col-span-4 flex flex-col justify-between p-8 sm:p-10 lg:p-12 border-b lg:border-b-0 lg:border-r border-[#F1EEE5]/10 bg-[#171C24] z-10"
        >
          <div className="flex flex-col">
            <BrandLogo />

            <p className="mt-8 text-base sm:text-[17px] leading-relaxed text-[#C8C4B8] max-w-sm">
              Every second counts. Every decision matters. Read the room, compare real clerk
              speeds, and beat the administrative office clock before closing bell.
            </p>

            <div className="mt-10 flex flex-col gap-3 max-w-xs">
              <button
                onClick={() => handleNav('level_select')}
                className="group flex items-center justify-between w-full px-6 py-3.5 bg-[#C8E66B] text-[#171C24] font-display font-bold text-base tracking-wide rounded-sm hover:bg-[#d7f086] transition-colors cursor-pointer"
              >
                <span className="whitespace-nowrap">Play Game</span>
                <Play className="w-4 h-4 fill-current transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                onClick={() => handleNav('how_to_play')}
                className="flex items-center justify-between w-full px-6 py-3 bg-[#242C36] text-[#F1EEE5] border border-[#F1EEE5]/12 font-display font-semibold text-sm rounded-sm hover:bg-[#2d3744] hover:border-[#F1EEE5]/25 transition-colors cursor-pointer"
              >
                <span className="whitespace-nowrap">How to Play</span>
                <BookOpen className="w-4 h-4 text-[#8C929B]" />
              </button>

              {lastSummary && (
                <button
                  onClick={() => handleNav('replay')}
                  className="flex items-center justify-between w-full px-6 py-3 bg-[#242C36] text-[#F1EEE5] border border-[#779EBB]/35 font-display font-semibold text-sm rounded-sm hover:bg-[#2d3744] hover:border-[#779EBB]/60 transition-colors cursor-pointer"
                >
                  <span className="whitespace-nowrap">Last Decision Replay</span>
                  <BarChart3 className="w-4 h-4 text-[#779EBB]" />
                </button>
              )}

              <div className="grid grid-cols-2 gap-3 mt-1">
                <button
                  onClick={() => handleNav('settings')}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 bg-transparent text-[#C8C4B8] border border-[#F1EEE5]/12 font-display font-medium text-sm rounded-sm hover:text-[#F1EEE5] hover:border-[#F1EEE5]/30 transition-colors cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span className="whitespace-nowrap">Settings</span>
                </button>

                <button
                  onClick={() => handleNav('credits')}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 bg-transparent text-[#C8C4B8] border border-[#F1EEE5]/12 font-display font-medium text-sm rounded-sm hover:text-[#F1EEE5] hover:border-[#F1EEE5]/30 transition-colors cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span className="whitespace-nowrap">Credits</span>
                </button>
              </div>
            </div>
          </div>

          {/* Quiet game metadata footer */}
          <div className="pt-8 mt-8 border-t border-[#F1EEE5]/10 flex items-center justify-between text-xs font-mono-stat text-[#8C929B]">
            <span>Room 104 · 3 Levels</span>
            <button
              onClick={() => {
                toggleMute();
                AudioSystem.play('click');
              }}
              className="flex items-center gap-1.5 text-[#C8C4B8] hover:text-[#F1EEE5] transition-colors cursor-pointer whitespace-nowrap"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-[#DF725D]" /> : <Volume2 className="w-3.5 h-3.5 text-[#C8E66B]" />}
              <span>{muted ? 'Audio Off' : 'Audio On'}</span>
            </button>
          </div>
        </motion.aside>

        {/* RIGHT: Live Animated Isometric Preview of the College Administrative Office */}
        <section className="lg:col-span-7 xl:col-span-8 relative min-h-[340px] lg:min-h-0 bg-[#171C24] overflow-hidden">
          <GameCanvas
            sim={demoSim}
            ambientDemo
            reducedMotion={reducedMotion}
          />
          {/* Subtle edge vignette merging seamlessly into menu panel */}
          <div
            className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-[#171C24] to-transparent"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute bottom-5 right-6 text-right font-mono-stat text-[11px] text-[#8C929B] bg-[#171C24]/80 px-3 py-1.5 border border-[#F1EEE5]/10"
          >
            Live office preview · Admin Block
          </div>
        </section>
      </div>
    </div>
  );
}
