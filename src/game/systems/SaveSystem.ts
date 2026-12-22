import { LevelProgressRecord, ReplaySummary, SettingsState } from '../types';

const SETTINGS_KEY = 'queue_theory_settings_v1';
const PROGRESS_KEY = 'queue_theory_progress_v1';
const LAST_REPLAY_KEY = 'queue_theory_last_replay_v1';

export const DEFAULT_SETTINGS: SettingsState = {
  musicVolume: 0.3,
  sfxVolume: 0.65,
  muted: false,
  defaultSimSpeed: 1,
  reducedMotion: false,
  showHints: true,
};

export function createDefaultProgress(): Record<number, LevelProgressRecord> {
  return {
    1: { unlocked: true, completed: false, bestScore: 0, bestStars: 0, bestTimeRemainingSec: 0, attempts: 0 },
    2: { unlocked: true, completed: false, bestScore: 0, bestStars: 0, bestTimeRemainingSec: 0, attempts: 0 },
    3: { unlocked: true, completed: false, bestScore: 0, bestStars: 0, bestTimeRemainingSec: 0, attempts: 0 },
  };
}

export const SaveSystem = {
  loadSettings(): SettingsState {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<SettingsState>;
      return { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  },

  saveSettings(settings: SettingsState): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  },

  loadProgress(): Record<number, LevelProgressRecord> {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      if (!raw) return createDefaultProgress();
      const parsed = JSON.parse(raw) as Record<number, LevelProgressRecord>;
      const defaults = createDefaultProgress();
      return {
        1: { ...defaults[1], ...(parsed[1] ?? {}) },
        2: { ...defaults[2], ...(parsed[2] ?? {}) },
        3: { ...defaults[3], ...(parsed[3] ?? {}) },
      };
    } catch {
      return createDefaultProgress();
    }
  },

  saveProgress(progress: Record<number, LevelProgressRecord>): void {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch {
      // ignore
    }
  },

  saveLastReplay(summary: ReplaySummary): void {
    try {
      localStorage.setItem(LAST_REPLAY_KEY, JSON.stringify(summary));
    } catch {
      // ignore
    }
  },

  loadLastReplay(): ReplaySummary | null {
    try {
      const raw = localStorage.getItem(LAST_REPLAY_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as ReplaySummary;
    } catch {
      return null;
    }
  },

  resetAll(): void {
    try {
      localStorage.removeItem(PROGRESS_KEY);
      localStorage.removeItem(LAST_REPLAY_KEY);
    } catch {
      // ignore
    }
  },
};
