import { create } from 'zustand';
import {
  CounterId,
  LevelProgressRecord,
  ReplaySummary,
  ScreenId,
  SimulationSnapshot,
} from '../game/types';
import { createDefaultProgress, SaveSystem } from '../game/systems/SaveSystem';

interface GameStore {
  screen: ScreenId;
  previousScreen: ScreenId | null;
  activeLevelId: number;
  selectedCounterId: CounterId | null;
  hoveredCounterId: CounterId | null;
  snapshot: SimulationSnapshot | null;
  lastSummary: ReplaySummary | null;
  progress: Record<number, LevelProgressRecord>;
  isPaused: boolean;
  gameInstanceKey: number;
  toastMessage: string | null;

  navigate: (screen: ScreenId) => void;
  startLevel: (levelId: number) => void;
  restartLevel: () => void;
  setSelectedCounter: (id: CounterId | null) => void;
  setHoveredCounter: (id: CounterId | null) => void;
  setSnapshot: (snapshot: SimulationSnapshot) => void;
  setPaused: (paused: boolean) => void;
  recordRunResult: (summary: ReplaySummary) => void;
  setToast: (msg: string | null) => void;
  resetProgress: () => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  screen: 'loading',
  previousScreen: null,
  activeLevelId: 1,
  selectedCounterId: 'B',
  hoveredCounterId: null,
  snapshot: null,
  lastSummary: SaveSystem.loadLastReplay(),
  progress: SaveSystem.loadProgress(),
  isPaused: false,
  gameInstanceKey: 0,
  toastMessage: null,

  navigate: (screen) => {
    const curr = get().screen;
    set({
      screen,
      previousScreen: curr !== screen ? curr : get().previousScreen,
    });
  },

  startLevel: (levelId) => {
    set((s) => ({
      activeLevelId: levelId,
      screen: 'game',
      selectedCounterId: 'A',
      hoveredCounterId: null,
      isPaused: false,
      snapshot: null,
      toastMessage: null,
      gameInstanceKey: s.gameInstanceKey + 1,
    }));
  },

  restartLevel: () => {
    set((s) => ({
      screen: 'game',
      isPaused: false,
      selectedCounterId: 'A',
      hoveredCounterId: null,
      toastMessage: null,
      gameInstanceKey: s.gameInstanceKey + 1,
    }));
  },

  setSelectedCounter: (selectedCounterId) => set({ selectedCounterId }),
  setHoveredCounter: (hoveredCounterId) => set({ hoveredCounterId }),
  setSnapshot: (snapshot) => set({ snapshot }),
  setPaused: (isPaused) => set({ isPaused }),

  recordRunResult: (summary) => {
    const prev = get().progress;
    const rec = prev[summary.levelId] ?? {
      unlocked: true,
      completed: false,
      bestScore: 0,
      bestStars: 0,
      bestTimeRemainingSec: 0,
      attempts: 0,
    };

    const updatedRecord: LevelProgressRecord = {
      unlocked: true,
      completed: rec.completed || summary.outcome === 'completed',
      bestScore: Math.max(rec.bestScore, summary.score.totalScore),
      bestStars: Math.max(rec.bestStars, summary.score.stars) as 0 | 1 | 2 | 3,
      bestTimeRemainingSec:
        summary.outcome === 'completed'
          ? Math.max(rec.bestTimeRemainingSec, summary.timeRemainingSec)
          : rec.bestTimeRemainingSec,
      attempts: rec.attempts + 1,
    };

    const nextProgress = {
      ...prev,
      [summary.levelId]: updatedRecord,
    };
    SaveSystem.saveProgress(nextProgress);
    SaveSystem.saveLastReplay(summary);

    set({
      progress: nextProgress,
      lastSummary: summary,
      screen: 'results',
      isPaused: false,
    });
  },

  setToast: (toastMessage) => set({ toastMessage }),

  resetProgress: () => {
    SaveSystem.resetAll();
    set({
      progress: createDefaultProgress(),
      lastSummary: null,
    });
  },
}));
