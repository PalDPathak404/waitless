import { useState } from 'react';
import { ArrowLeft, Volume2, VolumeX, RotateCcw } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { useSettingsStore } from '../store/settingsStore';
import { AudioSystem } from '../game/systems/AudioSystem';

export function SettingsPage() {
  const navigate = useGameStore((s) => s.navigate);
  const previousScreen = useGameStore((s) => s.previousScreen);
  const resetProgress = useGameStore((s) => s.resetProgress);

  const musicVolume = useSettingsStore((s) => s.musicVolume);
  const sfxVolume = useSettingsStore((s) => s.sfxVolume);
  const muted = useSettingsStore((s) => s.muted);
  const defaultSimSpeed = useSettingsStore((s) => s.defaultSimSpeed);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const showHints = useSettingsStore((s) => s.showHints);

  const setMusicVolume = useSettingsStore((s) => s.setMusicVolume);
  const setSfxVolume = useSettingsStore((s) => s.setSfxVolume);
  const toggleMute = useSettingsStore((s) => s.toggleMute);
  const setDefaultSimSpeed = useSettingsStore((s) => s.setDefaultSimSpeed);
  const setReducedMotion = useSettingsStore((s) => s.setReducedMotion);
  const setShowHints = useSettingsStore((s) => s.setShowHints);

  const [confirmReset, setConfirmReset] = useState(false);

  const backTarget = previousScreen === 'game' ? 'game' : 'menu';

  return (
    <div className="h-full w-full bg-[#171C24] text-[#F1EEE5] overflow-y-auto qt-grid-bg">
      <div className="max-w-2xl mx-auto px-6 sm:px-10 py-8 sm:py-12">
        <button
          onClick={() => {
            AudioSystem.play('click');
            navigate(backTarget);
          }}
          className="flex items-center gap-2 text-sm font-medium text-[#C8C4B8] hover:text-[#F1EEE5] transition-colors cursor-pointer pb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <h1 className="font-display font-bold text-3xl tracking-tight text-[#F1EEE5] border-t border-[#F1EEE5]/10 pt-8">
          Settings
        </h1>
        <p className="text-sm text-[#8C929B] mt-2">
          Audio, simulation speed, and accessibility preferences persist automatically.
        </p>

        <div className="mt-8 space-y-6 bg-[#242C36] border border-[#F1EEE5]/12 p-6 sm:p-8 rounded-sm">
          {/* Audio section */}
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-display font-semibold text-base text-[#F1EEE5]">Master Audio</div>
                <div className="text-xs text-[#8C929B]">Mute all ambience and sound effects</div>
              </div>
              <button
                onClick={() => {
                  toggleMute();
                  if (muted) AudioSystem.play('click');
                }}
                className={`flex items-center gap-2 px-4 py-2 text-xs font-mono-stat rounded-sm border transition-colors cursor-pointer ${
                  muted
                    ? 'bg-[#DF725D]/15 border-[#DF725D] text-[#DF725D]'
                    : 'bg-[#C8E66B]/15 border-[#C8E66B] text-[#C8E66B]'
                }`}
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{muted ? 'MUTED' : 'ACTIVE'}</span>
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs font-mono-stat mb-2">
                <span className="text-[#C8C4B8]">Office Ambience</span>
                <span className="tabular-nums text-[#F1EEE5]">{Math.round(musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={musicVolume}
                onChange={(e) => setMusicVolume(parseFloat(e.target.value))}
                className="w-full qt-range"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-mono-stat mb-2">
                <span className="text-[#C8C4B8]">Sound Effects</span>
                <span className="tabular-nums text-[#F1EEE5]">{Math.round(sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={sfxVolume}
                onChange={(e) => {
                  setSfxVolume(parseFloat(e.target.value));
                  AudioSystem.play('click');
                }}
                className="w-full qt-range"
              />
            </div>
          </div>

          <hr className="border-[#F1EEE5]/10" />

          {/* Simulation speed */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="font-display font-semibold text-base text-[#F1EEE5]">
                Default Simulation Speed
              </div>
              <div className="text-xs text-[#8C929B]">Initial clock multiplier when starting a level</div>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#171C24] rounded-sm">
              {([1, 2, 4] as const).map((speed) => (
                <button
                  key={speed}
                  onClick={() => {
                    setDefaultSimSpeed(speed);
                    AudioSystem.play('click');
                  }}
                  className={`px-3.5 py-1.5 text-xs font-mono-stat rounded-sm transition-colors cursor-pointer ${
                    defaultSimSpeed === speed
                      ? 'bg-[#C8E66B] text-[#171C24] font-bold'
                      : 'text-[#8C929B] hover:text-[#F1EEE5]'
                  }`}
                >
                  {speed}×
                </button>
              ))}
            </div>
          </div>

          <hr className="border-[#F1EEE5]/10" />

          {/* Toggles */}
          <div className="space-y-4">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="font-display font-semibold text-sm text-[#F1EEE5]">
                  Reduced Motion
                </div>
                <div className="text-xs text-[#8C929B]">
                  Shortens walking transitions and disables ceiling fan shadow rotation
                </div>
              </div>
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
                className="w-4 h-4 accent-[#C8E66B]"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="font-display font-semibold text-sm text-[#F1EEE5]">
                  Contextual Hints
                </div>
                <div className="text-xs text-[#8C929B]">
                  Show brief strategy reminders in the bottom HUD bar
                </div>
              </div>
              <input
                type="checkbox"
                checked={showHints}
                onChange={(e) => setShowHints(e.target.checked)}
                className="w-4 h-4 accent-[#C8E66B]"
              />
            </label>
          </div>

          <hr className="border-[#F1EEE5]/10" />

          {/* Reset data */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="font-display font-semibold text-sm text-[#F1EEE5]">
                Reset Saved Progress
              </div>
              <div className="text-xs text-[#8C929B]">
                Clear best scores, stars, and last decision replay
              </div>
            </div>

            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-mono-stat text-[#DF725D] border border-[#DF725D]/40 rounded-sm hover:bg-[#DF725D]/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Data
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    resetProgress();
                    setConfirmReset(false);
                    AudioSystem.play('switch');
                  }}
                  className="px-3.5 py-2 text-xs font-mono-stat bg-[#DF725D] text-[#171C24] font-bold rounded-sm cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-2 text-xs font-mono-stat text-[#8C929B] hover:text-[#F1EEE5] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
