import {
  ActiveEventNotice,
  CounterId,
  CounterSnapshotAtDecision,
  DecisionActionType,
  DecisionRecord,
  FailureReason,
  LevelConfig,
  ReplaySummary,
  ScoreBreakdown,
  TimelineEntry,
} from '../types';
import { formatDurationShort } from '../../utils/formatting';

export class DecisionLogger {
  private initialSnapshots: CounterSnapshotAtDecision[] = [];
  private decisions: DecisionRecord[] = [];
  private timeline: TimelineEntry[] = [];
  private eventsOccurred: ActiveEventNotice[] = [];
  private seq = 0;

  reset(): void {
    this.initialSnapshots = [];
    this.decisions = [];
    this.timeline = [];
    this.eventsOccurred = [];
    this.seq = 0;
  }

  setInitialSnapshots(snapshots: CounterSnapshotAtDecision[]): void {
    this.initialSnapshots = snapshots.map((s) => ({ ...s }));
  }

  recordEvent(notice: ActiveEventNotice): void {
    this.eventsOccurred.push({ ...notice });
    this.timeline.push({
      id: `tl_${++this.seq}`,
      timestampSec: notice.timestampSec,
      category: 'event',
      counterId: notice.counterId,
      title: notice.title,
      detail: notice.description,
      severity:
        notice.type === 'FAST_TRACK' || notice.type === 'COUNTER_RESUMED'
          ? 'positive'
          : notice.type === 'COUNTER_PAUSED'
            ? 'alert'
            : 'warning',
    });
  }

  recordTimeline(
    timestampSec: number,
    category: TimelineEntry['category'],
    title: string,
    detail: string,
    severity: TimelineEntry['severity'] = 'normal',
    counterId?: CounterId
  ): void {
    this.timeline.push({
      id: `tl_${++this.seq}`,
      timestampSec,
      category,
      counterId,
      title,
      detail,
      severity,
    });
  }

  /**
   * Logs a player decision using STRICTLY the snapshots visible at that exact moment.
   * Never peeks at future events or unrevealed service durations.
   */
  recordDecision(params: {
    timestampSec: number;
    remainingTimeSec: number;
    action: DecisionActionType;
    taskId: string | null;
    fromCounterId: CounterId | null;
    toCounterId: CounterId | null;
    switchingPenaltySec: number;
    snapshots: CounterSnapshotAtDecision[];
  }): DecisionRecord {
    const eligible = params.snapshots.filter((s) => s.isEligible && s.status !== 'CLOSED');

    const chosenSnap = params.toCounterId
      ? params.snapshots.find((s) => s.counterId === params.toCounterId) ?? null
      : null;

    // Best alternative STRICTLY based on current ETA (plus switching cost if leaving current queue)
    const rankedByEta = [...eligible].sort((a, b) => a.estimatedWaitSec - b.estimatedWaitSec);
    const bestSnap = rankedByEta[0] ?? null;

    // Shortest raw queue length (to teach shortest != fastest)
    const rankedByLen = [...eligible].sort((a, b) => a.queueLength - b.queueLength);
    const shortestSnap = rankedByLen[0] ?? null;

    const chosenWait = chosenSnap
      ? chosenSnap.estimatedWaitSec + (params.action === 'SWITCH_QUEUE' ? params.switchingPenaltySec : 0)
      : 0;

    // If switching, compare staying at fromCounter vs going to toCounter
    const fromSnap = params.fromCounterId
      ? params.snapshots.find((s) => s.counterId === params.fromCounterId) ?? null
      : null;

    const bestAltWait = bestSnap ? bestSnap.estimatedWaitSec : chosenWait;
    const isOptimal =
      params.action === 'JOIN_QUEUE'
        ? chosenSnap !== null && bestSnap !== null && chosenSnap.estimatedWaitSec <= bestSnap.estimatedWaitSec + 8
        : params.action === 'SWITCH_QUEUE'
          ? chosenSnap !== null &&
            fromSnap !== null &&
            chosenWait + 5 < fromSnap.estimatedWaitSec
          : true;

    let reason = '';
    if (bestSnap && chosenSnap) {
      if (bestSnap.counterId === chosenSnap.counterId) {
        reason = `Counter ${bestSnap.counterId} already had the lowest estimated wait (${formatDurationShort(bestSnap.estimatedWaitSec)}) based on speed × queue depth.`;
      } else if (shortestSnap && chosenSnap.counterId === shortestSnap.counterId && bestSnap.queueLength > shortestSnap.queueLength) {
        reason = `Counter ${shortestSnap.counterId} had fewer people (${shortestSnap.queueLength}), but Counter ${bestSnap.counterId}'s faster clerk (${bestSnap.avgServiceSec}s avg vs ${chosenSnap.avgServiceSec}s) projected a shorter wait.`;
      } else {
        reason = `Counter ${bestSnap.counterId} had an estimated wait of ${formatDurationShort(bestSnap.estimatedWaitSec)} vs ${formatDurationShort(chosenSnap.estimatedWaitSec)} at Counter ${chosenSnap.counterId}.`;
      }
    } else if (params.action === 'TASK_COMPLETED') {
      reason = 'Task stamped and completed.';
    }

    const record: DecisionRecord = {
      id: `dec_${++this.seq}`,
      timestampSec: params.timestampSec,
      remainingTimeSec: params.remainingTimeSec,
      action: params.action,
      taskId: params.taskId,
      fromCounterId: params.fromCounterId,
      toCounterId: params.toCounterId,
      switchingPenaltySec: params.switchingPenaltySec,
      estimatedWaitAtChoiceSec: chosenWait,
      bestAlternativeCounterId: bestSnap ? bestSnap.counterId : null,
      bestAlternativeEstimatedWaitSec: bestAltWait,
      bestAlternativeReason: reason,
      shortestCounterId: shortestSnap ? shortestSnap.counterId : null,
      shortestCounterWaitSec: shortestSnap ? shortestSnap.estimatedWaitSec : 0,
      snapshots: params.snapshots.map((s) => ({ ...s })),
      wasOptimalAtMoment: isOptimal,
      note:
        params.action === 'SWITCH_QUEUE'
          ? `Switched from ${params.fromCounterId} to ${params.toCounterId} (−${formatDurationShort(params.switchingPenaltySec)} travel)`
          : params.action === 'JOIN_QUEUE'
            ? `Joined Counter ${params.toCounterId} (${chosenSnap?.queueLength ?? 0} ahead · est. ${formatDurationShort(chosenSnap?.estimatedWaitSec ?? 0)})`
            : params.action === 'TASK_COMPLETED'
              ? `Completed task at Counter ${params.toCounterId}`
              : `Left Counter ${params.fromCounterId}`,
    };

    this.decisions.push(record);

    if (params.action !== 'LEAVE_QUEUE') {
      this.timeline.push({
        id: `tl_${++this.seq}`,
        timestampSec: params.timestampSec,
        category: 'player',
        counterId: params.toCounterId ?? params.fromCounterId ?? undefined,
        title:
          params.action === 'JOIN_QUEUE'
            ? `Joined Counter ${params.toCounterId}`
            : params.action === 'SWITCH_QUEUE'
              ? `Switched ${params.fromCounterId} → ${params.toCounterId}`
              : `Task Completed (${params.toCounterId})`,
        detail: record.note,
        severity:
          params.action === 'TASK_COMPLETED'
            ? 'positive'
            : isOptimal
              ? 'normal'
              : 'warning',
      });
    }

    return record;
  }

  /** Attaches the actual observed wait duration to the most recent active queue choice */
  annotateLastQueueActualWait(actualWaitSec: number): void {
    for (let i = this.decisions.length - 1; i >= 0; i--) {
      const d = this.decisions[i];
      if (d.action === 'JOIN_QUEUE' || d.action === 'SWITCH_QUEUE') {
        d.actualWaitSec = actualWaitSec;
        break;
      }
    }
  }

  getDecisions(): DecisionRecord[] {
    return this.decisions;
  }

  getOptimalChoiceCounts(): { optimal: number; total: number } {
    const evaluated = this.decisions.filter(
      (d) => d.action === 'JOIN_QUEUE' || d.action === 'SWITCH_QUEUE'
    );
    const optimal = evaluated.filter((d) => d.wasOptimalAtMoment).length;
    return { optimal, total: evaluated.length };
  }

  buildSummary(params: {
    level: LevelConfig;
    outcome: 'completed' | 'failed';
    failureReason: FailureReason;
    elapsedTimeSec: number;
    timeRemainingSec: number;
    totalWaitTimeSec: number;
    totalServiceTimeSec: number;
    totalSwitchingTimeLostSec: number;
    switchCount: number;
    patienceRemaining: number;
    tasksCompleted: number;
    tasksTotal: number;
    score: ScoreBreakdown;
  }): ReplaySummary {
    const choiceDecisions = this.decisions.filter(
      (d) => d.action === 'JOIN_QUEUE' || d.action === 'SWITCH_QUEUE'
    );

    let totalPotentialTimeSavedSec = 0;
    let costliestMistake: DecisionRecord | null = null;
    let maxGap = 0;
    let bestDecision: DecisionRecord | null = null;

    for (const d of choiceDecisions) {
      const gap = Math.max(0, d.estimatedWaitAtChoiceSec - d.bestAlternativeEstimatedWaitSec);
      totalPotentialTimeSavedSec += gap;
      if (gap > maxGap && !d.wasOptimalAtMoment) {
        maxGap = gap;
        costliestMistake = d;
      }
      if (!bestDecision && d.wasOptimalAtMoment) {
        bestDecision = d;
      }
    }

    if (!bestDecision && choiceDecisions.length > 0) {
      bestDecision = [...choiceDecisions].sort(
        (a, b) =>
          (a.estimatedWaitAtChoiceSec - a.bestAlternativeEstimatedWaitSec) -
          (b.estimatedWaitAtChoiceSec - b.bestAlternativeEstimatedWaitSec)
      )[0];
    }

    let takeawayText = '';
    if (costliestMistake && maxGap >= 15) {
      takeawayText = `Choosing a queue based on estimated wait time (service speed × people ahead) instead of appearance could have saved you ${formatDurationShort(totalPotentialTimeSavedSec)} on your run.`;
    } else if (params.switchCount > 1 && params.totalSwitchingTimeLostSec > 0) {
      takeawayText = `You made strong counter choices, though ${params.switchCount} queue switches cost ${formatDurationShort(params.totalSwitchingTimeLostSec)} in walking penalties. Only switch when the savings clearly exceed the walk cost.`;
    } else if (params.outcome === 'completed') {
      takeawayText = `Sharp queue intuition. You evaluated actual service speeds against queue depth and finished with ${formatDurationShort(params.timeRemainingSec)} to spare.`;
    } else {
      takeawayText = `Time ran out before all errands cleared. Watching clerk speeds early and avoiding costly switches will keep you ahead of the deadline.`;
    }

    return {
      levelId: params.level.id,
      levelTitle: params.level.title,
      seed: params.level.seed,
      outcome: params.outcome,
      failureReason: params.failureReason,
      totalSimDurationSec: params.level.totalTimeSec,
      elapsedTimeSec: params.elapsedTimeSec,
      timeRemainingSec: params.timeRemainingSec,
      totalWaitTimeSec: params.totalWaitTimeSec,
      totalServiceTimeSec: params.totalServiceTimeSec,
      totalSwitchingTimeLostSec: params.totalSwitchingTimeLostSec,
      switchCount: params.switchCount,
      patienceRemaining: params.patienceRemaining,
      tasksCompleted: params.tasksCompleted,
      tasksTotal: params.tasksTotal,
      initialSnapshots: this.initialSnapshots,
      decisions: this.decisions,
      timeline: [...this.timeline].sort((a, b) => a.timestampSec - b.timestampSec),
      eventsOccurred: this.eventsOccurred,
      bestDecision,
      costliestMistake,
      totalPotentialTimeSavedSec,
      takeawayText,
      score: params.score,
    };
  }
}
