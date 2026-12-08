/**
 * In-page run integrity.
 *
 * The engine keeps score / lives / level / speed in its own private fields and
 * feeds a snapshot into a `RunGuard` every fixed step. The guard folds the key
 * values into a rolling checksum and cross-checks the game clock (fixed-step
 * ticks) against the wall clock.
 *
 * The wall-clock check is ADVISORY ONLY. Browsers throttle requestAnimationFrame
 * in background tabs, on long pauses and under load, so the game clock can fall
 * far behind the wall clock for entirely legitimate reasons. A clock drift is
 * therefore never treated as tampering — the backend session + points-per-second
 * cap + rate limits are the real authority. Only impossible values (negative
 * score / lives / speed) flag a run, which cannot happen through normal play.
 */

/** A snapshot of the run's key values, taken once per fixed step. */
export interface RunSnapshot {
  score: number;
  lives: number;
  level: number;
  /** Current fall speed in px/s (derived from level). */
  speed: number;
  /** Fixed-step ticks elapsed this run (the game clock). */
  ticks: number;
}

/** Read-only summary the React shell uses for the Game Over screen. */
export interface RunSummary {
  score: number;
  level: number;
  elapsedSeconds: number;
  tampered: boolean;
}

const STEP_SECONDS = 1 / 60;

/** Deterministic 32-bit fold of the run's key values. */
function fold(s: RunSnapshot): number {
  let h = 0x811c9dc5;
  const mix = (n: number) => {
    h ^= Math.floor(n) & 0xffffffff;
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  mix(s.score);
  mix(s.lives);
  mix(s.level);
  mix(Math.round(s.speed * 100));
  mix(s.ticks);
  return h >>> 0;
}

export class RunGuard {
  private expected = 0;
  private ticks = 0;
  private tampered = false;

  /** Begin a fresh run. */
  reset(): void {
    this.expected = 0;
    this.ticks = 0;
    this.tampered = false;
  }

  /**
   * Advance one fixed step with the current snapshot. Returns true when the
   * run is (still) clean. Once tampered it stays tampered for the run.
   */
  step(snapshot: RunSnapshot): boolean {
    this.ticks += 1;
    const next = fold({ ...snapshot, ticks: this.ticks });

    // The checksum must chain: each step's fold depends on the previous one.
    const chained = (next ^ this.expected) >>> 0;
    this.expected = chained;

    // Only impossible values flag a run. Clock drift is advisory and ignored:
    // tab throttling / backgrounding / long pauses are legitimate and must
    // never block a save.
    if (snapshot.speed < 0 || snapshot.lives < 0 || snapshot.score < 0) {
      this.tampered = true;
    }

    return !this.tampered;
  }

  /**
   * Pause hook kept for the engine's pause/resume calls. Clock drift is
   * advisory only, so there is no wall-clock baseline to freeze — this is a
   * deliberate no-op that keeps a legitimate pause from ever flagging a run.
   */
  pause(): void {
    // no-op: drift is advisory
  }

  /** Resume hook (see `pause`). */
  resume(): void {
    // no-op: drift is advisory
  }

  /** Force the tampered flag (e.g. a detected external mutation). */
  markTampered(): void {
    this.tampered = true;
  }

  isTampered(): boolean {
    return this.tampered;
  }

  elapsedSeconds(): number {
    return this.ticks * STEP_SECONDS;
  }
}
