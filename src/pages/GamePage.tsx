import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Check,
  AlertTriangle,
  Settings,
  Home,
  ArrowRight,
  LogOut,
  Users,
  Clock,
} from 'lucide-react';
import { GameCanvas } from '../game/GameCanvas';
import { QueueSimulation, SimCallbackEvent } from '../game/simulation/QueueSimulation';
import { getLevelById } from '../game/data/levels';
import { CounterId, SimulationSnapshot } from '../game/types';
import { useGameStore } from '../store/gameStore';
import { useSettingsStore } from '../store/settingsStore';
import { AudioSystem } from '../game/systems/AudioSystem';
import { formatClock, formatDurationShort } from '../utils/formatting';

const COUNTER_IDS: CounterId[] = ['A', 'B', 'C'];

export function GamePage() {
  const activeLevelId = useGameStore((s) => s.activeLevelId);
  const gameInstanceKey = useGameStore((s) => s.gameInstanceKey);
  const selectedCounterId = useGameStore((s) => s.selectedCounterId) ?? 'A';
  const isPaused = useGameStore((s) => s.isPaused);

  const setSelectedCounter = useGameStore((s) => s.setSelectedCounter);
  const setPaused = useGameStore((s) => s.setPaused);
  const restartLevel = useGameStore((s) => s.restartLevel);
  const recordRunResult = useGameStore((s) => s.recordRunResult);
  const navigate = useGameStore((s) => s.navigate);

  const defaultSimSpeed = useSettingsStore((s) => s.defaultSimSpeed);
  const muted = useSettingsStore((s) => s.muted);
  const toggleMute = useSettingsStore((s) => s.toggleMute);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const showHints = useSettingsStore((s) => s.showHints);

  const level = useMemo(() => getLevelById(activeLevelId), [activeLevelId]);

  // Instantiate fresh deterministic QueueSimulation per level run/restart
  const sim = useMemo(() => {
    const s = new QueueSimulation(level);
    s.setSimSpeed(defaultSimSpeed);
    s.start();
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, gameInstanceKey]);

  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(() => sim.getSnapshot());
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(defaultSimSpeed);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    finishedRef.current = false;
    AudioSystem.startAmbience();
    return () => {
      AudioSystem.stopAmbience();
    };
  }, [sim]);

  // Sync pause state with authoritative simulation engine
  useEffect(() => {
    if (isPaused) {
      sim.pause();
    } else if (snapshot.status === 'paused') {
      sim.resume();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPaused, sim]);

  // Keyboard shortcuts: Escape / P to pause, 1/2/3 to inspect counters
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPaused(!useGameStore.getState().isPaused);
        AudioSystem.play('click');
      } else if (e.key === '1') {
        setSelectedCounter('A');
        AudioSystem.play('click');
      } else if (e.key === '2') {
        setSelectedCounter('B');
        AudioSystem.play('click');
      } else if (e.key === '3') {
        setSelectedCounter('C');
        AudioSystem.play('click');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setPaused, setSelectedCounter]);

  const handleSpeedChange = (speed: 1 | 2 | 4) => {
    setSimSpeed(speed);
    sim.setSimSpeed(speed);
    AudioSystem.play('click');
  };

  const handleJoinCounter = useCallback(
    (id: CounterId) => {
      const res = sim.playerJoinOrSwitchQueue(id);
      if (!res.ok) {
        if (res.reason) {
          setBannerNotice(res.reason);
          window.setTimeout(() => setBannerNotice(null), 2400);
        }
        return;
      }
      AudioSystem.play(res.isSwitch ? 'switch' : 'join');
      setSnapshot(sim.getSnapshot());
    },
    [sim]
  );

  const handleLeaveQueue = () => {
    if (sim.playerLeaveQueue()) {
      AudioSystem.play('switch');
      setSnapshot(sim.getSnapshot());
    }
  };

  const handleSimEvent = useCallback(
    (ev: SimCallbackEvent) => {
      if (ev.type === 'PLAYER_TASK_COMPLETED') {
        AudioSystem.play('stamp');
        setBannerNotice(`Completed: ${ev.taskTitle}`);
        window.setTimeout(() => setBannerNotice(null), 2800);
      } else if (ev.type === 'COUNTER_EVENT') {
        AudioSystem.play(
          ev.notice.type === 'FAST_TRACK' || ev.notice.type === 'COUNTER_RESUMED'
            ? 'join'
            : 'warning'
        );
      } else if (ev.type === 'LEVEL_COMPLETED' && !finishedRef.current) {
        finishedRef.current = true;
        AudioSystem.play('victory');
        recordRunResult(ev.summary);
      } else if (ev.type === 'LEVEL_FAILED' && !finishedRef.current) {
        finishedRef.current = true;
        AudioSystem.play('fail');
        recordRunResult(ev.summary);
      }
    },
    [recordRunResult]
  );

  const selectedCounter = snapshot.counters[selectedCounterId];
  const activeTask = snapshot.tasks.find((t) => !t.completed) ?? null;
  const completedTaskCount = snapshot.tasks.filter((t) => t.completed).length;
  const isSelectedEligible =
    !activeTask || activeTask.eligibleCounters.includes(selectedCounterId);
  const isPlayerInSelected = snapshot.player.counterId === selectedCounterId;
  const isPlayerSwitching = snapshot.player.counterId !== null && !isPlayerInSelected;

  const isTimerUrgent = snapshot.remainingTimeSec <= 120;
  const isTimerCritical = snapshot.remainingTimeSec <= 45;

  const latestNotice = snapshot.activeNotices[snapshot.activeNotices.length - 1] ?? null;
  const patiencePct = Math.round(snapshot.player.patience);

  return (
    <div className="relative h-full w-full bg-[#171C24] text-[#F1EEE5] overflow-hidden select-none">
      {/* FULL-BLEED INTERACTIVE ISOMETRIC GAME WORLD */}
      <div className="absolute inset-0">
        <GameCanvas
          sim={sim}
          selectedCounterId={selectedCounterId}
          reducedMotion={reducedMotion}
          onCounterSelect={(id) => {
            setSelectedCounter(id);
            AudioSystem.play('click');
          }}
          onCounterJoinRequest={(id) => handleJoinCounter(id)}
          onSnapshot={(snap) => setSnapshot(snap)}
          onSimEvent={handleSimEvent}
        />
      </div>

      {/* TOP HUD */}
      <header className="pointer-events-none absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 bg-gradient-to-b from-[#171C24]/92 via-[#171C24]/65 to-transparent">
        {/* Left: Timer + Level */}
        <div className="pointer-events-auto flex items-center gap-4 bg-[#171C24]/92 border border-[#F1EEE5]/12 px-4 py-2 rounded-sm">
          <div className="flex items-center gap-2">
            <Clock
              className={`w-4 h-4 ${
                isTimerCritical
                  ? 'text-[#DF725D]'
                  : isTimerUrgent
                    ? 'text-[#E8A84A]'
                    : 'text-[#C8E66B]'
              }`}
            />
            <span
              className={`font-mono-stat font-bold text-lg sm:text-xl tabular-nums tracking-tight ${
                isTimerCritical
                  ? 'text-[#DF725D]'
                  : isTimerUrgent
                    ? 'text-[#E8A84A]'
                    : 'text-[#F1EEE5]'
              }`}
            >
              {formatClock(snapshot.remainingTimeSec)}
            </span>
          </div>

          <div className="h-5 w-px bg-[#F1EEE5]/15" />

          <div className="hidden sm:flex flex-col leading-tight">
            <span className="font-mono-stat text-[10px] text-[#8C929B]">
              Shift {level.code} · {level.difficulty}
            </span>
            <span className="font-display font-semibold text-xs text-[#F1EEE5] whitespace-nowrap">
              {level.title}
            </span>
          </div>
        </div>

        {/* Right: Tasks, Score, Speed, Mute, Pause */}
        <div className="pointer-events-auto flex items-center gap-2 sm:gap-3">
          <div className="hidden md:flex items-center gap-4 bg-[#171C24]/92 border border-[#F1EEE5]/12 px-4 py-2 rounded-sm font-mono-stat text-xs tabular-nums">
            <span className="text-[#8C929B]">
              Tasks{' '}
              <strong className="text-[#F1EEE5] ml-1">
                {completedTaskCount}/{snapshot.tasks.length}
              </strong>
            </span>
            <span className="text-[#F1EEE5]/20">|</span>
            <span className="text-[#8C929B]">
              Score <strong className="text-[#C8E66B] ml-1">{snapshot.liveScore}</strong>
            </span>
          </div>

          {/* Simulation speed segmented control */}
          <div className="flex items-center bg-[#171C24]/92 border border-[#F1EEE5]/12 p-0.5 rounded-sm">
            {([1, 2, 4] as const).map((speed) => (
              <button
                key={speed}
                onClick={() => handleSpeedChange(speed)}
                className={`px-2.5 py-1.5 text-xs font-mono-stat rounded-sm transition-colors cursor-pointer ${
                  simSpeed === speed
                    ? 'bg-[#C8E66B] text-[#171C24] font-bold'
                    : 'text-[#8C929B] hover:text-[#F1EEE5]'
                }`}
                aria-label={`Set simulation speed to ${speed}x`}
              >
                {speed}×
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              toggleMute();
              AudioSystem.play('click');
            }}
            className="p-2 bg-[#171C24]/92 border border-[#F1EEE5]/12 text-[#C8C4B8] hover:text-[#F1EEE5] hover:border-[#F1EEE5]/30 rounded-sm cursor-pointer"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#DF725D]" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            onClick={() => {
              setPaused(!isPaused);
              AudioSystem.play('click');
            }}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#171C24]/92 border border-[#F1EEE5]/12 text-[#F1EEE5] hover:border-[#C8E66B] rounded-sm font-display font-semibold text-xs cursor-pointer whitespace-nowrap"
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isPaused ? 'Resume' : 'Pause'}</span>
          </button>
        </div>
      </header>

      {/* ACTIVE UNEXPECTED EVENT TOAST */}
      <AnimatePresence>
        {(bannerNotice || latestNotice) && (
          <motion.div
            key={bannerNotice ?? latestNotice?.id}
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-none absolute top-[72px] left-1/2 -translate-x-1/2 z-20 max-w-md w-[90vw] sm:w-auto"
          >
            <div
              className={`flex items-center gap-2.5 px-4 py-2 rounded-sm border font-mono-stat text-xs bg-[#171C24]/95 ${
                bannerNotice
                  ? 'border-[#C8E66B]/60 text-[#C8E66B]'
                  : latestNotice?.type === 'COUNTER_PAUSED'
                    ? 'border-[#DF725D]/70 text-[#DF725D]'
                    : latestNotice?.type === 'FAST_TRACK' || latestNotice?.type === 'COUNTER_RESUMED'
                      ? 'border-[#C8E66B]/70 text-[#C8E66B]'
                      : 'border-[#E8A84A]/70 text-[#E8A84A]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold">
                {bannerNotice ?? `${latestNotice?.title} — ${latestNotice?.description}`}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LEFT COMPACT OBJECTIVE PANEL */}
      <aside className="hidden lg:flex flex-col absolute left-5 top-24 z-10 w-60 bg-[#171C24]/90 border border-[#F1EEE5]/12 p-4 rounded-sm">
        <div className="font-mono-stat text-[11px] text-[#8C929B] mb-3">
          Today’s Tasks ({completedTaskCount}/{snapshot.tasks.length})
        </div>

        <ul className="space-y-3">
          {snapshot.tasks.map((task) => {
            const isActive = activeTask?.id === task.id;
            return (
              <li
                key={task.id}
                className={`text-xs leading-snug ${
                  task.completed
                    ? 'text-[#8C929B]'
                    : isActive
                      ? 'text-[#F1EEE5]'
                      : 'text-[#C8C4B8]/70'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`mt-0.5 w-4 h-4 rounded-sm flex items-center justify-center shrink-0 border ${
                      task.completed
                        ? 'bg-[#C8E66B] border-[#C8E66B] text-[#171C24]'
                        : isActive
                          ? 'border-[#C8E66B]'
                          : 'border-[#F1EEE5]/25'
                    }`}
                  >
                    {task.completed && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <div>
                    <div className={`font-medium ${task.completed ? 'line-through' : ''}`}>
                      {task.title}
                    </div>
                    <div className="font-mono-stat text-[10px] text-[#779EBB] mt-0.5">
                      Counters: {task.eligibleCounters.join(' · ')}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </aside>

      {/* RIGHT COUNTER INSPECTOR */}
      <aside className="absolute right-4 sm:right-5 top-20 sm:top-24 z-10 w-[264px] sm:w-[278px] bg-[#171C24]/92 border border-[#F1EEE5]/14 p-4 rounded-sm">
        {/* Counter quick selector */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#242C36] rounded-sm mb-3.5">
          {COUNTER_IDS.map((id) => {
            const c = snapshot.counters[id];
            const isSel = selectedCounterId === id;
            const isHere = snapshot.player.counterId === id;
            return (
              <button
                key={id}
                onClick={() => {
                  setSelectedCounter(id);
                  AudioSystem.play('click');
                }}
                className={`py-1.5 text-xs font-mono-stat rounded-sm transition-colors cursor-pointer ${
                  isSel
                    ? 'bg-[#F1EEE5] text-[#171C24] font-bold'
                    : isHere
                      ? 'bg-[#C8E66B]/20 text-[#C8E66B]'
                      : c.status === 'PAUSED'
                        ? 'text-[#DF725D]'
                        : 'text-[#C8C4B8] hover:text-[#F1EEE5]'
                }`}
              >
                {id} {isHere ? '•' : ''}
              </button>
            );
          })}
        </div>

        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-base text-[#F1EEE5] leading-tight">
              Counter {selectedCounter.id}
            </h2>
            <p className="text-xs text-[#8C929B] mt-0.5">
              {selectedCounter.config.name}
            </p>
          </div>
          <span
            className={`font-mono-stat text-[10px] font-bold whitespace-nowrap ${
              selectedCounter.status === 'PAUSED'
                ? 'text-[#DF725D]'
                : selectedCounter.status === 'DELAYED'
                  ? 'text-[#E8A84A]'
                  : 'text-[#C8E66B]'
            }`}
          >
            {selectedCounter.status === 'PAUSED'
              ? `PAUSED ${Math.ceil(selectedCounter.pauseRemainingSec)}s`
              : selectedCounter.status === 'DELAYED'
                ? 'DELAYED'
                : 'OPEN'}
          </span>
        </div>

        {/* Grounded metrics */}
        <div className="mt-4 pt-3.5 border-t border-[#F1EEE5]/10 space-y-2.5 text-xs font-mono-stat tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-[#8C929B] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              {isPlayerInSelected ? 'Ahead of you' : 'In line'}
            </span>
            <span className="text-[#F1EEE5] font-semibold">
              {selectedCounter.estimate.customersAhead}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[#8C929B]">Avg speed</span>
            <span className="text-[#F1EEE5]">
              {selectedCounter.config.avgServiceSec}s / person
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[#8C929B]">Clerk</span>
            <span className="text-[#C8C4B8]">{selectedCounter.config.clerkName}</span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[#8C929B]">Variance</span>
            <span
              className={
                selectedCounter.config.uncertainty === 'High'
                  ? 'text-[#E8A84A]'
                  : selectedCounter.config.uncertainty === 'Moderate'
                    ? 'text-[#779EBB]'
                    : 'text-[#C8E66B]'
              }
            >
              {selectedCounter.config.uncertainty}
            </span>
          </div>
        </div>

        {/* Live ETA Highlight */}
        <div className="mt-4 bg-[#242C36] border border-[#F1EEE5]/10 p-3 rounded-sm">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono-stat text-[10px] text-[#8C929B]">Est. wait</span>
            <span className="font-mono-stat font-bold text-lg text-[#C8E66B] tabular-nums">
              ~{formatDurationShort(selectedCounter.estimate.expectedWaitSec)}
            </span>
          </div>
          <div className="font-mono-stat text-[10px] text-[#8C929B] mt-1 leading-snug">
            {selectedCounter.estimate.basisText}
          </div>
          <div className="text-[10px] text-[#8C929B]/80 mt-1">
            {selectedCounter.estimate.confidenceLabel}
          </div>
        </div>

        {/* Action Button */}
        <div className="mt-3.5 space-y-2">
          {isPlayerInSelected ? (
            <button
              onClick={handleLeaveQueue}
              disabled={snapshot.player.state === 'BEING_SERVED'}
              className="flex items-center justify-center gap-2 w-full py-2.5 bg-[#242C36] text-[#E8A84A] border border-[#E8A84A]/40 font-display font-semibold text-xs rounded-sm hover:bg-[#E8A84A]/10 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              {snapshot.player.state === 'BEING_SERVED'
                ? `Being served (${Math.ceil(snapshot.player.serviceRemainingSec)}s left)`
                : 'Leave Queue'}
            </button>
          ) : (
            <button
              onClick={() => handleJoinCounter(selectedCounterId)}
              disabled={!isSelectedEligible || snapshot.player.state === 'BEING_SERVED'}
              className="flex items-center justify-center gap-2 w-full py-2.5 bg-[#C8E66B] text-[#171C24] font-display font-bold text-xs rounded-sm hover:bg-[#d7f086] disabled:bg-[#242C36] disabled:text-[#8C929B] disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <span>
                {!isSelectedEligible
                  ? 'Not eligible for current task'
                  : isPlayerSwitching
                    ? `Switch here (−${level.switchingPenaltyBaseSec}s)`
                    : `Join Counter ${selectedCounterId}`}
              </span>
              {isSelectedEligible && <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </aside>

      {/* BOTTOM STATUS BAR */}
      <footer className="pointer-events-none absolute bottom-0 inset-x-0 z-20 px-4 sm:px-6 py-3 bg-gradient-to-t from-[#171C24]/92 via-[#171C24]/65 to-transparent flex flex-wrap items-center justify-between gap-3">
        <div className="pointer-events-auto flex items-center gap-4 bg-[#171C24]/92 border border-[#F1EEE5]/12 px-4 py-2 rounded-sm text-xs font-mono-stat">
          {/* Status */}
          <span className="text-[#F1EEE5]">
            {snapshot.player.state === 'IDLE'
              ? 'Select a counter to queue'
              : snapshot.player.state === 'WALKING_TO_QUEUE'
                ? `Walking to ${snapshot.player.counterId}`
                : snapshot.player.state === 'SWITCHING'
                  ? `Switching (${Math.ceil(snapshot.player.walkingRemainingSec)}s)`
                  : snapshot.player.state === 'BEING_SERVED'
                    ? `Serving at ${snapshot.player.counterId} (${Math.ceil(snapshot.player.serviceRemainingSec)}s)`
                    : `Waiting · Counter ${snapshot.player.counterId} (#${snapshot.player.queuePosition ?? 1})`}
          </span>

          <div className="h-4 w-px bg-[#F1EEE5]/15" />

          {/* Patience Meter */}
          <div className="flex items-center gap-2.5">
            <span className="text-[#8C929B]">Patience</span>
            <div className="w-20 h-2 bg-[#242C36] overflow-hidden rounded-[2px]">
              <div
                className="h-full transition-all duration-200"
                style={{
                  width: `${patiencePct}%`,
                  backgroundColor:
                    patiencePct < 30
                      ? '#DF725D'
                      : patiencePct < 60
                        ? '#E8A84A'
                        : '#C8E66B',
                }}
              />
            </div>
            <span
              className={`tabular-nums font-bold ${
                patiencePct < 30
                  ? 'text-[#DF725D]'
                  : patiencePct < 60
                    ? 'text-[#E8A84A]'
                    : 'text-[#F1EEE5]'
              }`}
            >
              {patiencePct}
            </span>
          </div>
        </div>

        {showHints && (
          <div className="hidden md:block font-mono-stat text-[11px] text-[#C8C4B8] bg-[#171C24]/82 border border-[#F1EEE5]/10 px-3 py-1.5 rounded-sm">
            Keys: 1 / 2 / 3 inspect · P pause · {level.tips[0]}
          </div>
        )}
      </footer>

      {/* PAUSE OVERLAY */}
      <AnimatePresence>
        {isPaused && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 bg-[#171C24]/80 backdrop-blur-[2px] flex items-center justify-center p-6"
          >
            <motion.div
              initial={{ scale: 0.96, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.96, y: 8 }}
              className="w-full max-w-sm bg-[#242C36] border border-[#F1EEE5]/16 p-7 rounded-sm"
            >
              <div className="font-mono-stat text-xs text-[#C8E66B]">
                Simulation Frozen · {formatClock(snapshot.remainingTimeSec)} left
              </div>
              <h2 className="font-display font-bold text-2xl text-[#F1EEE5] mt-1.5">
                Paused
              </h2>
              <p className="text-sm text-[#C8C4B8] mt-1">
                {level.title}
              </p>

              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  onClick={() => {
                    setPaused(false);
                    AudioSystem.play('click');
                  }}
                  className="flex items-center justify-center gap-2 w-full py-3 bg-[#C8E66B] text-[#171C24] font-display font-bold text-sm rounded-sm hover:bg-[#d7f086] cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Resume
                </button>
                <button
                  onClick={() => {
                    AudioSystem.play('join');
                    restartLevel();
                  }}
                  className="flex items-center justify-center gap-2 w-full py-2.5 bg-[#171C24] text-[#F1EEE5] border border-[#F1EEE5]/15 font-display font-semibold text-sm rounded-sm hover:border-[#F1EEE5]/35 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restart Shift
                </button>
                <button
                  onClick={() => {
                    AudioSystem.play('click');
                    navigate('settings');
                  }}
                  className="flex items-center justify-center gap-2 w-full py-2.5 bg-transparent text-[#C8C4B8] border border-[#F1EEE5]/12 font-display font-medium text-sm rounded-sm hover:text-[#F1EEE5] cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Settings
                </button>
                <button
                  onClick={() => {
                    AudioSystem.play('click');
                    setPaused(false);
                    navigate('menu');
                  }}
                  className="flex items-center justify-center gap-2 w-full py-2.5 bg-transparent text-[#8C929B] font-display font-medium text-sm rounded-sm hover:text-[#F1EEE5] cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  Main Menu
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
