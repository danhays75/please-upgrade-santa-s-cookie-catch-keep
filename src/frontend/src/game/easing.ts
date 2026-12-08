// Pure math helpers shared by the Santa animator. No canvas, no drawing.

import type { SantaPose } from "./types";

export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
export const easeInOutSine = (t: number): number =>
  -(Math.cos(Math.PI * t) - 1) / 2;
export const easeInOutQuad = (t: number): number =>
  t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
export const easeOutBack = (t: number, c1 = 1.7): number => {
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

/** Critically-underdamped spring step (k≈120, c≈14) for lagging parts. */
export function spring(
  value: number,
  target: number,
  velocity: number,
  dt: number,
  k = 120,
  c = 14,
): { value: number; velocity: number } {
  const accel = -k * (value - target) - c * velocity;
  const v = velocity + accel * dt;
  return { value: value + v * dt, velocity: v };
}

export const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));
export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;
export const rad = (deg: number): number => (deg * Math.PI) / 180;

/** Neutral standing pose — every field resolved to a concrete number. */
export function defaultPose(): Required<SantaPose> {
  return {
    lean: 0,
    bounce: 0,
    squashX: 1,
    squashY: 1,
    torsoRot: 0,
    bellyScaleX: 1,
    bellyScaleY: 1,
    headRot: 0,
    headBob: 0,
    eyeX: 0,
    eyeY: 0,
    blink: 0,
    hatRot: 0,
    bobbleRot: 0,
    beardRot: 0,
    sackRot: 0,
    farUpperArm: 8,
    farForearm: -6,
    farMitten: 0,
    nearUpperArm: 8,
    nearForearm: -6,
    nearMitten: 0,
    farLeg: 0,
    farBoot: 0,
    nearLeg: 0,
    nearBoot: 0,
    mittenClosed: 0,
    cheekPuff: 0,
    milkAlpha: 0,
    soot: 0,
    treat: null,
  };
}
