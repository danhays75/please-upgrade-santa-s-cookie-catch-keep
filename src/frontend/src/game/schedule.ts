/**
 * Seeded drop schedule — the deterministic contract shared with the Motoko
 * backend (`src/backend/lib/schedule.mo`). The backend issues a `Nat64` seed
 * with each round; both sides run this exact mulberry32 stream in this exact
 * order to regenerate the same drops, so the backend can replay and verify
 * every claimed catch.
 *
 * Pure module: no React, no engine, no DOM. Cosmetic randomness (snow,
 * particles, sparkles, smoke) must never touch this PRNG.
 */

/** A schedule item kind, matching the backend's `CatchKind`. */
export type ScheduleKind = "cookie" | "milk" | "goldenCookie" | "coal";

/** One scheduled drop. `index` is its 0-based position in the array. */
export interface ScheduleEntry {
  index: number;
  kind: ScheduleKind;
  /** Spawn time in ms since round start. */
  spawnAtMs: number;
  /** Spawn x in the 960-wide reference space. */
  spawnX: number;
  /** Fall speed in px/s for the entry's level. */
  fallSpeed: number;
  /** True for a Coal Monster throw (kind `coal`). */
  isThrow: boolean;
}

// ---- shared constants (identical to the backend) ----
export const ROUND_MAX_MS = 600000;
export const WIDTH = 960;
export const SPAWN_MARGIN = 60;
export const SPAWN_Y = -40;
export const GROUND_Y = 540;
export const LEVEL_MS = 30000;

// Replay-check reference coordinates (identical to the backend). The backend
// computes each item's y as SPAWN_Y + fallSpeed * elapsedMs / 1000 and accepts
// a catch when y is inside [SANTA_TOP - CATCH_BAND, SANTA_TOP + CATCH_BAND].
export const SANTA_TOP = 470;
export const CATCH_BAND = 40;

/** Fall speed by level; index 0 is unused, level 8+ uses the last value. */
export const FALL_SPEED_BY_LEVEL = [
  0, 180, 210, 240, 270, 300, 330, 360, 390,
] as const;

/**
 * Cumulative kind weights by level (level 8+ uses the last row). Four rooftop
 * kinds only: cookie, milk, goldenCookie, coal. The old elfSack, sleighStar and
 * sleighPresent shares are folded into cookie and milk, so the first two
 * cumulative bounds are wider than in v19 while the goldenCookie and coal
 * bounds are unchanged.
 */
const KIND_WEIGHTS: ReadonlyArray<readonly number[]> = [
  [0.63, 0.8, 0.88, 1.0],
  [0.58, 0.78, 0.87, 1.0],
  [0.53, 0.76, 0.86, 1.0],
  [0.48, 0.74, 0.85, 1.0],
  [0.44, 0.72, 0.84, 1.0],
  [0.4, 0.7, 0.83, 1.0],
  [0.36, 0.68, 0.82, 1.0],
  [0.33, 0.66, 0.81, 1.0],
];

const KIND_ORDER: readonly ScheduleKind[] = [
  "cookie",
  "milk",
  "goldenCookie",
  "coal",
];

/** Level for an elapsed time in ms (1-based). */
export function levelAt(elapsedMs: number): number {
  return Math.floor(elapsedMs / LEVEL_MS) + 1;
}

/** Fall speed for a level (clamped to the table). */
export function fallSpeedForLevel(level: number): number {
  const idx = Math.min(Math.max(level, 1), FALL_SPEED_BY_LEVEL.length - 1);
  return FALL_SPEED_BY_LEVEL[idx];
}

/** Base spawn cadence in ms for a level (matches the backend exactly). */
export function baseCadenceMs(level: number): number {
  const dec = (level - 1) * 90;
  return dec >= 720 ? 380 : 1100 - dec;
}

/** Time for an entry to fall from SPAWN_Y to GROUND_Y, in ms. */
export function fallTimeMs(entry: ScheduleEntry): number {
  return ((GROUND_Y - SPAWN_Y) / entry.fallSpeed) * 1000;
}

/** Derive the 32-bit PRNG state from the backend's `Nat64` seed. */
export function seedToState(seed: bigint): number {
  const lo = Number(seed & 0xffffffffn);
  const hi = Number((seed >> 32n) & 0xffffffffn);
  const s0 = (lo ^ hi) >>> 0;
  return s0 === 0 ? 0x9e3779b9 : s0;
}

/** mulberry32 PRNG. `next()` returns a 32-bit unsigned integer. */
export class Mulberry32 {
  private s: number;

  constructor(state: number) {
    this.s = state >>> 0;
  }

  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
    return (t ^ (t >>> 14)) >>> 0;
  }

  rand01(): number {
    return this.next() / 4294967296;
  }

  randInt(n: number): number {
    return Math.floor(this.rand01() * n);
  }

  randRange(lo: number, hi: number): number {
    return lo + this.rand01() * (hi - lo);
  }
}

/** Pick a kind from the cumulative weights for a level. */
function pickKind(roll: number, level: number): ScheduleKind {
  const row = KIND_WEIGHTS[Math.min(level, KIND_WEIGHTS.length) - 1];
  for (let i = 0; i < row.length; i++) {
    if (roll < row[i]) return KIND_ORDER[i];
  }
  return KIND_ORDER[KIND_ORDER.length - 1];
}

/**
 * Generate the whole drop schedule from a round seed. Consumes the PRNG in the
 * exact order the backend does: kind roll, spawn x, (coal throw offset + sign),
 * then advance the cadence by the level base (the schedule carries no power-up
 * entries, so no modifier windows apply — identical to `schedule.mo`).
 */
export function generateSchedule(seed: bigint): ScheduleEntry[] {
  const rng = new Mulberry32(seedToState(seed));
  const entries: ScheduleEntry[] = [];

  let t = baseCadenceMs(1);
  let index = 0;
  while (t < ROUND_MAX_MS) {
    const level = levelAt(t);
    const kindRoll = rng.rand01();
    const kind = pickKind(kindRoll, level);
    const spawnX = Math.floor(
      rng.randRange(SPAWN_MARGIN, WIDTH - SPAWN_MARGIN),
    );
    const fallSpeed = fallSpeedForLevel(level);
    const isThrow = kind === "coal";
    if (isThrow) {
      // throwOffset (unused for the schedule shape) + sign, both consumed.
      rng.randRange(0.5, 2.0);
      rng.rand01();
    }

    entries.push({ index, kind, spawnAtMs: t, spawnX, fallSpeed, isThrow });
    index += 1;
    t += baseCadenceMs(level);
  }

  return entries;
}
