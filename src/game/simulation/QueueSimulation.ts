import {
  ActiveEventNotice,
  CounterId,
  CounterSnapshotAtDecision,
  CounterState,
  FailureReason,
  GameStatus,
  LevelConfig,
  NPCEntity,
  PlayerStateSnapshot,
  ReplaySummary,
  ScheduledEvent,
  SimulationSnapshot,
  TaskDefinition,
} from '../types';
import { SeededRNG } from '../../utils/rng';
import { generateNPCProfile } from '../data/characters';
import { calculateWaitEstimate } from './WaitingTimeEstimator';
import { calculatePlayerServiceDuration, sampleServiceDuration } from './ServiceEngine';
import { DecisionLogger } from './DecisionLogger';
import { calculateScore } from './ScoreCalculator';
import { clamp, formatDurationShort } from '../../utils/formatting';

export type SimCallbackEvent =
  | { type: 'NPC_ARRIVED'; npcId: string; counterId: CounterId }
  | { type: 'NPC_ADVANCED'; npcId: string; counterId: CounterId; newIndex: number }
  | { type: 'NPC_COMPLETED'; npcId: string; counterId: CounterId }
  | { type: 'PLAYER_JOINED'; counterId: CounterId; isSwitch: boolean; penaltySec: number }
  | { type: 'PLAYER_STARTED_SERVICE'; counterId: CounterId }
  | { type: 'PLAYER_TASK_COMPLETED'; counterId: CounterId; taskTitle: string }
  | { type: 'COUNTER_EVENT'; notice: ActiveEventNotice }
  | { type: 'LEVEL_COMPLETED'; summary: ReplaySummary }
  | { type: 'LEVEL_FAILED'; summary: ReplaySummary };

const COUNTER_IDS: CounterId[] = ['A', 'B', 'C'];

export class QueueSimulation {
  private level: LevelConfig;
  private rng: SeededRNG;
  private status: GameStatus = 'idle';
  private failureReason: FailureReason = null;
  private elapsedTimeSec = 0;
  private simSpeed: 1 | 2 | 4 = 1;
  private npcSeq = 0;
  private nextArrivalSec = 0;
  private scheduledEvents: ScheduledEvent[] = [];
  private activeNotices: ActiveEventNotice[] = [];
  private counters: Record<CounterId, CounterState>;
  private npcs: Record<string, NPCEntity> = {};
  private tasks: TaskDefinition[] = [];
  private player: PlayerStateSnapshot;
  private decisionLogger = new DecisionLogger();
  private listeners = new Set<(event: SimCallbackEvent) => void>();
  private lastSummary: ReplaySummary | null = null;
  private eventsTriggeredCount = 0;
  private isAmbientDemo = false;

  constructor(level: LevelConfig, options?: { ambientDemo?: boolean }) {
    this.level = level;
    this.isAmbientDemo = options?.ambientDemo ?? false;
    this.rng = new SeededRNG(level.seed);
    this.counters = this.createEmptyCounters();
    this.player = this.createInitialPlayer();
    this.reset();
  }

  onEvent(cb: (event: SimCallbackEvent) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit(event: SimCallbackEvent): void {
    this.listeners.forEach((cb) => cb(event));
  }

  private createEmptyCounters(): Record<CounterId, CounterState> {
    const result = {} as Record<CounterId, CounterState>;
    for (const cfg of this.level.counters) {
      result[cfg.id] = {
        id: cfg.id,
        config: cfg,
        status: 'OPEN',
        pauseRemainingSec: 0,
        pauseReason: null,
        currentCustomerId: null,
        queue: [],
        totalServed: 0,
        totalDelayEvents: 0,
        recentServiceDurations: [cfg.avgServiceSec],
        estimate: calculateWaitEstimate({
          counter: cfg,
          status: 'OPEN',
          pauseRemainingSec: 0,
          hasCurrentCustomer: false,
          currentCustomerRemainingSec: 0,
          waitingCustomersAhead: 0,
          elapsedTimeSec: 0,
        }),
      };
    }
    return result;
  }

  private createInitialPlayer(): PlayerStateSnapshot {
    return {
      state: 'IDLE',
      counterId: null,
      targetCounterId: null,
      queuePosition: null,
      patience: 100,
      currentTaskId: null,
      switchCooldownSec: 0,
      walkingRemainingSec: 0,
      serviceRemainingSec: 0,
      serviceTotalSec: 0,
      totalWaitTimeSec: 0,
      totalServiceTimeSec: 0,
      totalSwitchingTimeLostSec: 0,
      switchCount: 0,
      activeSegmentStartSec: null,
    };
  }

  loadLevel(level: LevelConfig): void {
    this.level = level;
    this.reset();
  }

  reset(): void {
    this.rng = new SeededRNG(this.level.seed);
    this.status = 'idle';
    this.failureReason = null;
    this.elapsedTimeSec = 0;
    this.npcSeq = 0;
    this.eventsTriggeredCount = 0;
    this.lastSummary = null;
    this.npcs = {};
    this.activeNotices = [];
    this.decisionLogger.reset();
    this.scheduledEvents = this.level.events.map((e) => ({ ...e, triggered: false }));
    this.tasks = this.level.tasks.map((t) => ({
      ...t,
      completed: false,
      completedAt: null,
      completedAtCounter: null,
    }));
    this.counters = this.createEmptyCounters();
    this.player = this.createInitialPlayer();
    this.player.currentTaskId = this.tasks[0]?.id ?? null;

    // Seed initial office queues deterministically
    for (const cfg of this.level.counters) {
      const count = cfg.initialQueueCount;
      for (let i = 0; i < count; i++) {
        const npc = this.spawnNPC(cfg.id, i === 0);
        if (i === 0) {
          // Vary remaining progress slightly on initial serving customer so the office feels alive
          const progressFrac = this.rng.range(0.18, 0.55);
          npc.remainingServiceTime = Math.max(8, Math.round(npc.baseServiceDuration * (1 - progressFrac)));
          npc.serviceStartedAt = 0;
          npc.state = 'BEING_SERVED';
          this.counters[cfg.id].currentCustomerId = npc.id;
        } else {
          npc.state = 'WAITING';
          this.counters[cfg.id].queue.push(npc.id);
        }
      }
      this.reindexQueue(cfg.id);
    }

    this.recomputeAllEstimates();
    this.decisionLogger.setInitialSnapshots(this.captureCounterSnapshots());
    this.scheduleNextArrival();
  }

  private spawnNPC(counterId: CounterId, isInitialHead = false): NPCEntity {
    const id = `npc_${++this.npcSeq}`;
    const profile = generateNPCProfile(this.rng, this.npcSeq);
    const counter = this.counters[counterId];
    const duration = sampleServiceDuration(counter.config, this.rng);
    const npc: NPCEntity = {
      id,
      name: profile.name,
      appearance: profile.appearance,
      counterId,
      queueIndex: isInitialHead ? 0 : counter.queue.length + (counter.currentCustomerId ? 1 : 0),
      baseServiceDuration: duration,
      remainingServiceTime: duration,
      patience: 100,
      state: isInitialHead ? 'BEING_SERVED' : 'ENTERING',
      extraDelayReason: null,
      hasDelayed: false,
      enteredAt: this.elapsedTimeSec,
      serviceStartedAt: isInitialHead ? 0 : null,
      completedAt: null,
    };
    this.npcs[id] = npc;
    return npc;
  }

  private scheduleNextArrival(): void {
    const [minA, maxA] = this.level.arrivalIntervalSec;
    this.nextArrivalSec = this.elapsedTimeSec + this.rng.range(minA, maxA);
  }

  start(): void {
    if (this.status === 'idle' || this.status === 'paused') {
      this.status = 'running';
    }
  }

  pause(): void {
    if (this.status === 'running') {
      this.status = 'paused';
    }
  }

  resume(): void {
    if (this.status === 'paused') {
      this.status = 'running';
    }
  }

  setSimSpeed(speed: 1 | 2 | 4): void {
    this.simSpeed = speed;
  }

  getSimSpeed(): 1 | 2 | 4 {
    return this.simSpeed;
  }

  getActiveTask(): TaskDefinition | null {
    return this.tasks.find((t) => !t.completed) ?? null;
  }

  isCounterEligibleForActiveTask(counterId: CounterId): boolean {
    const task = this.getActiveTask();
    if (!task) return false;
    return task.eligibleCounters.includes(counterId);
  }

  /**
   * Player requests to join a counter queue (or switch from current queue).
   * Enforces eligibility, no-duplicate positioning, and real switching penalties.
   */
  playerJoinOrSwitchQueue(targetCounterId: CounterId): {
    ok: boolean;
    reason?: string;
    isSwitch?: boolean;
  } {
    if (this.isAmbientDemo) return { ok: false, reason: 'Preview mode' };
    if (this.status !== 'running' && this.status !== 'idle') {
      return { ok: false, reason: 'Simulation is not active' };
    }
    if (this.player.state === 'BEING_SERVED') {
      return { ok: false, reason: 'Currently being served at the desk!' };
    }
    if (this.player.state === 'COMPLETED') {
      return { ok: false, reason: 'All tasks already completed.' };
    }

    const activeTask = this.getActiveTask();
    if (!activeTask) {
      return { ok: false, reason: 'No remaining tasks.' };
    }
    if (!activeTask.eligibleCounters.includes(targetCounterId)) {
      return {
        ok: false,
        reason: `Counter ${targetCounterId} does not process ${activeTask.shortLabel}.`,
      };
    }

    const targetCounter = this.counters[targetCounterId];
    if (targetCounter.status === 'CLOSED') {
      return { ok: false, reason: `Counter ${targetCounterId} is closed.` };
    }

    if (
      this.player.counterId === targetCounterId &&
      (this.player.state === 'WAITING' || this.player.state === 'WALKING_TO_QUEUE')
    ) {
      return { ok: false, reason: `Already in Counter ${targetCounterId}.` };
    }

    // Start simulation automatically on first join if idle
    if (this.status === 'idle') {
      this.status = 'running';
    }

    const isSwitch = this.player.counterId !== null && this.player.counterId !== targetCounterId;
    const fromCounterId = this.player.counterId;
    const penaltySec = isSwitch ? this.level.switchingPenaltyBaseSec : 0;

    // Annotate actual wait spent in the previous queue before leaving it
    if (isSwitch && this.player.activeSegmentStartSec !== null) {
      this.decisionLogger.annotateLastQueueActualWait(
        this.elapsedTimeSec - this.player.activeSegmentStartSec
      );
    }

    // Capture snapshots BEFORE player joins target queue (strictly what player sees!)
    this.recomputeAllEstimates();
    const snapshots = this.captureCounterSnapshots();

    // Remove player from previous queue cleanly (invariant: never occupy two queues!)
    if (fromCounterId) {
      this.removePlayerFromCounter(fromCounterId);
    }

    // Record the decision
    this.decisionLogger.recordDecision({
      timestampSec: this.elapsedTimeSec,
      remainingTimeSec: Math.max(0, this.level.totalTimeSec - this.elapsedTimeSec),
      action: isSwitch ? 'SWITCH_QUEUE' : 'JOIN_QUEUE',
      taskId: activeTask.id,
      fromCounterId,
      toCounterId: targetCounterId,
      switchingPenaltySec: penaltySec,
      snapshots,
    });

    this.player.targetCounterId = targetCounterId;
    this.player.counterId = targetCounterId;
    this.player.activeSegmentStartSec = this.elapsedTimeSec;

    if (isSwitch) {
      this.player.switchCount += 1;
      this.player.totalSwitchingTimeLostSec += penaltySec;
      this.player.walkingRemainingSec = penaltySec;
      this.player.state = 'SWITCHING';
      // Small patience dip for frustrating backtrack
      this.player.patience = clamp(this.player.patience - 4, 0, 100);
    } else {
      // Short initial walk from lobby to queue
      this.player.walkingRemainingSec = 4;
      this.player.state = 'WALKING_TO_QUEUE';
    }

    // Add player at the END of the chosen queue (or directly to counter if empty and open!)
    if (targetCounter.currentCustomerId === null && targetCounter.queue.length === 0 && targetCounter.status === 'OPEN') {
      // Even if queue is empty, walk takes a moment before service starts when walkingRemainingSec reaches 0
      targetCounter.queue.push('PLAYER');
    } else {
      targetCounter.queue.push('PLAYER');
    }

    this.reindexQueue(targetCounterId);
    this.recomputeAllEstimates();

    this.emit({
      type: 'PLAYER_JOINED',
      counterId: targetCounterId,
      isSwitch,
      penaltySec,
    });

    return { ok: true, isSwitch };
  }

  playerLeaveQueue(): boolean {
    if (!this.player.counterId || this.player.state === 'BEING_SERVED') return false;
    const fromId = this.player.counterId;

    if (this.player.activeSegmentStartSec !== null) {
      this.decisionLogger.annotateLastQueueActualWait(
        this.elapsedTimeSec - this.player.activeSegmentStartSec
      );
    }

    this.decisionLogger.recordDecision({
      timestampSec: this.elapsedTimeSec,
      remainingTimeSec: Math.max(0, this.level.totalTimeSec - this.elapsedTimeSec),
      action: 'LEAVE_QUEUE',
      taskId: this.player.currentTaskId,
      fromCounterId: fromId,
      toCounterId: null,
      switchingPenaltySec: 0,
      snapshots: this.captureCounterSnapshots(),
    });

    this.removePlayerFromCounter(fromId);
    this.player.counterId = null;
    this.player.targetCounterId = null;
    this.player.queuePosition = null;
    this.player.state = 'IDLE';
    this.player.walkingRemainingSec = 0;
    this.player.activeSegmentStartSec = null;
    this.recomputeAllEstimates();
    return true;
  }

  private removePlayerFromCounter(counterId: CounterId): void {
    const counter = this.counters[counterId];
    counter.queue = counter.queue.filter((id) => id !== 'PLAYER');
    if (counter.currentCustomerId === 'PLAYER') {
      counter.currentCustomerId = null;
    }
    this.reindexQueue(counterId);
  }

  private reindexQueue(counterId: CounterId): void {
    const counter = this.counters[counterId];
    if (counter.currentCustomerId) {
      if (counter.currentCustomerId === 'PLAYER') {
        this.player.queuePosition = 0;
      } else {
        const head = this.npcs[counter.currentCustomerId];
        if (head) head.queueIndex = 0;
      }
    }

    // Remove any stale NPC references and preserve uniqueness
    const seen = new Set<string>();
    if (counter.currentCustomerId) seen.add(counter.currentCustomerId);

    const cleanQueue: string[] = [];
    for (const id of counter.queue) {
      if (seen.has(id)) continue;
      if (id !== 'PLAYER' && !this.npcs[id]) continue;
      seen.add(id);
      cleanQueue.push(id);
    }
    counter.queue = cleanQueue;

    counter.queue.forEach((id, idx) => {
      const pos = idx + 1;
      if (id === 'PLAYER') {
        this.player.queuePosition = pos;
      } else {
        const npc = this.npcs[id];
        if (npc) npc.queueIndex = pos;
      }
    });
  }

  private recomputeAllEstimates(): void {
    for (const id of COUNTER_IDS) {
      const c = this.counters[id];
      let currentRemaining = 0;
      const hasCurrent = c.currentCustomerId !== null;

      if (c.currentCustomerId === 'PLAYER') {
        currentRemaining = this.player.serviceRemainingSec;
      } else if (c.currentCustomerId) {
        const headNpc = this.npcs[c.currentCustomerId];
        currentRemaining = headNpc ? headNpc.remainingServiceTime : 0;
      }

      // If the player is inspecting a queue they are ALREADY inside, count only customers AHEAD of the player
      let waitingAhead = c.queue.length;
      if (c.currentCustomerId === 'PLAYER') {
        waitingAhead = 0;
      } else {
        const playerIdx = c.queue.indexOf('PLAYER');
        if (playerIdx >= 0) {
          waitingAhead = playerIdx;
        }
      }

      c.estimate = calculateWaitEstimate({
        counter: c.config,
        status: c.status,
        pauseRemainingSec: c.pauseRemainingSec,
        hasCurrentCustomer: hasCurrent && c.currentCustomerId !== 'PLAYER',
        currentCustomerRemainingSec: currentRemaining,
        waitingCustomersAhead: waitingAhead,
        elapsedTimeSec: this.elapsedTimeSec,
      });
    }
  }

  captureCounterSnapshots(): CounterSnapshotAtDecision[] {
    const activeTask = this.getActiveTask();
    return COUNTER_IDS.map((id) => {
      const c = this.counters[id];
      const hasCurrent = c.currentCustomerId !== null && c.currentCustomerId !== 'PLAYER';
      const waitingAhead = c.queue.filter((qid) => qid !== 'PLAYER').length;
      // Full fresh estimate for joining from the lobby
      const joinEst = calculateWaitEstimate({
        counter: c.config,
        status: c.status,
        pauseRemainingSec: c.pauseRemainingSec,
        hasCurrentCustomer: hasCurrent,
        currentCustomerRemainingSec:
          hasCurrent && c.currentCustomerId
            ? this.npcs[c.currentCustomerId]?.remainingServiceTime ?? 0
            : 0,
        waitingCustomersAhead: waitingAhead,
        elapsedTimeSec: this.elapsedTimeSec,
      });

      return {
        counterId: id,
        queueLength: (hasCurrent ? 1 : 0) + waitingAhead,
        waitingCount: waitingAhead,
        hasCurrent,
        status: c.status,
        avgServiceSec: c.config.avgServiceSec,
        estimatedWaitSec: joinEst.expectedWaitSec,
        uncertainty: c.config.uncertainty,
        isEligible: activeTask ? activeTask.eligibleCounters.includes(id) : true,
      };
    });
  }

  /**
   * Advances simulation by real elapsed seconds scaled by simSecondsPerRealSecond * simSpeed.
   * When paused or ended, does NOTHING (zero drift).
   */
  stepReal(realDeltaSec: number): void {
    if (this.status !== 'running') return;
    const clampedReal = Math.min(realDeltaSec, 0.25); // prevent tab-switch jumps
    const simDelta = clampedReal * this.level.simSecondsPerRealSecond * this.simSpeed;
    this.stepSim(simDelta);
  }

  /**
   * Direct simulated-seconds update (ideal for deterministic unit testing and frame stepping).
   */
  stepSim(simDeltaSec: number): void {
    if (this.status !== 'running' || simDeltaSec <= 0) return;

    this.elapsedTimeSec += simDeltaSec;

    // 1. Expire old UI notices
    this.activeNotices = this.activeNotices.filter((n) => n.expiresAtSec > this.elapsedTimeSec);

    // 2. Process scheduled seeded events
    this.processScheduledEvents();

    // 3. Process dynamic NPC arrivals
    if (this.elapsedTimeSec >= this.nextArrivalSec) {
      this.handleDynamicArrival();
      this.scheduleNextArrival();
    }

    // 4. Advance player walking/switching timers
    if (this.player.state === 'SWITCHING' || this.player.state === 'WALKING_TO_QUEUE') {
      this.player.walkingRemainingSec -= simDeltaSec;
      this.player.totalWaitTimeSec += this.player.state === 'WALKING_TO_QUEUE' ? simDeltaSec : 0;
      if (this.player.walkingRemainingSec <= 0) {
        this.player.walkingRemainingSec = 0;
        this.player.state = 'WAITING';
      }
    } else if (this.player.state === 'WAITING' && this.player.counterId) {
      this.player.totalWaitTimeSec += simDeltaSec;
      const counter = this.counters[this.player.counterId];
      const drainMultiplier =
        counter.status === 'PAUSED' || counter.status === 'DELAYED'
          ? this.level.patienceDrainDelayedMultiplier
          : 1;
      this.player.patience = clamp(
        this.player.patience - this.level.patienceDrainPerSimSec * drainMultiplier * simDeltaSec,
        0,
        100
      );
    }

    // 5. Advance every counter's service & queue advancement
    for (const id of COUNTER_IDS) {
      this.updateCounter(id, simDeltaSec);
    }

    // 6. Recompute pure waiting-time estimates
    this.recomputeAllEstimates();

    // 7. Ambient menu mode loops forever by keeping queues healthy
    if (this.isAmbientDemo) {
      if (this.elapsedTimeSec > this.level.totalTimeSec - 60) {
        this.elapsedTimeSec = 0;
      }
      return;
    }

    // 8. Check win / failure conditions
    const allTasksDone = this.tasks.every((t) => t.completed);
    if (allTasksDone) {
      this.completeLevel();
      return;
    }

    if (this.elapsedTimeSec >= this.level.totalTimeSec) {
      this.failLevel('deadline');
      return;
    }

    if (this.player.patience <= 0) {
      this.failLevel('patience');
      return;
    }
  }

  private processScheduledEvents(): void {
    if (this.isAmbientDemo) return;
    for (const ev of this.scheduledEvents) {
      if (ev.triggered || this.elapsedTimeSec < ev.triggerTimeSec) continue;
      ev.triggered = true;
      this.eventsTriggeredCount += 1;

      const notice: ActiveEventNotice = {
        id: ev.id,
        type: ev.type,
        counterId: ev.counterId,
        title: ev.title,
        description: ev.description,
        timestampSec: this.elapsedTimeSec,
        expiresAtSec: this.elapsedTimeSec + 95,
      };
      this.activeNotices.push(notice);
      this.decisionLogger.recordEvent(notice);

      if (ev.type === 'COUNTER_PAUSED' && ev.counterId) {
        const c = this.counters[ev.counterId];
        c.status = 'PAUSED';
        c.pauseRemainingSec = ev.durationSec ?? 75;
        c.pauseReason = ev.title;
      } else if (ev.type === 'FAST_TRACK' && ev.counterId) {
        const c = this.counters[ev.counterId];
        c.status = 'OPEN';
        c.pauseRemainingSec = 0;
        c.pauseReason = null;
      } else if ((ev.type === 'DOC_ISSUE' || ev.type === 'SERVICE_DELAY') && ev.counterId) {
        const c = this.counters[ev.counterId];
        const delayAdd = ev.durationSec ?? 60;
        c.totalDelayEvents += 1;
        if (c.currentCustomerId && c.currentCustomerId !== 'PLAYER') {
          const head = this.npcs[c.currentCustomerId];
          if (head) {
            head.remainingServiceTime += delayAdd;
            head.extraDelayReason = ev.title;
            head.hasDelayed = true;
          }
        }
        c.status = 'DELAYED';
      } else if (ev.type === 'ARRIVAL_BURST' && ev.counterId) {
        const count = ev.count ?? 2;
        const c = this.counters[ev.counterId];
        for (let i = 0; i < count; i++) {
          if (c.queue.length < this.level.maxQueueCapacity) {
            const npc = this.spawnNPC(ev.counterId);
            npc.state = 'WAITING';
            c.queue.push(npc.id);
            this.emit({ type: 'NPC_ARRIVED', npcId: npc.id, counterId: ev.counterId });
          }
        }
        this.reindexQueue(ev.counterId);
      }

      this.emit({ type: 'COUNTER_EVENT', notice });
    }
  }

  private handleDynamicArrival(): void {
    // Pick a counter with room, weighting mildly toward shorter-looking lines (just like real humans!)
    const candidates = COUNTER_IDS.filter(
      (id) => this.counters[id].queue.length < this.level.maxQueueCapacity && this.counters[id].status !== 'CLOSED'
    );
    if (candidates.length === 0) return;

    const sorted = [...candidates].sort((a, b) => {
      const lenA = this.counters[a].queue.length + (this.counters[a].currentCustomerId ? 1 : 0);
      const lenB = this.counters[b].queue.length + (this.counters[b].currentCustomerId ? 1 : 0);
      return lenA - lenB;
    });
    const chosenId = this.rng.next() < 0.6 ? sorted[0] : this.rng.pick(candidates);

    const npc = this.spawnNPC(chosenId);
    npc.state = 'WAITING';
    this.counters[chosenId].queue.push(npc.id);
    this.reindexQueue(chosenId);
    this.emit({ type: 'NPC_ARRIVED', npcId: npc.id, counterId: chosenId });
  }

  private updateCounter(counterId: CounterId, simDeltaSec: number): void {
    const counter = this.counters[counterId];

    // Handle paused counter countdown
    if (counter.status === 'PAUSED') {
      counter.pauseRemainingSec -= simDeltaSec;
      if (counter.pauseRemainingSec <= 0) {
        counter.pauseRemainingSec = 0;
        counter.status = 'OPEN';
        counter.pauseReason = null;
        const notice: ActiveEventNotice = {
          id: `resume_${counterId}_${Math.round(this.elapsedTimeSec)}`,
          type: 'COUNTER_RESUMED',
          counterId,
          title: `Counter ${counterId} reopened`,
          description: 'Service has resumed and the queue is moving again.',
          timestampSec: this.elapsedTimeSec,
          expiresAtSec: this.elapsedTimeSec + 65,
        };
        this.activeNotices.push(notice);
        this.decisionLogger.recordEvent(notice);
        this.emit({ type: 'COUNTER_EVENT', notice });
      }
      return;
    }

    // If counter has no current customer, advance the first waiting customer (who is ready to be served)
    if (!counter.currentCustomerId && counter.queue.length > 0) {
      const nextId = counter.queue[0];
      // If player is still walking/switching to the front of an empty queue, wait until they arrive!
      if (nextId === 'PLAYER' && (this.player.state === 'SWITCHING' || this.player.state === 'WALKING_TO_QUEUE')) {
        return;
      }

      counter.queue.shift();
      counter.currentCustomerId = nextId;
      this.reindexQueue(counterId);

      if (nextId === 'PLAYER') {
        const task = this.getActiveTask();
        const dur = calculatePlayerServiceDuration(
          counter.config,
          task?.serviceTimeMultiplier ?? 1
        );
        this.player.state = 'BEING_SERVED';
        this.player.serviceTotalSec = dur;
        this.player.serviceRemainingSec = dur;
        this.player.queuePosition = 0;
        this.emit({ type: 'PLAYER_STARTED_SERVICE', counterId });
      } else {
        const npc = this.npcs[nextId];
        if (npc) {
          npc.state = 'BEING_SERVED';
          npc.serviceStartedAt = this.elapsedTimeSec;
          npc.queueIndex = 0;
        }
        this.emit({ type: 'NPC_ADVANCED', npcId: nextId, counterId, newIndex: 0 });
      }
    }

    // Process active customer service
    if (counter.currentCustomerId === 'PLAYER') {
      this.player.serviceRemainingSec -= simDeltaSec;
      this.player.totalServiceTimeSec += simDeltaSec;
      if (this.player.serviceRemainingSec <= 0) {
        this.finishPlayerService(counterId);
      }
    } else if (counter.currentCustomerId) {
      const npc = this.npcs[counter.currentCustomerId];
      if (!npc) {
        counter.currentCustomerId = null;
        return;
      }
      npc.remainingServiceTime -= simDeltaSec;
      if (npc.remainingServiceTime <= 0) {
        const servedId = npc.id;
        npc.remainingServiceTime = 0;
        npc.completedAt = this.elapsedTimeSec;
        npc.state = 'LEAVING';
        counter.currentCustomerId = null;
        counter.totalServed += 1;
        counter.recentServiceDurations.push(npc.baseServiceDuration);
        if (counter.recentServiceDurations.length > 5) {
          counter.recentServiceDurations.shift();
        }
        if (counter.status === 'DELAYED') {
          counter.status = 'OPEN';
        }
        this.reindexQueue(counterId);

        if (!this.isAmbientDemo) {
          this.decisionLogger.recordTimeline(
            this.elapsedTimeSec,
            'service',
            `Counter ${counterId} served ${npc.name}`,
            `Completed in ${formatDurationShort(this.elapsedTimeSec - (npc.serviceStartedAt ?? npc.enteredAt))}`,
            'normal',
            counterId
          );
        }

        // Emit completion and remove from active tracking shortly (visual handles leaving animation)
        this.emit({ type: 'NPC_COMPLETED', npcId: servedId, counterId });
        delete this.npcs[servedId];

        // In ambient menu mode, immediately spawn a replacement visitor in the lobby so it stays lively
        if (this.isAmbientDemo && counter.queue.length < 5) {
          const fresh = this.spawnNPC(counterId);
          fresh.state = 'WAITING';
          counter.queue.push(fresh.id);
          this.reindexQueue(counterId);
        }

        // Notify remaining NPCs of smooth forward movement
        counter.queue.forEach((qid, idx) => {
          if (qid !== 'PLAYER') {
            this.emit({ type: 'NPC_ADVANCED', npcId: qid, counterId, newIndex: idx + 1 });
          }
        });
      }
    }
  }

  private finishPlayerService(counterId: CounterId): void {
    const counter = this.counters[counterId];
    counter.currentCustomerId = null;
    counter.totalServed += 1;
    if (counter.status === 'DELAYED') {
      counter.status = 'OPEN';
    }

    const activeTask = this.getActiveTask();
    if (activeTask) {
      activeTask.completed = true;
      activeTask.completedAt = this.elapsedTimeSec;
      activeTask.completedAtCounter = counterId;

      if (this.player.activeSegmentStartSec !== null) {
        this.decisionLogger.annotateLastQueueActualWait(
          this.elapsedTimeSec - this.player.activeSegmentStartSec
        );
      }

      this.decisionLogger.recordDecision({
        timestampSec: this.elapsedTimeSec,
        remainingTimeSec: Math.max(0, this.level.totalTimeSec - this.elapsedTimeSec),
        action: 'TASK_COMPLETED',
        taskId: activeTask.id,
        fromCounterId: counterId,
        toCounterId: counterId,
        switchingPenaltySec: 0,
        snapshots: this.captureCounterSnapshots(),
      });

      this.emit({
        type: 'PLAYER_TASK_COMPLETED',
        counterId,
        taskTitle: activeTask.shortLabel,
      });
    }

    const nextTask = this.getActiveTask();
    this.player.counterId = null;
    this.player.targetCounterId = null;
    this.player.queuePosition = null;
    this.player.serviceRemainingSec = 0;
    this.player.serviceTotalSec = 0;
    this.player.activeSegmentStartSec = null;

    if (nextTask) {
      this.player.currentTaskId = nextTask.id;
      this.player.state = 'IDLE';
      // Small patience relief on completing a task!
      this.player.patience = clamp(this.player.patience + 14, 0, 100);
    } else {
      this.player.currentTaskId = null;
      this.player.state = 'COMPLETED';
    }

    this.reindexQueue(counterId);
  }

  private completeLevel(): void {
    this.status = 'completed';
    const summary = this.buildFinalSummary('completed', null);
    this.lastSummary = summary;
    this.emit({ type: 'LEVEL_COMPLETED', summary });
  }

  private failLevel(reason: FailureReason): void {
    this.status = 'failed';
    this.failureReason = reason;
    const summary = this.buildFinalSummary('failed', reason);
    this.lastSummary = summary;
    this.emit({ type: 'LEVEL_FAILED', summary });
  }

  private buildFinalSummary(
    outcome: 'completed' | 'failed',
    failureReason: FailureReason
  ): ReplaySummary {
    const remainingTimeSec = Math.max(0, this.level.totalTimeSec - this.elapsedTimeSec);
    const tasksCompleted = this.tasks.filter((t) => t.completed).length;
    const { optimal, total } = this.decisionLogger.getOptimalChoiceCounts();

    const score = calculateScore({
      level: this.level,
      outcome,
      tasksCompleted,
      timeRemainingSec: remainingTimeSec,
      totalWaitTimeSec: this.player.totalWaitTimeSec,
      switchCount: this.player.switchCount,
      patienceRemaining: this.player.patience,
      optimalChoices: optimal,
      totalChoices: total,
    });

    return this.decisionLogger.buildSummary({
      level: this.level,
      outcome,
      failureReason,
      elapsedTimeSec: this.elapsedTimeSec,
      timeRemainingSec: remainingTimeSec,
      totalWaitTimeSec: this.player.totalWaitTimeSec,
      totalServiceTimeSec: this.player.totalServiceTimeSec,
      totalSwitchingTimeLostSec: this.player.totalSwitchingTimeLostSec,
      switchCount: this.player.switchCount,
      patienceRemaining: this.player.patience,
      tasksCompleted,
      tasksTotal: this.tasks.length,
      score,
    });
  }

  getLastSummary(): ReplaySummary | null {
    return this.lastSummary;
  }

  getLevel(): LevelConfig {
    return this.level;
  }

  getLiveScore(): number {
    const tasksCompleted = this.tasks.filter((t) => t.completed).length;
    const { optimal, total } = this.decisionLogger.getOptimalChoiceCounts();
    return calculateScore({
      level: this.level,
      outcome: 'completed',
      tasksCompleted,
      timeRemainingSec: 0, // exclude end-of-run time bonus from live HUD counter
      totalWaitTimeSec: this.player.totalWaitTimeSec,
      switchCount: this.player.switchCount,
      patienceRemaining: this.player.patience,
      optimalChoices: optimal,
      totalChoices: total,
    }).totalScore;
  }

  getSnapshot(): SimulationSnapshot {
    const countersCopy = {} as Record<CounterId, CounterState>;
    for (const id of COUNTER_IDS) {
      const c = this.counters[id];
      countersCopy[id] = {
        ...c,
        queue: [...c.queue],
        recentServiceDurations: [...c.recentServiceDurations],
        estimate: { ...c.estimate },
      };
    }

    const npcsCopy: Record<string, NPCEntity> = {};
    for (const [id, npc] of Object.entries(this.npcs)) {
      npcsCopy[id] = { ...npc };
    }

    return {
      levelId: this.level.id,
      seed: this.level.seed,
      status: this.status,
      failureReason: this.failureReason,
      elapsedTimeSec: this.elapsedTimeSec,
      remainingTimeSec: Math.max(0, this.level.totalTimeSec - this.elapsedTimeSec),
      totalTimeSec: this.level.totalTimeSec,
      simSpeed: this.simSpeed,
      counters: countersCopy,
      npcs: npcsCopy,
      player: { ...this.player },
      tasks: this.tasks.map((t) => ({ ...t })),
      activeNotices: this.activeNotices.map((n) => ({ ...n })),
      recentDecisionCount: this.decisionLogger.getDecisions().length,
      liveScore: this.getLiveScore(),
      eventsTriggered: this.eventsTriggeredCount,
    };
  }
}
