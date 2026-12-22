import { CounterConfig } from '../types';
import { SeededRNG } from '../../utils/rng';

/**
 * Generates realistic, bounded, deterministic service durations
 * from a counter's configured average and standard deviation.
 */
export function sampleServiceDuration(counter: CounterConfig, rng: SeededRNG): number {
  const raw = counter.avgServiceSec + rng.normal() * counter.serviceStdDev;
  const minBound = Math.max(10, counter.avgServiceSec * 0.55);
  const maxBound = counter.avgServiceSec * 1.65;
  return Math.round(Math.max(minBound, Math.min(maxBound, raw)));
}

/**
 * Player service duration scales cleanly with the counter's clerk speed
 * and the specific task's complexity multiplier.
 */
export function calculatePlayerServiceDuration(
  counter: CounterConfig,
  taskMultiplier: number
): number {
  return Math.round(Math.max(12, counter.avgServiceSec * taskMultiplier));
}
