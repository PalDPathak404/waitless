import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AudioSystem } from '../game/systems/AudioSystem';
import { useGameStore } from '../store/gameStore';

const STAGES = [
  'Initializing queue engine',
  'Projecting isometric floor',
  'Calibrating service counters',
  'Ready to play',
];

export function LoadingPage() {
  const navigate = useGameStore((s) => s.navigate);
  const [progress, setProgress] = useState(12);
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    AudioSystem.init();
    const t1 = window.setTimeout(() => {
      setProgress(48);
      setStageIdx(1);
    }, 180);
    const t2 = window.setTimeout(() => {
      setProgress(82);
      setStageIdx(2);
    }, 390);
    const t3 = window.setTimeout(() => {
      setProgress(100);
      setStageIdx(3);
    }, 620);
    const t4 = window.setTimeout(() => {
      navigate('menu');
    }, 840);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [navigate]);

  return (
    <div className="h-full w-full bg-[#171C24] qt-grid-bg flex flex-col items-center justify-center p-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col items-center max-w-md w-full"
      >
        {/* Animated queue motif */}
        <div className="flex items-end gap-3 h-16 mb-8" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => {
            const isLast = i === 4;
            return (
              <motion.div
                key={i}
                className="flex flex-col items-center gap-1.5"
                initial={{ opacity: 0.2, y: 8 }}
                animate={{ opacity: progress >= (i + 1) * 18 ? 1 : 0.25, y: 0 }}
                transition={{ duration: 0.25, delay: i * 0.05 }}
              >
                <div
                  className={`w-3.5 h-3.5 rounded-full ${
                    isLast ? 'bg-[#C8E66B]' : 'bg-[#F1EEE5]'
                  }`}
                />
                <div
                  className={`w-4 rounded-sm ${isLast ? 'bg-[#C8E66B]' : 'bg-[#F1EEE5]'}`}
                  style={{ height: 18 + i * 4 }}
                />
              </motion.div>
            );
          })}
        </div>

        <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-tight text-[#F1EEE5] text-center">
          QUEUE THEORY
        </h1>
        <p className="font-mono-stat text-xs tracking-[0.26em] text-[#C8E66B] mt-2.5">
          THE LAST IN LINE.
        </p>

        <div className="w-full mt-10">
          <div className="h-[3px] w-full bg-[#242C36] overflow-hidden">
            <div
              className="h-full bg-[#C8E66B] transition-[width] duration-200 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex items-center justify-between mt-3 text-xs font-mono-stat text-[#8C929B]">
            <span>{STAGES[stageIdx]}</span>
            <span className="tabular-nums">{progress}%</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
