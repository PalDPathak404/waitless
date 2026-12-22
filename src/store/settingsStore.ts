import { create } from 'zustand';
import { SettingsState } from '../game/types';
import { SaveSystem } from '../game/systems/SaveSystem';
import { AudioSystem } from '../game/systems/AudioSystem';

interface SettingsStore extends SettingsState {
  setMusicVolume: (val: number) => void;
  setSfxVolume: (val: number) => void;
  toggleMute: () => void;
  setMuted: (muted: boolean) => void;
  setDefaultSimSpeed: (speed: 1 | 2 | 4) => void;
  setReducedMotion: (val: boolean) => void;
  setShowHints: (val: boolean) => void;
}

const initial = SaveSystem.loadSettings();
AudioSystem.configure(initial.musicVolume, initial.sfxVolume, initial.muted);

function persist(state: SettingsState): void {
  SaveSystem.saveSettings({
    musicVolume: state.musicVolume,
    sfxVolume: state.sfxVolume,
    muted: state.muted,
    defaultSimSpeed: state.defaultSimSpeed,
    reducedMotion: state.reducedMotion,
    showHints: state.showHints,
  });
  AudioSystem.configure(state.musicVolume, state.sfxVolume, state.muted);
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  ...initial,

  setMusicVolume: (musicVolume) => {
    set({ musicVolume });
    persist({ ...get(), musicVolume });
  },

  setSfxVolume: (sfxVolume) => {
    set({ sfxVolume });
    persist({ ...get(), sfxVolume });
  },

  toggleMute: () => {
    const muted = !get().muted;
    set({ muted });
    persist({ ...get(), muted });
  },

  setMuted: (muted) => {
    set({ muted });
    persist({ ...get(), muted });
  },

  setDefaultSimSpeed: (defaultSimSpeed) => {
    set({ defaultSimSpeed });
    persist({ ...get(), defaultSimSpeed });
  },

  setReducedMotion: (reducedMotion) => {
    set({ reducedMotion });
    persist({ ...get(), reducedMotion });
  },

  setShowHints: (showHints) => {
    set({ showHints });
    persist({ ...get(), showHints });
  },
}));
