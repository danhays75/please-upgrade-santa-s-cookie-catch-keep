import {
  type ArtAssetKey,
  getArtImages,
  loadArtAssets,
  subscribeArt,
} from "./artAssets";
import { RunGuard, type RunSummary } from "./integrity";
import { type SantaAnimator, createSantaAnimator } from "./santaAnim";
import {
  CATCH_BAND,
  GROUND_Y,
  SANTA_TOP,
  SPAWN_MARGIN,
  SPAWN_Y,
  type ScheduleEntry,
  WIDTH,
  generateSchedule,
} from "./schedule";
import {
  POWERUP_INDEX,
  SANTA_POSE_INDEX,
  TREAT_INDEX,
  VILLAIN_POSE_INDEX,
  drawDizzyStars,
  drawElf,
  drawItem,
  drawPowerUp,
  drawPresent,
  drawReins,
  drawSantaSprite,
  drawSheetCell,
  drawSleigh,
  drawSmokePuff,
  drawStarItem,
  drawVillainPlaceholder,
  drawVillainPose,
} from "./sprites";
import type {
  ActivePowerUp,
  CoalProjectile,
  ElfState,
  EngineCallbacks,
  FallingItem,
  GameMode,
  GamePhase,
  HudState,
  ItemKind,
  Particle,
  Popup,
  PowerUp,
  PowerUpKind,
  RecordedCatch,
  RecordedCoalHit,
  RecordedPowerUp,
  RunEvents,
  SantaPose,
  SantaState,
  SantaXSample,
  SleighItem,
  SmokePuff,
  Snowflake,
  Villain,
} from "./types";

const STEP = 1 / 60;
const MAX_FRAME = 0.1;
const LEVEL_SECONDS = 30;
const START_LIVES = 3;
const MAX_LIVES = 5;

/** Power-up tuning. Durations in seconds. */
const POWERUP = {
  firstDelay: 6,
  minGap: 12,
  maxGap: 20,
  present: 10,
  nose: 8,
  globe: 6,
  gingerbreadChance: 1 / 8,
  magnetRadius: 220,
  magnetPull: 520,
  slowFactor: 0.45,
} as const;

const POWERUP_COLORS: Record<PowerUpKind, string> = {
  present: "#f6c945",
  nose: "#e23b34",
  globe: "#5fb8e8",
  gingerbread: "#c98a4a",
};

const POWERUP_LABELS: Record<PowerUpKind, string> = {
  present: "Big Present!",
  nose: "Red Nose!",
  globe: "Snow Globe!",
  gingerbread: "Extra Life!",
};

/** Sneaky Elf tuning. Times in seconds. */
const ELF = {
  minLevel: 3,
  minGap: 15,
  maxGap: 25,
  crossSeconds: 4.2,
  dropAt: 0.6,
  snatchBand: 70,
} as const;

/** Cookie Storm tuning. Times in seconds. */
const STORM = {
  duration: 8,
  comboTrigger: 10,
  levelEvery: 3,
  spawnFactor: 0.3,
  goldenChance: 0.22,
  bannerSeconds: 1.8,
} as const;

/** Sleigh Dash tuning. Times in seconds. */
const SLEIGH = {
  duration: 20,
  everyLevels: 4,
  spawnMin: 0.42,
  spawnMax: 0.8,
  smokeMin: 1.1,
  smokeMax: 2.2,
  knockback: 190,
  stun: 0.55,
  summarySeconds: 2.6,
} as const;

/**
 * Display-only score estimate. These values are NOT authoritative: the backend
 * computes the real score from the recorded events. They exist only so the HUD
 * shows a number that matches an honest round. Nothing here is ever sent or
 * saved — the front end submits events, never points.
 */
const ESTIMATE = {
  cookie: 10,
  milk: 15,
  goldenCookie: 50,
  elfSack: 100,
  sleighStar: 25,
  sleighPresent: 50,
} as const;

/** Coal Monster villain tuning. Times in seconds. */
const VILLAIN = {
  /** Windup warning time: 0.6 s at level 1, lerped down to 0.35 s by level 8. */
  windupLevel1: 0.6,
  windupHigh: 0.35,
  windupHighLevel: 8,
  /** Drop-in animation length (falls from above the top edge). */
  dropSeconds: 0.34,
  /** Upward exit animation length (zips back off the top edge). */
  exitSeconds: 0.3,
  /** How long he lingers near the top before winding up. */
  idleSeconds: 0.25,
  /** Reaction (cackle / tantrum) hold before zipping up. */
  reactSeconds: 0.7,
  /** Chance a throw is a slow high lob (pose 4). */
  lobChance: 0.2,
  /** Coal projectile tuning. */
  throwSpeed: 520,
  lobSpeed: 380,
  gravity: 900,
  lobGravity: 620,
  /** Random lead/miss offset (px) added to Santa's x at throw time. */
  leadMax: 90,
  /** Size relative to Santa (about 1.6x the old 0.82, so clearly bigger). */
  sizeFactor: 1.31,
  /** Level at which a second villain (one per side) may appear. */
  twoVillainLevel: 4,
} as const;

/**
 * Base wait (seconds) between Coal Monster appearances, indexed by level.
 * These are the 12%-longer values; each is jittered by ±25% at runtime.
 * Index 7 covers level 8 and above.
 */
const VILLAIN_CADENCE_BY_LEVEL = [
  1.18, 1.08, 0.97, 0.87, 0.77, 0.67, 0.57, 0.47,
] as const;

/** Feel tuning. */
const FEEL = {
  comboAura: 5,
  hoHoMilestones: 5,
  bellyEvery: 10,
  bellyMax: 10,
  shakeDecay: 3.2,
  shakeMag: 14,
} as const;

interface SnowLayer {
  flakes: Snowflake[];
  speed: number;
  size: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}

interface Cloud {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
}

interface Chimney {
  x: number;
  y: number;
  w: number;
  h: number;
  phase: number;
}

interface LightBulb {
  x: number;
  y: number;
  color: string;
  phase: number;
}

interface AuroraBand {
  y: number;
  amp: number;
  speed: number;
  phase: number;
  hue: string;
}

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cb: EngineCallbacks;

  private width = 0;
  private height = 0;
  private dpr = 1;

  private phase: GamePhase = "start";
  private mode: GameMode = "rooftop";
  private score = 0;
  private level = 1;
  private lives = START_LIVES;
  private combo = 0;
  private best = 0;
  private lastKind: ItemKind | null = null;

  private elapsed = 0;
  private nextId = 1;
  private time = 0;

  private items: FallingItem[] = [];
  private powerUps: PowerUp[] = [];
  private activePowerUps: ActivePowerUp[] = [];
  private powerUpTimer = 0;
  private elf: ElfState | null = null;
  private elfTimer = 0;

  // Coal Monster villain + thrown coal
  private villains: Villain[] = [];
  private coal: CoalProjectile[] = [];
  private villainTimer = 0;

  private popups: Popup[] = [];
  private particles: Particle[] = [];
  private snow: SnowLayer[] = [];

  private stars: Star[] = [];
  private clouds: Cloud[] = [];
  private chimneys: Chimney[] = [];
  private lights: LightBulb[] = [];
  private aurora: AuroraBand[] = [];

  private santaX = 0;
  private santaTargetX = 0;
  private santaFacing = 1;
  private santaVX = 0;
  private munch = 0;
  private gulp = 0;
  private dizzy = 0;
  private flash = 0;
  private banner: string | null = null;
  private bannerTimer = 0;
  private comboFlash = 0;
  private snowBuildup = 0;

  // feel effects
  private shake = 0;
  private cookiesEaten = 0;
  private bestBeaten = false;

  // rigged Santa animation
  private animator: SantaAnimator = createSantaAnimator();
  private santaPose: SantaPose = {};
  private santaState: SantaState = "idle";
  private santaDizzy = 0;
  /** Pose cross-fade: the pose we are fading from and 0..1 progress. */
  private santaPrevPoseIndex: number = SANTA_POSE_INDEX.run;
  private santaCurrentPoseIndex: number = SANTA_POSE_INDEX.run;
  private santaPoseFade = 1;
  /** 0..1 walk-cycle weight from the animator (drives rig vs. sprite choice). */
  private santaWalk = 0;
  private pendingCatch: "cookie" | "milk" | null = null;
  private pendingCoal = false;
  private pendingHappy = false;
  private pendingVictory = false;

  // Sleigh Dash rigged Santa (separate animator so rooftop state is untouched)
  private sleighAnimator: SantaAnimator = createSantaAnimator();
  private sleighPose: SantaPose = {};
  private sleighDizzy = 0;
  private sleighCatch: "cookie" | "milk" | null = null;
  private sleighCoal = false;
  private sleighHappy = false;

  private stormTimer = 0;
  private stormActive = false;
  private stormComboArmed = true;
  private stormLevelArmed = true;

  // Sleigh Dash state
  private sleighTimer = 0;
  private sleighStartAtMs = 0;
  private sleighBonus = 0;
  private sleighTotal = 0;
  private sleighItems: SleighItem[] = [];
  private smoke: SmokePuff[] = [];
  private sleighSpawnTimer = 0;
  private smokeTimer = 0;
  private sleighStun = 0;
  private sleighKnock = 0;
  private sleighArmed = true;
  private summaryTimer = 0;

  private bgCanvas: HTMLCanvasElement | null = null;
  private bgLevel = -1;

  // Supplied illustration images (empty until they load; drawn art is fallback).
  private art: Partial<Record<ArtAssetKey, HTMLImageElement>> = {};
  private unsubArt: (() => void) | null = null;

  private keys = { left: false, right: false };
  private pointerActive = false;
  private pointerX = 0;

  private raf = 0;
  private lastTime = 0;
  private accumulator = 0;
  private lastHud = "";

  /** In-page integrity guard: checksum + game-clock check per fixed step. */
  private guard = new RunGuard();
  /** Fixed-step ticks elapsed this run (the game clock). */
  private ticks = 0;

  // ---- backend round event log (events only, never points) ----
  /** Ordered catches this run, each with its schedule index and ms since origin. */
  private recordedCatches: RecordedCatch[] = [];
  /** Ordered coal hits, each with ms since the origin. */
  private recordedCoalHits: RecordedCoalHit[] = [];
  /** Ordered power-up / bonus-stage entries, each with ms since the origin. */
  private recordedPowerUps: RecordedPowerUp[] = [];
  /** Santa centre-x samples (~every 100 ms) with ms since the origin. */
  private recordedSamples: SantaXSample[] = [];
  /** Countdown to the next Santa x sample, in seconds. */
  private sampleTimer = 0;
  /**
   * Round origin in epoch ms. Retained only so the constructor signature stays
   * compatible; the event clock is the engine's own play clock (`elapsed`).
   */
  private roundOriginMs = 0;

  // ---- seeded drop schedule (shared with the backend) ----
  /** The whole drop schedule for this round, built from the round seed. */
  private schedule: ScheduleEntry[] = [];
  /** Index of the next schedule entry to spawn. */
  private scheduleCursor = 0;
  /** Schedule indices of coal throws already released by the Coal Monster. */
  private thrownCoal = new Set<number>();
  /** Schedule indices of items already caught (so each is recorded once). */
  private caughtIndices = new Set<number>();

  constructor(canvas: HTMLCanvasElement, cb: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    this.ctx = ctx;
    this.cb = cb;
    this.resize();
    this.buildSnow();
    this.santaX = this.width / 2;
    this.santaTargetX = this.santaX;
    this.lastTime = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    this.pushHud(true);
    // Preload the supplied illustrations. The procedural art keeps rendering
    // until the images arrive; when they do, rebuild the cached background so
    // the cover-fit rooftop appears without waiting for a resize.
    this.art = getArtImages();
    this.unsubArt = subscribeArt(() => {
      this.art = getArtImages();
      this.bgLevel = -1;
      this.buildBackground();
    });
    void loadArtAssets();
  }

  // ---- public API ----

  setBest(best: number): void {
    this.best = best;
    this.pushHud(true);
  }

  start(roundOriginMs?: number, seed?: bigint): void {
    this.phase = "playing";
    this.mode = "rooftop";
    this.score = 0;
    this.level = 1;
    this.lives = START_LIVES;
    this.combo = 0;
    this.lastKind = null;
    this.elapsed = 0;
    this.items = [];
    this.powerUps = [];
    this.activePowerUps = [];
    this.powerUpTimer = POWERUP.firstDelay;
    this.elf = null;
    this.elfTimer = ELF.minGap;
    this.villains = [];
    this.coal = [];
    this.villainTimer = 0.6;
    this.popups = [];
    this.particles = [];
    this.munch = 0;
    this.gulp = 0;
    this.dizzy = 0;
    this.flash = 0;
    this.banner = null;
    this.bannerTimer = 0;
    this.comboFlash = 0;
    this.snowBuildup = 0;
    this.shake = 0;
    this.cookiesEaten = 0;
    this.bestBeaten = false;
    this.animator.reset();
    this.santaPose = {};
    this.santaDizzy = 0;
    this.santaPrevPoseIndex = SANTA_POSE_INDEX.run;
    this.santaCurrentPoseIndex = SANTA_POSE_INDEX.run;
    this.santaPoseFade = 1;
    this.santaWalk = 0;
    this.pendingCatch = null;
    this.pendingCoal = false;
    this.pendingHappy = false;
    this.pendingVictory = false;
    this.sleighAnimator.reset();
    this.sleighPose = {};
    this.sleighDizzy = 0;
    this.sleighCatch = null;
    this.sleighCoal = false;
    this.sleighHappy = false;
    this.stormTimer = 0;
    this.stormActive = false;
    this.stormComboArmed = true;
    this.stormLevelArmed = true;
    this.sleighArmed = true;
    this.sleighStartAtMs = 0;
    this.sleighItems = [];
    this.smoke = [];
    this.sleighBonus = 0;
    this.sleighTotal = 0;
    this.sleighStun = 0;
    this.sleighKnock = 0;
    this.summaryTimer = 0;
    this.santaX = this.width / 2;
    this.santaTargetX = this.santaX;
    this.bgLevel = -1;
    this.ticks = 0;
    this.guard.reset();
    // Fresh event log. The origin is the backend round start when known, else
    // the local start time (saving is refused in that case, but play continues).
    this.recordedCatches = [];
    this.recordedCoalHits = [];
    this.recordedPowerUps = [];
    this.recordedSamples = [];
    this.sampleTimer = 0;
    this.roundOriginMs =
      typeof roundOriginMs === "number" && Number.isFinite(roundOriginMs)
        ? roundOriginMs
        : Date.now();
    // Build the whole drop schedule from the round seed (or an empty schedule
    // when no seed is known yet — `setSeed` rebuilds it once it arrives).
    this.schedule = [];
    this.scheduleCursor = 0;
    this.thrownCoal = new Set();
    this.caughtIndices = new Set();
    if (typeof seed === "bigint") this.setSeed(seed);
    this.buildBackground();
    this.pushHud(true);
  }

  /**
   * Build the round's drop schedule from the backend seed. Called at start when
   * the seed is already known, or once `startRound` resolves. Ignored once the
   * run has ended.
   */
  setSeed(seed: bigint): void {
    if (this.phase === "over" || this.phase === "start") return;
    this.schedule = generateSchedule(seed);
    this.scheduleCursor = 0;
    this.thrownCoal = new Set();
    this.caughtIndices = new Set();
  }

  /**
   * Milliseconds of play time since the round started. This is the single game
   * clock: it advances only while playing or in Sleigh Dash (it stops during
   * pause and on the start/over screens), so it is always <= the backend's
   * measured real elapsed time and every recorded `atMs` stays within the
   * backend's timing slack. It drives schedule spawning, item fall, the level
   * and every recorded event time.
   */
  private atMs(): number {
    return Math.max(0, Math.round(this.elapsed * 1000));
  }

  /**
   * The play-clock time at which a scheduled item's reference-space y equals
   * its current on-screen position, per the fall model
   * `y = SPAWN_Y + fallSpeed * (gameMs - spawnAtMs) / 1000`. Recording the catch
   * at this time keeps the submitted `atMs` exactly consistent with the height
   * the backend replays. Items without a schedule entry (elf sacks, sleigh
   * treats) fall back to the current play clock.
   */
  private catchAtMs(item: FallingItem): number {
    const entry =
      item.scheduleIndex !== undefined
        ? this.schedule[item.scheduleIndex]
        : undefined;
    if (!entry || !entry.fallSpeed) return this.atMs();
    const refY = this.canvasYToRef(item.y);
    const elapsed = ((refY - SPAWN_Y) / entry.fallSpeed) * 1000;
    return Math.max(0, Math.round(entry.spawnAtMs + elapsed));
  }

  /**
   * Kept for the existing caller in SantaGame.tsx. The event clock is now the
   * engine's own play clock, so the backend round origin is no longer needed;
   * this is a no-op that preserves the public API.
   */
  setRoundOrigin(_originMs: number): void {
    // Intentionally ignored: the play clock is the only game clock.
  }

  /** Read-only run summary for the React shell (Game Over screen). */
  getRunSummary(): RunSummary {
    return {
      score: this.score,
      level: this.level,
      elapsedSeconds: this.guard.elapsedSeconds(),
      tampered: this.guard.isTampered(),
    };
  }

  /** The ordered event log for this run (types + times only, never points). */
  getRunEvents(): RunEvents {
    return {
      catches: this.recordedCatches.slice(),
      coalHits: this.recordedCoalHits.slice(),
      powerUps: this.recordedPowerUps.slice(),
      xSamples: this.recordedSamples.slice(),
    };
  }

  /** True when the game is actively running (rooftop or Sleigh Dash). */
  isRunning(): boolean {
    return this.phase === "playing" || this.phase === "sleigh";
  }

  pause(): void {
    if (!this.isRunning()) return;
    this.phase = "paused";
    // Freeze the integrity wall clock so a legitimate pause is not flagged.
    this.guard.pause();
    // Drop any accumulated fixed-step backlog so resuming never fast-forwards.
    this.accumulator = 0;
    this.lastTime = performance.now();
    this.pushHud(true);
  }

  resume(): void {
    if (this.phase !== "paused") return;
    this.phase = this.mode === "sleigh" ? "sleigh" : "playing";
    // Resume the integrity wall clock from where the pause froze it.
    this.guard.resume();
    this.accumulator = 0;
    this.lastTime = performance.now();
    this.pushHud(true);
  }

  /** Toggle pause based on the engine's own phase; returns the new phase. */
  togglePause(): GamePhase {
    if (this.isRunning()) this.pause();
    else if (this.phase === "paused") this.resume();
    return this.phase;
  }

  setKey(dir: "left" | "right", down: boolean): void {
    this.keys[dir] = down;
  }

  setPointer(x: number | null): void {
    if (x === null) {
      this.pointerActive = false;
      return;
    }
    this.pointerActive = true;
    this.pointerX = x;
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.santaX = Math.min(
      Math.max(this.santaX, this.margin()),
      w - this.margin(),
    );
    this.santaTargetX = this.santaX;
    this.buildSnow();
    this.buildScene();
    this.bgLevel = -1;
    this.buildBackground();
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.unsubArt?.();
    this.unsubArt = null;
  }

  // ---- layout helpers ----

  private margin(): number {
    return Math.max(46, Math.min(70, this.width * 0.09));
  }

  private santaSize(): number {
    // ~1.4x the original body: base 96-150 scaled up, cap raised so wide
    // screens actually grow instead of pinning at the old 150px ceiling.
    return Math.max(134, Math.min(210, this.width * 0.28));
  }

  private itemSize(): number {
    return Math.max(52, Math.min(72, this.width * 0.11));
  }

  private groundY(): number {
    return this.height - Math.max(56, this.height * 0.1);
  }

  private catchY(): number {
    return this.groundY() - this.santaSize() * 0.55;
  }

  /**
   * Map a y in the backend's 960×540 reference space into the live canvas.
   * The reference ground (GROUND_Y) lands on the canvas ground line, so a
   * schedule item's y computed by the backend replay maps to the same visual
   * height the engine draws it at.
   */
  private refYToCanvas(refY: number): number {
    return this.groundY() + (refY - GROUND_Y);
  }

  /**
   * Inverse of `refYToCanvas`: map a live canvas y back into the backend's
   * 960×540 reference space. Used to record a catch at the reference-space
   * height the backend replay will compute for it.
   */
  private canvasYToRef(canvasY: number): number {
    return GROUND_Y + (canvasY - this.groundY());
  }

  /**
   * The catch band in the backend's reference space, mapped to the canvas.
   * The backend accepts a catch when the item's reference y is within
   * [SANTA_TOP - CATCH_BAND, SANTA_TOP + CATCH_BAND]; this is that same band
   * on screen, so an honest catch is always at the height the backend expects.
   */
  private catchBandCanvas(): { lo: number; hi: number } {
    return {
      lo: this.refYToCanvas(SANTA_TOP - CATCH_BAND),
      hi: this.refYToCanvas(SANTA_TOP + CATCH_BAND),
    };
  }

  private sleighY(): number {
    return this.height * 0.62;
  }

  private buildSnow(): void {
    const layers: SnowLayer[] = [
      { speed: 22, size: 1.6, flakes: [] },
      { speed: 46, size: 2.6, flakes: [] },
      { speed: 82, size: 3.8, flakes: [] },
    ];
    const count = Math.round((this.width * this.height) / 14000);
    for (const layer of layers) {
      const n = Math.max(18, Math.round(count * (layer.size / 3)));
      for (let i = 0; i < n; i++) {
        layer.flakes.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          r: layer.size * (0.7 + Math.random() * 0.6),
          speed: layer.speed * (0.8 + Math.random() * 0.4),
          drift: 8 + Math.random() * 18,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.35 + Math.random() * 0.5,
        });
      }
    }
    this.snow = layers;
  }

  private buildScene(): void {
    const w = this.width;
    const h = this.height;
    const gy = this.groundY();

    // stars
    this.stars = [];
    const starCount = Math.round((w * h) / 22000);
    for (let i = 0; i < starCount; i++) {
      this.stars.push({
        x: (((i * 97.13) % w) + w) % w,
        y: (((i * 53.7) % (h * 0.55)) + h * 0.55) % (h * 0.55),
        r: (i % 3 === 0 ? 1.7 : 1) * 0.9,
        phase: (i * 1.7) % (Math.PI * 2),
        speed: 0.6 + ((i * 13) % 10) / 12,
      });
    }

    // clouds
    this.clouds = [];
    const cloudCount = Math.max(3, Math.round(w / 320));
    for (let i = 0; i < cloudCount; i++) {
      this.clouds.push({
        x: (i / cloudCount) * w + Math.random() * 80,
        y: h * (0.12 + Math.random() * 0.22),
        w: 90 + Math.random() * 90,
        h: 26 + Math.random() * 18,
        speed: 4 + Math.random() * 6,
      });
    }

    // chimneys on the skyline
    this.chimneys = [];
    const buildingH = Math.min(150, h * 0.2);
    let x = -10;
    let i = 0;
    while (x < w + 10) {
      const bw = 26 + ((i * 37) % 34);
      const bh = buildingH * (0.45 + ((i * 53) % 55) / 100);
      if (i % 2 === 0) {
        this.chimneys.push({
          x: x + bw * 0.6,
          y: gy - 6 - bh,
          w: 10,
          h: 16,
          phase: Math.random() * Math.PI * 2,
        });
      }
      x += bw + 6;
      i++;
    }

    // string lights across the top of the rooftop
    this.lights = [];
    const colors = ["#e23b34", "#f6c945", "#4fbf7a", "#4a8fe0", "#e88a7a"];
    const span = w;
    const bulbs = Math.max(10, Math.round(span / 46));
    for (let b = 0; b < bulbs; b++) {
      const bx = (b / (bulbs - 1)) * span;
      const sag = Math.sin((b / (bulbs - 1)) * Math.PI) * 14;
      this.lights.push({
        x: bx,
        y: gy - 34 + sag,
        color: colors[b % colors.length],
        phase: (b * 0.9) % (Math.PI * 2),
      });
    }

    // aurora bands (used at higher levels and in Sleigh Dash)
    this.aurora = [];
    const hues = ["#4fbf7a", "#5fb8e8", "#a06be0", "#4fbf7a"];
    for (let a = 0; a < 4; a++) {
      this.aurora.push({
        y: h * (0.16 + a * 0.05),
        amp: 18 + a * 8,
        speed: 0.25 + a * 0.08,
        phase: a * 1.3,
        hue: hues[a % hues.length],
      });
    }
  }

  // ---- cached background ----

  private buildBackground(): void {
    const w = this.width;
    const h = this.height;
    const bg = document.createElement("canvas");
    bg.width = Math.round(w * this.dpr);
    bg.height = Math.round(h * this.dpr);
    const bctx = bg.getContext("2d");
    if (!bctx) return;
    bctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Prefer the supplied rooftop illustration (cover-fit, ledge under Santa).
    // Fall back to the procedural sky/rooftop when the image is missing.
    const img = this.rooftopImage();
    if (!img || !this.drawCoverBackground(bctx, img, w, h, this.groundY())) {
      this.drawSky(bctx, w, h);
      this.drawStarsBase(bctx);
      this.drawMoon(bctx, w, h);
      this.drawSkyline(bctx, w, h);
      this.drawRooftop(bctx, w, h);
      this.drawTree(bctx, w, h);
    }

    this.bgCanvas = bg;
    this.bgLevel = this.level;
  }

  /** Portrait background on narrow/portrait viewports, wide on landscape. */
  private rooftopImage(): HTMLImageElement | null {
    const portrait = this.height >= this.width;
    const key: ArtAssetKey = portrait ? "bgRooftopPortrait" : "bgRooftopWide";
    const img = this.art[key];
    return img?.complete && img.naturalWidth > 0 ? img : null;
  }

  /**
   * Cover-fit `img` to fill w×h, shifting vertically so the rooftop ledge (a
   * fraction of the image height) lands on `ledgeY`. Returns false when the
   * image cannot be drawn.
   */
  private drawCoverBackground(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    w: number,
    h: number,
    ledgeY: number,
  ): boolean {
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (iw === 0 || ih === 0) return false;
    const scale = Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    // The ledge sits ~82% down the illustration; align it to ledgeY.
    const ledgeFraction = 0.82;
    let dy = ledgeY - dh * ledgeFraction;
    // Keep the image covering the canvas (never leave a gap at the top).
    dy = Math.min(0, Math.max(h - dh, dy));
    const dx = (w - dw) / 2;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, dx, dy, dw, dh);
    return true;
  }

  // ---- main loop ----

  private loop = (now: number): void => {
    const dt = Math.min((now - this.lastTime) / 1000, MAX_FRAME);
    this.lastTime = now;
    this.accumulator += dt;
    let guard = 0;
    while (this.accumulator >= STEP && guard < 8) {
      this.update(STEP);
      this.accumulator -= STEP;
      guard++;
    }
    if (guard >= 8) this.accumulator = 0;
    this.render();
    this.pushHud(false);
    this.raf = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    // Everything freezes while paused (and on the start/over screens).
    if (
      this.phase === "paused" ||
      this.phase === "start" ||
      this.phase === "over"
    ) {
      // Keep the idle Santa breathing/blinking on the title & game-over screens.
      if (this.phase !== "paused") this.updateSantaAnim(dt);
      return;
    }

    this.time += dt;

    // In-page integrity: fold the run's key values into the checksum and
    // cross-check the game clock against the wall clock every fixed step.
    this.ticks += 1;
    this.guard.step({
      score: this.score,
      lives: this.lives,
      level: this.level,
      speed: 150 + (this.level - 1) * 34,
      ticks: this.ticks,
    });

    // snow always drifts
    for (const layer of this.snow) {
      for (const f of layer.flakes) {
        f.y += f.speed * dt;
        f.phase += dt * 1.4;
        f.x += Math.sin(f.phase) * f.drift * dt;
        if (f.y - f.r > this.height) {
          f.y = -f.r;
          f.x = Math.random() * this.width;
        }
        if (f.x < -f.r) f.x = this.width + f.r;
        if (f.x > this.width + f.r) f.x = -f.r;
      }
    }

    // clouds drift
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x - c.w > this.width) c.x = -c.w;
    }

    if (this.munch > 0) this.munch = Math.max(0, this.munch - dt * 3.2);
    if (this.gulp > 0) this.gulp = Math.max(0, this.gulp - dt * 2.4);
    if (this.dizzy > 0) this.dizzy = Math.max(0, this.dizzy - dt * 1.6);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.2);
    if (this.shake > 0)
      this.shake = Math.max(0, this.shake - dt * FEEL.shakeDecay);
    if (this.comboFlash > 0)
      this.comboFlash = Math.max(0, this.comboFlash - dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner = null;
    }

    // popups
    for (const p of this.popups) p.life -= dt;
    this.popups = this.popups.filter((p) => p.life > 0);

    // particles
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    if (this.phase === "sleigh") {
      this.updateSleigh(dt);
      return;
    }
    if (this.phase === "bonus") {
      this.summaryTimer -= dt;
      if (this.summaryTimer <= 0) this.finishSleigh();
      return;
    }

    // ---- rooftop gameplay ----
    this.elapsed += dt;
    this.snowBuildup = Math.min(1, this.snowBuildup + dt * 0.02);
    const newLevel = Math.floor(this.elapsed / LEVEL_SECONDS) + 1;
    if (newLevel > this.level) {
      this.level = newLevel;
      this.banner = `Level ${this.level}!`;
      this.bannerTimer = 1.6;
      this.cb.onLevelUp(this.level);
      this.hoHoHo(this.width / 2, this.height * 0.3);
      this.pendingHappy = true;
      this.bgLevel = -1;
      this.buildBackground();
      if (this.level % SLEIGH.everyLevels === 0 && this.sleighArmed) {
        this.sleighArmed = false;
        this.startSleigh();
        return;
      }
      if (this.level % STORM.levelEvery === 0 && this.stormLevelArmed) {
        this.stormLevelArmed = false;
        this.startStorm();
      }
    } else {
      if (this.level % STORM.levelEvery !== 0) this.stormLevelArmed = true;
      if (this.level % SLEIGH.everyLevels !== 0) this.sleighArmed = true;
    }

    // cookie storm countdown
    if (this.stormActive) {
      this.stormTimer -= dt;
      if (this.stormTimer <= 0) {
        this.stormActive = false;
        this.stormTimer = 0;
        this.cb.onStormEnd();
      }
    }

    // power-up effect timers (real time, unaffected by slow motion)
    for (const p of this.activePowerUps) p.remaining -= dt;
    this.activePowerUps = this.activePowerUps.filter((p) => p.remaining > 0);

    const slow = this.hasPowerUp("globe") ? POWERUP.slowFactor : 1;
    const magnet = this.hasPowerUp("nose");
    const wideSack = this.hasPowerUp("present");

    // movement
    this.moveSanta(dt);
    this.sampleSanta(dt);

    // spawn treats from the seeded schedule (no random choice of what falls)
    this.spawnFromSchedule();

    // power-up spawning on its own timer
    this.powerUpTimer -= dt;
    if (this.powerUpTimer <= 0) {
      this.spawnPowerUp();
      this.powerUpTimer =
        POWERUP.minGap + Math.random() * (POWERUP.maxGap - POWERUP.minGap);
    }

    // sneaky elf zipline (level 3+)
    this.updateElf(dt);

    // Coal Monster villain (throws every lump of coal)
    this.updateVillain(dt, slow);

    // items
    // Schedule items fall by the play clock in the backend's 960×540 reference
    // space: y = refYToCanvas(SPAWN_Y + fallSpeed * (gameMs - spawnAtMs) / 1000).
    // The backend replay computes the same y from the same clock, so a pause
    // never dumps overdue items and the drawn height always matches the
    // recorded catch height. The Snow Globe slow is applied to the visual
    // presentation only (see render), never to the recorded fall.
    const fallSpeed = 150 + (this.level - 1) * 34;
    const gameMs = this.atMs();
    const band = this.catchBandCanvas();
    const santaHalf = this.santaSize() * (wideSack ? 0.68 : 0.34);
    const remaining: FallingItem[] = [];
    for (const item of this.items) {
      const speed = item.fallSpeed ?? fallSpeed;
      if (item.spawnAtMs !== undefined) {
        // Seeded schedule item: position is a pure function of the play clock.
        const refY = SPAWN_Y + (speed * (gameMs - item.spawnAtMs)) / 1000;
        item.y = this.refYToCanvas(refY);
      } else {
        // Non-schedule item (elf sack): fall by the same play clock.
        item.y += (speed + item.vy) * dt;
      }
      item.rot += item.spin * dt;
      item.wobble += dt * 3;

      // sparkle trail on falling treats
      if (
        (item.kind === "cookie" || item.kind === "milk") &&
        Math.random() < 0.35
      ) {
        this.sparkle(item.x, item.y, item.golden === true);
      }

      // magnet: pull cookies & milk toward Santa, never coal
      if (magnet && item.kind !== "coal") {
        const ddx = this.santaX - item.x;
        const ddy = (band.lo + band.hi) / 2 - item.y;
        const dist = Math.hypot(ddx, ddy);
        if (dist < POWERUP.magnetRadius && dist > 1) {
          const pull = POWERUP.magnetPull * dt;
          item.x += (ddx / dist) * pull;
          item.y += (ddy / dist) * pull * 0.5;
        }
      }

      const caught =
        item.y >= band.lo &&
        item.y <= band.hi &&
        Math.abs(item.x - this.santaX) < santaHalf + item.size * 0.42;

      if (caught) {
        this.handleCatch(item);
        continue;
      }
      if (item.y - item.size / 2 > this.groundY()) {
        this.handleMiss(item);
        continue;
      }
      remaining.push(item);
    }
    this.items = remaining;

    // power-ups fall and are caught with the same band as treats
    const remainingPower: PowerUp[] = [];
    for (const pu of this.powerUps) {
      pu.y += (fallSpeed * 0.85 + pu.vy) * dt;
      pu.wobble += dt * 3;
      const caught =
        pu.y >= band.lo &&
        pu.y <= band.hi &&
        Math.abs(pu.x - this.santaX) < santaHalf + pu.size * 0.42;
      if (caught) {
        this.handlePowerUpCatch(pu);
        continue;
      }
      if (pu.y - pu.size / 2 > this.groundY()) continue;
      remainingPower.push(pu);
    }
    this.powerUps = remainingPower;

    // advance the rigged Santa animation from this step's real events
    this.updateSantaAnim(dt);
  }

  /** Nearest in-reach falling cookie/milk relative to Santa's feet centre. */
  private nearestTreat(): {
    x: number;
    y: number;
    kind: "cookie" | "milk";
  } | null {
    const size = this.santaSize();
    const catchY = this.catchY();
    let best: { x: number; y: number; kind: "cookie" | "milk" } | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const item of this.items) {
      if (item.kind !== "cookie" && item.kind !== "milk") continue;
      // only treats near the catch band are "in reach"
      if (item.y < catchY - size * 0.9 || item.y > catchY + size * 0.5)
        continue;
      const dx = item.x - this.santaX;
      const dy = item.y - this.groundY();
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        best = { x: dx, y: dy, kind: item.kind };
      }
    }
    return best;
  }

  private updateSantaAnim(dt: number): void {
    const out = this.animator.update(dt, {
      vx: this.santaVX,
      facing: this.santaFacing,
      size: this.santaSize(),
      treat: this.nearestTreat(),
      catchEvent: this.pendingCatch,
      coalEvent: this.pendingCoal,
      happyEvent: this.pendingHappy,
      victoryEvent: this.pendingVictory,
      belly: Math.min(1, this.cookiesEaten / (FEEL.bellyEvery * FEEL.bellyMax)),
    });
    this.santaPose = out.pose;
    this.santaState = out.state;
    this.santaDizzy = out.dizzy;
    this.santaWalk = out.walk;
    // Cross-fade between pose sprites: when the mapped pose changes, start a
    // short blend from the previous pose so the sprite never snaps.
    const nextIndex = this.santaPoseIndex();
    if (nextIndex !== this.santaCurrentPoseIndex) {
      this.santaPrevPoseIndex = this.santaCurrentPoseIndex;
      this.santaCurrentPoseIndex = nextIndex;
      this.santaPoseFade = 0;
    }
    if (this.santaPoseFade < 1) {
      this.santaPoseFade = Math.min(1, this.santaPoseFade + dt / 0.12);
    }
    this.pendingCatch = null;
    this.pendingCoal = false;
    this.pendingHappy = false;
    this.pendingVictory = false;
  }

  /** Record Santa's centre x about every 100 ms (in the 960-wide reference space). */
  private sampleSanta(dt: number): void {
    this.sampleTimer -= dt;
    if (this.sampleTimer <= 0) {
      this.sampleTimer += 0.1;
      this.recordedSamples.push({
        atMs: this.atMs(),
        // The backend compares this against the schedule's reference-space
        // spawnX, so record it in that same space (not live canvas px).
        x: Math.max(0, Math.round(this.canvasXToRef(this.santaX))),
      });
    }
  }

  /** Shared left/right movement for both the rooftop and Sleigh Dash. */
  private moveSanta(dt: number): void {
    const speed = Math.max(360, this.width * 0.85);
    let dir = 0;
    if (this.keys.left) dir -= 1;
    if (this.keys.right) dir += 1;
    if (dir !== 0) {
      this.santaTargetX += dir * speed * dt;
    } else if (this.pointerActive) {
      this.santaTargetX = this.pointerX;
    }
    const m = this.margin();
    this.santaTargetX = Math.min(
      Math.max(this.santaTargetX, m),
      this.width - m,
    );
    const dx = this.santaTargetX - this.santaX;
    this.santaX += dx * Math.min(1, dt * 16);
    this.santaVX = dx;
    if (Math.abs(dx) > 1) this.santaFacing = dx > 0 ? 1 : -1;
  }

  private hasPowerUp(kind: PowerUpKind): boolean {
    return this.activePowerUps.some((p) => p.kind === kind);
  }

  private spawnPowerUp(): void {
    const roll = Math.random();
    let kind: PowerUpKind;
    if (roll < POWERUP.gingerbreadChance) kind = "gingerbread";
    else if (
      roll <
      POWERUP.gingerbreadChance + (1 - POWERUP.gingerbreadChance) / 3
    )
      kind = "present";
    else if (
      roll <
      POWERUP.gingerbreadChance + ((1 - POWERUP.gingerbreadChance) / 3) * 2
    )
      kind = "nose";
    else kind = "globe";
    const size = this.itemSize() * 1.05;
    const m = this.margin();
    const x = m + Math.random() * Math.max(1, this.width - m * 2);
    this.powerUps.push({
      id: this.nextId++,
      kind,
      x,
      y: -size,
      vy: Math.random() * 30,
      size,
      wobble: Math.random() * Math.PI * 2,
    });
  }

  private handlePowerUpCatch(pu: PowerUp): void {
    const color = POWERUP_COLORS[pu.kind];
    this.burst(pu.x, this.catchY(), "spark", [color, "#ffe9a3"], 16);
    this.popups.push({
      id: this.nextId++,
      x: pu.x,
      y: this.catchY() - 10,
      text: POWERUP_LABELS[pu.kind],
      life: 1.2,
      maxLife: 1.2,
      color,
    });

    if (pu.kind === "gingerbread") {
      this.lives = Math.min(MAX_LIVES, this.lives + 1);
      this.pushHud(true);
      return;
    }

    // Record the power-up entry (present / nose / globe) with its time.
    this.recordedPowerUps.push({ kind: pu.kind, atMs: this.atMs() });

    const duration =
      pu.kind === "present"
        ? POWERUP.present
        : pu.kind === "nose"
          ? POWERUP.nose
          : POWERUP.globe;
    const existing = this.activePowerUps.find((p) => p.kind === pu.kind);
    if (existing) {
      existing.remaining = duration;
      existing.duration = duration;
    } else {
      this.activePowerUps.push({
        kind: pu.kind,
        remaining: duration,
        duration,
      });
    }
  }

  private elfBandY(): number {
    return Math.max(64, this.height * 0.14);
  }

  private elfSize(): number {
    return Math.max(58, Math.min(84, this.width * 0.12));
  }

  private elfX(): number {
    if (!this.elf) return 0;
    const m = this.margin() * 0.6;
    const span = this.width - m * 2;
    const p = this.elf.dir > 0 ? this.elf.progress : 1 - this.elf.progress;
    return m + span * p;
  }

  private updateElf(dt: number): void {
    if (this.level < ELF.minLevel) {
      this.elf = null;
      return;
    }

    if (!this.elf) {
      this.elfTimer -= dt;
      if (this.elfTimer <= 0) {
        this.elf = {
          progress: 0,
          dir: Math.random() < 0.5 ? 1 : -1,
          loot: 0,
          dropped: false,
        };
      }
      return;
    }

    const elf = this.elf;
    elf.progress += dt / ELF.crossSeconds;
    const ex = this.elfX();
    const bandY = this.elfBandY();

    // snatch cookies near the zipline band as the elf passes over them
    const remaining: FallingItem[] = [];
    for (const item of this.items) {
      if (
        item.kind === "cookie" &&
        Math.abs(item.y - bandY) < ELF.snatchBand &&
        Math.abs(item.x - ex) < this.elfSize() * 0.5
      ) {
        elf.loot += 1;
        this.burst(item.x, item.y, "spark", ["#ffe9a3", "#f6c945"], 8);
        continue;
      }
      remaining.push(item);
    }
    this.items = remaining;

    // drop the loot sack partway across
    if (!elf.dropped && elf.progress >= ELF.dropAt) {
      elf.dropped = true;
      this.dropSack(ex, bandY);
    }

    if (elf.progress >= 1) {
      this.elf = null;
      this.elfTimer = ELF.minGap + Math.random() * (ELF.maxGap - ELF.minGap);
    }
  }

  private dropSack(x: number, y: number): void {
    const size = this.itemSize() * 1.05;
    this.items.push({
      id: this.nextId++,
      kind: "sack",
      x: Math.min(Math.max(x, this.margin()), this.width - this.margin()),
      y,
      vy: 20,
      size,
      rot: (Math.random() - 0.5) * 0.4,
      spin: (Math.random() - 0.5) * 1.6,
      wobble: Math.random() * Math.PI * 2,
    });
  }

  // ---- Coal Monster villain ----

  private villainSize(): number {
    return this.santaSize() * VILLAIN.sizeFactor;
  }

  /** Windup warning time for the current level (0.6 s → 0.35 s by level 8). */
  private windupSeconds(): number {
    const t = Math.min(
      1,
      Math.max(0, (this.level - 1) / (VILLAIN.windupHighLevel - 1)),
    );
    return (
      VILLAIN.windupLevel1 + (VILLAIN.windupHigh - VILLAIN.windupLevel1) * t
    );
  }

  /**
   * Base wait between Coal Monster appearances for the current level, taken
   * from the per-level table (12%-longer values) with ±25% random jitter.
   */
  private throwCadence(): number {
    const base =
      VILLAIN_CADENCE_BY_LEVEL[Math.min(this.level, 8) - 1] ??
      VILLAIN_CADENCE_BY_LEVEL[VILLAIN_CADENCE_BY_LEVEL.length - 1];
    return base * (0.75 + Math.random() * 0.5);
  }

  /**
   * Pick a drop-in spot on the given side: a random x across that half of the
   * play width, kept clear of the screen margins and the centred HUD band, and
   * a resting centre y just below the top HUD so his body shows near the top.
   */
  private villainAnchor(side: -1 | 1): { x: number; y: number } {
    const size = this.villainSize();
    const m = this.margin();
    const half = this.width / 2;
    // Keep the whole body inside the play width.
    const inset = size * 0.5 + 8;
    const lo = side < 0 ? Math.max(m, inset) : half + 8;
    const hi =
      side < 0 ? half - 8 : Math.min(this.width - m, this.width - inset);
    const x = lo + Math.random() * Math.max(1, hi - lo);
    // Rest his whole body clearly BELOW the top HUD band (the DOM overlay bar
    // with score/lives/pause is ~90-110 CSS px tall) so he is never hidden
    // behind it, while still showing near the top of the play area. Clamp so
    // he still fits above the ground.
    const hudBand = Math.min(112, this.height * 0.22);
    const topClear = hudBand + size * 0.5 + 6;
    const maxY = this.groundY() - size * 0.5 - 8;
    const y = Math.max(size * 0.5 + 6, Math.min(topClear, maxY));
    return { x, y };
  }

  private spawnVillain(side: -1 | 1): void {
    const anchor = this.villainAnchor(side);
    this.villains.push({
      id: this.nextId++,
      side,
      anchorX: anchor.x,
      anchorY: anchor.y,
      state: "dropping",
      stateT: 0,
      rise: 0,
      pose: "sneak",
      lob: false,
      thrown: false,
    });
  }

  private updateVillain(dt: number, slow: number): void {
    // Stay away during Cookie Storm and Sleigh Dash, exactly like coal did.
    if (this.stormActive || this.mode !== "rooftop") {
      this.villains = [];
      this.coal = [];
      this.villainTimer = this.throwCadence();
      return;
    }

    // Spawn scheduling: one villain until level 4, then up to two (one/side).
    const maxVillains = this.level >= VILLAIN.twoVillainLevel ? 2 : 1;
    this.villainTimer -= dt * slow;
    if (this.villainTimer <= 0 && this.villains.length < maxVillains) {
      const usedSides = new Set(this.villains.map((v) => v.side));
      const freeSides: Array<-1 | 1> = ([-1, 1] as const).filter(
        (s) => !usedSides.has(s),
      );
      const side =
        freeSides.length > 0
          ? freeSides[Math.floor(Math.random() * freeSides.length)]
          : Math.random() < 0.5
            ? -1
            : 1;
      this.spawnVillain(side);
      this.villainTimer = this.throwCadence();
    }

    // The next schedule coal throw that is due and not yet released. The
    // villain winds up and releases it; the schedule decides when it lands.
    const nextThrow = this.nextDueCoalThrow();

    for (const v of this.villains) {
      v.stateT += dt;
      switch (v.state) {
        case "dropping": {
          // Ease down from above the top edge, then a small settle bounce.
          const t = Math.min(1, v.stateT / VILLAIN.dropSeconds);
          const ease = 1 - (1 - t) * (1 - t);
          v.rise = ease;
          v.pose = "sneak";
          if (t >= 1) {
            v.state = "idle";
            v.stateT = 0;
          }
          break;
        }
        case "idle": {
          v.pose = "sneak";
          // Only wind up when a scheduled coal throw is due soon.
          if (v.stateT >= VILLAIN.idleSeconds && nextThrow !== null) {
            v.state = "windup";
            v.stateT = 0;
            v.thrown = false;
            v.lob = Math.random() < VILLAIN.lobChance;
          }
          break;
        }
        case "windup": {
          v.pose = "windup";
          if (v.stateT >= this.windupSeconds()) {
            v.state = "throwing";
            v.stateT = 0;
            if (!v.thrown) {
              v.thrown = true;
              this.throwCoal(v);
            }
          }
          break;
        }
        case "throwing": {
          v.pose = v.lob ? "lob" : "throw";
          // Hold the throw pose briefly, then zip back up off the top.
          if (v.stateT >= 0.35) {
            v.state = "exiting";
            v.stateT = 0;
          }
          break;
        }
        case "cackle": {
          v.pose = "cackle";
          if (v.stateT >= VILLAIN.reactSeconds) {
            v.state = "exiting";
            v.stateT = 0;
          }
          break;
        }
        case "tantrum": {
          v.pose = "tantrum";
          if (v.stateT >= VILLAIN.reactSeconds) {
            v.state = "exiting";
            v.stateT = 0;
          }
          break;
        }
        case "exiting": {
          // Zip back up off the top edge before removal.
          const t = Math.min(1, v.stateT / VILLAIN.exitSeconds);
          v.rise = 1 - t * t;
          if (t >= 1) v.state = "hidden";
          break;
        }
        case "hidden":
          break;
      }
    }
    this.villains = this.villains.filter((v) => v.state !== "hidden");

    // Age soot puffs left by missed coal (they fade in place on the roof).
    for (const s of this.smoke) {
      if (s.life !== undefined) s.life -= dt;
    }
    this.smoke = this.smoke.filter((s) => s.life === undefined || s.life > 0);

    this.updateCoal(dt, slow);
  }

  /**
   * The next schedule coal throw that is due (spawn time reached) and not yet
   * released, or null. Coal throws are the only source of coal in the game.
   */
  private nextDueCoalThrow(): ScheduleEntry | null {
    const now = this.atMs();
    for (const entry of this.schedule) {
      if (entry.spawnAtMs > now) return null;
      if (entry.kind === "coal" && !this.thrownCoal.has(entry.index)) {
        return entry;
      }
    }
    return null;
  }

  /**
   * Release a lump of coal from the villain's hand toward the schedule entry's
   * spawn x. The arc is tuned so the lump reaches the catch band at the entry's
   * spawn time, matching the backend replay's fall model.
   */
  private throwCoal(v: Villain): void {
    const entry = this.nextDueCoalThrow();
    if (!entry) return;
    this.thrownCoal.add(entry.index);
    const size = this.itemSize() * (v.lob ? 1.15 : 1);
    const handX = v.anchorX + v.side * this.villainSize() * 0.18;
    const handY = v.anchorY + this.villainSize() * 0.1;
    const targetX = this.scheduleX(entry.spawnX);
    const targetY = this.catchY();
    // Small random wobble on speed and lift so each arc looks sloppy.
    const speedWobble = 0.9 + Math.random() * 0.2;
    const liftWobble = 0.9 + Math.random() * 0.2;
    const speed = (v.lob ? VILLAIN.lobSpeed : VILLAIN.throwSpeed) * speedWobble;
    const gravity = v.lob ? VILLAIN.lobGravity : VILLAIN.gravity;
    const dx = targetX - handX;
    const dy = targetY - handY;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const vx = (dx / dist) * speed;
    // Aim a little above the target so gravity drops it onto the roof.
    const vy = (dy / dist) * speed - (v.lob ? 260 : 150) * liftWobble;
    this.coal.push({
      id: this.nextId++,
      x: handX,
      y: handY,
      vx,
      vy,
      gravity,
      size,
      rot: 0,
      spin: (Math.random() - 0.5) * 6,
      villainId: v.id,
      lob: v.lob,
      scheduleIndex: entry.index,
    });
    this.cb.onVillainThrow?.();
  }

  private updateCoal(dt: number, slow: number): void {
    const catchY = this.catchY();
    const santaHalf = this.santaSize() * 0.34;
    const gy = this.groundY();
    const remaining: CoalProjectile[] = [];
    for (const c of this.coal) {
      c.vy += c.gravity * dt * slow;
      c.x += c.vx * dt * slow;
      c.y += c.vy * dt * slow;
      c.rot += c.spin * dt;

      // Same hit band as falling coal: reuse the catch semantics.
      const caught =
        c.y >= catchY &&
        c.y <= catchY + this.santaSize() * 0.5 &&
        Math.abs(c.x - this.santaX) < santaHalf + c.size * 0.42;
      if (caught) {
        this.handleCoalHit(c);
        continue;
      }
      // Landed on the roof: soot puff + tantrum.
      if (c.y - c.size / 2 > gy) {
        this.handleCoalMiss(c);
        continue;
      }
      remaining.push(c);
    }
    this.coal = remaining;
  }

  /** A thrown coal hit Santa: reuse the existing coal life-loss path. */
  private handleCoalHit(c: CoalProjectile): void {
    this.recordedCoalHits.push({ atMs: this.atMs() });
    this.lives = Math.max(0, this.lives - 1);
    this.combo = 0;
    this.lastKind = null;
    this.flash = 1;
    this.dizzy = 1;
    this.shake = 1;
    this.pendingCoal = true;
    this.burst(c.x, this.catchY(), "spark", ["#8a90a4", "#c8352f"], 10);
    this.cb.onCoal();
    // The villain cackles, then zips back up off the top.
    const v = this.villains.find((x) => x.id === c.villainId);
    if (v && v.state !== "exiting") {
      v.state = "cackle";
      v.stateT = 0;
      v.pose = "cackle";
    }
    this.cb.onVillainCackle?.();
    if (this.lives <= 0) this.endGame();
  }

  /** A thrown coal missed: soot puff on the roof + tantrum. */
  private handleCoalMiss(c: CoalProjectile): void {
    this.smoke.push({
      id: this.nextId++,
      x: c.x,
      y: this.groundY() - 4,
      vy: 0,
      size: c.size * 1.6,
      phase: Math.random() * Math.PI * 2,
      soot: true,
      life: 0.9,
      maxLife: 0.9,
    });
    this.burst(c.x, this.groundY() - 4, "spark", ["#3a3f4d", "#6b7280"], 8);
    const v = this.villains.find((x) => x.id === c.villainId);
    if (v && v.state !== "exiting") {
      v.state = "tantrum";
      v.stateT = 0;
      v.pose = "tantrum";
    }
    this.cb.onVillainGrumble?.();
  }

  /**
   * Spawn every schedule entry whose time has arrived. The schedule decides
   * what falls, when and where; the engine only renders it. Coal entries are
   * thrown by the Coal Monster (see `updateVillain`), never dropped from the
   * sky. Spawn x is mapped from the 960-wide reference space into the live
   * canvas width so it lands inside the replay's catch band.
   */
  private spawnFromSchedule(): void {
    const now = this.atMs();
    while (
      this.scheduleCursor < this.schedule.length &&
      this.schedule[this.scheduleCursor].spawnAtMs <= now
    ) {
      const entry = this.schedule[this.scheduleCursor];
      this.scheduleCursor += 1;
      if (entry.kind === "coal") continue;
      this.spawnScheduledItem(entry);
    }
  }

  /** Map a schedule x (960-wide reference) into the live canvas width. */
  private scheduleX(spawnX: number): number {
    const m = this.margin();
    const ref = Math.max(1, WIDTH - SPAWN_MARGIN * 2);
    const frac = (spawnX - SPAWN_MARGIN) / ref;
    return m + Math.min(1, Math.max(0, frac)) * Math.max(1, this.width - m * 2);
  }

  /**
   * Inverse of `scheduleX`: map a live canvas x back into the 960-wide
   * reference space the backend compares Santa's x against. Recording Santa's
   * samples in this space makes the backend's `|santaX - spawnX|` check
   * meaningful on every viewport width, not just 960.
   */
  private canvasXToRef(canvasX: number): number {
    const m = this.margin();
    const span = Math.max(1, this.width - m * 2);
    const frac = Math.min(1, Math.max(0, (canvasX - m) / span));
    return SPAWN_MARGIN + frac * (WIDTH - SPAWN_MARGIN * 2);
  }

  /** Push one falling item for a schedule entry, keeping the v16 look. */
  private spawnScheduledItem(entry: ScheduleEntry): void {
    const size = this.itemSize();
    const x = this.scheduleX(entry.spawnX);
    const kind: ItemKind = entry.kind === "milk" ? "milk" : "cookie";
    const golden = entry.kind === "goldenCookie";
    this.items.push({
      id: this.nextId++,
      kind,
      x,
      y: this.refYToCanvas(SPAWN_Y),
      vy: 0,
      size,
      rot: (Math.random() - 0.5) * 0.6,
      spin: (Math.random() - 0.5) * 2.4,
      wobble: Math.random() * Math.PI * 2,
      golden,
      scheduleIndex: entry.index,
      fallSpeed: entry.fallSpeed,
      spawnAtMs: entry.spawnAtMs,
    });
  }

  /** Kick off an 8-second Cookie Storm (ignored while one is already active). */
  private startStorm(): void {
    if (this.stormActive) return;
    this.stormActive = true;
    this.stormTimer = STORM.duration;
    this.recordedPowerUps.push({ kind: "cookieStorm", atMs: this.atMs() });
    this.banner = "COOKIE STORM!";
    this.bannerTimer = STORM.bannerSeconds;
    this.cb.onStormStart();
    this.pushHud(true);
  }

  private burst(
    x: number,
    y: number,
    kind: Particle["kind"],
    colors: string[],
    count: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 140;
      this.particles.push({
        id: this.nextId++,
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        life: 0.5 + Math.random() * 0.5,
        maxLife: 1,
        size: 2 + Math.random() * 3,
        color: colors[Math.floor(Math.random() * colors.length)],
        gravity: kind === "spark" ? 20 : 320,
        kind,
      });
    }
  }

  /** A single fading sparkle left behind a falling treat. */
  private sparkle(x: number, y: number, golden: boolean): void {
    this.particles.push({
      id: this.nextId++,
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 10,
      vx: (Math.random() - 0.5) * 20,
      vy: -10 - Math.random() * 20,
      life: 0.4 + Math.random() * 0.3,
      maxLife: 0.7,
      size: 1.5 + Math.random() * 2,
      color: golden ? "#ffe9a3" : "#fbfdff",
      gravity: 10,
      kind: "spark",
    });
  }

  private hoHoHo(x: number, y: number): void {
    this.popups.push({
      id: this.nextId++,
      x,
      y,
      text: "Ho Ho Ho!",
      life: 1.5,
      maxLife: 1.5,
      color: "#f6c945",
    });
  }

  private handleCatch(item: FallingItem): void {
    // Each schedule item is recorded at most once (the backend rejects dupes).
    const idx = item.scheduleIndex;
    if (idx !== undefined) {
      if (this.caughtIndices.has(idx)) return;
      this.caughtIndices.add(idx);
    }
    // Real schedule index for rooftop drops; null for elf sacks (no entry).
    const scheduleIndex = idx ?? null;

    if (item.kind === "sack") {
      this.recordedCatches.push({
        kind: "elfSack",
        scheduleIndex: null,
        atMs: this.catchAtMs(item),
      });
      this.score += ESTIMATE.elfSack;
      this.burst(item.x, this.catchY(), "spark", ["#f6c945", "#ffe9a3"], 18);
      this.popups.push({
        id: this.nextId++,
        x: item.x,
        y: this.catchY() - 10,
        text: "Got your cookies back!",
        life: 1.4,
        maxLife: 1.4,
        color: "#f6c945",
      });
      this.checkBest();
      this.pushHud(true);
      return;
    }

    if (item.kind === "coal") {
      this.lives = Math.max(0, this.lives - 1);
      this.combo = 0;
      this.lastKind = null;
      this.flash = 1;
      this.dizzy = 1;
      this.shake = 1;
      this.pendingCoal = true;
      this.burst(item.x, this.catchY(), "spark", ["#8a90a4", "#c8352f"], 10);
      this.cb.onCoal();
      if (this.lives <= 0) this.endGame();
      return;
    }

    const alternating = this.lastKind !== null && this.lastKind !== item.kind;
    if (alternating) {
      this.combo += 1;
      this.comboFlash = 1.2;
      this.cb.onCombo();
      this.burst(item.x, this.catchY(), "spark", ["#f6c945", "#ffe9a3"], 14);
      if (this.combo > 0 && this.combo % FEEL.hoHoMilestones === 0) {
        this.hoHoHo(item.x, this.catchY() - 40);
        this.pendingHappy = true;
      }
      if (this.combo >= STORM.comboTrigger && this.stormComboArmed) {
        this.stormComboArmed = false;
        this.startStorm();
      }
    } else {
      this.combo = 0;
    }
    if (this.combo < STORM.comboTrigger) this.stormComboArmed = true;
    this.lastKind = item.kind;

    if (item.golden) {
      // golden cookie: flat 50, never doubled by combo
      this.recordedCatches.push({
        kind: "goldenCookie",
        scheduleIndex,
        atMs: this.catchAtMs(item),
      });
      this.score += ESTIMATE.goldenCookie;
      this.munch = 1;
      this.pendingCatch = "cookie";
      this.burst(item.x, this.catchY(), "spark", ["#ffe9a3", "#f6c945"], 20);
      this.cb.onCatch("cookie", false);
      this.popups.push({
        id: this.nextId++,
        x: item.x,
        y: this.catchY() - 10,
        text: `+${ESTIMATE.goldenCookie}`,
        life: 1.1,
        maxLife: 1.1,
        color: "#ffe9a3",
      });
      this.checkBest();
      return;
    }

    const base = item.kind === "cookie" ? ESTIMATE.cookie : ESTIMATE.milk;
    const doubled = this.combo >= 1;
    const gained = doubled ? base * 2 : base;
    this.recordedCatches.push({
      kind: item.kind === "cookie" ? "cookie" : "milk",
      scheduleIndex,
      atMs: this.catchAtMs(item),
    });
    this.score += gained;
    if (item.kind === "cookie") {
      this.munch = 1;
      this.cookiesEaten += 1;
      this.pendingCatch = "cookie";
      this.burst(item.x, this.catchY(), "crumb", ["#b87a35", "#e0a24f"], 10);
    } else {
      this.gulp = 1;
      this.pendingCatch = "milk";
      this.burst(item.x, this.catchY(), "drop", ["#f7fcff", "#cfe9f7"], 10);
    }
    this.cb.onCatch(item.kind, doubled);

    this.popups.push({
      id: this.nextId++,
      x: item.x,
      y: this.catchY() - 10,
      text: `+${gained}`,
      life: 0.9,
      maxLife: 0.9,
      color: doubled ? "#f6c945" : "#fbfdff",
    });
    this.checkBest();
  }

  /** Fire confetti once per game when the score first beats the stored best. */
  private checkBest(): void {
    if (this.bestBeaten || this.best <= 0) return;
    if (this.score > this.best) {
      this.bestBeaten = true;
      this.confetti();
      this.pendingVictory = true;
      this.cb.onNewBest();
    }
  }

  private confetti(): void {
    const colors = ["#e23b34", "#f6c945", "#4fbf7a", "#4a8fe0", "#ffe9a3"];
    for (let i = 0; i < 90; i++) {
      this.particles.push({
        id: this.nextId++,
        x: Math.random() * this.width,
        y: -10 - Math.random() * 60,
        vx: (Math.random() - 0.5) * 80,
        vy: 60 + Math.random() * 120,
        life: 1.6 + Math.random() * 1.2,
        maxLife: 2.8,
        size: 3 + Math.random() * 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        gravity: 60,
        kind: "confetti",
      });
    }
  }

  private handleMiss(item: FallingItem): void {
    if (item.kind === "coal" || item.kind === "sack") return;
    if (this.combo > 0 || this.lastKind !== null) {
      this.combo = 0;
      this.lastKind = null;
      this.cb.onMiss();
    }
  }

  private endGame(): void {
    this.phase = "over";
    if (this.score > this.best) this.best = this.score;
    this.cb.onGameOver(this.score, this.best);
    this.pushHud(true);
  }

  // ---- Sleigh Dash ----

  private startSleigh(): void {
    this.mode = "sleigh";
    this.phase = "sleigh";
    this.sleighStartAtMs = this.atMs();
    this.recordedPowerUps.push({
      kind: "sleighDash",
      atMs: this.sleighStartAtMs,
    });
    this.sleighTimer = SLEIGH.duration;
    this.sleighBonus = 0;
    this.sleighTotal = 0;
    this.sleighItems = [];
    this.smoke = [];
    this.sleighSpawnTimer = 0.5;
    this.smokeTimer = 1.2;
    this.sleighStun = 0;
    this.sleighKnock = 0;
    this.sleighAnimator.reset();
    this.sleighPose = {};
    this.sleighDizzy = 0;
    this.sleighCatch = null;
    this.sleighCoal = false;
    this.sleighHappy = false;
    this.banner = "Sleigh Dash!";
    this.bannerTimer = 1.8;
    this.cb.onSleighStart();
    this.pushHud(true);
  }

  private updateSleigh(dt: number): void {
    this.sleighTimer -= dt;
    if (this.sleighTimer <= 0) {
      this.sleighTimer = 0;
      this.endSleigh();
      return;
    }

    if (this.sleighStun > 0)
      this.sleighStun = Math.max(0, this.sleighStun - dt);

    // movement (with knockback shove)
    if (this.sleighStun <= 0) {
      this.moveSanta(dt);
    } else {
      this.santaTargetX += this.sleighKnock * dt;
      const m = this.margin();
      this.santaTargetX = Math.min(
        Math.max(this.santaTargetX, m),
        this.width - m,
      );
      const dx = this.santaTargetX - this.santaX;
      this.santaX += dx * Math.min(1, dt * 16);
      this.santaVX = dx;
      this.sleighKnock *= 0.9;
    }
    this.sampleSanta(dt);

    const catchY = this.sleighY();
    const santaHalf = this.santaSize() * 0.4;

    // spawn treats
    this.sleighSpawnTimer -= dt;
    if (this.sleighSpawnTimer <= 0) {
      this.spawnSleighItem();
      this.sleighSpawnTimer =
        SLEIGH.spawnMin + Math.random() * (SLEIGH.spawnMax - SLEIGH.spawnMin);
    }

    // spawn smoke
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0) {
      this.spawnSmoke();
      this.smokeTimer =
        SLEIGH.smokeMin + Math.random() * (SLEIGH.smokeMax - SLEIGH.smokeMin);
    }

    // falling treats
    const remaining: SleighItem[] = [];
    for (const it of this.sleighItems) {
      it.y += it.vy * dt;
      it.rot += it.spin * dt;
      it.wobble += dt * 3;
      if (Math.random() < 0.3) this.sparkle(it.x, it.y, it.kind === "star");
      const caught =
        it.y >= catchY - 30 &&
        it.y <= catchY + 40 &&
        Math.abs(it.x - this.santaX) < santaHalf + it.size * 0.5;
      if (caught) {
        this.catchSleighItem(it);
        continue;
      }
      if (it.y - it.size / 2 > this.height + 20) continue;
      remaining.push(it);
    }
    this.sleighItems = remaining;

    // smoke puffs
    const remainingSmoke: SmokePuff[] = [];
    for (const s of this.smoke) {
      s.y += s.vy * dt;
      s.phase += dt * 2;
      const hit =
        Math.abs(s.y - catchY) < 46 &&
        Math.abs(s.x - this.santaX) < santaHalf + s.size * 0.4;
      if (hit) {
        this.hitSmoke(s);
        continue;
      }
      if (s.y - s.size / 2 > this.height + 20) continue;
      remainingSmoke.push(s);
    }
    this.smoke = remainingSmoke;

    // advance the seated rigged Santa from this step's sleigh events
    this.updateSleighAnim(dt);
  }

  /** Nearest in-reach falling star/present relative to the sleigh seat. */
  private nearestSleighTreat(): {
    x: number;
    y: number;
    kind: "cookie" | "milk";
  } | null {
    const size = this.santaSize();
    const catchY = this.sleighY();
    let best: { x: number; y: number; kind: "cookie" | "milk" } | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (const it of this.sleighItems) {
      if (it.y < catchY - size * 1.1 || it.y > catchY + size * 0.5) continue;
      const dx = it.x - this.santaX;
      const dy = it.y - catchY;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        best = { x: dx, y: dy, kind: "cookie" };
      }
    }
    return best;
  }

  private updateSleighAnim(dt: number): void {
    const out = this.sleighAnimator.update(dt, {
      vx: this.santaVX,
      facing: this.santaFacing,
      size: this.santaSize(),
      treat: this.nearestSleighTreat(),
      catchEvent: this.sleighCatch,
      coalEvent: this.sleighCoal,
      happyEvent: this.sleighHappy,
      victoryEvent: false,
      belly: 0,
    });
    this.sleighPose = out.pose;
    this.sleighDizzy = out.dizzy;
    this.sleighCatch = null;
    this.sleighCoal = false;
    this.sleighHappy = false;
  }

  private spawnSleighItem(): void {
    const size = this.itemSize();
    const m = this.margin();
    const x = m + Math.random() * Math.max(1, this.width - m * 2);
    const kind = Math.random() < 0.55 ? "star" : "present";
    this.sleighItems.push({
      id: this.nextId++,
      kind,
      x,
      y: -size,
      vy: 170 + Math.random() * 90,
      size,
      rot: (Math.random() - 0.5) * 0.6,
      spin: (Math.random() - 0.5) * 2.4,
      wobble: Math.random() * Math.PI * 2,
    });
  }

  private spawnSmoke(): void {
    const size = this.itemSize() * 1.1;
    const m = this.margin();
    const x = m + Math.random() * Math.max(1, this.width - m * 2);
    this.smoke.push({
      id: this.nextId++,
      x,
      y: -size,
      vy: 150 + Math.random() * 70,
      size,
      phase: Math.random() * Math.PI * 2,
    });
  }

  private catchSleighItem(it: SleighItem): void {
    const points =
      it.kind === "star" ? ESTIMATE.sleighStar : ESTIMATE.sleighPresent;
    // Sleigh Dash treats are spawned by the stage, not the seeded schedule, so
    // they carry no schedule index. They are still recorded as catches (kind
    // sleighStar / sleighPresent, scheduleIndex null) so the backend counts
    // them in the official score under its Sleigh Dash window rules.
    // The rooftop play clock is frozen during the dash, so time each treat by
    // the dash's own pause-stopping timer: dash start plus the milliseconds
    // elapsed inside the dash, clamped to [start, start + duration).
    const dashElapsedMs = Math.round(
      (SLEIGH.duration - this.sleighTimer) * 1000,
    );
    const dashMaxMs = SLEIGH.duration * 1000 - 1;
    const sleighAtMs = Math.min(
      this.sleighStartAtMs + Math.max(0, dashElapsedMs),
      this.sleighStartAtMs + dashMaxMs,
    );
    this.recordedCatches.push({
      kind: it.kind === "star" ? "sleighStar" : "sleighPresent",
      scheduleIndex: null,
      atMs: sleighAtMs,
    });
    this.sleighBonus += points;
    this.burst(
      it.x,
      this.sleighY(),
      "spark",
      it.kind === "star" ? ["#ffe9a3", "#f6c945"] : ["#e23b34", "#f6c945"],
      14,
    );
    this.popups.push({
      id: this.nextId++,
      x: it.x,
      y: this.sleighY() - 20,
      text: `+${points}`,
      life: 0.9,
      maxLife: 0.9,
      color: it.kind === "star" ? "#ffe9a3" : "#f6c945",
    });
    this.cb.onCatch("cookie", false);
    this.sleighCatch = "cookie";
    this.sleighHappy = true;
    this.pushHud(true);
  }

  private hitSmoke(s: SmokePuff): void {
    // shove Santa away from the puff, toward the nearer screen edge
    const away = this.santaX < s.x ? -1 : 1;
    this.sleighKnock = away * SLEIGH.knockback;
    this.sleighStun = SLEIGH.stun;
    this.dizzy = 0.8;
    this.sleighCoal = true;
    this.burst(s.x, s.y, "spark", ["#c8d2e6", "#e6ecf7"], 12);
    this.popups.push({
      id: this.nextId++,
      x: this.santaX,
      y: this.sleighY() - 40,
      text: "Poof!",
      life: 0.9,
      maxLife: 0.9,
      color: "#e6ecf7",
    });
    this.cb.onCoal();
  }

  private endSleigh(): void {
    this.sleighStartAtMs = 0;
    this.sleighTotal = this.sleighBonus;
    this.score += this.sleighBonus;
    this.phase = "bonus";
    this.summaryTimer = SLEIGH.summarySeconds;
    this.banner = null;
    this.bannerTimer = 0;
    this.sleighItems = [];
    this.smoke = [];
    this.cb.onSleighEnd();
    this.checkBest();
    this.pushHud(true);
  }

  private finishSleigh(): void {
    this.mode = "rooftop";
    this.phase = "playing";
    this.sleighItems = [];
    this.smoke = [];
    this.accumulator = 0;
    this.lastTime = performance.now();
    this.pushHud(true);
  }

  // ---- HUD sync ----

  private pushHud(force: boolean): void {
    const state: HudState = {
      phase: this.phase,
      mode: this.mode,
      score: this.score,
      level: this.level,
      lives: this.lives,
      combo: this.combo,
      best: this.best,
      banner: this.banner,
      comboFlash: this.comboFlash > 0,
      flash: this.flash,
      storm: this.stormActive,
      sleighTime: this.phase === "sleigh" ? Math.ceil(this.sleighTimer) : 0,
      sleighBonus: this.sleighBonus,
      sleighTotal: this.sleighTotal,
    };
    const key = `${state.phase}|${state.mode}|${state.score}|${state.level}|${state.lives}|${state.combo}|${state.best}|${state.banner ?? ""}|${state.comboFlash}|${state.storm}|${state.sleighTime}|${state.sleighBonus}|${state.sleighTotal}`;
    if (!force && key === this.lastHud) return;
    this.lastHud = key;
    this.cb.onHud(state);
  }

  // ---- rendering ----

  private render(): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    // screen shake (coal) — applied to the canvas transform only
    if (this.shake > 0) {
      const mag = this.shake * FEEL.shakeMag;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    if (this.mode === "sleigh" || this.phase === "bonus") {
      this.renderSleigh(ctx, w, h);
    } else {
      this.renderRooftop(ctx, w, h);
    }

    // particles (shared)
    this.drawParticles(ctx);

    // popups (shared)
    this.drawPopups(ctx, w);

    // coal flash
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(200,53,47,${this.flash * 0.45})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private renderRooftop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
  ): void {
    // cached static background (rebuilt when the level changes)
    if (this.bgCanvas && this.bgLevel === this.level) {
      ctx.drawImage(this.bgCanvas, 0, 0, w, h);
    } else {
      const img = this.rooftopImage();
      if (!img || !this.drawCoverBackground(ctx, img, w, h, this.groundY())) {
        this.drawSky(ctx, w, h);
        this.drawStarsBase(ctx);
        this.drawMoon(ctx, w, h);
        this.drawSkyline(ctx, w, h);
        this.drawRooftop(ctx, w, h);
        this.drawTree(ctx, w, h);
      }
    }

    // animated overlays
    this.drawAurora(ctx, w);
    this.drawStarsTwinkle(ctx);
    this.drawClouds(ctx);
    this.drawChimneySmoke(ctx);
    this.drawSnow(ctx, 0);
    this.drawSnow(ctx, 1);
    this.drawLights(ctx);
    this.drawSnow(ctx, 2);

    // Coal Monster villain(s) dropping in from the top edge. Drawn BEFORE the
    // treats so falling cookies and milk always read in front of him.
    this.drawVillains(ctx);

    // items
    for (const item of this.items) {
      const bob = Math.sin(item.wobble) * 2;
      if (!this.drawTreatSprite(ctx, item, item.y + bob)) {
        drawItem(
          ctx,
          item.kind,
          item.x,
          item.y + bob,
          item.size,
          item.rot,
          item.golden,
        );
      }
    }

    // power-ups
    for (const pu of this.powerUps) {
      const bob = Math.sin(this.time + pu.wobble) * pu.size * 0.08;
      if (
        !drawSheetCell(
          ctx,
          this.art.powerUps,
          POWERUP_INDEX[pu.kind],
          4,
          pu.x,
          pu.y + bob,
          pu.size * 1.15,
        )
      ) {
        drawPowerUp(ctx, pu.x, pu.y, pu.size, pu.kind, this.time + pu.wobble);
      }
    }

    // sneaky elf on the zipline
    this.drawElf(ctx);

    // soot puffs where missed coal landed on the roof
    for (const s of this.smoke) {
      if (s.soot) this.drawSootPuff(ctx, s);
    }

    // thrown coal in flight
    for (const c of this.coal) {
      if (
        !drawSheetCell(
          ctx,
          this.art.treats,
          TREAT_INDEX.coal,
          4,
          c.x,
          c.y,
          c.size * 1.1,
          c.rot,
        )
      ) {
        drawItem(ctx, "coal", c.x, c.y, c.size, c.rot);
      }
    }

    // combo fire aura behind Santa
    if (this.combo >= FEEL.comboAura) this.drawComboAura(ctx);

    // santa: always drawn from the supplied pose sheet. The animator's pose +
    // walk weight still drive the pose choice and bob/squash/lean/hop. If the
    // sheet is not loaded, Santa is simply absent — no drawn substitute.
    this.drawSantaPose(ctx);
    // dizzy stars circling the head during the coal flinch
    if (this.santaDizzy > 0.02) {
      drawDizzyStars(
        ctx,
        this.santaX,
        this.groundY(),
        this.santaSize(),
        this.time,
        this.santaDizzy,
      );
    }

    // power-up timer rings above Santa
    this.drawPowerUpRings(ctx);

    // snow globe frosty tint
    if (this.hasPowerUp("globe")) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "rgba(120,190,235,0.28)");
      g.addColorStop(1, "rgba(150,210,245,0.14)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // cookie storm warm golden wash
    if (this.stormActive) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 6);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, `rgba(255,214,110,${0.1 + pulse * 0.06})`);
      g.addColorStop(1, "rgba(255,190,70,0.04)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private renderSleigh(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
  ): void {
    // night sky (supplied northern-lights background, cover-fit; else gradient)
    const bgImg = this.art.bgSleighPortrait;
    if (
      !bgImg ||
      !bgImg.complete ||
      bgImg.naturalWidth === 0 ||
      !this.drawCoverBackground(ctx, bgImg, w, h, h * 0.9)
    ) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#0a1030");
      g.addColorStop(0.5, "#1b2350");
      g.addColorStop(1, "#2c3a72");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    this.drawStarsTwinkle(ctx);
    this.drawAurora(ctx, w);
    this.drawMoon(ctx, w, h);
    this.drawClouds(ctx);
    this.drawSnow(ctx, 0);
    this.drawSnow(ctx, 1);

    // falling treats
    for (const it of this.sleighItems) {
      const bob = Math.sin(it.wobble) * 2;
      if (it.kind === "star") {
        drawStarItem(ctx, it.x, it.y + bob, it.size, it.rot);
      } else if (
        !drawSheetCell(
          ctx,
          this.art.powerUps,
          POWERUP_INDEX.present,
          4,
          it.x,
          it.y + bob,
          it.size * 1.1,
          it.rot,
        )
      ) {
        drawPresent(ctx, it.x, it.y + bob, it.size, it.rot);
      }
    }

    // smoke puffs
    for (const s of this.smoke) {
      drawSmokePuff(ctx, s.x, s.y, s.size, s.phase);
    }

    // Santa in his sleigh. The supplied sleigh illustration already includes
    // Santa, so it replaces the procedural sleigh + seated rig when available.
    const size = this.santaSize() * 1.5;
    const tilt = Math.max(-0.12, Math.min(0.12, this.santaVX * 0.01));
    const cy = this.sleighY();
    const sleighImg = this.art.sleigh;
    const drewSleigh =
      !!sleighImg &&
      sleighImg.complete &&
      sleighImg.naturalWidth > 0 &&
      drawSheetCell(
        ctx,
        sleighImg,
        0,
        1,
        this.santaX,
        cy,
        size * 1.35,
        tilt,
        this.santaFacing < 0,
      );

    if (!drewSleigh) {
      drawSleigh(ctx, this.santaX, cy, size, this.santaFacing, tilt);

      // No drawn Santa in the fallback: the supplied sleigh art (which already
      // includes Santa) is the only Santa in this bonus. Keep the reins and
      // dizzy stars so the bonus still reads on screen.
      const rigSize = this.santaSize() * 1.05;
      const seatY = cy + rigSize * 0.16;

      // reins from both mittens to the sleigh front rail
      const s = size / 160;
      const dir = this.santaFacing < 0 ? -1 : 1;
      const front = {
        x: this.santaX + dir * 62 * s,
        y: cy + 6 * s,
      };
      const gripY = seatY - rigSize * 0.42;
      const grips = [
        { x: this.santaX - dir * rigSize * 0.16, y: gripY },
        { x: this.santaX + dir * rigSize * 0.16, y: gripY },
      ];
      drawReins(ctx, grips, front, Math.sin(this.time * 8) * 2);

      if (this.sleighDizzy > 0.02) {
        drawDizzyStars(
          ctx,
          this.santaX,
          seatY,
          rigSize,
          this.time,
          this.sleighDizzy,
        );
      }
    }

    this.drawSnow(ctx, 2);
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.kind === "confetti") {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.life * 6);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else if (p.kind === "spark") {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawPopups(ctx: CanvasRenderingContext2D, w: number): void {
    for (const p of this.popups) {
      const t = 1 - p.life / p.maxLife;
      const y = p.y - easeOutCubic(t) * 46;
      const alpha = p.life > 0.3 ? 1 : p.life / 0.3;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(Math.max(22, w * 0.045))}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "rgba(20,26,60,0.75)";
      ctx.strokeText(p.text, p.x, y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, y);
      ctx.restore();
    }
  }

  private drawComboAura(ctx: CanvasRenderingContext2D): void {
    const size = this.santaSize();
    const cx = this.santaX;
    const cy = this.groundY() - size * 0.5;
    const pulse = 0.7 + 0.3 * Math.sin(this.time * 10);
    ctx.save();
    const glow = ctx.createRadialGradient(
      cx,
      cy,
      size * 0.2,
      cx,
      cy,
      size * 0.9,
    );
    glow.addColorStop(0, `rgba(255,180,60,${0.35 * pulse})`);
    glow.addColorStop(0.6, `rgba(255,120,40,${0.18 * pulse})`);
    glow.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.9, 0, Math.PI * 2);
    ctx.fill();
    // flame tongues
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + this.time * 2;
      const fx = cx + Math.cos(a) * size * 0.42;
      const fy = cy + Math.sin(a) * size * 0.42;
      const fh = size * (0.18 + 0.08 * Math.sin(this.time * 12 + i));
      ctx.fillStyle = i % 2 === 0 ? "#ffb347" : "#ff7a2f";
      ctx.globalAlpha = 0.7 * pulse;
      ctx.beginPath();
      ctx.moveTo(fx - size * 0.06, fy);
      ctx.quadraticCurveTo(fx, fy - fh, fx + size * 0.06, fy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /** Map the animator state to the closest of the six supplied Santa poses. */
  private santaPoseIndex(): number {
    switch (this.santaState) {
      case "run":
        return SANTA_POSE_INDEX.run;
      case "reach":
        return SANTA_POSE_INDEX.reach;
      case "eat":
        return SANTA_POSE_INDEX.munch;
      case "drink":
        return SANTA_POSE_INDEX.gulp;
      case "coal":
        return SANTA_POSE_INDEX.dizzy;
      case "happyHop":
      case "victory":
        return SANTA_POSE_INDEX.catch;
      default:
        return SANTA_POSE_INDEX.run;
    }
  }

  /** Draw Santa from the pose sheet with code motion; false when unavailable. */
  private drawSantaPose(ctx: CanvasRenderingContext2D): boolean {
    const pose = this.santaPose;
    return drawSantaSprite(
      ctx,
      this.art.santaPoses,
      this.santaPoseIndex(),
      this.santaX,
      this.groundY(),
      this.santaSize(),
      this.santaFacing,
      {
        bob: (pose.bounce ?? 0) * this.santaSize() * 0.5,
        squashX: pose.squashX ?? 1,
        squashY: pose.squashY ?? 1,
        lean: pose.lean ?? 0,
        hop: (pose.bounce ?? 0) * this.santaSize(),
        prevPoseIndex: this.santaPrevPoseIndex,
        fade: this.santaPoseFade,
      },
    );
  }

  /** Draw a falling treat/coal from the treats sheet; false when unavailable. */
  private drawTreatSprite(
    ctx: CanvasRenderingContext2D,
    item: FallingItem,
    y: number,
  ): boolean {
    let index: number;
    if (item.kind === "cookie") {
      index = item.golden ? TREAT_INDEX.golden : TREAT_INDEX.cookie;
    } else if (item.kind === "milk") {
      index = TREAT_INDEX.milk;
    } else if (item.kind === "coal") {
      index = TREAT_INDEX.coal;
    } else {
      // The sack is drawn procedurally (not part of the treats sheet).
      return false;
    }
    return drawSheetCell(
      ctx,
      this.art.treats,
      index,
      4,
      item.x,
      y,
      item.size * 1.1,
      item.rot,
    );
  }

  private drawElf(ctx: CanvasRenderingContext2D): void {
    if (!this.elf) return;
    const bandY = this.elfBandY();
    const m = this.margin() * 0.6;
    // zipline cable
    ctx.save();
    ctx.strokeStyle = "rgba(20,26,60,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(m, bandY - 2);
    ctx.lineTo(this.width - m, bandY - 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(251,253,255,0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(m, bandY - 3);
    ctx.lineTo(this.width - m, bandY - 3);
    ctx.stroke();
    ctx.restore();

    const ex = this.elfX();
    const elfSize = this.elfSize();
    if (
      !drawSheetCell(
        ctx,
        this.art.elf,
        0,
        1,
        ex,
        bandY,
        elfSize * 1.15,
        0,
        this.elf.dir < 0,
      )
    ) {
      drawElf(ctx, ex, bandY, elfSize, this.elf.dir, this.time);
    }
  }

  /** Draw every on-screen Coal Monster, dropping in from above the top edge. */
  private drawVillains(ctx: CanvasRenderingContext2D): void {
    const size = this.villainSize();
    const img = this.art.villainPoses;
    for (const v of this.villains) {
      // Drop-in: he starts fully above the top edge and eases down to his
      // resting centre (anchorY) as `rise` goes 0 → 1, with a small settle
      // bounce once he lands.
      const startY = -size * 0.6;
      const baseY = startY + (v.anchorY - startY) * v.rise;
      const settle =
        v.state === "idle" && v.stateT < 0.22
          ? Math.sin((v.stateT / 0.22) * Math.PI) * size * 0.06
          : 0;
      const flip = v.side > 0;
      const poseIndex = VILLAIN_POSE_INDEX[v.pose];
      // Tantrum hops a little.
      const hop =
        v.pose === "tantrum"
          ? Math.abs(Math.sin(v.stateT * 14)) * size * 0.12
          : 0;
      const drawY = baseY - settle - hop;
      if (!drawVillainPose(ctx, img, poseIndex, v.anchorX, drawY, size, flip)) {
        drawVillainPlaceholder(ctx, poseIndex, v.anchorX, drawY, size, flip);
      }
      // Windup warning: a bright "!" and soft glow above him.
      if (v.state === "windup") this.drawVillainWarning(ctx, v, size, drawY);
    }
  }

  /** A pulsing "!" and glow above a winding-up villain. */
  private drawVillainWarning(
    ctx: CanvasRenderingContext2D,
    v: Villain,
    size: number,
    drawY: number,
  ): void {
    const pulse = 0.6 + 0.4 * Math.sin(this.time * 18);
    const wx = v.anchorX;
    const wy = drawY - size * 0.62;
    ctx.save();
    // soft glow
    const glow = ctx.createRadialGradient(wx, wy, 2, wx, wy, size * 0.5);
    glow.addColorStop(0, `rgba(255,120,60,${0.55 * pulse})`);
    glow.addColorStop(0.5, `rgba(255,80,40,${0.22 * pulse})`);
    glow.addColorStop(1, "rgba(255,80,40,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(wx, wy, size * 0.5, 0, Math.PI * 2);
    ctx.fill();
    // bright "!" glyph
    const fs = Math.round(size * 0.42);
    ctx.font = `900 ${fs}px "Bricolage Grotesque", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(3, fs * 0.16);
    ctx.strokeStyle = "rgba(40,10,10,0.85)";
    ctx.strokeText("!", wx, wy);
    ctx.fillStyle = `rgba(255,${Math.round(200 + 55 * pulse)},80,1)`;
    ctx.fillText("!", wx, wy);
    ctx.restore();
  }

  /** A dark soot puff that fades in place where a missed coal landed. */
  private drawSootPuff(ctx: CanvasRenderingContext2D, s: SmokePuff): void {
    const life = s.life ?? 0;
    const maxLife = s.maxLife ?? 1;
    const t = 1 - Math.max(0, Math.min(1, life / maxLife));
    const r = s.size * (0.5 + t * 0.6);
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.7;
    ctx.fillStyle = "#2b2f3a";
    for (let i = 0; i < 4; i++) {
      const a = s.phase + (i / 4) * Math.PI * 2;
      const ox = Math.cos(a) * r * 0.4;
      const oy = Math.sin(a) * r * 0.3 - t * r * 0.4;
      ctx.beginPath();
      ctx.arc(s.x + ox, s.y + oy, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPowerUpRings(ctx: CanvasRenderingContext2D): void {
    if (this.activePowerUps.length === 0) return;
    const size = this.santaSize();
    const ringR = Math.max(9, size * 0.09);
    const gap = ringR * 2.6;
    const total = this.activePowerUps.length;
    const startX = this.santaX - ((total - 1) * gap) / 2;
    const ringY = this.groundY() - size * 1.02;
    for (let i = 0; i < total; i++) {
      const p = this.activePowerUps[i];
      const cx = startX + i * gap;
      const frac = Math.max(0, Math.min(1, p.remaining / p.duration));
      ctx.save();
      // track
      ctx.strokeStyle = "rgba(20,26,60,0.4)";
      ctx.lineWidth = Math.max(3, ringR * 0.42);
      ctx.beginPath();
      ctx.arc(cx, ringY, ringR, 0, Math.PI * 2);
      ctx.stroke();
      // remaining arc
      ctx.strokeStyle = POWERUP_COLORS[p.kind];
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(
        cx,
        ringY,
        ringR,
        -Math.PI / 2,
        -Math.PI / 2 + frac * Math.PI * 2,
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSky(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#0f1533");
    g.addColorStop(0.45, "#232a5e");
    g.addColorStop(0.75, "#3a4685");
    g.addColorStop(1, "#4a5a9a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  private drawStarsBase(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    for (const s of this.stars) {
      ctx.globalAlpha = 0.4 + (s.phase % 1) * 0.4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawStarsTwinkle(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = "#fff";
    for (const s of this.stars) {
      const tw = 0.5 + 0.5 * Math.sin(this.time * s.speed + s.phase);
      if (tw < 0.55) continue;
      ctx.globalAlpha = (tw - 0.55) * 1.4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawMoon(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // moon rises higher as levels climb (and sits high in Sleigh Dash)
    const rise = this.mode === "sleigh" ? 1 : Math.min(1, (this.level - 1) / 8);
    const mx = w * 0.8;
    const my = h * (0.24 - rise * 0.12);
    const mr = Math.max(38, Math.min(70, w * 0.09));
    const glow = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 3.2);
    glow.addColorStop(0, "rgba(253,243,208,0.4)");
    glow.addColorStop(0.5, "rgba(253,243,208,0.12)");
    glow.addColorStop(1, "rgba(253,243,208,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fdf3d0";
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(230,214,170,0.5)";
    ctx.beginPath();
    ctx.arc(mx - mr * 0.3, my - mr * 0.2, mr * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mx + mr * 0.25, my + mr * 0.3, mr * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(mx + mr * 0.1, my - mr * 0.35, mr * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Northern lights: animated aurora bands. Appear at higher levels / Sleigh Dash. */
  private drawAurora(ctx: CanvasRenderingContext2D, w: number): void {
    const show = this.mode === "sleigh" || this.level >= 5;
    if (!show) return;
    const strength =
      this.mode === "sleigh" ? 1 : Math.min(1, (this.level - 4) / 4);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const band of this.aurora) {
      const grad = ctx.createLinearGradient(
        0,
        band.y - band.amp,
        0,
        band.y + band.amp * 2,
      );
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(0.5, band.hue);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = 0.16 * strength;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, band.y);
      for (let x = 0; x <= w; x += 24) {
        const yy =
          band.y +
          Math.sin(x * 0.008 + this.time * band.speed + band.phase) * band.amp;
        ctx.lineTo(x, yy);
      }
      for (let x = w; x >= 0; x -= 24) {
        const yy =
          band.y +
          band.amp * 1.6 +
          Math.sin(x * 0.008 + this.time * band.speed + band.phase) * band.amp;
        ctx.lineTo(x, yy);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawClouds(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = "rgba(200,214,245,0.14)";
    for (const c of this.clouds) {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(
        c.x - c.w * 0.25,
        c.y + c.h * 0.1,
        c.w * 0.3,
        c.h * 0.4,
        0,
        0,
        Math.PI * 2,
      );
      ctx.ellipse(
        c.x + c.w * 0.25,
        c.y + c.h * 0.1,
        c.w * 0.32,
        c.h * 0.42,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  private drawSkyline(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
  ): void {
    const baseY = this.groundY() - 6;
    const buildingH = Math.min(150, h * 0.2);
    let x = -10;
    let i = 0;
    while (x < w + 10) {
      const bw = 26 + ((i * 37) % 34);
      const bh = buildingH * (0.45 + ((i * 53) % 55) / 100);
      ctx.fillStyle = "#1b2148";
      ctx.fillRect(x, baseY - bh, bw, bh);
      // warm windows
      for (let wy = baseY - bh + 10; wy < baseY - 8; wy += 16) {
        for (let wx = x + 6; wx < x + bw - 6; wx += 12) {
          if ((wx + wy + i) % 3 === 0) {
            ctx.fillStyle = "rgba(246,201,69,0.6)";
            ctx.fillRect(wx, wy, 4, 6);
          }
        }
      }
      x += bw + 6;
      i++;
    }
  }

  private drawChimneySmoke(ctx: CanvasRenderingContext2D): void {
    for (const c of this.chimneys) {
      for (let k = 0; k < 3; k++) {
        const p = (this.time * 0.4 + c.phase + k * 0.33) % 1;
        const sy = c.y - p * 40;
        const sx = c.x + Math.sin(p * 6 + c.phase) * 6;
        const r = 4 + p * 8;
        ctx.globalAlpha = (1 - p) * 0.35;
        ctx.fillStyle = "#c8d2e6";
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawLights(ctx: CanvasRenderingContext2D): void {
    const gy = this.groundY();
    // wire
    ctx.strokeStyle = "rgba(20,26,60,0.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const bulbs = this.lights.length;
    for (let b = 0; b < bulbs; b++) {
      const l = this.lights[b];
      if (b === 0) ctx.moveTo(l.x, l.y);
      else ctx.lineTo(l.x, l.y);
    }
    ctx.stroke();
    // bulbs
    for (const l of this.lights) {
      const tw = 0.55 + 0.45 * Math.sin(this.time * 3 + l.phase);
      ctx.globalAlpha = 0.4 + tw * 0.6;
      const glow = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, 9);
      glow.addColorStop(0, l.color);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(l.x, l.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = l.color;
      ctx.beginPath();
      ctx.arc(l.x, l.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // rooftop snow buildup
    if (this.snowBuildup > 0) {
      ctx.fillStyle = "rgba(251,253,255,0.9)";
      ctx.beginPath();
      ctx.moveTo(0, gy + 4);
      for (let x = 0; x <= this.width; x += 24) {
        const yy = gy + 4 + Math.sin(x * 0.05) * 4 - this.snowBuildup * 3;
        ctx.lineTo(x, yy);
      }
      ctx.lineTo(this.width, gy + 18);
      ctx.lineTo(0, gy + 18);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawSnow(ctx: CanvasRenderingContext2D, layerIndex: number): void {
    const layer = this.snow[layerIndex];
    if (!layer) return;
    ctx.fillStyle = "#fbfdff";
    for (const f of layer.flakes) {
      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawRooftop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
  ): void {
    const gy = this.groundY();
    // brick wall
    ctx.fillStyle = "#2a2f52";
    ctx.fillRect(0, gy, w, h - gy);
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    const brickH = 18;
    for (let y = gy + brickH; y < h; y += brickH) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // snow cap on the ledge
    ctx.fillStyle = "#fbfdff";
    ctx.beginPath();
    ctx.moveTo(0, gy + 4);
    for (let x = 0; x <= w; x += 24) {
      const yy = gy + 4 + Math.sin(x * 0.05) * 4;
      ctx.lineTo(x, yy);
    }
    ctx.lineTo(w, gy + 18);
    ctx.lineTo(0, gy + 18);
    ctx.closePath();
    ctx.fill();
    // snow drifts at bottom
    ctx.fillStyle = "#eef4fb";
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 30) {
      ctx.lineTo(x, h - 14 - Math.sin(x * 0.03) * 8);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  private drawTree(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // decorated tree in a window on the left of the skyline
    const tx = w * 0.16;
    const ty = this.groundY() - 6;
    const th = Math.min(120, h * 0.16);
    // window frame
    ctx.fillStyle = "rgba(246,201,69,0.18)";
    ctx.fillRect(tx - 34, ty - th - 10, 68, th + 10);
    ctx.strokeStyle = "rgba(246,201,69,0.5)";
    ctx.lineWidth = 2;
    ctx.strokeRect(tx - 34, ty - th - 10, 68, th + 10);
    // tree layers
    ctx.fillStyle = "#1f6b45";
    for (let i = 0; i < 3; i++) {
      const ly = ty - th * 0.15 - i * th * 0.28;
      const lw = 26 - i * 6;
      ctx.beginPath();
      ctx.moveTo(tx, ly - th * 0.32);
      ctx.lineTo(tx - lw, ly);
      ctx.lineTo(tx + lw, ly);
      ctx.closePath();
      ctx.fill();
    }
    // trunk
    ctx.fillStyle = "#5a3a22";
    ctx.fillRect(tx - 3, ty - th * 0.15, 6, th * 0.15);
    // ornaments
    const orn = ["#e23b34", "#f6c945", "#4a8fe0", "#fbfdff"];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = orn[i % orn.length];
      ctx.beginPath();
      ctx.arc(
        tx + Math.sin(i * 2.1) * 14,
        ty - th * 0.2 - i * th * 0.11,
        2.5,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    // star on top
    ctx.fillStyle = "#f6c945";
    ctx.beginPath();
    ctx.arc(tx, ty - th * 0.15 - 2 * th * 0.28 - th * 0.3, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}
