export type CounterId = 'A' | 'B' | 'C';

export type ScreenId =
  | 'loading'
  | 'menu'
  | 'how_to_play'
  | 'level_select'
  | 'game'
  | 'results'
  | 'replay'
  | 'settings'
  | 'credits';

export type GameStatus = 'idle' | 'running' | 'paused' | 'completed' | 'failed';

export type FailureReason = 'deadline' | 'patience' | null;

export type NPCState =
  | 'ENTERING'
  | 'WALKING'
  | 'WAITING'
  | 'APPROACHING_COUNTER'
  | 'BEING_SERVED'
  | 'COMPLETED'
  | 'LEAVING';

export type PlayerState =
  | 'IDLE'
  | 'WALKING_TO_QUEUE'
  | 'WAITING'
  | 'APPROACHING_COUNTER'
  | 'BEING_SERVED'
  | 'SWITCHING'
  | 'COMPLETED';

export type CounterStatus = 'OPEN' | 'PAUSED' | 'DELAYED' | 'CLOSED';

export type UncertaintyLevel = 'Low' | 'Moderate' | 'High';

export type TaskType = 'verification' | 'general_admin' | 'fee_payment';

export interface CharacterAppearance {
  skinTone: string;
  hairColor: string;
  hairStyle: 'short' | 'bun' | 'parted' | 'curly' | 'bob';
  shirtColor: string;
  pantsColor: string;
  accentColor: string; // dupatta, backpack, tie, lanyard
  style: 'kurta' | 'shirt' | 'sweater' | 'blazer';
  hasGlasses: boolean;
  hasBackpack: boolean;
  hasFolder: boolean;
}

export interface TaskDefinition {
  id: string;
  title: string;
  shortLabel: string;
  description: string;
  eligibleCounters: CounterId[];
  serviceTimeMultiplier: number;
  completed: boolean;
  completedAt: number | null;
  completedAtCounter: CounterId | null;
}

export interface NPCEntity {
  id: string;
  name: string;
  appearance: CharacterAppearance;
  counterId: CounterId;
  queueIndex: number; // 0 = being served, 1+ = waiting
  baseServiceDuration: number; // simulated seconds
  remainingServiceTime: number; // simulated seconds
  patience: number; // 0..100
  state: NPCState;
  extraDelayReason: string | null;
  hasDelayed: boolean;
  enteredAt: number;
  serviceStartedAt: number | null;
  completedAt: number | null;
}

export interface CounterConfig {
  id: CounterId;
  name: string;
  shortName: string;
  specialty: string;
  avgServiceSec: number; // simulated seconds
  serviceStdDev: number; // simulated seconds variability
  uncertainty: UncertaintyLevel;
  accentHex: string;
  clerkName: string;
  clerkAppearance: CharacterAppearance;
  initialQueueCount: number;
  eligibleTasks: string[]; // task ids
  badgeHint: string;
}

export interface WaitEstimate {
  counterId: CounterId;
  expectedWaitSec: number;
  estimatedCompletionSec: number;
  uncertainty: UncertaintyLevel;
  confidenceLabel: string;
  customersAhead: number;
  currentRemainingSec: number;
  queuePenaltySec: number;
  isAvailable: boolean;
  pauseRemainingSec: number;
  basisText: string;
}

export interface CounterState {
  id: CounterId;
  config: CounterConfig;
  status: CounterStatus;
  pauseRemainingSec: number;
  pauseReason: string | null;
  currentCustomerId: string | null; // NPC id or 'PLAYER'
  queue: string[]; // ordered IDs of WAITING customers (excluding currentCustomerId)
  totalServed: number;
  totalDelayEvents: number;
  recentServiceDurations: number[];
  estimate: WaitEstimate;
}

export type SimEventType =
  | 'COUNTER_PAUSED'
  | 'COUNTER_RESUMED'
  | 'SERVICE_DELAY'
  | 'ARRIVAL_BURST'
  | 'FAST_TRACK'
  | 'DOC_ISSUE';

export interface ScheduledEvent {
  id: string;
  triggerTimeSec: number; // simulated elapsed seconds
  type: SimEventType;
  counterId?: CounterId;
  durationSec?: number;
  count?: number;
  title: string;
  description: string;
  triggered?: boolean;
}

export interface ActiveEventNotice {
  id: string;
  type: SimEventType;
  counterId?: CounterId;
  title: string;
  description: string;
  timestampSec: number;
  expiresAtSec: number;
}

export interface CounterSnapshotAtDecision {
  counterId: CounterId;
  queueLength: number; // waiting + (current?1:0)
  waitingCount: number;
  hasCurrent: boolean;
  status: CounterStatus;
  avgServiceSec: number;
  estimatedWaitSec: number;
  uncertainty: UncertaintyLevel;
  isEligible: boolean;
}

export type DecisionActionType =
  | 'JOIN_QUEUE'
  | 'SWITCH_QUEUE'
  | 'TASK_COMPLETED'
  | 'LEAVE_QUEUE';

export interface DecisionRecord {
  id: string;
  timestampSec: number;
  remainingTimeSec: number;
  action: DecisionActionType;
  taskId: string | null;
  fromCounterId: CounterId | null;
  toCounterId: CounterId | null;
  switchingPenaltySec: number;
  estimatedWaitAtChoiceSec: number;
  bestAlternativeCounterId: CounterId | null;
  bestAlternativeEstimatedWaitSec: number;
  bestAlternativeReason: string;
  shortestCounterId: CounterId | null;
  shortestCounterWaitSec: number;
  snapshots: CounterSnapshotAtDecision[];
  wasOptimalAtMoment: boolean;
  actualWaitSec?: number;
  note: string;
}

export interface TimelineEntry {
  id: string;
  timestampSec: number;
  category: 'player' | 'event' | 'service' | 'queue';
  counterId?: CounterId;
  title: string;
  detail: string;
  severity: 'normal' | 'positive' | 'warning' | 'alert';
}

export interface PlayerStateSnapshot {
  state: PlayerState;
  counterId: CounterId | null;
  targetCounterId: CounterId | null;
  queuePosition: number | null; // 0 = being served, 1 = next in line, etc.
  patience: number; // 0..100
  currentTaskId: string | null;
  switchCooldownSec: number;
  walkingRemainingSec: number;
  serviceRemainingSec: number;
  serviceTotalSec: number;
  totalWaitTimeSec: number;
  totalServiceTimeSec: number;
  totalSwitchingTimeLostSec: number;
  switchCount: number;
  activeSegmentStartSec: number | null;
}

export interface ScoreBreakdown {
  totalScore: number;
  stars: 0 | 1 | 2 | 3;
  taskPoints: number;
  timeBonus: number;
  decisionAccuracyBonus: number;
  patienceBonus: number;
  switchPenalty: number;
  waitPenalty: number;
  failurePenalty: number;
  optimalChoices: number;
  totalChoices: number;
  formulaSummary: string;
}

export interface ReplaySummary {
  levelId: number;
  levelTitle: string;
  seed: number;
  outcome: 'completed' | 'failed';
  failureReason: FailureReason;
  totalSimDurationSec: number;
  elapsedTimeSec: number;
  timeRemainingSec: number;
  totalWaitTimeSec: number;
  totalServiceTimeSec: number;
  totalSwitchingTimeLostSec: number;
  switchCount: number;
  patienceRemaining: number;
  tasksCompleted: number;
  tasksTotal: number;
  initialSnapshots: CounterSnapshotAtDecision[];
  decisions: DecisionRecord[];
  timeline: TimelineEntry[];
  eventsOccurred: ActiveEventNotice[];
  bestDecision: DecisionRecord | null;
  costliestMistake: DecisionRecord | null;
  totalPotentialTimeSavedSec: number;
  takeawayText: string;
  score: ScoreBreakdown;
}

export interface LevelConfig {
  id: number;
  code: string;
  title: string;
  subtitle: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  seed: number;
  totalTimeSec: number; // simulated seconds (e.g. 1200 = 20 min)
  simSecondsPerRealSecond: number; // e.g. 8 sim-sec per 1 real-sec
  switchingPenaltyBaseSec: number; // travel + re-queue penalty
  patienceDrainPerSimSec: number; // drain while waiting
  patienceDrainDelayedMultiplier: number;
  arrivalIntervalSec: [number, number]; // [min, max] simulated sec between new NPCs
  maxQueueCapacity: number;
  description: string;
  lessonSummary: string;
  starThresholds: [number, number, number]; // 1, 2, 3 star scores
  counters: CounterConfig[];
  tasks: Omit<TaskDefinition, 'completed' | 'completedAt' | 'completedAtCounter'>[];
  events: ScheduledEvent[];
  tips: string[];
}

export interface LevelProgressRecord {
  unlocked: boolean;
  completed: boolean;
  bestScore: number;
  bestStars: 0 | 1 | 2 | 3;
  bestTimeRemainingSec: number;
  attempts: number;
}

export interface SettingsState {
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  defaultSimSpeed: 1 | 2 | 4;
  reducedMotion: boolean;
  showHints: boolean;
}

export interface SimulationSnapshot {
  levelId: number;
  seed: number;
  status: GameStatus;
  failureReason: FailureReason;
  elapsedTimeSec: number;
  remainingTimeSec: number;
  totalTimeSec: number;
  simSpeed: 1 | 2 | 4;
  counters: Record<CounterId, CounterState>;
  npcs: Record<string, NPCEntity>;
  player: PlayerStateSnapshot;
  tasks: TaskDefinition[];
  activeNotices: ActiveEventNotice[];
  recentDecisionCount: number;
  liveScore: number;
  eventsTriggered: number;
}
