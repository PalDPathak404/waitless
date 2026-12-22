import { motion } from 'framer-motion';
import { Star, RotateCcw, ArrowRight, BarChart3, Home, CheckCircle2, XCircle } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { LEVELS } from '../game/data/levels';
import { AudioSystem } from '../game/systems/AudioSystem';
import { formatClock, formatDurationShort } from '../utils/formatting';

export function ResultsPage() {
  const summary = useGameStore((s) => s.lastSummary);
  const navigate = useGameStore((s) => s.navigate);
  const startLevel = useGameStore((s) => s.startLevel);

  if (!summary) {
    return (
      <div className="h-full w-full bg-[#171C24] flex flex-col items-center justify-center text-[#F1EEE5] p-6">
        <p className="text-[#C8C4B8]">No completed run yet.</p>
        <button
          onClick={() => navigate('level_select')}
          className="mt-4 px-5 py-2.5 bg-[#C8E66B] text-[#171C24] font-display font-bold text-sm rounded-sm cursor-pointer"
        >
          Choose a Level
        </button>
      </div>
    );
  }

  const isWin = summary.outcome === 'completed';
  const nextLevel = LEVELS.find((l) => l.id === summary.levelId + 1) ?? null;

  return (
    <div className="h-full w-full bg-[#171C24] text-[#F1EEE5] overflow-y-auto qt-grid-bg">
      <div className="max-w-4xl mx-auto px-6 sm:px-10 py-8 sm:py-12">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        >
          {/* Status header */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#F1EEE5]/12">
            <div>
              <div className="flex items-center gap-2 font-mono-stat text-xs mb-2">
                {isWin ? (
                  <span className="flex items-center gap-1.5 text-[#C8E66B]">
                    <CheckCircle2 className="w-4 h-4" />
                    SHIFT CLEARED
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-[#DF725D]">
                    <XCircle className="w-4 h-4" />
                    {summary.failureReason === 'patience'
                      ? 'PATIENCE EXHAUSTED'
                      : 'DEADLINE MISSED'}
                  </span>
                )}
                <span className="text-[#8C929B]">· Level 0{summary.levelId}</span>
              </div>
              <h1 className="font-display font-bold text-3xl sm:text-4xl text-[#F1EEE5] tracking-tight">
                {summary.levelTitle}
              </h1>
            </div>

            <div className="flex items-center gap-1.5" aria-label={`${summary.score.stars} of 3 stars`}>
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  className={`w-8 h-8 ${
                    n <= summary.score.stars
                      ? 'text-[#C8E66B] fill-[#C8E66B]'
                      : 'text-[#8C929B]/30'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Primary KPI Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8">
            <div className="bg-[#242C36] border border-[#F1EEE5]/10 p-4 rounded-sm">
              <div className="font-mono-stat text-[11px] text-[#8C929B]">Total Score</div>
              <div className="font-mono-stat font-bold text-3xl text-[#C8E66B] tabular-nums mt-1">
                {summary.score.totalScore}
              </div>
            </div>
            <div className="bg-[#242C36] border border-[#F1EEE5]/10 p-4 rounded-sm">
              <div className="font-mono-stat text-[11px] text-[#8C929B]">Time Left</div>
              <div className="font-mono-stat font-bold text-2xl text-[#F1EEE5] tabular-nums mt-1.5">
                {formatClock(summary.timeRemainingSec)}
              </div>
            </div>
            <div className="bg-[#242C36] border border-[#F1EEE5]/10 p-4 rounded-sm">
              <div className="font-mono-stat text-[11px] text-[#8C929B]">Waiting Time</div>
              <div className="font-mono-stat font-bold text-2xl text-[#779EBB] tabular-nums mt-1.5">
                {formatDurationShort(summary.totalWaitTimeSec)}
              </div>
            </div>
            <div className="bg-[#242C36] border border-[#F1EEE5]/10 p-4 rounded-sm">
              <div className="font-mono-stat text-[11px] text-[#8C929B]">Queue Switches</div>
              <div className="font-mono-stat font-bold text-2xl text-[#E8A84A] tabular-nums mt-1.5">
                {summary.switchCount}
              </div>
            </div>
          </div>

          {/* Transparent Score Breakdown */}
          <section className="mt-6 bg-[#242C36] border border-[#F1EEE5]/12 p-6 rounded-sm">
            <h2 className="font-display font-semibold text-base text-[#F1EEE5] mb-4">
              Score Breakdown
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5 text-xs font-mono-stat tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#8C929B]">Tasks completed ({summary.tasksCompleted}/{summary.tasksTotal})</span>
                <span className="text-[#C8E66B]">+{summary.score.taskPoints}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8C929B]">Time remaining bonus</span>
                <span className="text-[#C8E66B]">+{summary.score.timeBonus}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8C929B]">Optimal choices ({summary.score.optimalChoices}/{summary.score.totalChoices})</span>
                <span className="text-[#C8E66B]">+{summary.score.decisionAccuracyBonus}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8C929B]">Patience remaining ({Math.round(summary.patienceRemaining)})</span>
                <span className="text-[#C8E66B]">+{summary.score.patienceBonus}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8C929B]">Waiting time penalty</span>
                <span className="text-[#DF725D]">−{summary.score.waitPenalty}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8C929B]">Switch penalty ({summary.switchCount})</span>
                <span className="text-[#DF725D]">−{summary.score.switchPenalty}</span>
              </div>
            </div>
          </section>

          {/* Best Decision vs Mistake Quick Insight */}
          <div className="mt-6 bg-[#171C24] border border-[#779EBB]/35 p-5 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="max-w-xl">
              <div className="font-mono-stat text-[11px] text-[#779EBB]">Key Takeaway</div>
              <p className="text-sm text-[#F1EEE5] mt-1 leading-relaxed">
                {summary.takeawayText}
              </p>
            </div>
            <button
              onClick={() => {
                AudioSystem.play('click');
                navigate('replay');
              }}
              className="flex items-center justify-center gap-2 px-5 py-3 bg-[#779EBB] text-[#171C24] font-display font-bold text-sm rounded-sm hover:bg-[#8cb0cb] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <BarChart3 className="w-4 h-4" />
              Open Decision Replay
            </button>
          </div>

          {/* Navigation actions */}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {isWin && nextLevel && (
              <button
                onClick={() => {
                  AudioSystem.play('join');
                  startLevel(nextLevel.id);
                }}
                className="flex items-center gap-2 px-6 py-3 bg-[#C8E66B] text-[#171C24] font-display font-bold text-sm rounded-sm hover:bg-[#d7f086] cursor-pointer"
              >
                Next Level: {nextLevel.title}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={() => {
                AudioSystem.play('join');
                startLevel(summary.levelId);
              }}
              className="flex items-center gap-2 px-5 py-3 bg-[#242C36] text-[#F1EEE5] border border-[#F1EEE5]/15 font-display font-semibold text-sm rounded-sm hover:border-[#C8E66B] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Retry Level
            </button>

            <button
              onClick={() => {
                AudioSystem.play('click');
                navigate('level_select');
              }}
              className="px-5 py-3 bg-transparent text-[#C8C4B8] border border-[#F1EEE5]/12 font-display font-medium text-sm rounded-sm hover:text-[#F1EEE5] cursor-pointer"
            >
              All Levels
            </button>

            <button
              onClick={() => {
                AudioSystem.play('click');
                navigate('menu');
              }}
              className="flex items-center gap-1.5 px-4 py-3 text-[#8C929B] hover:text-[#F1EEE5] font-display font-medium text-sm cursor-pointer"
            >
              <Home className="w-4 h-4" />
              Menu
            </button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
