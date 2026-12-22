import { LevelConfig, ScoreBreakdown } from '../types';

export interface ScoreWeights {
  perTaskCompleted: number;
  timeRemainingPerSec: number;
  optimalChoiceBonus: number;
  patiencePerPoint: number;
  perSwitchPenalty: number;
  waitTimePenaltyPerSec: number;
  failureFlatPenalty: number;
}

export const DEFAULT_SCORE_WEIGHTS: ScoreWeights = {
  perTaskCompleted: 450,
  timeRemainingPerSec: 0.65,
  optimalChoiceBonus: 180,
  patiencePerPoint: 3.5,
  perSwitchPenalty: 95,
  waitTimePenaltyPerSec: 0.35,
  failureFlatPenalty: 250,
};

export interface ScoreInput {
  level: LevelConfig;
  outcome: 'completed' | 'failed';
  tasksCompleted: number;
  timeRemainingSec: number;
  totalWaitTimeSec: number;
  switchCount: number;
  patienceRemaining: number;
  optimalChoices: number;
  totalChoices: number;
  weights?: ScoreWeights;
}

/**
 * Transparent, pure scoring calculation separated from rendering and UI.
 */
export function calculateScore(input: ScoreInput): ScoreBreakdown {
  const w = input.weights ?? DEFAULT_SCORE_WEIGHTS;

  const taskPoints = Math.round(input.tasksCompleted * w.perTaskCompleted);
  const timeBonus =
    input.outcome === 'completed'
      ? Math.round(Math.max(0, input.timeRemainingSec) * w.timeRemainingPerSec)
      : 0;
  const decisionAccuracyBonus = Math.round(input.optimalChoices * w.optimalChoiceBonus);
  const patienceBonus = Math.round(Math.max(0, input.patienceRemaining) * w.patiencePerPoint);
  const switchPenalty = Math.round(input.switchCount * w.perSwitchPenalty);
  const waitPenalty = Math.round(input.totalWaitTimeSec * w.waitTimePenaltyPerSec);
  const failurePenalty = input.outcome === 'failed' ? w.failureFlatPenalty : 0;

  const raw =
    taskPoints +
    timeBonus +
    decisionAccuracyBonus +
    patienceBonus -
    switchPenalty -
    waitPenalty -
    failurePenalty;

  const totalScore = Math.max(0, Math.round(raw));

  let stars: 0 | 1 | 2 | 3 = 0;
  if (input.outcome === 'completed') {
    const [s1, s2, s3] = input.level.starThresholds;
    if (totalScore >= s3) stars = 3;
    else if (totalScore >= s2) stars = 2;
    else if (totalScore >= s1) stars = 1;
    else stars = 1; // completing the level always earns at least 1 star
  }

  return {
    totalScore,
    stars,
    taskPoints,
    timeBonus,
    decisionAccuracyBonus,
    patienceBonus,
    switchPenalty,
    waitPenalty,
    failurePenalty,
    optimalChoices: input.optimalChoices,
    totalChoices: input.totalChoices,
    formulaSummary:
      'Tasks + Time Remaining + Optimal Choices + Patience − Wait Penalty − Switch Penalty',
  };
}
