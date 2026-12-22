import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateWaitEstimate } from '../WaitingTimeEstimator';
import { calculateScore } from '../ScoreCalculator';
import { QueueSimulation } from '../QueueSimulation';
import { getLevelById } from '../../data/levels';

test('WaitingTimeEstimator computes exact deterministic wait time', () => {
  const level = getLevelById(1);
  const counterA = level.counters[0]; // avg 46s
  const est = calculateWaitEstimate({
    counter: counterA,
    status: 'OPEN',
    pauseRemainingSec: 0,
    hasCurrentCustomer: true,
    currentCustomerRemainingSec: 20,
    waitingCustomersAhead: 3,
    elapsedTimeSec: 100,
    switchingPenaltySec: 28,
  });

  // 20 + (3 * 46) + 28 = 186
  assert.equal(est.expectedWaitSec, 186);
  assert.equal(est.estimatedCompletionSec, 286);
  assert.equal(est.customersAhead, 4);
  assert.equal(est.isAvailable, true);
  assert.equal(est.uncertainty, 'Low');
});

test('WaitingTimeEstimator includes pause duration when counter is paused', () => {
  const level = getLevelById(1);
  const counterB = level.counters[1];
  const est = calculateWaitEstimate({
    counter: counterB,
    status: 'PAUSED',
    pauseRemainingSec: 60,
    hasCurrentCustomer: true,
    currentCustomerRemainingSec: 10,
    waitingCustomersAhead: 2,
    elapsedTimeSec: 0,
  });

  assert.equal(est.expectedWaitSec, 60 + 10 + 2 * counterB.avgServiceSec);
  assert.equal(est.pauseRemainingSec, 60);
});

test('Queue joining places player at end without duplicating IDs', () => {
  const level = getLevelById(1);
  const sim = new QueueSimulation(level);
  const before = sim.getSnapshot();
  const cB = before.counters.B;

  const res = sim.playerJoinOrSwitchQueue('B');
  assert.equal(res.ok, true);
  assert.equal(res.isSwitch, false);

  const after = sim.getSnapshot();
  assert.equal(after.player.counterId, 'B');
  assert.equal(after.counters.B.queue.includes('PLAYER'), true);
  assert.equal(after.counters.B.queue.filter((id) => id === 'PLAYER').length, 1);
  assert.equal(after.counters.B.queue.length, cB.queue.length + 1);
  assert.equal(after.counters.A.queue.includes('PLAYER'), false);
  assert.equal(after.counters.C.queue.includes('PLAYER'), false);
});

test('Queue switching removes player from original queue and applies switching penalty', () => {
  const level = getLevelById(1);
  const sim = new QueueSimulation(level);

  sim.playerJoinOrSwitchQueue('C');
  const res = sim.playerJoinOrSwitchQueue('B');
  assert.equal(res.ok, true);
  assert.equal(res.isSwitch, true);

  const snap = sim.getSnapshot();
  assert.equal(snap.player.counterId, 'B');
  assert.equal(snap.player.switchCount, 1);
  assert.equal(snap.player.totalSwitchingTimeLostSec, level.switchingPenaltyBaseSec);
  assert.equal(snap.player.state, 'SWITCHING');
  assert.equal(snap.counters.C.queue.includes('PLAYER'), false);
  assert.equal(snap.counters.B.queue.includes('PLAYER'), true);
});

test('Service completion advances queue cleanly and completes level', () => {
  const level = getLevelById(1);
  const sim = new QueueSimulation(level);

  sim.playerJoinOrSwitchQueue('B');
  // Step simulation in 1s increments up to 400s
  for (let i = 0; i < 400; i++) {
    if (sim.getSnapshot().status !== 'running') break;
    sim.stepSim(1);
  }

  const snap = sim.getSnapshot();
  assert.equal(snap.status, 'completed');
  assert.equal(snap.tasks[0].completed, true);
  assert.equal(snap.counters.B.queue.includes('PLAYER'), false);
  assert.ok(snap.counters.B.totalServed >= 6);

  const summary = sim.getLastSummary();
  assert.ok(summary !== null);
  assert.equal(summary.outcome, 'completed');
  assert.ok(summary.score.totalScore > 0);
  assert.ok(summary.score.stars >= 1);
});

test('Pause freezes simulation completely', () => {
  const level = getLevelById(1);
  const sim = new QueueSimulation(level);
  sim.start();
  sim.stepSim(15);
  const atPause = sim.getSnapshot();
  sim.pause();
  sim.stepSim(120);
  sim.stepReal(5);
  const afterPause = sim.getSnapshot();

  assert.equal(afterPause.elapsedTimeSec, atPause.elapsedTimeSec);
  assert.equal(afterPause.remainingTimeSec, atPause.remainingTimeSec);
  assert.equal(afterPause.status, 'paused');
});

test('Deadline failure triggers when timer reaches zero without completing tasks', () => {
  const level = getLevelById(1);
  const sim = new QueueSimulation(level);
  sim.start();

  // Do not join any queue; step past deadline
  for (let i = 0; i < level.totalTimeSec + 10; i += 5) {
    if (sim.getSnapshot().status !== 'running') break;
    sim.stepSim(5);
  }

  const snap = sim.getSnapshot();
  assert.equal(snap.status, 'failed');
  assert.equal(snap.failureReason, 'deadline');
  const summary = sim.getLastSummary();
  assert.ok(summary !== null);
  assert.equal(summary.score.stars, 0);
});

test('ScoreCalculator rewards fast optimal choices and penalizes switching', () => {
  const level = getLevelById(1);
  const good = calculateScore({
    level,
    outcome: 'completed',
    tasksCompleted: 1,
    timeRemainingSec: 950,
    totalWaitTimeSec: 120,
    switchCount: 0,
    patienceRemaining: 90,
    optimalChoices: 1,
    totalChoices: 1,
  });

  const wasteful = calculateScore({
    level,
    outcome: 'completed',
    tasksCompleted: 1,
    timeRemainingSec: 650,
    totalWaitTimeSec: 360,
    switchCount: 3,
    patienceRemaining: 50,
    optimalChoices: 0,
    totalChoices: 3,
  });

  assert.ok(good.totalScore > wasteful.totalScore);
  assert.equal(good.stars, 3);
});

test('Decision Replay identifies shortest-queue trap using only snapshot data at decision time', () => {
  const level = getLevelById(1);
  const sim = new QueueSimulation(level);

  // Player picks shortest-looking Counter C (2 waiting + 1 serving, avg 84s) instead of B (5 waiting + 1 serving, avg 22s)
  sim.playerJoinOrSwitchQueue('C');
  for (let i = 0; i < 600; i++) {
    if (sim.getSnapshot().status !== 'running') break;
    sim.stepSim(1);
  }

  const summary = sim.getLastSummary();
  assert.ok(summary !== null);
  assert.ok(summary.costliestMistake !== null);
  assert.equal(summary.costliestMistake.toCounterId, 'C');
  assert.equal(summary.costliestMistake.bestAlternativeCounterId, 'B');
  assert.ok(summary.totalPotentialTimeSavedSec > 40);
});

test('Seeded simulation produces identical results across runs', () => {
  const level = getLevelById(2);
  const runA = new QueueSimulation(level);
  const runB = new QueueSimulation(level);

  runA.playerJoinOrSwitchQueue('B');
  runB.playerJoinOrSwitchQueue('B');

  for (let i = 0; i < 150; i++) {
    runA.stepSim(1);
    runB.stepSim(1);
  }

  const snapA = runA.getSnapshot();
  const snapB = runB.getSnapshot();
  assert.equal(snapA.elapsedTimeSec, snapB.elapsedTimeSec);
  assert.equal(snapA.counters.B.totalServed, snapB.counters.B.totalServed);
  assert.equal(snapA.counters.C.estimate.expectedWaitSec, snapB.counters.C.estimate.expectedWaitSec);
  assert.equal(snapA.eventsTriggered, snapB.eventsTriggered);
});
