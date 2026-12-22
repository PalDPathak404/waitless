import { CounterConfig, LevelConfig } from '../types';
import { createClerkAppearance } from './characters';

function buildBaseCounters(overrides: {
  A: Partial<CounterConfig>;
  B: Partial<CounterConfig>;
  C: Partial<CounterConfig>;
}): CounterConfig[] {
  const baseA: CounterConfig = {
    id: 'A',
    name: 'Document Verification',
    shortName: 'Counter A',
    specialty: 'Verification & Stamping',
    avgServiceSec: 45,
    serviceStdDev: 5,
    uncertainty: 'Low',
    accentHex: '#779EBB',
    clerkName: 'Mr. Kulkarni',
    clerkAppearance: createClerkAppearance('A'),
    initialQueueCount: 4,
    eligibleTasks: ['verify_form', 'collect_receipt'],
    badgeHint: 'Steady pace',
  };

  const baseB: CounterConfig = {
    id: 'B',
    name: 'General Administration',
    shortName: 'Counter B',
    specialty: 'Multi-purpose Express Desk',
    avgServiceSec: 24,
    serviceStdDev: 6,
    uncertainty: 'Moderate',
    accentHex: '#C8E66B',
    clerkName: 'Ms. Nair',
    clerkAppearance: createClerkAppearance('B'),
    initialQueueCount: 5,
    eligibleTasks: ['verify_form', 'fee_payment', 'collect_receipt'],
    badgeHint: 'Fast service',
  };

  const baseC: CounterConfig = {
    id: 'C',
    name: 'Fee & Receipt Services',
    shortName: 'Counter C',
    specialty: 'Accounts & Challan Desk',
    avgServiceSec: 78,
    serviceStdDev: 18,
    uncertainty: 'High',
    accentHex: '#E8A84A',
    clerkName: 'Mr. Verma',
    clerkAppearance: createClerkAppearance('C'),
    initialQueueCount: 2,
    eligibleTasks: ['verify_form', 'fee_payment', 'collect_receipt'],
    badgeHint: 'Variable speed',
  };

  return [
    { ...baseA, ...overrides.A },
    { ...baseB, ...overrides.B },
    { ...baseC, ...overrides.C },
  ];
}

export const LEVELS: LevelConfig[] = [
  {
    id: 1,
    code: '01',
    title: 'First Come, First Served',
    subtitle: 'Morning Intake · 10:00 AM',
    difficulty: 'Easy',
    seed: 10421,
    totalTimeSec: 1200, // 20:00 simulated minutes
    simSecondsPerRealSecond: 10,
    switchingPenaltyBaseSec: 28,
    patienceDrainPerSimSec: 0.08,
    patienceDrainDelayedMultiplier: 1.8,
    arrivalIntervalSec: [65, 95],
    maxQueueCapacity: 7,
    description:
      'Your scholarship verification form is due at the window. All three counters accept it—but the shortest line is not what it seems.',
    lessonSummary: 'Compare service speed × people ahead, not raw queue length.',
    starThresholds: [600, 950, 1220],
    counters: buildBaseCounters({
      A: {
        avgServiceSec: 46,
        serviceStdDev: 4,
        uncertainty: 'Low',
        initialQueueCount: 4, // 1 serving + 3 waiting (~165s)
        eligibleTasks: ['verify_form'],
        badgeHint: 'Consistent · ~46s/person',
      },
      B: {
        avgServiceSec: 20,
        serviceStdDev: 3,
        uncertainty: 'Low',
        initialQueueCount: 5, // 1 serving + 4 waiting (~92s!)
        eligibleTasks: ['verify_form'],
        badgeHint: 'Express clerk · ~20s/person',
      },
      C: {
        avgServiceSec: 88,
        serviceStdDev: 14,
        uncertainty: 'High',
        initialQueueCount: 3, // 1 serving + 2 waiting (~225s!)
        eligibleTasks: ['verify_form'],
        badgeHint: 'Slow manual · ~88s/person',
      },
    }),
    tasks: [
      {
        id: 'verify_form',
        title: 'Submit verification form',
        shortLabel: 'Verification Form',
        description: 'Get your scholarship document stamped at any open counter.',
        eligibleCounters: ['A', 'B', 'C'],
        serviceTimeMultiplier: 1.0,
      },
    ],
    events: [
      {
        id: 'l1_notice',
        triggerTimeSec: 180,
        type: 'ARRIVAL_BURST',
        counterId: 'C',
        count: 1,
        title: 'New student arrived',
        description: 'A late student queued at Counter C, adding to the slow line.',
      },
    ],
    tips: [
      'Click any counter in the office to inspect its real service speed and ETA.',
      'Counter B looks crowded, yet clears nearly four times faster than Counter C.',
      'Once you join a line, you can switch—but walking back costs 28 simulated seconds.',
    ],
  },
  {
    id: 2,
    code: '02',
    title: 'The Wrong Line',
    subtitle: 'Midday Rush · 12:15 PM',
    difficulty: 'Medium',
    seed: 20887,
    totalTimeSec: 1140, // 19:00 simulated minutes
    simSecondsPerRealSecond: 10,
    switchingPenaltyBaseSec: 34,
    patienceDrainPerSimSec: 0.11,
    patienceDrainDelayedMultiplier: 2.1,
    arrivalIntervalSec: [48, 76],
    maxQueueCapacity: 7,
    description:
      'Two back-to-back tasks before lunch closure. One unexpected delay will test whether holding your position beats jumping lines.',
    lessonSummary: 'Switch only when the ETA savings clearly exceed the switching penalty.',
    starThresholds: [850, 1250, 1580],
    counters: buildBaseCounters({
      A: {
        avgServiceSec: 44,
        serviceStdDev: 7,
        uncertainty: 'Low',
        initialQueueCount: 3,
        eligibleTasks: ['verify_form'],
        badgeHint: 'Forms only · ~44s/person',
      },
      B: {
        avgServiceSec: 26,
        serviceStdDev: 8,
        uncertainty: 'Moderate',
        initialQueueCount: 5,
        eligibleTasks: ['verify_form', 'fee_payment'],
        badgeHint: 'All tasks · ~26s/person',
      },
      C: {
        avgServiceSec: 68,
        serviceStdDev: 18,
        uncertainty: 'High',
        initialQueueCount: 2,
        eligibleTasks: ['verify_form', 'fee_payment'],
        badgeHint: 'All tasks · ~68s/person',
      },
    }),
    tasks: [
      {
        id: 'verify_form',
        title: 'Submit verification form',
        shortLabel: 'Verification Form',
        description: 'Clear your document check at Counter A, B, or C.',
        eligibleCounters: ['A', 'B', 'C'],
        serviceTimeMultiplier: 1.0,
      },
      {
        id: 'fee_payment',
        title: 'Complete fee payment',
        shortLabel: 'Fee Payment',
        description: 'Pay exam fees at Counter B or C after form verification.',
        eligibleCounters: ['B', 'C'],
        serviceTimeMultiplier: 1.15,
      },
    ],
    events: [
      {
        id: 'l2_c_doc',
        triggerTimeSec: 120,
        type: 'DOC_ISSUE',
        counterId: 'C',
        durationSec: 75,
        title: 'Missing signature at Counter C',
        description: 'The current visitor is searching for a guardian copy (+1m 15s delay).',
      },
      {
        id: 'l2_burst',
        triggerTimeSec: 260,
        type: 'ARRIVAL_BURST',
        counterId: 'B',
        count: 2,
        title: 'Hostel batch arrived',
        description: 'Two students joined Counter B after the bell.',
      },
      {
        id: 'l2_a_pause',
        triggerTimeSec: 390,
        type: 'COUNTER_PAUSED',
        counterId: 'A',
        durationSec: 95,
        title: 'Stamp pad replacement at Counter A',
        description: 'Counter A paused briefly while the clerk refills verification ink.',
      },
    ],
    tips: [
      'Your second task (Fee Payment) is only accepted at Counters B and C.',
      'Check the switching penalty (34s) before abandoning your spot.',
      'Watch Counter C—high uncertainty means occasional paperwork stalls.',
    ],
  },
  {
    id: 3,
    code: '03',
    title: 'Peak Hours',
    subtitle: 'Final Deadline · 03:40 PM',
    difficulty: 'Hard',
    seed: 31903,
    totalTimeSec: 1080, // 18:00 simulated minutes
    simSecondsPerRealSecond: 11,
    switchingPenaltyBaseSec: 38,
    patienceDrainPerSimSec: 0.14,
    patienceDrainDelayedMultiplier: 2.3,
    arrivalIntervalSec: [36, 62],
    maxQueueCapacity: 7,
    description:
      'Closing hour before exam registration locks. Complete all three errands across shifting arrival waves, clerk delays, and a sudden system outage.',
    lessonSummary: 'Adapt calmly to live interruptions and balance switching cost against outages.',
    starThresholds: [1100, 1550, 1920],
    counters: buildBaseCounters({
      A: {
        avgServiceSec: 42,
        serviceStdDev: 9,
        uncertainty: 'Moderate',
        initialQueueCount: 4,
        eligibleTasks: ['verify_form', 'collect_receipt'],
        badgeHint: 'Forms & Receipt · ~42s/person',
      },
      B: {
        avgServiceSec: 25,
        serviceStdDev: 9,
        uncertainty: 'Moderate',
        initialQueueCount: 5,
        eligibleTasks: ['verify_form', 'fee_payment', 'collect_receipt'],
        badgeHint: 'All tasks · ~25s/person',
      },
      C: {
        avgServiceSec: 60,
        serviceStdDev: 20,
        uncertainty: 'High',
        initialQueueCount: 3,
        eligibleTasks: ['verify_form', 'fee_payment', 'collect_receipt'],
        badgeHint: 'All tasks · ~60s/person',
      },
    }),
    tasks: [
      {
        id: 'verify_form',
        title: 'Submit verification form',
        shortLabel: 'Verification Form',
        description: 'Eligible at Counters A, B, and C.',
        eligibleCounters: ['A', 'B', 'C'],
        serviceTimeMultiplier: 0.95,
      },
      {
        id: 'fee_payment',
        title: 'Complete fee payment',
        shortLabel: 'Fee Payment',
        description: 'Eligible at Counters B and C only.',
        eligibleCounters: ['B', 'C'],
        serviceTimeMultiplier: 1.1,
      },
      {
        id: 'collect_receipt',
        title: 'Collect stamped receipt',
        shortLabel: 'Collect Receipt',
        description: 'Final stamp available at any open counter.',
        eligibleCounters: ['A', 'B', 'C'],
        serviceTimeMultiplier: 0.85,
      },
    ],
    events: [
      {
        id: 'l3_c_burst',
        triggerTimeSec: 110,
        type: 'ARRIVAL_BURST',
        counterId: 'A',
        count: 2,
        title: 'Batch queue surge at Counter A',
        description: 'Two students rushed into Counter A before closing.',
      },
      {
        id: 'l3_b_pause',
        triggerTimeSec: 230,
        type: 'COUNTER_PAUSED',
        counterId: 'B',
        durationSec: 120,
        title: 'Portal outage at Counter B',
        description: 'Terminal rebooting—Counter B is offline for 2 simulated minutes.',
      },
      {
        id: 'l3_c_delay',
        triggerTimeSec: 320,
        type: 'SERVICE_DELAY',
        counterId: 'C',
        durationSec: 65,
        title: 'Challan mismatch at Counter C',
        description: 'Receipt ledger verification taking extra time (+1m 05s).',
      },
      {
        id: 'l3_b_fast',
        triggerTimeSec: 355,
        type: 'FAST_TRACK',
        counterId: 'B',
        title: 'Counter B back online',
        description: 'System restored—express service has resumed with cleared buffer.',
      },
      {
        id: 'l3_final_wave',
        triggerTimeSec: 520,
        type: 'ARRIVAL_BURST',
        counterId: 'B',
        count: 2,
        title: 'Last-minute corridor rush',
        description: 'Students from the hostel office joined Counter B.',
      },
    ],
    tips: [
      'Counter B is fast—until the portal reboots. Stay ready to pivot to A or C.',
      'Completing a task puts you back in the lobby free to pick the freshest queue.',
      'Use 2x or 4x speed when confident in your line, and slow to 1x during interruptions.',
    ],
  },
];

export function getLevelById(id: number): LevelConfig {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}
