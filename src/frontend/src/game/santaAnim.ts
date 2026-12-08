// Santa animation state machine for the rigged character.
// Owns the current SantaState + timers, advances them each fixed step from a
// small input struct, and produces a SantaPose per frame by blending/easing
// between states per the DESIGN.md rig spec. Pure logic — no canvas, no game
// state beyond what the caller feeds in.

import {
  clamp,
  defaultPose,
  easeInOutSine,
  easeOutBack,
  easeOutCubic,
  lerp,
  spring,
} from "./easing";
import type { ReachArm, SantaPose, SantaState } from "./types";

/** Everything the engine feeds the animator each fixed step. */
export interface SantaAnimInput {
  /** Horizontal velocity in px/step (signed). */
  vx: number;
  /** +1 facing right, -1 facing left. */
  facing: number;
  /** Santa's full standing height in px. */
  size: number;
  /** Nearest in-reach treat relative to Santa's feet centre (px), or null. */
  treat: { x: number; y: number; kind: "cookie" | "milk" } | null;
  /** A treat was just caught this step. */
  catchEvent: "cookie" | "milk" | null;
  /** Coal was just caught this step. */
  coalEvent: boolean;
  /** A combo milestone / level-up fired this step (happy hop). */
  happyEvent: boolean;
  /** A new best score was just reached (victory pose). */
  victoryEvent: boolean;
  /** 0..1 belly growth from cookies eaten (persistent). */
  belly: number;
}

/** Per-frame output: the pose plus a few FX flags the engine reads. */
export interface SantaAnimOutput {
  pose: SantaPose;
  state: SantaState;
  /** 0..1 soot tint (coal). */
  soot: number;
  /** 0..1 dizzy-star alpha (coal). */
  dizzy: number;
  /** 0..1 munch progress (cookie) — drives crumb spawning. */
  munch: number;
  /** 0..1 gulp progress (milk). */
  gulp: number;
  /** True on the frame a crumb burst should spawn. */
  crumbPulse: boolean;
  /**
   * 0..1 walk-cycle weight. 1 while moving, easing to 0 over ~0.1 s after a
   * stop. The engine uses it to pick the procedural rig (which can animate
   * legs) over the static pose sheet while Santa is moving or easing out.
   */
  walk: number;
}

// ---- tuning (seconds) ----
// Quick catch reaction: the whole grab → eat/drink gesture lands in ~0.35 s.
const REACH_IN = 0.18;
const GRAB_CLOSE = 0.08;
const EAT_TO_MOUTH = 0.1;
const MUNCH_CYCLE = 0.25;
const MUNCH_CYCLES = 1;
const DRINK_TILT = 0.1;
const GULP_CYCLE = 0.25;
const GULP_CYCLES = 1;
const MILK_FADE = 0.1;
const COAL_IN = 0.25;
const COAL_HOLD = 0.9;
const COAL_OUT = 0.35;
const HOP_DURATION = 0.45;
const VICTORY_IN = 1.2;
const SKID_TIME = 0.2;
const BLINK_DURATION = 0.12;
const GLANCE_HOLD = 0.7;
const GLANCE_IN = 0.25;

// Walk-cycle weight: how fast the walk pose eases back to standing on a stop.
const WALK_EASE_OUT = 0.1;

const EAT_TOTAL = EAT_TO_MOUTH + MUNCH_CYCLE * MUNCH_CYCLES; // 0.35 s
const DRINK_TOTAL = DRINK_TILT + GULP_CYCLE * GULP_CYCLES + MILK_FADE; // 0.45 s
const COAL_TOTAL = COAL_IN + COAL_HOLD + COAL_OUT;

// ---- pose targets ----
const REST_UPPER = 8;
const REST_FORE = -6;

// Two-bone arm lengths in unit-box fractions (× size).
const L1 = 0.16;
const L2 = 0.15;

/** Two-bone IK: returns [upperDeg, foreDeg] so the wrist reaches (tx,ty). */
function solveArm(
  tx: number,
  ty: number,
  side: 1 | -1,
): { upper: number; fore: number } {
  // Shoulder pivot in unit-box coords.
  const sx = side * 0.24;
  const sy = -0.56;
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.hypot(dx, dy);
  const reach = clamp(dist, 0.02, L1 + L2 - 0.005);
  // Angle from shoulder to target, measured from straight-down (+y).
  const base = Math.atan2(dx, dy);
  // Law of cosines for the elbow bend.
  const cosA = clamp(
    (L1 * L1 + reach * reach - L2 * L2) / (2 * L1 * reach),
    -1,
    1,
  );
  const a = Math.acos(cosA);
  // Elbow bends outward (away from body): subtract on the near side.
  const upper = base - side * a;
  const cosB = clamp(
    (L1 * L1 + L2 * L2 - reach * reach) / (2 * L1 * L2),
    -1,
    1,
  );
  const bend = Math.PI - Math.acos(cosB);
  const fore = side * bend;
  return { upper: (upper * 180) / Math.PI, fore: (fore * 180) / Math.PI };
}

export class SantaAnimator {
  private state: SantaState = "idle";
  private stateT = 0;
  private prevState: SantaState = "idle";

  private blinkT = 2.8 + Math.random() * 1.7;
  private blinkPhase = 0; // 0 = not blinking, else 0..1 progress
  private glanceT = 5 + Math.random() * 3;
  private glancePhase = 0; // 0..1 progress through a glance
  private glanceActive = false;

  private reachArm: ReachArm = "near";
  private treatPos: { x: number; y: number } | null = null;
  private reachBlend = 0; // 0..1 eased reach amount
  private grabT = 0; // 0..1 mitten-close pop

  private munchPhase = 0;
  private gulpPhase = 0;
  private milkAlpha = 0;

  private sootT = 0;
  private hopT = 0;
  private victoryT = 0;

  private skidT = 0;
  private skidDir = 1;
  private lastFacing = 1;

  /** 0..1 walk-cycle weight (eases to 0 over WALK_EASE_OUT on a stop). */
  private walkW = 0;
  /** Continuous walk phase so a stop never snaps the stride. */
  private walkPhase = 0;

  // lagging parts (spring state)
  private bobble = 0;
  private bobbleV = 0;
  private beard = 0;
  private beardV = 0;
  private sack = 0;
  private sackV = 0;

  private crumbPulse = false;

  /** Reset to a clean idle state (new game). */
  reset(): void {
    this.state = "idle";
    this.stateT = 0;
    this.prevState = "idle";
    this.blinkT = 2.8 + Math.random() * 1.7;
    this.blinkPhase = 0;
    this.glanceT = 5 + Math.random() * 3;
    this.glancePhase = 0;
    this.glanceActive = false;
    this.reachArm = "near";
    this.treatPos = null;
    this.reachBlend = 0;
    this.grabT = 0;
    this.munchPhase = 0;
    this.gulpPhase = 0;
    this.milkAlpha = 0;
    this.sootT = 0;
    this.hopT = 0;
    this.victoryT = 0;
    this.skidT = 0;
    this.walkW = 0;
    this.walkPhase = 0;
    this.bobble = 0;
    this.bobbleV = 0;
    this.beard = 0;
    this.beardV = 0;
    this.sack = 0;
    this.sackV = 0;
  }

  /** Advance one fixed step and return the pose + FX flags. */
  update(dt: number, input: SantaAnimInput): SantaAnimOutput {
    this.crumbPulse = false;
    this.stateT += dt;

    // ---- event intake (highest precedence wins) ----
    if (input.victoryEvent) {
      this.enter("victory");
      this.victoryT = 0;
    } else if (input.coalEvent) {
      this.enter("coal");
      this.sootT = 0;
    } else if (input.catchEvent) {
      this.enter(input.catchEvent === "cookie" ? "eat" : "drink");
      this.munchPhase = 0;
      this.gulpPhase = 0;
      this.grabT = 1;
    } else if (input.happyEvent && this.state !== "coal") {
      // happy hop may play over idle/run, never over coal/reach mid-grab
      if (
        this.state !== "reach" &&
        this.state !== "eat" &&
        this.state !== "drink"
      ) {
        this.enter("happyHop");
        this.hopT = 0;
      }
    }

    // ---- state timers / transitions ----
    this.advanceState(dt, input);

    // ---- idle timers (blink + glance) always tick ----
    this.tickIdleTimers(dt);

    // ---- skid detection on direction reversal while running ----
    if (
      input.facing !== this.lastFacing &&
      Math.abs(input.vx) > 0.6 &&
      (this.state === "run" || this.state === "idle")
    ) {
      this.skidT = SKID_TIME;
      this.skidDir = input.facing;
    }
    this.lastFacing = input.facing;
    if (this.skidT > 0) this.skidT = Math.max(0, this.skidT - dt);

    // ---- reach target tracking ----
    this.updateReach(dt, input);

    // ---- build the pose ----
    const pose = this.buildPose(dt, input);

    return {
      pose,
      state: this.state,
      soot: this.sootT,
      dizzy: this.state === "coal" ? this.coalStarAlpha() : 0,
      munch: this.state === "eat" ? this.munchProgress() : 0,
      gulp: this.state === "drink" ? this.gulpProgress() : 0,
      crumbPulse: this.crumbPulse,
      walk: this.walkW,
    };
  }

  private enter(next: SantaState): void {
    if (this.state === next) {
      this.stateT = 0;
      return;
    }
    this.prevState = this.state;
    this.state = next;
    this.stateT = 0;
  }

  private advanceState(dt: number, input: SantaAnimInput): void {
    switch (this.state) {
      case "victory":
        this.victoryT = Math.min(1, this.victoryT + dt / VICTORY_IN);
        if (this.stateT > VICTORY_IN + 1.4) this.fallBack(input);
        break;
      case "coal":
        this.sootT = this.coalSoot();
        if (this.stateT >= COAL_TOTAL) this.fallBack(input);
        break;
      case "eat":
        this.munchPhase = clamp(this.stateT / EAT_TOTAL, 0, 1);
        if (this.stateT >= EAT_TOTAL) this.fallBack(input);
        break;
      case "drink":
        this.gulpPhase = clamp(this.stateT / DRINK_TOTAL, 0, 1);
        if (this.stateT >= DRINK_TOTAL) this.fallBack(input);
        break;
      case "happyHop":
        this.hopT = clamp(this.stateT / HOP_DURATION, 0, 1);
        if (this.stateT >= HOP_DURATION) this.fallBack(input);
        break;
      case "reach":
        if (!input.treat) this.fallBack(input);
        break;
      case "run":
        if (input.treat) this.enter("reach");
        else if (Math.abs(input.vx) < 0.4) this.enter("idle");
        break;
      case "idle":
        if (input.treat) this.enter("reach");
        else if (Math.abs(input.vx) >= 0.4) this.enter("run");
        break;
    }
  }

  private fallBack(input: SantaAnimInput): void {
    if (input.treat) this.enter("reach");
    else if (Math.abs(input.vx) >= 0.4) this.enter("run");
    else this.enter("idle");
  }

  private tickIdleTimers(dt: number): void {
    // blink
    if (this.blinkPhase > 0) {
      this.blinkPhase += dt / BLINK_DURATION;
      if (this.blinkPhase >= 1) {
        this.blinkPhase = 0;
        this.blinkT = 2.8 + Math.random() * 1.7;
      }
    } else {
      this.blinkT -= dt;
      if (this.blinkT <= 0) this.blinkPhase = 0.0001;
    }
    // sky glance
    if (this.glanceActive) {
      this.glancePhase += dt / (GLANCE_IN * 2 + GLANCE_HOLD);
      if (this.glancePhase >= 1) {
        this.glanceActive = false;
        this.glancePhase = 0;
        this.glanceT = 5 + Math.random() * 3;
      }
    } else {
      this.glanceT -= dt;
      if (this.glanceT <= 0) {
        this.glanceActive = true;
        this.glancePhase = 0.0001;
      }
    }
  }

  private updateReach(dt: number, input: SantaAnimInput): void {
    const wantReach = this.state === "reach" && input.treat !== null;
    const target = wantReach ? 1 : 0;
    const rate = dt / REACH_IN;
    this.reachBlend = clamp(
      this.reachBlend + Math.sign(target - this.reachBlend) * rate,
      0,
      1,
    );
    if (input.treat) {
      this.treatPos = { x: input.treat.x, y: input.treat.y };
      // nearer arm by sign of treat x; both when high above the shoulder.
      const high = input.treat.y < -input.size * 0.7;
      if (high) this.reachArm = "both";
      else this.reachArm = input.treat.x >= 0 ? "near" : "far";
    }
    if (this.grabT > 0) this.grabT = Math.max(0, this.grabT - dt / GRAB_CLOSE);
  }

  // ---- per-state helpers ----

  private coalSoot(): number {
    const t = this.stateT;
    if (t < COAL_IN) return easeOutCubic(t / COAL_IN);
    if (t < COAL_IN + COAL_HOLD) return 1;
    const out = (t - COAL_IN - COAL_HOLD) / COAL_OUT;
    return 1 - clamp(out, 0, 1);
  }

  private coalStarAlpha(): number {
    const t = this.stateT;
    if (t < COAL_IN) return t / COAL_IN;
    if (t < COAL_IN + COAL_HOLD) return 1;
    return 1 - clamp((t - COAL_IN - COAL_HOLD) / COAL_OUT, 0, 1);
  }

  private munchProgress(): number {
    return clamp(
      (this.stateT - EAT_TO_MOUTH) / (MUNCH_CYCLE * MUNCH_CYCLES),
      0,
      1,
    );
  }

  private gulpProgress(): number {
    return clamp((this.stateT - DRINK_TILT) / (GULP_CYCLE * GULP_CYCLES), 0, 1);
  }

  // ---- pose assembly ----

  private buildPose(dt: number, input: SantaAnimInput): SantaPose {
    const pose = defaultPose();
    const t = this.stateT;
    const speed = Math.min(1, Math.abs(input.vx) / 6);
    const belly = clamp(input.belly, 0, 1);

    // persistent belly growth
    pose.bellyScaleX = 1 + belly * 0.16;
    pose.bellyScaleY = 1 + belly * 0.1;

    // ---- idle breathing (always present, scaled down when moving) ----
    const breathe = Math.sin((t + this.blinkT) * ((Math.PI * 2) / 2.6));
    const idleAmt = this.state === "idle" ? 1 : 0.25;
    pose.bellyScaleX *= 1 + breathe * 0.035 * idleAmt;
    pose.bellyScaleY *= 1 - breathe * 0.015 * idleAmt;

    // ---- blink ----
    if (this.blinkPhase > 0) {
      const bp = this.blinkPhase;
      pose.blink = bp < 0.5 ? bp * 2 : (1 - bp) * 2;
    }

    // ---- sky glance (idle only) ----
    if (this.glanceActive && this.state === "idle") {
      const g = this.glancePhase;
      const total = GLANCE_IN * 2 + GLANCE_HOLD;
      const inT = GLANCE_IN / total;
      const holdT = (GLANCE_IN + GLANCE_HOLD) / total;
      let amt: number;
      if (g < inT) amt = easeInOutSine(g / inT);
      else if (g < holdT) amt = 1;
      else amt = 1 - easeInOutSine((g - holdT) / (1 - holdT));
      pose.headRot = -8 * amt;
      pose.eyeY = -0.02 * amt;
    }

    // ---- walk / run cycle ----
    // Movement pose wins for legs/arms/bounce whenever Santa is moving, even
    // during eat/drink/reach, so a catch never freezes his stride. The walk
    // weight eases to 0 over ~0.1 s on a stop so he settles to standing.
    const moving = Math.abs(input.vx) >= 0.4;
    const walkTarget = moving ? 1 : 0;
    if (walkTarget > this.walkW) {
      this.walkW = walkTarget;
    } else if (this.walkW > 0) {
      this.walkW = Math.max(0, this.walkW - dt / WALK_EASE_OUT);
    }
    if (this.walkW > 0.001) {
      this.applyRun(pose, dt, speed, input.facing, this.walkW);
    }

    // ---- skid ----
    if (this.skidT > 0) {
      const k = easeOutCubic(this.skidT / SKID_TIME);
      pose.lean = lerp(pose.lean, -12 * this.skidDir, k);
      pose.nearLeg = lerp(pose.nearLeg, 40, k);
      pose.farLeg = lerp(pose.farLeg, -25, k);
    }

    // ---- reach / grab ----
    if (this.reachBlend > 0.001 && this.treatPos) {
      this.applyReach(pose, input);
    }

    // ---- eat / drink ----
    if (this.state === "eat") this.applyEat(pose, t);
    if (this.state === "drink") this.applyDrink(pose, t);

    // ---- coal flinch ----
    if (this.state === "coal") this.applyCoal(pose, t);

    // ---- happy hop ----
    if (this.state === "happyHop") this.applyHop(pose, t);

    // ---- victory ----
    if (this.state === "victory") this.applyVictory(pose, t);

    // ---- lagging parts (spring) ----
    this.updateLags(dt, pose, speed, input.facing);

    return pose;
  }

  private applyRun(
    pose: SantaPose,
    dt: number,
    speed: number,
    facing: number,
    weight: number,
  ): void {
    // Period follows speed: ~0.62 s at a crawl down to 0.3 s at full tilt.
    // At normal rooftop speed (speed≈0.5) that is ~0.48 s per stride, i.e.
    // ~2 full steps/s; Sleigh Dash (speed≈1) runs at ~3.3 steps/s.
    const period = clamp(0.62 - speed * 0.28, 0.3, 0.62);
    // Advance a continuous phase so a stop never snaps the stride; the phase
    // is facing-independent, so a flip mirrors the rig without reversing it.
    this.walkPhase =
      (this.walkPhase + (dt / period) * Math.PI * 2) % (Math.PI * 2);
    const phase = this.walkPhase;
    const swing = Math.sin(phase);
    const w = weight;
    const legSwing = swing * 32 * w;
    pose.nearLeg = legSwing;
    pose.farLeg = -legSwing;
    // boot lift on the forward swing
    pose.nearBoot = Math.max(0, Math.sin(phase)) * 15 * w;
    pose.farBoot = Math.max(0, Math.sin(phase + Math.PI)) * 15 * w;
    // arms swing opposite to same-side leg
    pose.nearUpperArm = REST_UPPER - swing * 26 * w;
    pose.farUpperArm = REST_UPPER + swing * 26 * w;
    pose.nearForearm = REST_FORE + 10 * w;
    pose.farForearm = REST_FORE + 10 * w;
    // vertical bounce
    pose.bounce = Math.abs(Math.sin(phase * 2)) * 0.03 * w;
    // coat sway
    pose.torsoRot = Math.sin(phase) * 5 * w;
    // forward lean proportional to speed
    pose.lean = Math.min(speed * 14, 14) * facing * w;
  }

  private applyReach(pose: SantaPose, input: SantaAnimInput): void {
    if (!this.treatPos) return;
    const size = input.size || 1;
    // treat relative to torso in unit-box fractions
    const tx = this.treatPos.x / size;
    const ty = this.treatPos.y / size;
    const k = easeOutCubic(this.reachBlend);

    const near = solveArm(tx, ty, 1);
    const far = solveArm(tx, ty, -1);

    if (this.reachArm === "both") {
      pose.nearUpperArm = lerp(pose.nearUpperArm ?? REST_UPPER, near.upper, k);
      pose.nearForearm = lerp(pose.nearForearm ?? REST_FORE, near.fore, k);
      pose.farUpperArm = lerp(pose.farUpperArm ?? REST_UPPER, far.upper, k);
      pose.farForearm = lerp(pose.farForearm ?? REST_FORE, far.fore, k);
    } else if (this.reachArm === "near") {
      pose.nearUpperArm = lerp(pose.nearUpperArm ?? REST_UPPER, near.upper, k);
      pose.nearForearm = lerp(pose.nearForearm ?? REST_FORE, near.fore, k);
    } else {
      pose.farUpperArm = lerp(pose.farUpperArm ?? REST_UPPER, far.upper, k);
      pose.farForearm = lerp(pose.farForearm ?? REST_FORE, far.fore, k);
    }

    // head + eye tracking toward the treat
    const headTilt = clamp((Math.atan2(tx, -ty) * 180) / Math.PI, -25, 25);
    pose.headRot = lerp(pose.headRot ?? 0, headTilt, k);
    pose.eyeX = clamp(tx * 0.6, -0.03, 0.03) * k;
    pose.eyeY = clamp(ty * 0.4, -0.03, 0.03) * k;

    // mitten close pop on catch
    if (this.grabT > 0) {
      const pop = easeOutBack(1 - this.grabT);
      pose.mittenClosed = pop;
    }
  }

  private applyEat(pose: SantaPose, t: number): void {
    // bring treat to mouth over EAT_TO_MOUTH
    const toMouth = easeOutCubic(clamp(t / EAT_TO_MOUTH, 0, 1));
    // While walking, the near arm keeps swinging; the eat gesture only takes
    // over the near arm as the walk weight fades out on a stop.
    const armW = 1 - this.walkW;
    const mouthUpper = lerp(pose.nearUpperArm ?? REST_UPPER, 118, toMouth);
    const mouthFore = lerp(pose.nearForearm ?? REST_FORE, -70, toMouth);
    pose.nearUpperArm = lerp(pose.nearUpperArm ?? REST_UPPER, mouthUpper, armW);
    pose.nearForearm = lerp(pose.nearForearm ?? REST_FORE, mouthFore, armW);
    pose.nearMitten = lerp(0, 20, toMouth);
    pose.mittenClosed = 1;

    // one fast chomp: cheek puff + head bob
    const mp = this.munchProgress();
    const cycle = (mp * MUNCH_CYCLES) % 1;
    const puff = Math.sin(cycle * Math.PI);
    pose.cheekPuff = puff;
    pose.headBob = (pose.headBob ?? 0) - puff * 0.012;
    pose.headRot = (pose.headRot ?? 0) + puff * 3;

    // crumb pulse at the top of the chomp
    if (mp > 0 && mp < 1 && cycle < 0.12) this.crumbPulse = true;

    // treat held at the mitten until the last bite
    pose.treat = mp < 0.85 ? "cookie" : null;
  }

  private applyDrink(pose: SantaPose, t: number): void {
    const tilt = easeOutCubic(clamp(t / DRINK_TILT, 0, 1));
    const armW = 1 - this.walkW;
    pose.headRot = (pose.headRot ?? 0) - 22 * tilt;
    pose.nearUpperArm = lerp(pose.nearUpperArm ?? REST_UPPER, 120, tilt * armW);
    pose.nearForearm = lerp(pose.nearForearm ?? REST_FORE, -80, tilt * armW);
    pose.nearMitten = lerp(0, 15, tilt);
    pose.mittenClosed = 1;

    // one fast gulp: belly/throat pulse
    const gp = this.gulpProgress();
    if (gp > 0 && gp < 1) {
      const cycle = (gp * GULP_CYCLES) % 1;
      const pulse = Math.sin(cycle * Math.PI);
      pose.bellyScaleY = (pose.bellyScaleY ?? 1) * (1 + pulse * 0.04);
      pose.headBob = (pose.headBob ?? 0) - pulse * 0.01;
    }

    // milk moustache fades after the gulp finishes
    const fadeStart = DRINK_TILT + GULP_CYCLE * GULP_CYCLES;
    if (t < fadeStart) this.milkAlpha = 1;
    else this.milkAlpha = 1 - clamp((t - fadeStart) / MILK_FADE, 0, 1);
    pose.milkAlpha = this.milkAlpha;

    pose.treat = t < fadeStart ? "milk" : null;
  }

  private applyCoal(pose: SantaPose, t: number): void {
    const inK = easeOutCubic(clamp(t / COAL_IN, 0, 1));
    const outK =
      t > COAL_IN + COAL_HOLD
        ? easeOutCubic(clamp((t - COAL_IN - COAL_HOLD) / COAL_OUT, 0, 1))
        : 0;
    const k = inK * (1 - outK);
    pose.lean = -15 * k;
    pose.torsoRot = -6 * k;
    pose.headRot = -10 * k;
    pose.farUpperArm = lerp(REST_UPPER, 55, k);
    pose.nearUpperArm = lerp(REST_UPPER, 55, k);
    pose.farForearm = lerp(REST_FORE, 20, k);
    pose.nearForearm = lerp(REST_FORE, 20, k);
    pose.soot = this.sootT;
  }

  private applyHop(pose: SantaPose, t: number): void {
    const p = clamp(t / HOP_DURATION, 0, 1);
    // squash → launch arc → land squash
    if (p < 0.18) {
      const k = p / 0.18;
      pose.squashY = lerp(1, 0.85, k);
      pose.squashX = lerp(1, 1.12, k);
    } else if (p < 0.82) {
      const k = (p - 0.18) / 0.64;
      pose.bounce = Math.sin(k * Math.PI) * 0.18;
      pose.squashY = 1.06;
      pose.squashX = 0.96;
    } else {
      const k = easeOutBack((p - 0.82) / 0.18);
      pose.squashY = lerp(0.85, 1, k);
      pose.squashX = lerp(1.12, 1, k);
    }
    // belly laugh pulse
    const laugh = Math.sin(p * Math.PI * 3);
    pose.bellyScaleX = (pose.bellyScaleX ?? 1) * (1 + Math.max(0, laugh) * 0.1);
    pose.headBob = -Math.abs(laugh) * 0.01;
    pose.headRot = laugh * 6;
    // arms out a touch
    pose.nearUpperArm = REST_UPPER + 18;
    pose.farUpperArm = REST_UPPER + 18;
  }

  private applyVictory(pose: SantaPose, t: number): void {
    const k = easeOutBack(clamp(t / VICTORY_IN, 0, 1));
    // one fist raised high
    pose.nearUpperArm = lerp(REST_UPPER, 120, k);
    pose.nearForearm = lerp(REST_FORE, -20, k);
    pose.nearMitten = lerp(0, 10, k);
    pose.mittenClosed = k;
    // chest out
    pose.squashX = lerp(1, 1.05, k);
    pose.torsoRot = -3 * k;
    pose.headRot = -6 * k;
    // little settle bob
    pose.bounce = Math.sin(t * 6) * 0.01 * k;
  }

  private updateLags(
    dt: number,
    pose: SantaPose,
    speed: number,
    facing: number,
  ): void {
    // hat bobble trails the head/lean
    const bobbleTarget =
      (pose.headRot ?? 0) * 0.4 +
      (pose.lean ?? 0) * 0.3 +
      Math.sin(this.stateT * 3.4) * (this.state === "idle" ? 4 : 2);
    const b = spring(this.bobble, bobbleTarget, this.bobbleV, dt);
    this.bobble = b.value;
    this.bobbleV = b.velocity;
    pose.bobbleRot = this.bobble;

    // beard sway
    const beardTarget =
      Math.sin(this.stateT * 3.4) * (this.state === "idle" ? 2.5 : 1.5) +
      (pose.lean ?? 0) * 0.2;
    const bd = spring(this.beard, beardTarget, this.beardV, dt);
    this.beard = bd.value;
    this.beardV = bd.velocity;
    pose.beardRot = this.beard;

    // sack pendulum from acceleration / run
    const sackTarget = -speed * 8 * facing + Math.sin(this.stateT * 4) * 2;
    const sk = spring(this.sack, sackTarget, this.sackV, dt);
    this.sack = sk.value;
    this.sackV = sk.velocity;
    pose.sackRot = this.sack;

    // hat cone tilt follows lean a little
    pose.hatRot = (pose.hatRot ?? 0) + (pose.lean ?? 0) * 0.15;
  }
}

/** Convenience: a fresh animator instance. */
export function createSantaAnimator(): SantaAnimator {
  return new SantaAnimator();
}
