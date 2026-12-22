# QUEUE THEORY — The Last in Line.

**Tagline:** Every second counts. Every decision matters.

An interactive 2.5D isometric simulation game set in a bustling Indian college administrative office (Room 104). Built to demonstrate through gameplay why choosing the shortest visible queue is often the slowest decision.

## The Problem

People lose hours every week waiting at college administrative offices, banks, hospitals, and ticket counters by judging queues on appearance alone. A shorter line with a slow or inconsistent clerk frequently takes far longer than a longer line with a fast, steady clerk.

## The Solution Through Gameplay

In **Queue Theory**, players observe three active counters (Document Verification, General Administration, Fee & Receipt Services), compare live service speeds and deterministic ETA calculations, manage unexpected delays, weigh switching penalties, and beat the closing deadline.

After every shift, **Decision Replay** compares each choice strictly against the information visible at that timestamp—zero hindsight—and calculates potential time saved.

## Core Mechanics

- **Deterministic Queue Simulation (`src/game/simulation/QueueSimulation.ts`):** Seeded Mulberry32 PRNG, smooth delta-time updates, zero duplicate queue positions, and full pause freezing.
- **Real Waiting-Time Estimator (`src/game/simulation/WaitingTimeEstimator.ts`):**
  `Estimated Wait = pauseRemaining + currentCustomerRemaining + (waitingAhead × avgServiceSec) + switchingPenalty`
- **Queue Switching Penalties:** Leaving a queue forfeits your spot and adds a walking penalty (28s–38s depending on level).
- **Controlled Unexpected Events:** Seeded arrival bursts, paperwork delays, stamp pad refills, and terminal outages.
- **Three Playable Levels:**
  1. *First Come, First Served* — Easy (shortest-queue trap)
  2. *The Wrong Line* — Medium (multi-task eligibility & paperwork delay)
  3. *Peak Hours* — Hard (3 tasks, arrival surges & Counter B portal outage)
- **Zero-Hindsight Decision Replay (`src/game/simulation/DecisionLogger.ts`):** Chronological run timeline, initial opening snapshot comparison, and honest simulation-backed takeaways.

## Tech Stack

- **Frontend:** React 19, TypeScript (strict), Vite, Tailwind CSS v4, Framer Motion, Lucide React
- **Game Engine:** Phaser 3 (WebGL with Canvas fallback, custom isometric 2:1 projection, smooth Tweens)
- **State:** Zustand + pure decoupled simulation modules
- **Audio:** Howler.js driving procedurally generated PCM WAV sound effects and office ambience
- **Persistence:** Browser LocalStorage (settings, stars, best scores, last decision replay)

## Commands

```bash
npm install
npm run dev
npx tsx --test src/game/simulation/__tests__/simulation.test.ts
npm run lint
npm run build
```

## Deployment

Deploy as a static Vite build on Vercel (`npm run build`, output directory `dist`).
