import { CounterId } from '../types';

export interface IsoPoint {
  x: number; // grid X (along back-right axis)
  y: number; // grid Y (along back-left / queue depth axis)
  z?: number; // elevation
}

export interface ScreenPoint {
  x: number;
  y: number;
}

/** Standard 2:1 isometric tile metrics tuned for crisp desktop 16:9 framing */
export const ISO_TILE_W = 86;
export const ISO_TILE_H = 43;

export const OFFICE_COLS = 11; // X: 0..11
export const OFFICE_ROWS = 10; // Y: 0..10

export function gridToScreen(
  gx: number,
  gy: number,
  gz = 0,
  originX = 0,
  originY = 0
): ScreenPoint {
  return {
    x: originX + (gx - gy) * (ISO_TILE_W * 0.5),
    y: originY + (gx + gy) * (ISO_TILE_H * 0.5) - gz,
  };
}

/** Grid center coordinates for the three service counters along the back-right wall */
export const COUNTER_GRID_POS: Record<CounterId, { deskX: number; deskY: number }> = {
  A: { deskX: 2.0, deskY: 1.85 },
  B: { deskX: 5.5, deskY: 1.85 },
  C: { deskX: 9.0, deskY: 1.85 },
};

/** Exact waiting slot coordinate for queue index (0 = being served at window, 1+ = waiting behind) */
export function getQueueSlotGridPos(counterId: CounterId, queueIndex: number): IsoPoint {
  const base = COUNTER_GRID_POS[counterId];
  const clamped = Math.min(queueIndex, 8);
  return {
    x: base.deskX,
    y: base.deskY + 1.1 + clamped * 0.92,
  };
}

/** Lobby starting spot where the player stands when idle / entering */
export const PLAYER_LOBBY_POS: IsoPoint = { x: 5.5, y: 8.75 };

/** Office entrance doorway location (front-right corner area) */
export const ENTRANCE_POS: IsoPoint = { x: 9.6, y: 9.4 };

/** Exit location on the left-bottom corridor after being served */
export const EXIT_POS: IsoPoint = { x: 1.0, y: 9.4 };

/** Build smooth polyline waypoints from one counter queue/lobby to another without walking through desks */
export function buildWalkPath(from: IsoPoint, to: IsoPoint): IsoPoint[] {
  const lobbyWalkwayY = 7.9;
  const distX = Math.abs(from.x - to.x);
  if (distX < 1.2) {
    return [to];
  }
  return [
    { x: from.x, y: Math.max(from.y, lobbyWalkwayY) },
    { x: to.x, y: Math.max(to.y, lobbyWalkwayY) },
    to,
  ];
}
