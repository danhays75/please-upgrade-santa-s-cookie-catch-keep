import type { CatchKind } from "@/backend";

export type ItemKind = "cookie" | "milk" | "coal" | "sack";

export type PowerUpKind = "present" | "nose" | "globe" | "gingerbread";

/** A falling power-up token, caught with the same band as treats. */
export interface PowerUp {
  id: number;
  kind: PowerUpKind;
  x: number;
  y: number;
  vy: number;
  size: number;
  wobble: number;
}

/** A timed power-up effect currently active on Santa. */
export interface ActivePowerUp {
  kind: PowerUpKind;
  remaining: number;
  duration: number;
}

/**
 * Top-level game phase. `sleigh` is the Sleigh Dash bonus stage; `bonus` is the
 * short "Sleigh Dash Bonus: +N" summary shown before returning to the rooftop.
 */
export type GamePhase =
  | "start"
  | "playing"
  | "paused"
  | "sleigh"
  | "bonus"
  | "over";

/** Which round the engine is running (rooftop catch vs. Sleigh Dash). */
export type GameMode = "rooftop" | "sleigh";

export interface FallingItem {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  vy: number;
  size: number;
  rot: number;
  spin: number;
  wobble: number;
  /** Golden cookie: catchable like a cookie, worth a flat 50 points. */
  golden?: boolean;
  /** Index of this item in the seeded drop schedule (for the event log). */
  scheduleIndex?: number;
  /** Fall speed (px/s) from the schedule entry, in the 960×540 reference space. */
  fallSpeed?: number;
  /** Play-clock time (ms since round start) this item spawned at. */
  spawnAtMs?: number;
}

/** The mischievous elf zipping across the top on a zipline. */
export interface ElfState {
  /** 0..1 progress across the screen. */
  progress: number;
  /** +1 left-to-right, -1 right-to-left. */
  dir: number;
  /** Cookies snatched so far on this crossing. */
  loot: number;
  /** Whether the loot sack has already been dropped this crossing. */
  dropped: boolean;
}

export interface Popup {
  id: number;
  x: number;
  y: number;
  text: string;
  life: number;
  maxLife: number;
  color: string;
}

export interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  kind: "crumb" | "drop" | "spark" | "confetti" | "flame";
}

export interface Snowflake {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  phase: number;
  alpha: number;
}

/** Animation state handed to drawSanta each frame. */
export interface SantaAnim {
  /** 0..1 running intensity (leg/arm swing + coat bounce). */
  run: number;
  /** 0..1 munch progress (cookie). */
  munch: number;
  /** 0..1 gulp progress (milk). */
  gulp: number;
  /** 0..1 dizzy wobble (coal). */
  dizzy: number;
  /** Continuous time in seconds for idle breathing. */
  time: number;
  /** 0..1 belly growth (grows every 10 cookies, capped). */
  belly: number;
}

/**
 * A plain pose for the rigged Santa. Every field is optional; the rig resolves
 * missing values to a neutral standing pose. Angles are degrees, offsets are in
 * unit-box fractions (× size), scales are multipliers.
 */
export interface SantaPose {
  /** Whole-body forward lean (deg, + toward facing). */
  lean?: number;
  /** Vertical hop offset (unit-box fraction, + up). */
  bounce?: number;
  /** Squash/stretch multipliers around the feet. */
  squashX?: number;
  squashY?: number;
  /** Torso sway (deg). */
  torsoRot?: number;
  /** Belly breathing scale. */
  bellyScaleX?: number;
  bellyScaleY?: number;
  /** Head tilt (deg) and vertical bob (unit-box fraction). */
  headRot?: number;
  headBob?: number;
  /** Eye look offset (unit-box fraction). */
  eyeX?: number;
  eyeY?: number;
  /** 0 open .. 1 fully closed. */
  blink?: number;
  /** Hat cone tilt and bobble lag (deg). */
  hatRot?: number;
  bobbleRot?: number;
  /** Beard sway (deg). */
  beardRot?: number;
  /** Sack pendulum swing (deg). */
  sackRot?: number;
  /** Arm joint angles (deg): upper from shoulder, forearm from elbow, mitten. */
  farUpperArm?: number;
  farForearm?: number;
  farMitten?: number;
  nearUpperArm?: number;
  nearForearm?: number;
  nearMitten?: number;
  /** Leg joint angles (deg): leg from hip, boot from ankle. */
  farLeg?: number;
  farBoot?: number;
  nearLeg?: number;
  nearBoot?: number;
  /** 0 open .. 1 closed mitten grip. */
  mittenClosed?: number;
  /** 0..1 cheek puff (munch). */
  cheekPuff?: number;
  /** 0..1 milk moustache alpha. */
  milkAlpha?: number;
  /** 0..1 soot tint overlay (coal). */
  soot?: number;
  /** Treat held in the near mitten, if any. */
  treat?: "cookie" | "milk" | null;
}

/** High-level animation state for the rigged Santa (precedence high → low). */
export type SantaState =
  | "victory"
  | "coal"
  | "eat"
  | "drink"
  | "reach"
  | "happyHop"
  | "run"
  | "idle";

/** Which arm reaches for a treat. */
export type ReachArm = "near" | "far" | "both";

/** Extended animation state for the rig; keeps `SantaAnim` working alongside. */
export interface SantaRigAnim extends SantaAnim {
  state: SantaState;
  /** Seconds elapsed in the current state. */
  stateT: number;
  /** Countdown to the next blink. */
  blinkT: number;
  /** Countdown to the next sky glance. */
  glanceT: number;
  reachArm: ReachArm;
  /** Treat target relative to the torso (unit-box fractions). */
  treatPos: { x: number; y: number } | null;
  /** 0..1 munch cycle progress. */
  munchPhase: number;
  /** 0..1 soot amount (coal). */
  sootT: number;
  /** 0..1 hop progress. */
  hopT: number;
  /** 0..1 victory progress. */
  victoryT: number;
}

/** A falling star or present in the Sleigh Dash stage. */
export interface SleighItem {
  id: number;
  kind: "star" | "present";
  x: number;
  y: number;
  vy: number;
  size: number;
  rot: number;
  spin: number;
  wobble: number;
}

/** A chimney smoke puff that shoves Santa back (never costs a life). */
export interface SmokePuff {
  id: number;
  x: number;
  y: number;
  vy: number;
  size: number;
  phase: number;
  /** Soot puff left where a thrown coal lands (drawn dark, fades in place). */
  soot?: boolean;
  /** Remaining life in seconds for a soot puff (undefined = endless smoke). */
  life?: number;
  maxLife?: number;
}

/**
 * Coal Monster pose names, mirroring the six columns of the supplied sheet.
 * Kept as a string union so the engine state machine reads clearly.
 */
export type VillainPose =
  | "sneak"
  | "windup"
  | "throw"
  | "lob"
  | "cackle"
  | "tantrum";

/**
 * Coal Monster state machine. `hidden` = not on screen; `dropping` = falling
 * in from above the top edge with a little bounce; `idle` = hovering near the
 * top, waiting for the throw timer; `windup` = charging with the "!" warning;
 * `throwing` = arm out, coal in air; `cackle` / `tantrum` = reacting to a hit /
 * miss; `exiting` = zipping back up off the top edge before removal.
 */
export type VillainState =
  | "hidden"
  | "dropping"
  | "idle"
  | "windup"
  | "throwing"
  | "cackle"
  | "tantrum"
  | "exiting";

/** One Coal Monster on screen. */
export interface Villain {
  id: number;
  /** -1 = left side, +1 = right side (one per side at high levels). */
  side: -1 | 1;
  /** Horizontal centre he drops in at (random across the play width). */
  anchorX: number;
  /** Resting centre y once he has settled near the top of the play area. */
  anchorY: number;
  state: VillainState;
  /** Seconds elapsed in the current state. */
  stateT: number;
  /** 0..1 drop progress (0 above the top edge, 1 settled at anchorY). */
  rise: number;
  /** Current pose to draw. */
  pose: VillainPose;
  /** True when this throw is a slow high lob (pose 4). */
  lob: boolean;
  /** True once the throw for this windup has been released. */
  thrown: boolean;
}

/** A lump of coal in flight, thrown by the Coal Monster in an arc. */
export interface CoalProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  rot: number;
  spin: number;
  /** Villain that threw it (for the hit/miss reaction). */
  villainId: number;
  /** True for a slow high lob (bigger, slower arc). */
  lob: boolean;
  /** Index of this throw in the seeded drop schedule. */
  scheduleIndex?: number;
}

export interface HudState {
  phase: GamePhase;
  mode: GameMode;
  score: number;
  level: number;
  lives: number;
  combo: number;
  best: number;
  banner: string | null;
  comboFlash: boolean;
  flash: number;
  /** True while a Cookie Storm is raining treats. */
  storm?: boolean;
  /** Sleigh Dash: seconds left in the stage. */
  sleighTime?: number;
  /** Sleigh Dash: bonus points collected so far. */
  sleighBonus?: number;
  /** Sleigh Dash: final bonus shown on the summary screen. */
  sleighTotal?: number;
}

/**
 * One recorded catch, in the order it happened. `atMs` is milliseconds since
 * the backend round start. Only the item type and time are recorded — never a
 * point value; the backend owns all scoring.
 */
export interface RecordedCatch {
  kind:
    | "cookie"
    | "milk"
    | "goldenCookie"
    | "elfSack"
    | "sleighStar"
    | "sleighPresent";
  /**
   * Index of the caught item in the seeded drop schedule, or null for items
   * that are not schedule entries (zipline-elf sacks, Sleigh Dash treats).
   * Never -1 and never 0 as a stand-in.
   */
  scheduleIndex: number | null;
  atMs: number;
}

/** One recorded coal hit: when (ms since round start) coal struck Santa. */
export interface RecordedCoalHit {
  atMs: number;
}

/** One Santa horizontal-position sample: centre x in whole CSS pixels. */
export interface SantaXSample {
  atMs: number;
  x: number;
}

/**
 * One recorded power-up or bonus-stage entry. `atMs` is milliseconds since the
 * backend round start. Only the kind and time are recorded.
 */
export interface RecordedPowerUp {
  kind: "present" | "nose" | "globe" | "cookieStorm" | "sleighDash";
  atMs: number;
}

/**
 * A catch encoded for the generated Candid IDL: `scheduleIndex` is an explicit
 * `[] | [bigint]` option so a real index of 0 is sent as `[0n]` (the generated
 * wrapper's truthiness test would otherwise drop it). `kind` is the generated
 * `CatchKind` variant so the encoded catch stays assignable to `CatchEvent`.
 */
export interface EncodedCatchEvent {
  atMs: bigint;
  kind: CatchKind;
  scheduleIndex: [] | [bigint];
}

/** The ordered event log for a finished run, ready to submit to the backend. */
export interface RunEvents {
  catches: RecordedCatch[];
  coalHits: RecordedCoalHit[];
  powerUps: RecordedPowerUp[];
  xSamples: SantaXSample[];
}

export interface EngineCallbacks {
  onHud: (state: HudState) => void;
  onGameOver: (score: number, best: number) => void;
  onLevelUp: (level: number) => void;
  onCatch: (kind: ItemKind, doubled: boolean) => void;
  onMiss: () => void;
  onCoal: () => void;
  onCombo: () => void;
  /** A new best score was reached mid-game (fire confetti once). */
  onNewBest: () => void;
  /** Sleigh Dash started / ended (for music arrangement changes). */
  onSleighStart: () => void;
  onSleighEnd: () => void;
  /** Cookie Storm started / ended (for music tempo changes). */
  onStormStart: () => void;
  onStormEnd: () => void;
  /** Coal Monster threw a lump (whoosh). */
  onVillainThrow?: () => void;
  /** A thrown coal hit Santa (cackle). */
  onVillainCackle?: () => void;
  /** A thrown coal missed and landed (grumble). */
  onVillainGrumble?: () => void;
}
