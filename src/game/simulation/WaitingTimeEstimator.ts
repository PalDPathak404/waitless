import { CounterConfig, CounterStatus, WaitEstimate } from '../types';

export interface WaitEstimateInput {
  counter: CounterConfig;
  status: CounterStatus;
  pauseRemainingSec: number;
  hasCurrentCustomer: boolean;
  currentCustomerRemainingSec: number;
  waitingCustomersAhead: number;
  elapsedTimeSec: number;
  switchingPenaltySec?: number;
}

/**
 * Pure, deterministic waiting-time estimation function.
 * Formula:
 *   Estimated wait = pauseRemaining
 *                  + currentRemainingServiceTime (if occupied)
 *                  + (waitingCustomersAhead * avgServiceDuration)
 *                  + optional switchingPenaltySec
 *
 * Used identically across HUD, Counter Inspector, and Decision Replay.
 */
export function calculateWaitEstimate(input: WaitEstimateInput): WaitEstimate {
  const {
    counter,
    status,
    pauseRemainingSec,
    hasCurrentCustomer,
    currentCustomerRemainingSec,
    waitingCustomersAhead,
    elapsedTimeSec,
    switchingPenaltySec = 0,
  } = input;

  const currentRem = hasCurrentCustomer ? Math.max(0, currentCustomerRemainingSec) : 0;
  const waitingAhead = Math.max(0, waitingCustomersAhead);
  const pauseRem = status === 'PAUSED' ? Math.max(0, pauseRemainingSec) : 0;
  const queuePenalty = Math.max(0, switchingPenaltySec);

  const expectedWaitSec =
    pauseRem + currentRem + waitingAhead * counter.avgServiceSec + queuePenalty;

  const customersAhead = (hasCurrentCustomer ? 1 : 0) + waitingAhead;

  const confidenceLabel =
    counter.uncertainty === 'Low'
      ? 'High confidence (±10%)'
      : counter.uncertainty === 'Moderate'
        ? 'Moderate estimate (±22%)'
        : 'High variance (±35%)';

  const parts: string[] = [];
  if (pauseRem > 0) parts.push(`paused ~${Math.round(pauseRem)}s`);
  if (hasCurrentCustomer) parts.push(`current ~${Math.round(currentRem)}s`);
  if (waitingAhead > 0) parts.push(`${waitingAhead} × ${counter.avgServiceSec}s`);
  if (queuePenalty > 0) parts.push(`+${Math.round(queuePenalty)}s switch`);

  return {
    counterId: counter.id,
    expectedWaitSec,
    estimatedCompletionSec: elapsedTimeSec + expectedWaitSec,
    uncertainty: counter.uncertainty,
    confidenceLabel,
    customersAhead,
    currentRemainingSec: currentRem,
    queuePenaltySec: queuePenalty,
    isAvailable: status !== 'CLOSED',
    pauseRemainingSec: pauseRem,
    basisText: parts.length > 0 ? parts.join(' + ') : 'No wait · Ready now',
  };
}
