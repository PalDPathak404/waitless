import { ArrowLeft, Play, Star, CheckCircle2 } from 'lucide-react';
import { LEVELS } from '../game/data/levels';
import { useGameStore } from '../store/gameStore';
import { AudioSystem } from '../game/systems/AudioSystem';
import { formatClock } from '../utils/formatting';

export function LevelSelectPage() {
  const navigate = useGameStore((s) => s.navigate);
  const startLevel = useGameStore((s) => s.startLevel);
  const progress = useGameStore((s) => s.progress);

  return (
    <div className="h-full w-full bg-[#171C24] text-[#F1EEE5] overflow-y-auto qt-grid-bg">
      <div className="max-w-5xl mx-auto px-6 sm:px-10 py-8 sm:py-12">
        <div className="flex items-center justify-between pb-6 border-b border-[#F1EEE5]/10">
          <button
            onClick={() => {
              AudioSystem.play('click');
              navigate('menu');
            }}
            className="flex items-center gap-2 text-sm font-medium text-[#C8C4B8] hover:text-[#F1EEE5] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Menu
          </button>
          <span className="font-mono-stat text-xs text-[#8C929B]">
            Admin Block · Room 104
          </span>
        </div>

        <header className="mt-8">
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-[#F1EEE5]">
            Select Scenario
          </h1>
          <p className="mt-2 text-[#C8C4B8]">
            Three seeded office shifts. Progress, stars, and best scores save automatically in your browser.
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-10">
          {LEVELS.map((level) => {
            const rec = progress[level.id];
            const stars = rec?.bestStars ?? 0;

            return (
              <article
                key={level.id}
                className="flex flex-col justify-between bg-[#242C36] border border-[#F1EEE5]/12 hover:border-[#C8E66B]/60 transition-colors p-6 rounded-sm"
              >
                <div>
                  <div className="flex items-center justify-between text-xs font-mono-stat text-[#8C929B]">
                    <span>Shift {level.code} · {level.difficulty}</span>
                    {rec?.completed && (
                      <span className="flex items-center gap-1 text-[#C8E66B]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Cleared
                      </span>
                    )}
                  </div>

                  <h2 className="font-display font-bold text-xl text-[#F1EEE5] mt-3 leading-snug">
                    {level.title}
                  </h2>
                  <div className="text-xs font-mono-stat text-[#779EBB] mt-1">
                    {level.subtitle}
                  </div>

                  <p className="text-sm text-[#C8C4B8] mt-4 leading-relaxed">
                    {level.description}
                  </p>

                  <div className="mt-5 pt-4 border-t border-[#F1EEE5]/10 space-y-2 text-xs font-mono-stat text-[#8C929B] tabular-nums">
                    <div className="flex justify-between">
                      <span>Deadline</span>
                      <span className="text-[#F1EEE5]">{formatClock(level.totalTimeSec)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Tasks</span>
                      <span className="text-[#F1EEE5]">{level.tasks.length}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Switch Cost</span>
                      <span className="text-[#E8A84A]">{level.switchingPenaltyBaseSec}s</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Best Score</span>
                      <span className="text-[#F1EEE5]">{rec?.bestScore ?? 0}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-[#F1EEE5]/10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1" aria-label={`${stars} of 3 stars`}>
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        className={`w-4 h-4 ${
                          n <= stars
                            ? 'text-[#C8E66B] fill-[#C8E66B]'
                            : 'text-[#8C929B]/40'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    onClick={() => {
                      AudioSystem.play('join');
                      startLevel(level.id);
                    }}
                    className="flex items-center gap-2 px-4 py-2 bg-[#C8E66B] text-[#171C24] font-display font-bold text-sm rounded-sm hover:bg-[#d7f086] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Play
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
