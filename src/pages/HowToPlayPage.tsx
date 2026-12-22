import { useEffect, useState } from 'react';
import { ArrowLeft, Play, RotateCcw, Clock, Users, Shuffle } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { AudioSystem } from '../game/systems/AudioSystem';

/**
 * Interactive visual How-to-Play screen teaching:
 *  - Why queue length alone is misleading
 *  - Live ETA formula (Current remaining + People ahead × Avg speed)
 *  - Queue switching penalties
 */
export function HowToPlayPage() {
  const navigate = useGameStore((s) => s.navigate);
  const startLevel = useGameStore((s) => s.startLevel);

  const [demoRunning, setDemoRunning] = useState(true);
  const [elapsed, setElapsed] = useState(0);

  // Race demo: Counter B (6 people @ 20s each = 120s) vs Counter C (3 people @ 70s each = 210s)
  const totalDemoSec = 220;
  useEffect(() => {
    if (!demoRunning) return;
    const id = window.setInterval(() => {
      setElapsed((prev) => (prev >= totalDemoSec ? 0 : prev + 2));
    }, 90);
    return () => window.clearInterval(id);
  }, [demoRunning]);

  const bServed = Math.min(6, Math.floor(elapsed / 20));
  const cServed = Math.min(3, Math.floor(elapsed / 70));
  const bRemaining = Math.max(0, 6 - bServed);
  const cRemaining = Math.max(0, 3 - cServed);

  return (
    <div className="h-full w-full bg-[#171C24] text-[#F1EEE5] overflow-y-auto qt-grid-bg">
      <div className="max-w-5xl mx-auto px-6 sm:px-10 py-8 sm:py-12">
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-[#F1EEE5]/10">
          <button
            onClick={() => {
              AudioSystem.play('click');
              navigate('menu');
            }}
            className="flex items-center gap-2 text-sm font-medium text-[#C8C4B8] hover:text-[#F1EEE5] transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Menu
          </button>

          <button
            onClick={() => {
              AudioSystem.play('join');
              startLevel(1);
            }}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#C8E66B] text-[#171C24] font-display font-bold text-sm rounded-sm hover:bg-[#d7f086] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Start Level 01
          </button>
        </div>

        <header className="mt-8">
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-[#F1EEE5]">
            How to Play
          </h1>
          <p className="mt-2.5 text-[#C8C4B8] max-w-2xl leading-relaxed">
            The shortest line is often a trap. Watch clerk speed, calculate real wait time, and
            avoid costly line-hopping.
          </p>
        </header>

        {/* Interactive Animated Race Comparison */}
        <section className="mt-10 bg-[#242C36] border border-[#F1EEE5]/12 p-6 sm:p-8 rounded-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display font-semibold text-xl text-[#F1EEE5]">
                01. Length vs. Speed — Live Simulation
              </h2>
              <p className="text-sm text-[#8C929B] mt-1">
                Both lines start at the same moment. Notice who actually finishes first.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setDemoRunning((v) => !v)}
                className="px-3.5 py-1.5 text-xs font-mono-stat bg-[#171C24] text-[#F1EEE5] border border-[#F1EEE5]/15 rounded-sm hover:border-[#C8E66B] cursor-pointer whitespace-nowrap"
              >
                {demoRunning ? 'Pause Demo' : 'Resume Demo'}
              </button>
              <button
                onClick={() => {
                  setElapsed(0);
                  setDemoRunning(true);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono-stat bg-[#171C24] text-[#C8C4B8] border border-[#F1EEE5]/15 rounded-sm hover:text-[#F1EEE5] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>
          </div>

          <div className="space-y-6">
            {/* Counter B */}
            <div>
              <div className="flex items-baseline justify-between gap-4 mb-2.5">
                <div className="font-display font-semibold text-sm text-[#F1EEE5]">
                  Counter B · 6 people · 20s per person
                </div>
                <div className="font-mono-stat text-xs text-[#C8E66B] tabular-nums">
                  {bRemaining === 0 ? 'FINISHED in 2m 00s' : `${bRemaining} left · est. 2m 00s total`}
                </div>
              </div>
              <div className="flex items-center gap-2.5 h-12 px-4 bg-[#171C24] border border-[#C8E66B]/30 rounded-sm">
                <div className="w-3 h-7 rounded-sm bg-[#779EBB] mr-2 shrink-0" title="Clerk Desk" />
                {Array.from({ length: 6 }).map((_, idx) => {
                  const done = idx < bServed;
                  const active = idx === bServed && bRemaining > 0;
                  return (
                    <div
                      key={idx}
                      className={`h-7 flex items-center justify-center rounded-sm transition-all duration-200 ${
                        idx === 5 ? 'w-11' : 'w-8'
                      } ${
                        done
                          ? 'bg-[#C8E66B]/15 text-[#C8E66B]/40 scale-90'
                          : active
                            ? 'bg-[#C8E66B] text-[#171C24] font-bold'
                            : idx === 5
                              ? 'border-2 border-[#C8E66B] text-[#C8E66B]'
                              : 'bg-[#F1EEE5]/20 text-[#F1EEE5]'
                      } font-mono-stat text-[10px]`}
                    >
                      {idx === 5 ? 'YOU' : done ? '✓' : idx + 1}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Counter C */}
            <div>
              <div className="flex items-baseline justify-between gap-4 mb-2.5">
                <div className="font-display font-semibold text-sm text-[#F1EEE5]">
                  Counter C · 3 people · 70s per person
                </div>
                <div className="font-mono-stat text-xs text-[#E8A84A] tabular-nums">
                  {cRemaining === 0 ? 'FINISHED in 3m 30s' : `${cRemaining} left · est. 3m 30s total`}
                </div>
              </div>
              <div className="flex items-center gap-2.5 h-12 px-4 bg-[#171C24] border border-[#E8A84A]/30 rounded-sm">
                <div className="w-3 h-7 rounded-sm bg-[#E8A84A] mr-2 shrink-0" title="Clerk Desk" />
                {Array.from({ length: 3 }).map((_, idx) => {
                  const done = idx < cServed;
                  const active = idx === cServed && cRemaining > 0;
                  return (
                    <div
                      key={idx}
                      className={`h-7 flex items-center justify-center rounded-sm transition-all duration-200 ${
                        idx === 2 ? 'w-11' : 'w-8'
                      } ${
                        done
                          ? 'bg-[#E8A84A]/15 text-[#E8A84A]/40 scale-90'
                          : active
                            ? 'bg-[#E8A84A] text-[#171C24] font-bold'
                            : idx === 2
                              ? 'border-2 border-[#E8A84A] text-[#E8A84A]'
                              : 'bg-[#F1EEE5]/20 text-[#F1EEE5]'
                      } font-mono-stat text-[10px]`}
                    >
                      {idx === 2 ? 'YOU' : done ? '✓' : idx + 1}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#F1EEE5]/10 flex items-center justify-between text-xs font-mono-stat text-[#8C929B]">
            <span>Simulated clock: {Math.floor(elapsed / 60)}m {String(elapsed % 60).padStart(2, '0')}s</span>
            <span className="text-[#C8E66B]">Counter B beats Counter C by 1m 30s</span>
          </div>
        </section>

        {/* Core Mechanics Trio */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
          <div className="bg-[#242C36] border border-[#F1EEE5]/10 p-6 rounded-sm">
            <Clock className="w-5 h-5 text-[#779EBB] mb-4" />
            <h3 className="font-display font-semibold text-base text-[#F1EEE5]">
              02. Real ETA Formula
            </h3>
            <p className="mt-2 text-sm text-[#C8C4B8] leading-relaxed">
              Every counter displays its remaining service time plus expected wait for everyone
              ahead. Estimates update live whenever conditions shift.
            </p>
          </div>

          <div className="bg-[#242C36] border border-[#F1EEE5]/10 p-6 rounded-sm">
            <Users className="w-5 h-5 text-[#C8E66B] mb-4" />
            <h3 className="font-display font-semibold text-base text-[#F1EEE5]">
              03. Click to Inspect & Join
            </h3>
            <p className="mt-2 text-sm text-[#C8C4B8] leading-relaxed">
              Click any counter in the office to inspect clerk speed, eligibility, and variance.
              Click Join Queue (or click the selected counter again) to walk over.
            </p>
          </div>

          <div className="bg-[#242C36] border border-[#F1EEE5]/10 p-6 rounded-sm">
            <Shuffle className="w-5 h-5 text-[#E8A84A] mb-4" />
            <h3 className="font-display font-semibold text-base text-[#F1EEE5]">
              04. Switching Has a Cost
            </h3>
            <p className="mt-2 text-sm text-[#C8C4B8] leading-relaxed">
              Abandoning a queue loses your spot and incurs a walking penalty (28s–38s). Switch
              only when a faster line or outage clearly beats the cost.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
