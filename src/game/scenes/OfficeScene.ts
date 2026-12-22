import Phaser from 'phaser';
import {
  buildWalkPath,
  COUNTER_GRID_POS,
  ENTRANCE_POS,
  EXIT_POS,
  getQueueSlotGridPos,
  gridToScreen,
  ISO_TILE_H,
  ISO_TILE_W,
  IsoPoint,
  OFFICE_COLS,
  OFFICE_ROWS,
  PLAYER_LOBBY_POS,
} from '../config/iso';
import { CounterId, LevelConfig, SimulationSnapshot } from '../types';
import { QueueSimulation, SimCallbackEvent } from '../simulation/QueueSimulation';
import { CharacterSprite } from '../entities/CharacterRenderer';
import { PLAYER_APPEARANCE } from '../data/characters';
import { formatDurationShort } from '../../utils/formatting';

interface CounterVisual {
  id: CounterId;
  hitZone: Phaser.GameObjects.Zone;
  floorGlow: Phaser.GameObjects.Graphics;
  signContainer: Phaser.GameObjects.Container;
  signBg: Phaser.GameObjects.Graphics;
  signTitle: Phaser.GameObjects.Text;
  signMeta: Phaser.GameObjects.Text;
  signStatus: Phaser.GameObjects.Text;
  progressBg: Phaser.GameObjects.Graphics;
  clerk: CharacterSprite;
}

interface ManagedNPC {
  id: string;
  sprite: CharacterSprite;
  gridPos: IsoPoint;
  isMoving: boolean;
  leaving: boolean;
  delayBadge?: Phaser.GameObjects.Text;
}

export interface OfficeSceneCallbacks {
  onCounterSelect?: (id: CounterId) => void;
  onCounterJoinRequest?: (id: CounterId) => void;
  onSnapshot?: (snap: SimulationSnapshot) => void;
  onSimEvent?: (ev: SimCallbackEvent) => void;
}

const COUNTER_IDS: CounterId[] = ['A', 'B', 'C'];

export class OfficeScene extends Phaser.Scene {
  private sim!: QueueSimulation;
  private level!: LevelConfig;
  private ambientDemo = false;
  private callbacks: OfficeSceneCallbacks = {};
  private originX = 0;
  private originY = 0;

  private worldLayer!: Phaser.GameObjects.Container;
  private floorLayer!: Phaser.GameObjects.Graphics;
  private clockHands!: Phaser.GameObjects.Graphics;
  private fanShadow!: Phaser.GameObjects.Graphics;
  private pathGraphics!: Phaser.GameObjects.Graphics;

  private counters: Record<CounterId, CounterVisual> = {} as Record<CounterId, CounterVisual>;
  private npcVisuals = new Map<string, ManagedNPC>();
  private playerSprite!: CharacterSprite;
  private playerGridPos: IsoPoint = { ...PLAYER_LOBBY_POS };
  private playerMoving = false;
  private playerWalkTween: Phaser.Tweens.Tween | null = null;
  private playerProgressBar!: Phaser.GameObjects.Graphics;

  private selectedCounterId: CounterId | null = 'A';
  private hoveredCounterId: CounterId | null = null;
  private reducedMotion = false;
  private isReady = false;
  private unsubSim: (() => void) | null = null;
  private snapshotAccum = 0;
  private floatTexts: Phaser.GameObjects.Text[] = [];
  private wallClockCenter = { x: 0, y: 0 };

  constructor() {
    super({ key: 'OfficeScene' });
  }

  init(data: {
    sim: QueueSimulation;
    ambientDemo?: boolean;
    callbacks?: OfficeSceneCallbacks;
    reducedMotion?: boolean;
  }): void {
    this.sim = data.sim;
    this.level = this.sim.getLevel();
    this.ambientDemo = data.ambientDemo ?? false;
    this.callbacks = data.callbacks ?? {};
    this.reducedMotion = data.reducedMotion ?? false;
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#171C24');
    this.originX = 0;
    this.originY = -205;

    this.worldLayer = this.add.container(0, 0);
    this.floorLayer = this.add.graphics();
    this.pathGraphics = this.add.graphics();
    this.fanShadow = this.add.graphics();
    this.clockHands = this.add.graphics();

    this.drawOfficeArchitecture();
    this.drawFloorProps();
    this.buildCounters();
    this.buildQueueStanchions();
    this.buildPlayer();
    this.syncNPCsImmediate();

    if (this.ambientDemo) {
      this.playerSprite.setVisible(false);
    }

    this.unsubSim = this.sim.onEvent((ev) => this.handleSimEvent(ev));

    this.scale.on('resize', this.fitCamera, this);
    this.fitCamera();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.isReady = false;
      this.unsubSim?.();
      this.scale.off('resize', this.fitCamera, this);
      this.playerWalkTween?.stop();
    });

    this.isReady = true;

    // Initial snapshot push
    this.callbacks.onSnapshot?.(this.sim.getSnapshot());
  }

  setSelectedCounter(id: CounterId | null): void {
    this.selectedCounterId = id;
    if (!this.isReady || !this.sim) return;
    this.refreshCounterVisuals(this.sim.getSnapshot());
  }

  setReducedMotion(val: boolean): void {
    this.reducedMotion = val;
  }

  private fitCamera(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const worldW = 1040;
    const worldH = 620;
    const scaleX = (w * 0.94) / worldW;
    const scaleY = (h * 0.9) / worldH;
    const zoom = Math.max(0.55, Math.min(1.22, Math.min(scaleX, scaleY)));
    this.cameras.main.setZoom(zoom);
    // Slight vertical offset so top/bottom HUD feel airy
    this.cameras.main.centerOn(24, this.ambientDemo ? 14 : 28);
  }

  private toScreen(gx: number, gy: number, gz = 0) {
    return gridToScreen(gx, gy, gz, this.originX, this.originY);
  }

  private drawIsoPolygon(
    g: Phaser.GameObjects.Graphics,
    pts: Array<{ x: number; y: number }>,
    fill: number,
    alpha = 1,
    strokeColor?: number,
    strokeWidth = 1,
    strokeAlpha = 1
  ): void {
    g.fillStyle(fill, alpha);
    g.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.closePath();
    g.fillPath();
    if (strokeColor !== undefined) {
      g.lineStyle(strokeWidth, strokeColor, strokeAlpha);
      g.strokePath();
    }
  }

  private drawIsoBox(
    g: Phaser.GameObjects.Graphics,
    gx: number,
    gy: number,
    gw: number,
    gd: number,
    height: number,
    topColor: number,
    leftColor: number,
    rightColor: number,
    strokeColor = 0x171c24,
    strokeAlpha = 0.25,
    baseZ = 0
  ): void {
    const p00 = this.toScreen(gx, gy, baseZ);
    const p10 = this.toScreen(gx + gw, gy, baseZ);
    const p11 = this.toScreen(gx + gw, gy + gd, baseZ);
    const p01 = this.toScreen(gx, gy + gd, baseZ);

    const t00 = this.toScreen(gx, gy, baseZ + height);
    const t10 = this.toScreen(gx + gw, gy, baseZ + height);
    const t11 = this.toScreen(gx + gw, gy + gd, baseZ + height);
    const t01 = this.toScreen(gx, gy + gd, baseZ + height);

    // Only draw the 3 visible faces: front-left (p01->p11), front-right (p10->p11), and top
    this.drawIsoPolygon(g, [p01, p11, t11, t01], leftColor, 1, strokeColor, 1, strokeAlpha);
    this.drawIsoPolygon(g, [p10, p11, t11, t10], rightColor, 1, strokeColor, 1, strokeAlpha);
    this.drawIsoPolygon(g, [t00, t10, t11, t01], topColor, 1, strokeColor, 1, strokeAlpha);
  }

  private drawOfficeArchitecture(): void {
    const g = this.floorLayer;
    g.clear();

    // Thick architectural slab beneath the room for floating diorama feel
    const slabThickness = 22;
    const f00 = this.toScreen(0, 0);
    const f10 = this.toScreen(OFFICE_COLS, 0);
    const f11 = this.toScreen(OFFICE_COLS, OFFICE_ROWS);
    const f01 = this.toScreen(0, OFFICE_ROWS);

    const b10 = this.toScreen(OFFICE_COLS, 0, -slabThickness);
    const b11 = this.toScreen(OFFICE_COLS, OFFICE_ROWS, -slabThickness);
    const b01 = this.toScreen(0, OFFICE_ROWS, -slabThickness);

    // Ground drop shadow under diorama
    this.drawIsoPolygon(
      g,
      [
        this.toScreen(0.2, 0.2, -38),
        this.toScreen(OFFICE_COLS + 0.2, 0.2, -38),
        this.toScreen(OFFICE_COLS + 0.2, OFFICE_ROWS + 0.2, -38),
        this.toScreen(0.2, OFFICE_ROWS + 0.2, -38),
      ],
      0x0d1016,
      0.55
    );

    // Slab sides
    this.drawIsoPolygon(g, [f01, f11, b11, b01], 0x242c36, 1, 0x11151b, 1, 0.8);
    this.drawIsoPolygon(g, [f10, f11, b11, b10], 0x1c232c, 1, 0x11151b, 1, 0.8);

    // Checkerboard terrazzo floor tiles (warm Indian college cream & sandstone)
    for (let x = 0; x < OFFICE_COLS; x++) {
      for (let y = 0; y < OFFICE_ROWS; y++) {
        const isEven = (x + y) % 2 === 0;
        const isWalkway = y >= 7.5;
        const tileColor = isWalkway
          ? isEven
            ? 0xdcd7c8
            : 0xd2ccb9
          : isEven
            ? 0xece7d8
            : 0xe2dccb;

        this.drawIsoPolygon(
          g,
          [
            this.toScreen(x, y),
            this.toScreen(x + 1, y),
            this.toScreen(x + 1, y + 1),
            this.toScreen(x, y + 1),
          ],
          tileColor,
          1,
          0xcbc4b1,
          0.9,
          0.55
        );
      }
    }

    // Subtle terrazzo border runner stripe separating lobby & queue zone
    this.drawIsoPolygon(
      g,
      [
        this.toScreen(0.2, 7.65),
        this.toScreen(OFFICE_COLS - 0.2, 7.65),
        this.toScreen(OFFICE_COLS - 0.2, 7.82),
        this.toScreen(0.2, 7.82),
      ],
      0x779ebb,
      0.24
    );

    // Entrance doormat (bottom right)
    this.drawIsoPolygon(
      g,
      [
        this.toScreen(8.7, 9.0),
        this.toScreen(10.3, 9.0),
        this.toScreen(10.3, 9.85),
        this.toScreen(8.7, 9.85),
      ],
      0x4e4338,
      0.92,
      0x2f2820,
      1.5
    );
    const matCenter = this.toScreen(9.5, 9.42);
    this.add
      .text(matCenter.x, matCenter.y, 'ENTRY', {
        fontFamily: '"IBM Plex Mono", monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#E8DFC9',
      })
      .setOrigin(0.5)
      .setAlpha(0.75)
      .setDepth(2);

    // Subtle warm sunlit window shafts across floor
    this.drawIsoPolygon(
      g,
      [
        this.toScreen(0.1, 2.2),
        this.toScreen(3.8, 3.2),
        this.toScreen(3.8, 5.2),
        this.toScreen(0.1, 4.1),
      ],
      0xfff6d6,
      0.16
    );
    this.drawIsoPolygon(
      g,
      [
        this.toScreen(0.1, 5.0),
        this.toScreen(4.5, 6.2),
        this.toScreen(4.5, 7.5),
        this.toScreen(0.1, 6.4),
      ],
      0xfff6d6,
      0.12
    );

    // BACK-RIGHT WALL (y = 0, x = 0..11) — behind service counters!
    const wallH = 128;
    const w00 = this.toScreen(0, 0, wallH);
    const w10 = this.toScreen(OFFICE_COLS, 0, wallH);
    const w01 = this.toScreen(0, OFFICE_ROWS, wallH);

    // Upper plaster wall (warm muted sage/paper tone characteristic of Indian govt/college offices)
    this.drawIsoPolygon(g, [f00, f10, w10, w00], 0xe3dfd2, 1, 0xbab4a4, 1, 0.7);
    // Lower teak wood wainscoting along back wall
    const wainH = 44;
    this.drawIsoPolygon(
      g,
      [f00, f10, this.toScreen(OFFICE_COLS, 0, wainH), this.toScreen(0, 0, wainH)],
      0xb69772,
      1,
      0x80664a,
      1,
      0.7
    );
    // Wainscoting cap rail
    g.lineStyle(3, 0x6f573d, 0.9);
    const rail0 = this.toScreen(0, 0, wainH);
    const rail1 = this.toScreen(OFFICE_COLS, 0, wainH);
    g.lineBetween(rail0.x, rail0.y, rail1.x, rail1.y);

    // BACK-LEFT WALL (x = 0, y = 0..10)
    this.drawIsoPolygon(g, [f00, f01, w01, w00], 0xd5d0c2, 1, 0xbab4a4, 1, 0.7);
    this.drawIsoPolygon(
      g,
      [f00, f01, this.toScreen(0, OFFICE_ROWS, wainH), this.toScreen(0, 0, wainH)],
      0x9e815f,
      1,
      0x6f573d,
      1,
      0.7
    );
    const lRail1 = this.toScreen(0, OFFICE_ROWS, wainH);
    g.lineBetween(rail0.x, rail0.y, lRail1.x, lRail1.y);

    // Frosted wooden office window on left wall
    this.drawIsoPolygon(
      g,
      [
        this.toScreen(0.03, 2.2, 54),
        this.toScreen(0.03, 4.4, 54),
        this.toScreen(0.03, 4.4, 108),
        this.toScreen(0.03, 2.2, 108),
      ],
      0xc7dfec,
      0.9,
      0x5e4a35,
      3
    );
    // Window mullions
    const wm1a = this.toScreen(0.04, 3.3, 54);
    const wm1b = this.toScreen(0.04, 3.3, 108);
    g.lineStyle(2, 0x5e4a35, 0.9);
    g.lineBetween(wm1a.x, wm1a.y, wm1b.x, wm1b.y);
    const wm2a = this.toScreen(0.04, 2.2, 81);
    const wm2b = this.toScreen(0.04, 4.4, 81);
    g.lineBetween(wm2a.x, wm2a.y, wm2b.x, wm2b.y);

    // Classic Notice Board on left wall (with colourful pinned college circulars!)
    this.drawIsoPolygon(
      g,
      [
        this.toScreen(0.04, 5.2, 52),
        this.toScreen(0.04, 7.3, 52),
        this.toScreen(0.04, 7.3, 102),
        this.toScreen(0.04, 5.2, 102),
      ],
      0x9d754f,
      1,
      0x4f3a27,
      3
    );
    // Pinned paper notices
    const noticeSpecs = [
      { y: 5.45, z: 76, h: 18, dy: 0.45, c: 0xf1eee5 },
      { y: 6.05, z: 80, h: 14, dy: 0.48, c: 0xe8a84a },
      { y: 6.65, z: 72, h: 20, dy: 0.42, c: 0xf1eee5 },
      { y: 5.65, z: 58, h: 13, dy: 0.52, c: 0xc8e66b },
      { y: 6.3, z: 56, h: 12, dy: 0.4, c: 0xdf725d },
    ];
    for (const n of noticeSpecs) {
      this.drawIsoPolygon(
        g,
        [
          this.toScreen(0.05, n.y, n.z),
          this.toScreen(0.05, n.y + n.dy, n.z),
          this.toScreen(0.05, n.y + n.dy, n.z + n.h),
          this.toScreen(0.05, n.y, n.z + n.h),
        ],
        n.c,
        0.95
      );
    }

    // Back-wall dark wooden administrative doorway far right
    this.drawIsoPolygon(
      g,
      [
        this.toScreen(0.04, 8.1, 0),
        this.toScreen(0.04, 9.2, 0),
        this.toScreen(0.04, 9.2, 92),
        this.toScreen(0.04, 8.1, 92),
      ],
      0x6b4e37,
      1,
      0x3d2d20,
      2.5
    );
    const doorHandle = this.toScreen(0.06, 9.0, 42);
    g.fillStyle(0xd9b86c, 1);
    g.fillCircle(doorHandle.x, doorHandle.y, 2.5);

    // Back wall mounted framed college signage: ADMINISTRATIVE BLOCK · ROOM 104
    const signCenter = this.toScreen(5.5, 0.05, 108);
    this.drawIsoPolygon(
      g,
      [
        this.toScreen(3.3, 0.03, 98),
        this.toScreen(7.7, 0.03, 98),
        this.toScreen(7.7, 0.03, 120),
        this.toScreen(3.3, 0.03, 120),
      ],
      0x171c24,
      0.96,
      0xc8e66b,
      1.6,
      0.75
    );
    this.add
      .text(signCenter.x, signCenter.y, 'ADMINISTRATIVE OFFICE  ·  ROOM 104', {
        fontFamily: '"Space Grotesk", sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#F1EEE5',
      })
      .setOrigin(0.5)
      .setRotation(Math.atan2(ISO_TILE_H, ISO_TILE_W))
      .setDepth(3);

    // Classic Round Indian College Wall Clock on Back Wall (between Counter A & header)
    const clockPt = this.toScreen(1.85, 0.06, 104);
    this.wallClockCenter = clockPt;
    g.fillStyle(0x242c36, 1);
    g.fillCircle(clockPt.x, clockPt.y, 15);
    g.fillStyle(0xf1eee5, 1);
    g.fillCircle(clockPt.x, clockPt.y, 12.2);
    g.lineStyle(1.4, 0x171c24, 0.8);
    for (let i = 0; i < 12; i++) {
      const ang = (i * Math.PI) / 6;
      g.lineBetween(
        clockPt.x + Math.cos(ang) * 9.5,
        clockPt.y + Math.sin(ang) * 9.5,
        clockPt.x + Math.cos(ang) * 11.4,
        clockPt.y + Math.sin(ang) * 11.4
      );
    }
    this.clockHands.setDepth(5);
    this.floorLayer.setDepth(0);
    this.fanShadow.setDepth(1.5);
    this.pathGraphics.setDepth(2.5);
  }

  private drawFloorProps(): void {
    // Helper for crisp isometric prop drawing with proper depth sorting
    const addProp = (gx: number, gy: number, drawFn: (pg: Phaser.GameObjects.Graphics) => void) => {
      const pg = this.add.graphics();
      drawFn(pg);
      const pt = this.toScreen(gx, gy);
      pg.setDepth(pt.y);
    };

    // 1. Terracotta Potted Ficus Plants (left wall corner, between counters, entrance)
    const plantSpots: Array<[number, number, number]> = [
      [0.65, 0.75, 1.1],
      [10.35, 0.75, 1.05],
      [0.65, 4.75, 0.9],
      [10.3, 7.6, 0.95],
    ];
    for (const [px, py, s] of plantSpots) {
      addProp(px, py, (pg) => {
        const pt = this.toScreen(px, py);
        // Contact shadow
        pg.fillStyle(0x171c24, 0.2);
        pg.fillEllipse(pt.x, pt.y + 3, 28 * s, 12 * s);
        // Terracotta pot
        this.drawIsoBox(pg, px - 0.25 * s, py - 0.25 * s, 0.5 * s, 0.5 * s, 18 * s, 0xc97b54, 0xb2633f, 0x8f4c2f, 0x4f2c1c, 0.45);
        // Foliage clusters (rich muted botanical greens)
        pg.fillStyle(0x4b7455, 1);
        pg.fillCircle(pt.x, pt.y - 31 * s, 12 * s);
        pg.fillStyle(0x5c8c64, 1);
        pg.fillCircle(pt.x - 8 * s, pt.y - 27 * s, 9 * s);
        pg.fillCircle(pt.x + 8 * s, pt.y - 26 * s, 8.5 * s);
        pg.fillStyle(0x7ca676, 1);
        pg.fillCircle(pt.x - 2 * s, pt.y - 36 * s, 7 * s);
      });
    }

    // 2. Classic Stainless Steel Water Dispenser with Blue Carboy Jug (front-left wall)
    addProp(0.75, 6.2, (pg) => {
      const pt = this.toScreen(0.75, 6.2);
      pg.fillStyle(0x171c24, 0.22);
      pg.fillEllipse(pt.x, pt.y + 4, 30, 14);
      this.drawIsoBox(pg, 0.45, 5.9, 0.55, 0.55, 42, 0xe8edf0, 0xcfd6db, 0xa8b1b8, 0x3b444c, 0.5);
      // Taps
      pg.fillStyle(0xdf725d, 1);
      pg.fillCircle(pt.x + 4, pt.y - 25, 2.2);
      pg.fillStyle(0x779ebb, 1);
      pg.fillCircle(pt.x + 11, pt.y - 22, 2.2);
      // Translucent blue water carboy jug on top
      pg.fillStyle(0x779ebb, 0.72);
      pg.fillRoundedRect(pt.x - 9, pt.y - 62, 18, 22, 6);
      pg.fillStyle(0xaed3eb, 0.55);
      pg.fillRect(pt.x - 6, pt.y - 59, 4, 16);
      pg.fillStyle(0x3a6e96, 0.9);
      pg.fillRect(pt.x - 4, pt.y - 66, 8, 5);
    });

    // 3. Wooden Waiting Bench along front-left corridor
    addProp(0.9, 7.6, (pg) => {
      this.drawIsoBox(pg, 0.45, 7.1, 0.65, 1.85, 13, 0xa87d52, 0x8a6440, 0x6f4f32, 0x3d2a18, 0.45);
      this.drawIsoBox(pg, 0.45, 7.1, 0.14, 1.85, 29, 0x997049, 0x7d5a38, 0x634529, 0x3d2a18, 0.45);
    });

    // 4. Side Form-Filling Registration Desk (front-left corner)
    addProp(2.3, 9.0, (pg) => {
      const pt = this.toScreen(2.3, 9.0);
      pg.fillStyle(0x171c24, 0.18);
      pg.fillEllipse(pt.x, pt.y + 4, 62, 24);
      this.drawIsoBox(pg, 1.5, 8.75, 1.6, 0.65, 26, 0xc7a378, 0xa68158, 0x856643, 0x453522, 0.45);
      // Stacked blank forms on desk
      this.drawIsoBox(pg, 1.8, 8.9, 0.42, 0.34, 4, 0xf1eee5, 0xd8d4c8, 0xc4bfb2, 0x6b685e, 0.4, 26);
      this.drawIsoBox(pg, 2.4, 8.88, 0.36, 0.28, 3, 0xe8e2d0, 0xcfc9b8, 0xbab3a2, 0x6b685e, 0.4, 26);
    });
  }

  private buildCounters(): void {
    const snap = this.sim.getSnapshot();

    for (const id of COUNTER_IDS) {
      const pos = COUNTER_GRID_POS[id];
      const cfg = this.level.counters.find((c) => c.id === id)!;
      const deskPt = this.toScreen(pos.deskX, pos.deskY);

      // Clerk sitting behind counter (slightly lower depth than front glass)
      const clerk = new CharacterSprite(
        this,
        deskPt.x,
        deskPt.y + 4,
        cfg.clerkAppearance,
        { isClerk: true }
      );
      clerk.setDepth(this.toScreen(pos.deskX, pos.deskY - 0.5).y);

      // Service counter desk structure
      const dg = this.add.graphics();
      const deskDepth = this.toScreen(pos.deskX, pos.deskY + 0.55).y;
      dg.setDepth(deskDepth);

      // Base wood counter cabinet
      this.drawIsoBox(
        dg,
        pos.deskX - 1.15,
        pos.deskY - 0.32,
        2.3,
        0.72,
        36,
        0xd9ccb2, // warm laminate counter top
        0x7a5c42, // rich walnut front
        0x5f4631, // darker side
        0x2e231a,
        0.55
      );

      // Coloured institutional accent stripe along front of counter matching Counter A/B/C!
      const accentNum = parseInt(cfg.accentHex.replace('#', ''), 16);
      this.drawIsoPolygon(
        dg,
        [
          this.toScreen(pos.deskX - 1.12, pos.deskY + 0.41, 20),
          this.toScreen(pos.deskX + 1.12, pos.deskY + 0.41, 20),
          this.toScreen(pos.deskX + 1.12, pos.deskY + 0.41, 27),
          this.toScreen(pos.deskX - 1.12, pos.deskY + 0.41, 27),
        ],
        accentNum,
        0.92
      );

      // Frosted glass teller partition frame
      this.drawIsoPolygon(
        dg,
        [
          this.toScreen(pos.deskX - 1.08, pos.deskY + 0.36, 36),
          this.toScreen(pos.deskX + 1.08, pos.deskY + 0.36, 36),
          this.toScreen(pos.deskX + 1.08, pos.deskY + 0.36, 68),
          this.toScreen(pos.deskX - 1.08, pos.deskY + 0.36, 68),
        ],
        0xc4dbe8,
        0.34,
        0x242c36,
        2.2,
        0.8
      );
      // Teller pass-through window slot
      this.drawIsoPolygon(
        dg,
        [
          this.toScreen(pos.deskX - 0.35, pos.deskY + 0.38, 36),
          this.toScreen(pos.deskX + 0.35, pos.deskY + 0.38, 36),
          this.toScreen(pos.deskX + 0.35, pos.deskY + 0.38, 50),
          this.toScreen(pos.deskX - 0.35, pos.deskY + 0.38, 50),
        ],
        0x171c24,
        0.48
      );

      // Monitor + paper stack + stamp pad props on desk
      this.drawIsoBox(dg, pos.deskX - 0.85, pos.deskY - 0.15, 0.36, 0.18, 16, 0x242c36, 0x171c24, 0x384350, 0x11151b, 0.6, 36);
      this.drawIsoBox(dg, pos.deskX + 0.45, pos.deskY - 0.12, 0.34, 0.28, 7, 0xf1eee5, 0xd8d3c6, 0xc2bcb0, 0x5c574d, 0.4, 36);

      // Hover/Selection floor lane highlight
      const floorGlow = this.add.graphics();
      floorGlow.setDepth(1.2);

      // Diegetic suspended overhead counter signboard
      const signPt = this.toScreen(pos.deskX, pos.deskY + 0.1, 108);
      const signContainer = this.add.container(signPt.x, signPt.y);
      signContainer.setDepth(900);

      const signBg = this.add.graphics();
      const signTitle = this.add
        .text(0, -13, `COUNTER ${id}`, {
          fontFamily: '"Space Grotesk", sans-serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#F1EEE5',
        })
        .setOrigin(0.5);

      const signMeta = this.add
        .text(0, 2, `~${cfg.avgServiceSec}s/person`, {
          fontFamily: '"IBM Plex Mono", monospace',
          fontSize: '9.5px',
          color: '#C8C4B8',
        })
        .setOrigin(0.5);

      const signStatus = this.add
        .text(0, 15, 'OPEN', {
          fontFamily: '"IBM Plex Mono", monospace',
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#C8E66B',
        })
        .setOrigin(0.5);

      signContainer.add([signBg, signTitle, signMeta, signStatus]);

      // Progress bar drawn right over the serving spot
      const progressBg = this.add.graphics();
      progressBg.setDepth(890);

      // Large comfortable clickable zone covering both desk & waiting lane
      const zoneCenter = this.toScreen(pos.deskX, pos.deskY + 2.6, 20);
      const hitZone = this.add
        .zone(zoneCenter.x, zoneCenter.y, 130, 240)
        .setInteractive({ useHandCursor: !this.ambientDemo });

      if (!this.ambientDemo) {
        hitZone.on('pointerover', () => {
          this.hoveredCounterId = id;
          this.refreshCounterVisuals(this.sim.getSnapshot());
        });
        hitZone.on('pointerout', () => {
          if (this.hoveredCounterId === id) this.hoveredCounterId = null;
          this.refreshCounterVisuals(this.sim.getSnapshot());
        });
        hitZone.on('pointerdown', () => {
          const alreadySelected = this.selectedCounterId === id;
          this.selectedCounterId = id;
          this.callbacks.onCounterSelect?.(id);
          if (alreadySelected) {
            this.callbacks.onCounterJoinRequest?.(id);
          }
          this.refreshCounterVisuals(this.sim.getSnapshot());
        });
      }

      this.counters[id] = {
        id,
        hitZone,
        floorGlow,
        signContainer,
        signBg,
        signTitle,
        signMeta,
        signStatus,
        progressBg,
        clerk,
      };
    }

    this.refreshCounterVisuals(snap);
  }

  private buildQueueStanchions(): void {
    // Draw sleek chrome stanchions & taut cool-blue fabric belts framing each lane
    const laneDividers = [3.75, 7.25];
    for (const lx of laneDividers) {
      const postsY = [2.65, 4.4, 6.2];
      const pg = this.add.graphics();
      pg.setDepth(this.toScreen(lx, 6.2).y - 10);

      for (let i = 0; i < postsY.length; i++) {
        const py = postsY[i];
        const pt = this.toScreen(lx, py);
        // Base disc
        pg.fillStyle(0x242c36, 0.9);
        pg.fillEllipse(pt.x, pt.y + 1, 12, 6);
        // Chrome vertical pole
        pg.lineStyle(3, 0xbec6cf, 1);
        pg.lineBetween(pt.x, pt.y, pt.x, pt.y - 24);
        pg.fillStyle(0xf1eee5, 1);
        pg.fillCircle(pt.x, pt.y - 25, 2.5);

        // Belt strap connecting to next post
        if (i < postsY.length - 1) {
          const nextPt = this.toScreen(lx, postsY[i + 1]);
          pg.lineStyle(3.2, 0x779ebb, 0.85);
          pg.lineBetween(pt.x, pt.y - 19, nextPt.x, nextPt.y - 19);
        }
      }
    }
  }

  private buildPlayer(): void {
    const pt = this.toScreen(this.playerGridPos.x, this.playerGridPos.y);
    this.playerSprite = new CharacterSprite(this, pt.x, pt.y, PLAYER_APPEARANCE, {
      isPlayer: true,
      label: 'YOU',
    });
    this.playerSprite.setDepth(pt.y);

    this.playerProgressBar = this.add.graphics();
    this.playerProgressBar.setDepth(900);
  }

  private syncNPCsImmediate(): void {
    const snap = this.sim.getSnapshot();
    for (const npc of Object.values(snap.npcs)) {
      const slot = getQueueSlotGridPos(npc.counterId, npc.queueIndex);
      const pt = this.toScreen(slot.x, slot.y);
      const sprite = new CharacterSprite(this, pt.x, pt.y, npc.appearance);
      sprite.setDepth(pt.y);
      this.npcVisuals.set(npc.id, {
        id: npc.id,
        sprite,
        gridPos: { ...slot },
        isMoving: false,
        leaving: false,
      });
    }
  }

  private handleSimEvent(ev: SimCallbackEvent): void {
    this.callbacks.onSimEvent?.(ev);

    if (ev.type === 'NPC_ARRIVED') {
      const snap = this.sim.getSnapshot();
      const npc = snap.npcs[ev.npcId];
      if (!npc) return;
      const startPt = this.toScreen(ENTRANCE_POS.x, ENTRANCE_POS.y);
      const sprite = new CharacterSprite(this, startPt.x, startPt.y, npc.appearance);
      sprite.setDepth(startPt.y);
      const managed: ManagedNPC = {
        id: npc.id,
        sprite,
        gridPos: { ...ENTRANCE_POS },
        isMoving: true,
        leaving: false,
      };
      this.npcVisuals.set(npc.id, managed);
      const target = getQueueSlotGridPos(npc.counterId, npc.queueIndex);
      this.tweenNPCTo(managed, buildWalkPath(ENTRANCE_POS, target));
    } else if (ev.type === 'NPC_ADVANCED') {
      const managed = this.npcVisuals.get(ev.npcId);
      if (managed && !managed.leaving) {
        const target = getQueueSlotGridPos(ev.counterId, ev.newIndex);
        this.tweenNPCTo(managed, [target]);
      }
    } else if (ev.type === 'NPC_COMPLETED') {
      const managed = this.npcVisuals.get(ev.npcId);
      if (managed) {
        managed.leaving = true;
        const exitPath = buildWalkPath(managed.gridPos, EXIT_POS);
        this.tweenNPCTo(managed, exitPath, () => {
          managed.sprite.destroy();
          managed.delayBadge?.destroy();
          this.npcVisuals.delete(ev.npcId);
        });
      }
      const deskPt = this.toScreen(COUNTER_GRID_POS[ev.counterId].deskX, COUNTER_GRID_POS[ev.counterId].deskY, 55);
      if (!this.ambientDemo) {
        this.spawnFloatingText(deskPt.x, deskPt.y, '✓', '#C8E66B');
      }
    } else if (ev.type === 'PLAYER_JOINED') {
      const snap = this.sim.getSnapshot();
      const targetSlot = getQueueSlotGridPos(
        ev.counterId,
        snap.player.queuePosition ?? snap.counters[ev.counterId].queue.length
      );
      const path = buildWalkPath(this.playerGridPos, targetSlot);
      this.tweenPlayerAlongPath(path);

      if (ev.isSwitch) {
        const pt = this.toScreen(this.playerGridPos.x, this.playerGridPos.y, 70);
        this.spawnFloatingText(pt.x, pt.y, `SWITCH −${Math.round(ev.penaltySec)}s`, '#E8A84A');
      }
    } else if (ev.type === 'PLAYER_TASK_COMPLETED') {
      const pt = this.toScreen(this.playerGridPos.x, this.playerGridPos.y, 72);
      this.spawnFloatingText(pt.x, pt.y, `STAMPED · ${ev.taskTitle}`, '#C8E66B');
      // Walk player back out to the open lobby for next task (or victory stance)
      this.tweenPlayerAlongPath(buildWalkPath(this.playerGridPos, PLAYER_LOBBY_POS));
    } else if (ev.type === 'COUNTER_EVENT' && ev.notice.counterId) {
      const pt = this.toScreen(
        COUNTER_GRID_POS[ev.notice.counterId].deskX,
        COUNTER_GRID_POS[ev.notice.counterId].deskY,
        92
      );
      const color =
        ev.notice.type === 'COUNTER_PAUSED'
          ? '#DF725D'
          : ev.notice.type === 'FAST_TRACK' || ev.notice.type === 'COUNTER_RESUMED'
            ? '#C8E66B'
            : '#E8A84A';
      this.spawnFloatingText(pt.x, pt.y, ev.notice.title.toUpperCase(), color);
    }
  }

  private tweenNPCTo(
    managed: ManagedNPC,
    waypoints: IsoPoint[],
    onDone?: () => void
  ): void {
    if (waypoints.length === 0) {
      managed.isMoving = false;
      managed.sprite.setWalkAmount(0);
      onDone?.();
      return;
    }

    const next = waypoints[0];
    const rest = waypoints.slice(1);
    const targetPt = this.toScreen(next.x, next.y);
    const dist = Math.hypot(targetPt.x - managed.sprite.x, targetPt.y - managed.sprite.y);
    const speedFactor = this.sim.getSimSpeed();
    const dur = this.reducedMotion ? 80 : Math.max(180, Math.min(900, (dist / 130) * (580 / Math.sqrt(speedFactor))));

    managed.isMoving = true;
    managed.sprite.setWalkAmount(1);
    this.tweens.killTweensOf(managed.sprite);
    this.tweens.add({
      targets: managed.sprite,
      x: targetPt.x,
      y: targetPt.y,
      duration: dur,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        managed.sprite.setDepth(managed.sprite.y);
      },
      onComplete: () => {
        managed.gridPos = { ...next };
        if (rest.length > 0) {
          this.tweenNPCTo(managed, rest, onDone);
        } else {
          managed.isMoving = false;
          managed.sprite.setWalkAmount(0);
          onDone?.();
        }
      },
    });
  }

  private tweenPlayerAlongPath(waypoints: IsoPoint[]): void {
    if (waypoints.length === 0) {
      this.playerMoving = false;
      this.playerSprite.setWalkAmount(0);
      this.pathGraphics.clear();
      return;
    }

    // Draw subtle dotted lime walking path
    this.pathGraphics.clear();
    if (!this.ambientDemo) {
      this.pathGraphics.lineStyle(2.2, 0xc8e66b, 0.55);
      let prev = this.toScreen(this.playerGridPos.x, this.playerGridPos.y);
      for (const wp of waypoints) {
        const cur = this.toScreen(wp.x, wp.y);
        const steps = 10;
        for (let i = 0; i < steps; i += 2) {
          const t1 = i / steps;
          const t2 = Math.min(1, (i + 1) / steps);
          this.pathGraphics.lineBetween(
            prev.x + (cur.x - prev.x) * t1,
            prev.y + (cur.y - prev.y) * t1,
            prev.x + (cur.x - prev.x) * t2,
            prev.y + (cur.y - prev.y) * t2
          );
        }
        prev = cur;
      }
    }

    const next = waypoints[0];
    const rest = waypoints.slice(1);
    const targetPt = this.toScreen(next.x, next.y);
    const dist = Math.hypot(targetPt.x - this.playerSprite.x, targetPt.y - this.playerSprite.y);
    const dur = this.reducedMotion ? 90 : Math.max(200, Math.min(720, (dist / 160) * 460));

    this.playerWalkTween?.stop();
    this.playerMoving = true;
    this.playerSprite.setWalkAmount(1);

    this.playerWalkTween = this.tweens.add({
      targets: this.playerSprite,
      x: targetPt.x,
      y: targetPt.y,
      duration: dur,
      ease: 'Quad.easeInOut',
      onUpdate: () => {
        this.playerSprite.setDepth(this.playerSprite.y);
      },
      onComplete: () => {
        this.playerGridPos = { ...next };
        if (rest.length > 0) {
          this.tweenPlayerAlongPath(rest);
        } else {
          this.playerMoving = false;
          this.playerSprite.setWalkAmount(0);
          this.pathGraphics.clear();
        }
      },
    });
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: '"IBM Plex Mono", monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color,
        backgroundColor: '#171C24',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5)
      .setDepth(1200);

    this.floatTexts.push(label);
    this.tweens.add({
      targets: label,
      y: y - 42,
      alpha: 0,
      duration: 1550,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        label.destroy();
        this.floatTexts = this.floatTexts.filter((t) => t !== label);
      },
    });
  }

  private refreshCounterVisuals(snap: SimulationSnapshot): void {
    const activeTask = snap.tasks.find((t) => !t.completed) ?? null;

    for (const id of COUNTER_IDS) {
      const visual = this.counters[id];
      const state = snap.counters[id];
      if (!visual || !state) continue;

      const isSelected = !this.ambientDemo && this.selectedCounterId === id;
      const isHovered = !this.ambientDemo && this.hoveredCounterId === id;
      const isPlayerHere = snap.player.counterId === id;
      const isEligible = !activeTask || activeTask.eligibleCounters.includes(id);

      // Floor highlight lane
      const fg = visual.floorGlow;
      fg.clear();
      const laneX = COUNTER_GRID_POS[id].deskX;
      const highlightColor = isPlayerHere
        ? 0xc8e66b
        : !isEligible
          ? 0xdf725d
          : isSelected || isHovered
            ? 0xc8e66b
            : 0x779ebb;
      const alpha = isPlayerHere
        ? 0.16
        : isSelected
          ? 0.15
          : isHovered
            ? 0.1
            : state.status === 'PAUSED'
              ? 0.11
              : 0;

      if (alpha > 0 || !isEligible) {
        this.drawIsoPolygon(
          fg,
          [
            this.toScreen(laneX - 0.9, 2.55),
            this.toScreen(laneX + 0.9, 2.55),
            this.toScreen(laneX + 0.9, 7.55),
            this.toScreen(laneX - 0.9, 7.55),
          ],
          state.status === 'PAUSED' ? 0xdf725d : highlightColor,
          state.status === 'PAUSED' ? 0.14 : Math.max(0.05, alpha),
          state.status === 'PAUSED' ? 0xdf725d : highlightColor,
          isSelected || isPlayerHere ? 2.2 : 1.2,
          isSelected || isPlayerHere ? 0.85 : 0.45
        );
      }

      // Signboard
      const sb = visual.signBg;
      sb.clear();
      const borderCol =
        state.status === 'PAUSED'
          ? 0xdf725d
          : state.status === 'DELAYED'
            ? 0xe8a84a
            : isSelected || isPlayerHere
              ? 0xc8e66b
              : 0x45505e;
      sb.fillStyle(0x171c24, 0.94);
      sb.fillRoundedRect(-58, -26, 116, 52, 4);
      sb.lineStyle(isSelected || isPlayerHere ? 2.2 : 1.2, borderCol, 0.95);
      sb.strokeRoundedRect(-58, -26, 116, 52, 4);

      const waitingCount = state.queue.length + (state.currentCustomerId ? 1 : 0);
      visual.signTitle.setText(`COUNTER ${id}`);
      visual.signMeta.setText(
        `${waitingCount} in line · ~${formatDurationShort(state.estimate.expectedWaitSec)}`
      );

      if (state.status === 'PAUSED') {
        visual.signStatus
          .setText(`PAUSED · ${Math.ceil(state.pauseRemainingSec)}s`)
          .setColor('#DF725D');
      } else if (state.status === 'DELAYED') {
        visual.signStatus.setText('SLOW · DELAY').setColor('#E8A84A');
      } else if (!isEligible && !this.ambientDemo) {
        visual.signStatus.setText('NOT ELIGIBLE').setColor('#8C929B');
      } else {
        visual.signStatus
          .setText(`OPEN · ${state.config.avgServiceSec}s avg`)
          .setColor(isPlayerHere ? '#C8E66B' : '#779EBB');
      }

      // Live service progress bar above current customer at counter
      const pb = visual.progressBg;
      pb.clear();
      if (state.currentCustomerId && state.status !== 'PAUSED') {
        let ratio = 0;
        let barColor = 0xc8e66b;
        if (state.currentCustomerId === 'PLAYER') {
          ratio =
            snap.player.serviceTotalSec > 0
              ? 1 - snap.player.serviceRemainingSec / snap.player.serviceTotalSec
              : 0;
          barColor = 0xc8e66b;
        } else {
          const npc = snap.npcs[state.currentCustomerId];
          if (npc) {
            ratio =
              npc.baseServiceDuration > 0
                ? Math.max(0, Math.min(1, 1 - npc.remainingServiceTime / npc.baseServiceDuration))
                : 0;
            barColor = npc.hasDelayed ? 0xe8a84a : 0x779ebb;
          }
        }
        const sp = this.toScreen(COUNTER_GRID_POS[id].deskX, COUNTER_GRID_POS[id].deskY + 1.05, 68);
        pb.fillStyle(0x171c24, 0.85);
        pb.fillRect(sp.x - 18, sp.y - 3, 36, 5);
        pb.fillStyle(barColor, 1);
        pb.fillRect(sp.x - 17, sp.y - 2, Math.max(2, 34 * ratio), 3);
      }
    }
  }

  private updateAmbientEffects(timeMs: number, snap: SimulationSnapshot): void {
    // Rotating wall clock hands driven by simulated time!
    const ch = this.clockHands;
    ch.clear();
    const { x: cx, y: cy } = this.wallClockCenter;
    const simMins = snap.elapsedTimeSec / 60;
    const minAng = (simMins / 60) * Math.PI * 2 - Math.PI / 2;
    const hrAng = ((10 + simMins / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    ch.lineStyle(1.8, 0x171c24, 1);
    ch.lineBetween(cx, cy, cx + Math.cos(hrAng) * 6, cy + Math.sin(hrAng) * 6);
    ch.lineStyle(1.2, 0xdf725d, 1);
    ch.lineBetween(cx, cy, cx + Math.cos(minAng) * 9.5, cy + Math.sin(minAng) * 9.5);
    ch.fillStyle(0x171c24, 1);
    ch.fillCircle(cx, cy, 1.8);

    // Subtle rotating ceiling fan shadow projected gently on terrazzo floor
    if (!this.reducedMotion) {
      const fs = this.fanShadow;
      fs.clear();
      const fanCenter = this.toScreen(5.5, 4.9);
      const ang = timeMs * 0.0022;
      fs.lineStyle(7, 0x171c24, 0.045);
      for (let i = 0; i < 3; i++) {
        const a = ang + (i * Math.PI * 2) / 3;
        fs.lineBetween(
          fanCenter.x,
          fanCenter.y,
          fanCenter.x + Math.cos(a) * 62,
          fanCenter.y + Math.sin(a) * 28
        );
      }
    }
  }

  update(timeMs: number, deltaMs: number): void {
    // Advance authoritative simulation (when paused, sim.stepReal does nothing!)
    this.sim.stepReal(deltaMs / 1000);
    const snap = this.sim.getSnapshot();

    // Update character idle / walk / impatience animations
    const playerImpatience = Math.max(0, 1 - snap.player.patience / 100);
    this.playerSprite.setImpatience(playerImpatience);
    this.playerSprite.updateAnim(timeMs);

    // Keep player smoothly advancing when queue shrinks ahead of them
    if (
      !this.ambientDemo &&
      !this.playerMoving &&
      snap.player.counterId &&
      snap.player.queuePosition !== null
    ) {
      const targetSlot = getQueueSlotGridPos(snap.player.counterId, snap.player.queuePosition);
      const dist = Math.hypot(
        targetSlot.x - this.playerGridPos.x,
        targetSlot.y - this.playerGridPos.y
      );
      if (dist > 0.25) {
        this.tweenPlayerAlongPath([targetSlot]);
      }
    }

    // Clerks & NPCs animation
    for (const id of COUNTER_IDS) {
      this.counters[id]?.clerk.updateAnim(timeMs);
    }

    for (const managed of this.npcVisuals.values()) {
      managed.sprite.updateAnim(timeMs);
    }

    this.updateAmbientEffects(timeMs, snap);

    // Throttle HUD snapshot sync + overhead signboard redraws cleanly (~10 Hz)
    this.snapshotAccum += deltaMs;
    if (this.snapshotAccum >= 95) {
      this.snapshotAccum = 0;
      this.refreshCounterVisuals(snap);
      this.callbacks.onSnapshot?.(snap);
    }
  }
}
