import { useState } from 'react';
import { ArrowLeft, RotateCcw, Clock, AlertTriangle, CheckCircle2, ArrowRight } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { AudioSystem } from '../game/systems/AudioSystem';
import { formatClock, formatDurationShort } from '../utils/formatting';

export function DecisionReplayPage() {
  const summary = useGameStore((s) => s.lastSummary);
  const navigate = useGameStore((s) => s.navigate);
  const startLevel = useGameStore((s) => s.startLevel);

  const [filterCat, setFilterCat] = useState<'all' | 'player' | 'event' | 'service'>('all');

  if (!summary) {
    return (
      <div className="h-full w-full bg-[#171C24] flex flex-col items-center justify-center text-[#F1EEE5] p-6">
        <p className="text-[#C8C4B8]">Play a level first to unlock Decision Replay.</p>
        <button
          onClick={() => navigate('level_select')}
          className="mt-4 px-5 py-2.5 bg-[#C8E66B] text-[#171C24] font-display font-bold text-sm rounded-sm cursor-pointer"
        >
          Play Now
        </button>
      </div>
    );
  }

  const choiceDecisions = summary.decisions.filter(
    (d) => d.action === 'JOIN_QUEUE' || d.action === 'SWITCH_QUEUE'
  );

  const filteredTimeline = summary.timeline.filter(
    (t) => filterCat === 'all' || t.category === filterCat
  );

  return (
    <div className="h-full w-full bg-[#171C24] text-[#F1EEE5] overflow-y-auto qt-grid-bg">
      <div className="max-w-5xl mx-auto px-6 sm:px-10 py-8 sm:py-12">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#F1EEE5]/12">
          <button
            onClick={() => {
              AudioSystem.play('click');
              navigate('results');
            }}
            className="flex items-center gap-2 text-sm font-medium text-[#C8C4B8] hover:text-[#F1EEE5] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Results
          </button>

          <button
            onClick={() => {
              AudioSystem.play('join');
              startLevel(summary.levelId);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-[#C8E66B] text-[#171C24] font-display font-bold text-xs rounded-sm hover:bg-[#d7f086] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Replay Level 0{summary.levelId}
          </button>
        </div>

        <header className="mt-8">
          <div className="font-mono-stat text-xs text-[#779EBB]">
            Decision Replay · Seed {summary.seed} · Zero-hindsight analysis
          </div>
          <h1 className="font-display font-bold text-3xl sm:text-4xl text-[#F1EEE5] tracking-tight mt-1.5">
            {summary.levelTitle}
          </h1>
          <p className="text-sm text-[#C8C4B8] mt-2 max-w-2xl leading-relaxed">
            Every choice below is compared strictly against the information visible at that exact
            timestamp—no future interruptions or hidden durations are used to judge past moves.
          </p>
        </header>

        {/* Honest Summary Metrics Strip */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-8">
          <div className="bg-[#242C36] border border-[#F1EEE5]/10 p-4 rounded-sm">
            <div className="font-mono-stat text-[10px] text-[#8C929B]">Total Wait</div>
            <div className="font-mono-stat font-bold text-xl text-[#F1EEE5] tabular-nums mt-1">
              {formatDurationShort(summary.totalWaitTimeSec)}
            </div>
          </div>
          <div className="bg-[#242C36] border border-[#F1EEE5]/10 p-4 rounded-sm">
            <div className="font-mono-stat text-[10px] text-[#8C929B]">Service Time</div>
            <div className="font-mono-stat font-bold text-xl text-[#779EBB] tabular-nums mt-1">
              {formatDurationShort(summary.totalServiceTimeSec)}
            </div>
          </div>
          <div className="bg-[#242C36] border border-[#F1EEE5]/10 p-4 rounded-sm">
            <div className="font-mono-stat text-[10px] text-[#8C929B]">Switch Loss</div>
            <div className="font-mono-stat font-bold text-xl text-[#E8A84A] tabular-nums mt-1">
              {formatDurationShort(summary.totalSwitchingTimeLostSec)}
            </div>
          </div>
          <div className="bg-[#242C36] border border-[#F1EEE5]/10 p-4 rounded-sm">
            <div className="font-mono-stat text-[10px] text-[#8C929B]">Time Remaining</div>
            <div className="font-mono-stat font-bold text-xl text-[#F1EEE5] tabular-nums mt-1">
              {formatClock(summary.timeRemainingSec)}
            </div>
          </div>
          <div className="bg-[#242C36] border border-[#C8E66B]/30 p-4 rounded-sm col-span-2 md:col-span-1">
            <div className="font-mono-stat text-[10px] text-[#C8E66B]">Could Have Saved</div>
            <div className="font-mono-stat font-bold text-xl text-[#C8E66B] tabular-nums mt-1">
              {formatDurationShort(summary.totalPotentialTimeSavedSec)}
            </div>
          </div>
        </div>

        {/* Takeaway Banner */}
        <section className="mt-6 bg-[#242C36] border border-[#C8E66B]/35 p-5 rounded-sm">
          <div className="font-mono-stat text-[11px] text-[#C8E66B]">Simulation Takeaway</div>
          <p className="text-base text-[#F1EEE5] mt-1 font-medium leading-relaxed">
            {summary.takeawayText}
          </p>
        </section>

        {/* Initial Opening Queue State */}
        <section className="mt-10">
          <h2 className="font-display font-semibold text-xl text-[#F1EEE5] mb-4">
            01. Opening Queue Conditions (00:00)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {summary.initialSnapshots.map((s) => (
              <div
                key={s.counterId}
                className="bg-[#242C36] border border-[#F1EEE5]/10 p-4 rounded-sm font-mono-stat text-xs tabular-nums"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-display font-bold text-sm text-[#F1EEE5]">
                    Counter {s.counterId}
                  </span>
                  <span className="text-[#8C929B]">{s.uncertainty} var</span>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[#8C929B]">People in line</span>
                    <span className="text-[#F1EEE5]">{s.queueLength}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8C929B]">Avg clerk speed</span>
                    <span className="text-[#F1EEE5]">{s.avgServiceSec}s</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#8C929B]">Initial est. wait</span>
                    <span className="text-[#C8E66B] font-bold">
                      ~{formatDurationShort(s.estimatedWaitSec)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Decision-by-Decision Comparison */}
        <section className="mt-10">
          <h2 className="font-display font-semibold text-xl text-[#F1EEE5] mb-4">
            02. You Chose vs. Best Available Alternative
          </h2>

          {choiceDecisions.length === 0 ? (
            <div className="bg-[#242C36] border border-[#F1EEE5]/10 p-6 rounded-sm text-sm text-[#8C929B]">
              No queue selections were recorded during this run.
            </div>
          ) : (
            <div className="space-y-4">
              {choiceDecisions.map((d, idx) => {
                const gap = Math.max(
                  0,
                  d.estimatedWaitAtChoiceSec - d.bestAlternativeEstimatedWaitSec
                );
                return (
                  <div
                    key={d.id}
                    className="bg-[#242C36] border border-[#F1EEE5]/12 p-5 sm:p-6 rounded-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#F1EEE5]/10">
                      <div className="flex items-center gap-3">
                        <span className="font-mono-stat text-xs text-[#8C929B] tabular-nums">
                          #{idx + 1} · {formatClock(d.timestampSec)}
                        </span>
                        <span className="font-display font-semibold text-sm text-[#F1EEE5]">
                          {d.action === 'SWITCH_QUEUE'
                            ? `Switched Counter ${d.fromCounterId} → ${d.toCounterId}`
                            : `Joined Counter ${d.toCounterId}`}
                        </span>
                      </div>

                      <span
                        className={`flex items-center gap-1.5 font-mono-stat text-xs font-semibold ${
                          d.wasOptimalAtMoment ? 'text-[#C8E66B]' : 'text-[#E8A84A]'
                        }`}
                      >
                        {d.wasOptimalAtMoment ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Optimal at that moment
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Could save ~{formatDurationShort(gap)}
                          </>
                        )}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                      {/* You chose */}
                      <div className="bg-[#171C24] border border-[#F1EEE5]/10 p-4 rounded-sm">
                        <div className="font-mono-stat text-[10px] text-[#8C929B]">YOU CHOSE</div>
                        <div className="flex items-baseline justify-between mt-1">
                          <span className="font-display font-bold text-lg text-[#F1EEE5]">
                            Counter {d.toCounterId}
                          </span>
                          <span className="font-mono-stat font-bold text-base text-[#F1EEE5] tabular-nums">
                            est. {formatDurationShort(d.estimatedWaitAtChoiceSec)}
                          </span>
                        </div>
                        {d.actualWaitSec !== undefined && (
                          <div className="font-mono-stat text-[11px] text-[#779EBB] mt-1 tabular-nums">
                            Actual segment duration: {formatDurationShort(d.actualWaitSec)}
                          </div>
                        )}
                        {d.switchingPenaltySec > 0 && (
                          <div className="font-mono-stat text-[11px] text-[#E8A84A] mt-1 tabular-nums">
                            Includes +{formatDurationShort(d.switchingPenaltySec)} switching walk cost
                          </div>
                        )}
                      </div>

                      {/* Best alternative */}
                      <div className="bg-[#171C24] border border-[#C8E66B]/30 p-4 rounded-sm">
                        <div className="font-mono-stat text-[10px] text-[#C8E66B]">
                          BEST AT {formatClock(d.timestampSec)}
                        </div>
                        <div className="flex items-baseline justify-between mt-1">
                          <span className="font-display font-bold text-lg text-[#C8E66B]">
                            Counter {d.bestAlternativeCounterId}
                          </span>
                          <span className="font-mono-stat font-bold text-base text-[#C8E66B] tabular-nums">
                            est. {formatDurationShort(d.bestAlternativeEstimatedWaitSec)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#C8C4B8] mt-1">
                          <ArrowRight className="w-3 h-3 text-[#C8E66B] shrink-0" />
                          <span>{d.bestAlternativeReason}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Chronological Event Timeline */}
        <section className="mt-10 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <h2 className="font-display font-semibold text-xl text-[#F1EEE5]">
              03. Run Timeline
            </h2>
            <div className="flex items-center gap-1 p-1 bg-[#242C36] rounded-sm">
              {(['all', 'player', 'event', 'service'] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setFilterCat(cat)}
                  className={`px-3 py-1 text-xs font-mono-stat rounded-sm capitalize cursor-pointer ${
                    filterCat === cat
                      ? 'bg-[#C8E66B] text-[#171C24] font-bold'
                      : 'text-[#8C929B] hover:text-[#F1EEE5]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#242C36] border border-[#F1EEE5]/12 rounded-sm divide-y divide-[#F1EEE5]/8 max-h-[380px] overflow-y-auto">
            {filteredTimeline.map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-4 px-5 py-3 text-xs"
              >
                <span className="font-mono-stat text-[#8C929B] tabular-nums shrink-0 mt-0.5 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatClock(item.timestampSec)}
                </span>
                <div className="min-w-0">
                  <div
                    className={`font-semibold ${
                      item.severity === 'positive'
                        ? 'text-[#C8E66B]'
                        : item.severity === 'alert'
                          ? 'text-[#DF725D]'
                          : item.severity === 'warning'
                            ? 'text-[#E8A84A]'
                            : 'text-[#F1EEE5]'
                    }`}
                  >
                    {item.title}
                  </div>
                  <div className="text-[#C8C4B8] mt-0.5">{item.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
