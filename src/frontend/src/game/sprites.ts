// Original cartoon sprites drawn with simple canvas shapes. No external art.

import type { PowerUpKind } from "./types";

const C = {
  santaRed: "#d23b34",
  santaRedLight: "#ef5a4f",
  santaRedDark: "#9e2622",
  santaSkin: "#f7c9a6",
  santaSkinShade: "#e6a982",
  cheek: "#f08a7a",
  white: "#fbfdff",
  whiteShade: "#dbe4f0",
  boot: "#3a2a24",
  bootLight: "#5a4238",
  belt: "#23262f",
  beltLight: "#3c4150",
  buckle: "#f6c945",
  buckleDark: "#c99a1e",
  cookie: "#e0a24f",
  cookieLight: "#f2c274",
  cookieDark: "#b87a35",
  chip: "#4a2f1c",
  milk: "#f7fcff",
  milkTint: "#cfe9f7",
  milkShade: "#a9d3ea",
  straw: "#e23b34",
  coal: "#262a36",
  coalLight: "#4a5064",
  coalSmoke: "rgba(150,160,180,0.5)",
  ice: "#9fd4ef",
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function ellipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot = 0,
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

export function drawCookie(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rot: number,
): void {
  const r = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  // drop shadow
  ctx.fillStyle = "rgba(10,14,40,0.25)";
  ellipse(ctx, 0, r * 0.12, r * 0.95, r * 0.95);
  // base
  ctx.fillStyle = C.cookieDark;
  ellipse(ctx, 0, 0, r, r);
  // golden body
  ctx.fillStyle = C.cookie;
  ellipse(ctx, 0, -r * 0.05, r * 0.94, r * 0.94);
  // warm highlight
  ctx.fillStyle = C.cookieLight;
  ellipse(ctx, -r * 0.18, -r * 0.22, r * 0.55, r * 0.5);
  // chips
  ctx.fillStyle = C.chip;
  const chips: Array<[number, number, number]> = [
    [-0.35, -0.3, 0.16],
    [0.28, -0.36, 0.13],
    [0.4, 0.18, 0.15],
    [-0.18, 0.34, 0.14],
    [-0.46, 0.12, 0.11],
    [0.02, 0.02, 0.12],
    [0.12, 0.42, 0.1],
  ];
  for (const [dx, dy, cr] of chips) {
    ellipse(ctx, dx * r, dy * r, cr * r, cr * r);
  }
  // chip shine
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ellipse(ctx, -r * 0.4, -r * 0.34, r * 0.05, r * 0.05);
  // glossy highlight
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ellipse(ctx, -r * 0.32, -r * 0.44, r * 0.16, r * 0.1, -0.6);
  // crumbs
  ctx.fillStyle = C.cookieDark;
  ellipse(ctx, r * 0.7, -r * 0.55, r * 0.06, r * 0.06);
  ellipse(ctx, -r * 0.72, r * 0.5, r * 0.05, r * 0.05);
  ctx.restore();
}

export function drawMilk(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rot: number,
): void {
  const w = size * 0.72;
  const h = size;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  // shadow
  ctx.fillStyle = "rgba(10,14,40,0.22)";
  ellipse(ctx, 0, h * 0.5, w * 0.5, w * 0.14);
  // glass body
  ctx.fillStyle = C.milkTint;
  roundRect(ctx, -w / 2, -h / 2, w, h, w * 0.22);
  ctx.fill();
  // milk fill
  ctx.fillStyle = C.milk;
  roundRect(ctx, -w / 2 + 2, -h / 2 + h * 0.26, w - 4, h * 0.7, w * 0.2);
  ctx.fill();
  // slosh surface
  ctx.fillStyle = C.milkShade;
  ctx.beginPath();
  ctx.ellipse(0, -h / 2 + h * 0.28, w * 0.36, w * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // glass rim
  ctx.strokeStyle = C.ice;
  ctx.lineWidth = Math.max(1.5, size * 0.05);
  ctx.beginPath();
  ctx.ellipse(0, -h / 2 + 2, w / 2 - 1, w * 0.14, 0, 0, Math.PI * 2);
  ctx.stroke();
  // shine
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  roundRect(
    ctx,
    -w / 2 + w * 0.16,
    -h / 2 + h * 0.34,
    w * 0.1,
    h * 0.4,
    w * 0.05,
  );
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  roundRect(
    ctx,
    -w / 2 + w * 0.3,
    -h / 2 + h * 0.36,
    w * 0.05,
    h * 0.3,
    w * 0.03,
  );
  ctx.fill();
  // red-and-white straw
  ctx.save();
  ctx.translate(w * 0.18, -h / 2);
  ctx.rotate(0.32);
  ctx.fillStyle = C.straw;
  roundRect(ctx, -w * 0.05, -h * 0.34, w * 0.1, h * 0.4, w * 0.05);
  ctx.fill();
  ctx.fillStyle = C.white;
  for (let i = 0; i < 3; i++) {
    roundRect(
      ctx,
      -w * 0.05,
      -h * 0.3 + i * h * 0.11,
      w * 0.1,
      h * 0.05,
      w * 0.02,
    );
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

export function drawCoal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rot: number,
): void {
  const r = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  // smoky aura
  const smoke = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.5);
  smoke.addColorStop(0, C.coalSmoke);
  smoke.addColorStop(1, "rgba(150,160,180,0)");
  ctx.fillStyle = smoke;
  ellipse(ctx, 0, 0, r * 1.5, r * 1.5);
  // rough lumpy body
  ctx.fillStyle = C.coal;
  ctx.beginPath();
  const pts = 9;
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const rad = r * (0.78 + ((i * 37) % 10) / 34);
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  // facets
  ctx.fillStyle = C.coalLight;
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, -r * 0.4);
  ctx.lineTo(r * 0.1, -r * 0.5);
  ctx.lineTo(r * 0.05, -r * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ellipse(ctx, -r * 0.35, -r * 0.35, r * 0.12, r * 0.12);
  ctx.restore();
}

/** Glowing, bobbing power-up token. Per-kind icon is a simple distinct glyph. */
export function drawPowerUp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  kind: PowerUpKind,
  t: number,
): void {
  const bob = Math.sin(t * 3) * size * 0.08;
  const cy = y + bob;
  const r = size / 2;
  const pulse = 0.6 + Math.sin(t * 4) * 0.2;
  ctx.save();
  // soft halo
  const halo = ctx.createRadialGradient(x, cy, r * 0.3, x, cy, r * 1.8);
  halo.addColorStop(0, `rgba(255,236,150,${0.55 * pulse})`);
  halo.addColorStop(1, "rgba(255,236,150,0)");
  ctx.fillStyle = halo;
  ellipse(ctx, x, cy, r * 1.8, r * 1.8);
  // token
  ctx.fillStyle = "#f6c945";
  roundRect(ctx, x - r, cy - r, size, size, r * 0.42);
  ctx.fill();
  ctx.fillStyle = "#ffe9a3";
  roundRect(ctx, x - r + 2, cy - r + 2, size - 4, size * 0.5, r * 0.36);
  ctx.fill();
  ctx.strokeStyle = "#c99a1e";
  ctx.lineWidth = Math.max(1.5, size * 0.05);
  roundRect(ctx, x - r, cy - r, size, size, r * 0.42);
  ctx.stroke();
  // icon
  ctx.fillStyle = "#7a4a12";
  if (kind === "present") {
    // wrapped gift box with ribbon
    roundRect(ctx, x - r * 0.45, cy - r * 0.3, r * 0.9, r * 0.7, r * 0.1);
    ctx.fill();
    ctx.fillStyle = "#ffe9a3";
    ctx.fillRect(x - r * 0.08, cy - r * 0.3, r * 0.16, r * 0.7);
    ctx.fillRect(x - r * 0.45, cy - r * 0.05, r * 0.9, r * 0.14);
    // bow
    ctx.fillStyle = "#7a4a12";
    ellipse(ctx, x - r * 0.16, cy - r * 0.36, r * 0.14, r * 0.1);
    ellipse(ctx, x + r * 0.16, cy - r * 0.36, r * 0.14, r * 0.1);
  } else if (kind === "nose") {
    // glowing red nose
    ctx.fillStyle = "#e23b34";
    ellipse(ctx, x, cy, r * 0.42, r * 0.42);
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ellipse(ctx, x - r * 0.14, cy - r * 0.14, r * 0.12, r * 0.1);
  } else if (kind === "globe") {
    // snow globe: glass sphere on a base
    ctx.fillStyle = "#7a4a12";
    roundRect(ctx, x - r * 0.34, cy + r * 0.24, r * 0.68, r * 0.16, r * 0.06);
    ctx.fill();
    ctx.fillStyle = "#bfe6f7";
    ellipse(ctx, x, cy - r * 0.02, r * 0.42, r * 0.42);
    ctx.fillStyle = "#fbfdff";
    ellipse(ctx, x - r * 0.12, cy - r * 0.12, r * 0.08, r * 0.08);
    ellipse(ctx, x + r * 0.14, cy + r * 0.06, r * 0.06, r * 0.06);
    ellipse(ctx, x + r * 0.02, cy - r * 0.2, r * 0.05, r * 0.05);
  } else {
    // gingerbread man
    ctx.fillStyle = "#a5642f";
    ellipse(ctx, x, cy - r * 0.28, r * 0.2, r * 0.2);
    roundRect(ctx, x - r * 0.16, cy - r * 0.12, r * 0.32, r * 0.4, r * 0.12);
    ctx.fill();
    ctx.fillStyle = "#a5642f";
    ellipse(ctx, x - r * 0.28, cy - r * 0.02, r * 0.1, r * 0.1);
    ellipse(ctx, x + r * 0.28, cy - r * 0.02, r * 0.1, r * 0.1);
    ellipse(ctx, x - r * 0.12, cy + r * 0.32, r * 0.1, r * 0.1);
    ellipse(ctx, x + r * 0.12, cy + r * 0.32, r * 0.1, r * 0.1);
    ctx.fillStyle = "#fbfdff";
    ellipse(ctx, x - r * 0.07, cy - r * 0.3, r * 0.04, r * 0.04);
    ellipse(ctx, x + r * 0.07, cy - r * 0.3, r * 0.04, r * 0.04);
  }
  ctx.restore();
}

export function drawItem(
  ctx: CanvasRenderingContext2D,
  kind: "cookie" | "milk" | "coal" | "sack",
  cx: number,
  cy: number,
  size: number,
  rot: number,
  golden = false,
): void {
  if (kind === "cookie") {
    if (golden) drawGoldenCookie(ctx, cx, cy, size, rot);
    else drawCookie(ctx, cx, cy, size, rot);
  } else if (kind === "milk") drawMilk(ctx, cx, cy, size, rot);
  else if (kind === "sack") drawSack(ctx, cx, cy, size, rot);
  else drawCoal(ctx, cx, cy, size, rot);
}

/** A radiant golden cookie: same silhouette as a cookie, wrapped in a glow. */
export function drawGoldenCookie(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rot: number,
): void {
  const r = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  // pulsing golden halo
  const halo = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 1.9);
  halo.addColorStop(0, "rgba(255,224,120,0.85)");
  halo.addColorStop(0.55, "rgba(255,200,60,0.35)");
  halo.addColorStop(1, "rgba(255,200,60,0)");
  ctx.fillStyle = halo;
  ellipse(ctx, 0, 0, r * 1.9, r * 1.9);
  // rotating sparkle rays
  ctx.save();
  ctx.rotate(rot * 0.5);
  ctx.fillStyle = "rgba(255,240,170,0.55)";
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const len = i % 2 === 0 ? r * 1.5 : r * 1.15;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
    ctx.lineTo(Math.cos(a + 0.12) * len, Math.sin(a + 0.12) * len);
    ctx.lineTo(Math.cos(a - 0.12) * len, Math.sin(a - 0.12) * len);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.rotate(rot);
  // cookie body in gold tones
  ctx.fillStyle = "#b8860b";
  ellipse(ctx, 0, 0, r, r);
  ctx.fillStyle = "#f6c945";
  ellipse(ctx, 0, -r * 0.05, r * 0.94, r * 0.94);
  ctx.fillStyle = "#ffe9a3";
  ellipse(ctx, -r * 0.18, -r * 0.22, r * 0.55, r * 0.5);
  // chocolate chips
  ctx.fillStyle = "#7a4a12";
  const chips: Array<[number, number, number]> = [
    [-0.35, -0.3, 0.16],
    [0.28, -0.36, 0.13],
    [0.4, 0.18, 0.15],
    [-0.18, 0.34, 0.14],
    [-0.46, 0.12, 0.11],
    [0.02, 0.02, 0.12],
    [0.12, 0.42, 0.1],
  ];
  for (const [dx, dy, cr] of chips) {
    ellipse(ctx, dx * r, dy * r, cr * r, cr * r);
  }
  // glossy highlight
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ellipse(ctx, -r * 0.32, -r * 0.44, r * 0.16, r * 0.1, -0.6);
  ctx.restore();
}

/** A lumpy loot sack of stolen cookies, tied at the neck. */
export function drawSack(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rot: number,
): void {
  const r = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  // shadow
  ctx.fillStyle = "rgba(10,14,40,0.25)";
  ellipse(ctx, 0, r * 0.55, r * 0.85, r * 0.2);
  // sack body
  ctx.fillStyle = "#b98a52";
  ctx.beginPath();
  ctx.moveTo(-r * 0.5, -r * 0.2);
  ctx.quadraticCurveTo(-r * 0.95, r * 0.35, -r * 0.55, r * 0.75);
  ctx.quadraticCurveTo(0, r * 1.0, r * 0.55, r * 0.75);
  ctx.quadraticCurveTo(r * 0.95, r * 0.35, r * 0.5, -r * 0.2);
  ctx.closePath();
  ctx.fill();
  // highlight
  ctx.fillStyle = "#d6a86a";
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, -r * 0.1);
  ctx.quadraticCurveTo(-r * 0.7, r * 0.35, -r * 0.4, r * 0.62);
  ctx.quadraticCurveTo(-r * 0.2, r * 0.4, -r * 0.18, -r * 0.05);
  ctx.closePath();
  ctx.fill();
  // neck tie
  ctx.fillStyle = "#8a5f30";
  roundRect(ctx, -r * 0.42, -r * 0.34, r * 0.84, r * 0.22, r * 0.1);
  ctx.fill();
  // ruffled top
  ctx.fillStyle = "#c99a5e";
  ctx.beginPath();
  ctx.moveTo(-r * 0.42, -r * 0.32);
  ctx.quadraticCurveTo(-r * 0.2, -r * 0.62, 0, -r * 0.42);
  ctx.quadraticCurveTo(r * 0.2, -r * 0.62, r * 0.42, -r * 0.32);
  ctx.closePath();
  ctx.fill();
  // a cookie peeking out
  ctx.fillStyle = C.cookie;
  ellipse(ctx, r * 0.05, -r * 0.5, r * 0.16, r * 0.16);
  ctx.fillStyle = C.chip;
  ellipse(ctx, r * 0.02, -r * 0.52, r * 0.04, r * 0.04);
  ellipse(ctx, r * 0.12, -r * 0.46, r * 0.03, r * 0.03);
  ctx.restore();
}

/**
 * A mischievous elf hanging from a zipline by both hands, centered at (cx, cy)
 * where cy is the cable height. `size` ~ body height. `facing` mirrors it.
 */
export function drawElf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  facing: number,
  t: number,
): void {
  const s = size / 100;
  const sway = Math.sin(t * 6) * 0.12;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(facing < 0 ? -s : s, s);
  ctx.rotate(sway);

  // ---- arms up to the cable ----
  ctx.strokeStyle = "#2f8f57";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-8, 6);
  ctx.lineTo(-12, -14);
  ctx.moveTo(8, 6);
  ctx.lineTo(12, -14);
  ctx.stroke();
  // mittens gripping the cable
  ctx.fillStyle = "#fbfdff";
  ellipse(ctx, -12, -16, 5, 5);
  ellipse(ctx, 12, -16, 5, 5);

  // ---- legs dangling ----
  ctx.strokeStyle = "#2f8f57";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-6, 34);
  ctx.lineTo(-10 + Math.sin(t * 6) * 3, 52);
  ctx.moveTo(6, 34);
  ctx.lineTo(10 - Math.sin(t * 6) * 3, 52);
  ctx.stroke();
  // pointy shoes
  ctx.fillStyle = "#8a5f30";
  ellipse(ctx, -11 + Math.sin(t * 6) * 3, 54, 7, 4);
  ellipse(ctx, 11 - Math.sin(t * 6) * 3, 54, 7, 4);

  // ---- coat ----
  ctx.fillStyle = "#2f8f57";
  roundRect(ctx, -15, 4, 30, 34, 12);
  ctx.fill();
  ctx.fillStyle = "#3fae6c";
  roundRect(ctx, -12, 6, 10, 28, 6);
  ctx.fill();
  // belt
  ctx.fillStyle = "#23262f";
  ctx.fillRect(-15, 26, 30, 6);
  ctx.fillStyle = "#f6c945";
  roundRect(ctx, -4, 25, 8, 8, 2);
  ctx.fill();

  // ---- head ----
  ctx.fillStyle = "#f7c9a6";
  ellipse(ctx, 0, -6, 13, 12);
  // pointed ears
  ctx.fillStyle = "#f7c9a6";
  ctx.beginPath();
  ctx.moveTo(-12, -8);
  ctx.lineTo(-22, -14);
  ctx.lineTo(-11, -2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(12, -8);
  ctx.lineTo(22, -14);
  ctx.lineTo(11, -2);
  ctx.closePath();
  ctx.fill();
  // rosy cheeks
  ctx.fillStyle = C.cheek;
  ctx.globalAlpha = 0.8;
  ellipse(ctx, -7, -2, 3.4, 2.6);
  ellipse(ctx, 7, -2, 3.4, 2.6);
  ctx.globalAlpha = 1;
  // eyes (mischievous)
  ctx.fillStyle = "#2b2f3d";
  ellipse(ctx, -5, -8, 1.9, 2.2);
  ellipse(ctx, 5, -8, 1.9, 2.2);
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ellipse(ctx, -4.4, -8.8, 0.6, 0.6);
  ellipse(ctx, 5.6, -8.8, 0.6, 0.6);
  // smirk
  ctx.strokeStyle = "#7a2a24";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(1, -1, 4, 0.15, Math.PI - 0.4);
  ctx.stroke();

  // ---- green pointed hat ----
  ctx.fillStyle = "#1f6b45";
  ctx.beginPath();
  ctx.moveTo(-13, -14);
  ctx.quadraticCurveTo(-4, -40, 16, -34);
  ctx.quadraticCurveTo(4, -26, 13, -14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#2f8f57";
  ctx.beginPath();
  ctx.moveTo(-12, -15);
  ctx.quadraticCurveTo(-3, -37, 14, -32);
  ctx.quadraticCurveTo(3, -25, 12, -15);
  ctx.closePath();
  ctx.fill();
  // hat brim
  ctx.fillStyle = "#fbfdff";
  roundRect(ctx, -15, -18, 30, 6, 3);
  ctx.fill();
  // pom-pom
  ctx.fillStyle = "#fbfdff";
  ellipse(ctx, 16, -34, 4.5, 4.5);

  ctx.restore();
}

/** A five-pointed star treat for Sleigh Dash. */
export function drawStarItem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rot: number,
): void {
  const r = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  // glow
  const glow = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.7);
  glow.addColorStop(0, "rgba(255,240,160,0.7)");
  glow.addColorStop(1, "rgba(255,220,90,0)");
  ctx.fillStyle = glow;
  ellipse(ctx, 0, 0, r * 1.7, r * 1.7);
  ctx.rotate(rot);
  ctx.fillStyle = "#f6c945";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffe9a3";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rad = (i % 2 === 0 ? r : r * 0.45) * 0.6;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** A wrapped present treat for Sleigh Dash. */
export function drawPresent(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  rot: number,
): void {
  const r = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  // shadow
  ctx.fillStyle = "rgba(10,14,40,0.25)";
  ellipse(ctx, 0, r * 0.9, r * 0.9, r * 0.18);
  // box
  ctx.fillStyle = "#c8352f";
  roundRect(ctx, -r * 0.8, -r * 0.6, r * 1.6, r * 1.4, r * 0.14);
  ctx.fill();
  ctx.fillStyle = "#e23b34";
  roundRect(ctx, -r * 0.8, -r * 0.6, r * 1.6, r * 0.5, r * 0.14);
  ctx.fill();
  // ribbon
  ctx.fillStyle = "#f6c945";
  ctx.fillRect(-r * 0.12, -r * 0.6, r * 0.24, r * 1.4);
  ctx.fillRect(-r * 0.8, -r * 0.1, r * 1.6, r * 0.22);
  // bow
  ctx.fillStyle = "#ffe9a3";
  ellipse(ctx, -r * 0.22, -r * 0.66, r * 0.24, r * 0.16);
  ellipse(ctx, r * 0.22, -r * 0.66, r * 0.24, r * 0.16);
  ctx.fillStyle = "#f6c945";
  ellipse(ctx, 0, -r * 0.62, r * 0.12, r * 0.12);
  ctx.restore();
}

/** A soft chimney smoke puff. */
export function drawSmokePuff(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  t: number,
): void {
  const r = size / 2;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = "#c8d2e6";
  for (let i = 0; i < 4; i++) {
    const a = t * 1.5 + (i / 4) * Math.PI * 2;
    const ox = Math.cos(a) * r * 0.35;
    const oy = Math.sin(a) * r * 0.3;
    ellipse(ctx, cx + ox, cy + oy, r * 0.55, r * 0.5);
  }
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = "#e6ecf7";
  ellipse(ctx, cx, cy, r * 0.5, r * 0.45);
  ctx.restore();
}

/**
 * The sleigh body, runners and struts (no Santa — the rigged Santa is drawn on
 * top by the engine). Centered at (cx, cy) with the sleigh body at cy.
 * `size` ~ sleigh width. `facing` mirrors it. `tilt` leans the sleigh.
 * Returns the local anchor (in screen px) where the seated Santa's feet sit and
 * the two rein grip points, so the engine can seat the rig and draw reins.
 */
export function drawSleigh(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  facing: number,
  tilt: number,
): void {
  const s = size / 160;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(facing < 0 ? -s : s, s);
  ctx.rotate(tilt);

  // runners
  ctx.strokeStyle = "#c99a1e";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-70, 34);
  ctx.quadraticCurveTo(-80, 44, -60, 44);
  ctx.lineTo(58, 44);
  ctx.quadraticCurveTo(74, 44, 70, 30);
  ctx.stroke();
  // struts
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-40, 20);
  ctx.lineTo(-40, 40);
  ctx.moveTo(30, 20);
  ctx.lineTo(30, 40);
  ctx.stroke();

  // sleigh body
  ctx.fillStyle = "#9e2622";
  ctx.beginPath();
  ctx.moveTo(-66, 20);
  ctx.quadraticCurveTo(-72, -6, -40, -8);
  ctx.lineTo(50, -8);
  ctx.quadraticCurveTo(74, -8, 70, 20);
  ctx.quadraticCurveTo(40, 30, -66, 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#d23b34";
  ctx.beginPath();
  ctx.moveTo(-60, 16);
  ctx.quadraticCurveTo(-64, -2, -38, -4);
  ctx.lineTo(48, -4);
  ctx.quadraticCurveTo(66, -4, 62, 16);
  ctx.quadraticCurveTo(30, 24, -60, 16);
  ctx.closePath();
  ctx.fill();
  // gold trim
  ctx.strokeStyle = "#f6c945";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-62, 18);
  ctx.quadraticCurveTo(0, 28, 64, 18);
  ctx.stroke();

  // gift sack tucked behind the seat
  ctx.fillStyle = "#b98a52";
  ellipse(ctx, -52, -14, 16, 18);
  ctx.fill();
  ctx.fillStyle = "#8a5f30";
  roundRect(ctx, -64, -30, 24, 8, 4);
  ctx.fill();

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Supplied illustration sprites (sliced from horizontal sheets at runtime).
// Each helper returns true when it drew the image, false when the image is
// missing so the caller can fall back to the procedural art above.
// ---------------------------------------------------------------------------

/**
 * Draw one cell of a horizontal sprite sheet, scaled to the destination size.
 * `index` is the 0-based column, `count` the number of columns. The cell is
 * centred on (cx, cy), optionally rotated and flipped horizontally. Drawing at
 * the destination size (not the source resolution) keeps phones fast.
 */
export function drawSheetCell(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  index: number,
  count: number,
  cx: number,
  cy: number,
  size: number,
  rot = 0,
  flip = false,
): boolean {
  if (!img || !img.complete || img.naturalWidth === 0 || count <= 0) {
    return false;
  }
  const cellW = img.naturalWidth / count;
  const cellH = img.naturalHeight;
  const sx = Math.max(0, Math.min(count - 1, index)) * cellW;
  // Preserve the cell's aspect ratio, fitting inside a size×size box.
  const scale = size / Math.max(cellW, cellH);
  const dw = cellW * scale;
  const dh = cellH * scale;
  ctx.save();
  // Sheets are drawn far below their native resolution; smooth the downscale.
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, sx, 0, cellW, cellH, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
  return true;
}

/** Santa pose sheet columns, left to right. */
export const SANTA_POSE_INDEX = {
  run: 0,
  reach: 1,
  catch: 2,
  munch: 3,
  gulp: 4,
  dizzy: 5,
} as const;

/** Treats sheet columns: cookie, golden cookie, milk, coal. */
export const TREAT_INDEX = {
  cookie: 0,
  golden: 1,
  milk: 2,
  coal: 3,
} as const;

/** Power-ups sheet columns: present, nose, globe, gingerbread. */
export const POWERUP_INDEX: Record<PowerUpKind, number> = {
  present: 0,
  nose: 1,
  globe: 2,
  gingerbread: 3,
};

/**
 * Draw a Santa pose sprite with the existing code motion applied as canvas
 * transforms around it: vertical bob, squash-and-stretch, lean and hop. The
 * sprite is flipped by `facing`. Returns false when the sheet is missing.
 */
export function drawSantaSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  poseIndex: number,
  cx: number,
  baseY: number,
  size: number,
  facing: number,
  motion: {
    bob?: number;
    squashX?: number;
    squashY?: number;
    lean?: number;
    hop?: number;
    /** Pose being faded out (previous pose) and 0..1 fade progress. */
    prevPoseIndex?: number;
    fade?: number;
  },
): boolean {
  if (!img || !img.complete || img.naturalWidth === 0) return false;
  const bob = motion.bob ?? 0;
  const squashX = motion.squashX ?? 1;
  const squashY = motion.squashY ?? 1;
  const lean = ((motion.lean ?? 0) * Math.PI) / 180;
  const hop = motion.hop ?? 0;
  const cellW = img.naturalWidth / 6;
  const cellH = img.naturalHeight;
  const scale = size / Math.max(cellW, cellH);
  const dw = cellW * scale;
  const dh = cellH * scale;

  const drawPose = (index: number, alpha: number) => {
    ctx.save();
    // Feet-centre origin, then hop/bob up, lean, and squash around the feet.
    ctx.translate(cx, baseY - hop - bob);
    ctx.rotate(lean);
    ctx.scale(squashX, squashY);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.globalAlpha = alpha;
    const sx = Math.max(0, Math.min(5, index)) * cellW;
    ctx.scale(facing < 0 ? -1 : 1, 1);
    ctx.drawImage(img, sx, 0, cellW, cellH, -dw / 2, -dh, dw, dh);
    ctx.restore();
  };

  // Cross-fade: draw the outgoing pose underneath, then the incoming pose on
  // top, so a pose change blends instead of snapping.
  const fade = motion.fade ?? 0;
  const prev = motion.prevPoseIndex;
  if (prev !== undefined && prev !== poseIndex && fade > 0 && fade < 1) {
    drawPose(prev, 1 - fade);
    drawPose(poseIndex, fade);
  } else {
    drawPose(poseIndex, 1);
  }
  return true;
}

/**
 * Draws the reins from two grip points (screen px) to the sleigh's front rail.
 * `bob` is a small vertical offset so the reins breathe with the ride.
 */
export function drawReins(
  ctx: CanvasRenderingContext2D,
  grips: Array<{ x: number; y: number }>,
  front: { x: number; y: number },
  bob: number,
): void {
  ctx.save();
  ctx.strokeStyle = "#7a4a24";
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  for (const g of grips) {
    ctx.beginPath();
    ctx.moveTo(g.x, g.y);
    ctx.quadraticCurveTo(
      (g.x + front.x) / 2,
      (g.y + front.y) / 2 + 10 + bob,
      front.x,
      front.y,
    );
    ctx.stroke();
  }
  ctx.restore();
}

/** Draw a dizzy star ring around a point (generic FX, used by the coal flinch). */
export function drawDizzyStars(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  size: number,
  t: number,
  alpha: number,
): void {
  if (alpha <= 0.02) return;
  const s = size / 100;
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = "#ffd95e";
  for (let i = 0; i < 3; i++) {
    const a = t * 6 + (i / 3) * Math.PI * 2;
    const sx = Math.cos(a) * 22 * s;
    const sy = -100 * s + Math.sin(a) * 6 * s;
    const r = 4 * s;
    ctx.beginPath();
    for (let j = 0; j < 10; j++) {
      const ang = (j / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = j % 2 === 0 ? r : r * 0.45;
      const x = sx + Math.cos(ang) * rr;
      const y = sy + Math.sin(ang) * rr;
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Coal Monster villain art (six-pose sheet + title action image).
// The supplied images may carry a flat light background; it is keyed out once
// per image into an offscreen canvas (cached in a WeakMap) so the monster
// blends into the night scene. All readback is guarded: if the canvas is
// tainted or readback is blocked, the original image is used untouched.
// ---------------------------------------------------------------------------

/** Number of poses in the villain sheet, left to right. */
export const VILLAIN_POSE_COUNT = 6;

/** Villain pose sheet columns, left to right. */
export const VILLAIN_POSE_INDEX = {
  sneak: 0,
  windup: 1,
  throw: 2,
  lob: 3,
  cackle: 4,
  tantrum: 5,
} as const;

/** Vertical band (in source px) that holds the characters in a sheet. */
interface Band {
  top: number;
  bottom: number;
}

const bandCache = new WeakMap<HTMLImageElement, Band | null>();
const keyedCache = new WeakMap<HTMLImageElement, HTMLCanvasElement | null>();

function makeCanvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(w));
  canvas.height = Math.max(1, Math.floor(h));
  return canvas;
}

/**
 * Compute the vertical band containing non-transparent pixels across the whole
 * sheet. Returns null when readback is unavailable (tainted canvas, no DOM).
 */
function computeBand(img: HTMLImageElement): Band | null {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= 0 || h <= 0) return null;
  const canvas = makeCanvas(w, h);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    let top = -1;
    let bottom = -1;
    for (let y = 0; y < h; y++) {
      let rowHasPixel = false;
      const rowStart = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (data[rowStart + x * 4 + 3] > 16) {
          rowHasPixel = true;
          break;
        }
      }
      if (rowHasPixel) {
        if (top < 0) top = y;
        bottom = y;
      }
    }
    if (top < 0 || bottom < top) return null;
    return { top, bottom: bottom + 1 };
  } catch {
    return null;
  }
}

function getBand(img: HTMLImageElement): Band | null {
  if (bandCache.has(img)) return bandCache.get(img) ?? null;
  const band = computeBand(img);
  bandCache.set(img, band);
  return band;
}

/**
 * One-time per-image background key-out. Samples the four corners; if they are
 * near-uniform and light, pixels close to that colour become transparent with a
 * soft tolerance. Images that already have transparency are left untouched.
 * Returns the processed canvas, or null to signal "use the original image".
 */
function getKeyedImage(img: HTMLImageElement): HTMLCanvasElement | null {
  if (keyedCache.has(img)) return keyedCache.get(img) ?? null;
  const result = keyOut(img);
  keyedCache.set(img, result);
  return result;
}

function keyOut(img: HTMLImageElement): HTMLCanvasElement | null {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= 0 || h <= 0) return null;
  const canvas = makeCanvas(w, h);
  if (!canvas) return null;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(img, 0, 0);
    const imageData = ctx.getImageData(0, 0, w, h);
    const data = imageData.data;

    // Sample the four corners.
    const corners: Array<[number, number]> = [
      [0, 0],
      [w - 1, 0],
      [0, h - 1],
      [w - 1, h - 1],
    ];
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let aSum = 0;
    for (const [cx, cy] of corners) {
      const i = (cy * w + cx) * 4;
      rSum += data[i];
      gSum += data[i + 1];
      bSum += data[i + 2];
      aSum += data[i + 3];
    }
    const n = corners.length;
    const rAvg = rSum / n;
    const gAvg = gSum / n;
    const bAvg = bSum / n;
    const aAvg = aSum / n;

    // Already transparent: leave untouched.
    if (aAvg < 200) return null;

    // Must be light and near-uniform across corners.
    const light = rAvg > 200 && gAvg > 200 && bAvg > 200;
    let variance = 0;
    for (const [cx, cy] of corners) {
      const i = (cy * w + cx) * 4;
      variance +=
        (data[i] - rAvg) ** 2 +
        (data[i + 1] - gAvg) ** 2 +
        (data[i + 2] - bAvg) ** 2;
    }
    variance /= n;
    if (!light || variance > 900) return null;

    // Soft key-out: fully clear pixels near the corner colour, feather a band
    // around it so anti-aliased edges stay clean.
    const hard = 26;
    const soft = 70;
    for (let i = 0; i < data.length; i += 4) {
      const dr = data[i] - rAvg;
      const dg = data[i + 1] - gAvg;
      const db = data[i + 2] - bAvg;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist <= hard) {
        data[i + 3] = 0;
      } else if (dist < soft) {
        const t = (dist - hard) / (soft - hard);
        data[i + 3] = Math.round(data[i + 3] * t);
      }
    }
    ctx.putImageData(imageData, 0, 0);
    return canvas;
  } catch {
    return null;
  }
}

/** Source drawable for an image: the keyed canvas when available, else the image. */
function villainSource(img: HTMLImageElement): CanvasImageSource {
  return getKeyedImage(img) ?? img;
}

/**
 * Draw one Coal Monster pose from the six-column sheet, trimmed to the vertical
 * band that holds the characters and scaled to fit a `size`×`size` box centred
 * on (x, y). `flip` mirrors it to face the other way. Returns false when the
 * image is missing so the caller can fall back to the placeholder.
 */
export function drawVillainPose(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  poseIndex: number,
  x: number,
  y: number,
  size: number,
  flip = false,
): boolean {
  if (!img || !img.complete || img.naturalWidth === 0) return false;
  const cellW = img.naturalWidth / VILLAIN_POSE_COUNT;
  const band = getBand(img);
  const sy = band ? band.top : 0;
  const sh = band ? band.bottom - band.top : img.naturalHeight;
  const sx = Math.max(0, Math.min(VILLAIN_POSE_COUNT - 1, poseIndex)) * cellW;
  const scale = size / Math.max(cellW, sh);
  const dw = cellW * scale;
  const dh = sh * scale;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(
    villainSource(img),
    sx,
    sy,
    cellW,
    sh,
    -dw / 2,
    -dh / 2,
    dw,
    dh,
  );
  ctx.restore();
  return true;
}

/**
 * Draw the title-screen Coal Monster action image, keyed out and scaled to fit
 * a `size`×`size` box centred on (x, y). Returns false when missing.
 */
export function drawVillainAction(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  size: number,
): boolean {
  if (!img || !img.complete || img.naturalWidth === 0) return false;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const scale = size / Math.max(w, h);
  const dw = w * scale;
  const dh = h * scale;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(villainSource(img), x - dw / 2, y - dh / 2, dw, dh);
  ctx.restore();
  return true;
}

/**
 * A cheap procedural green furry blob monster used when the villain sheet is
 * missing. `poseIndex` nudges the arms/eyes so poses still read differently.
 * Centred on (x, y) with `size` ~ body height; `flip` mirrors it.
 */ export function drawVillainPlaceholder(
  ctx: CanvasRenderingContext2D,
  poseIndex: number,
  x: number,
  y: number,
  size: number,
  flip = false,
): void {
  const s = size / 100;
  const pose =
    ((poseIndex % VILLAIN_POSE_COUNT) + VILLAIN_POSE_COUNT) %
    VILLAIN_POSE_COUNT;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -s : s, s);

  // shadow
  ctx.fillStyle = "rgba(10,14,40,0.28)";
  ellipse(ctx, 0, 46, 34, 8);

  // body
  ctx.fillStyle = "#3f8f3a";
  ellipse(ctx, 0, 6, 34, 40);
  // belly highlight
  ctx.fillStyle = "#5cb04f";
  ellipse(ctx, -4, 10, 24, 30);

  // fur tufts around the silhouette
  ctx.fillStyle = "#2c6b2a";
  const tufts: Array<[number, number, number]> = [
    [-30, -18, 7],
    [-34, 6, 6],
    [-26, 30, 6],
    [30, -18, 7],
    [34, 6, 6],
    [26, 30, 6],
    [-14, -40, 7],
    [12, -42, 6],
  ];
  for (const [tx, ty, tr] of tufts) {
    ctx.beginPath();
    ctx.moveTo(tx - tr, ty);
    ctx.lineTo(tx, ty - tr * 1.6);
    ctx.lineTo(tx + tr, ty);
    ctx.closePath();
    ctx.fill();
  }

  // arms (pose-dependent)
  ctx.strokeStyle = "#2c6b2a";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  const armLift = pose === 1 || pose === 2 ? -18 : pose === 5 ? -6 : 4;
  ctx.beginPath();
  ctx.moveTo(-26, 2);
  ctx.lineTo(-40, 2 + armLift);
  ctx.moveTo(26, 2);
  ctx.lineTo(40, 2 + armLift);
  ctx.stroke();

  // eyes
  ctx.fillStyle = "#fbfdff";
  ellipse(ctx, -12, -12, 9, 10);
  ellipse(ctx, 12, -12, 9, 10);
  ctx.fillStyle = "#1c1f28";
  const pupilY = pose === 4 ? -10 : -12;
  ellipse(ctx, -10, pupilY, 4, 5);
  ellipse(ctx, 14, pupilY, 4, 5);

  // angry brows
  ctx.strokeStyle = "#1c1f28";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-20, -24);
  ctx.lineTo(-6, -20);
  ctx.moveTo(20, -24);
  ctx.lineTo(6, -20);
  ctx.stroke();

  // mouth
  ctx.strokeStyle = "#1c1f28";
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (pose === 4) {
    // cackle: open grin
    ctx.arc(0, 6, 10, 0.1, Math.PI - 0.1);
  } else if (pose === 5) {
    // tantrum: wavy frown
    ctx.moveTo(-10, 10);
    ctx.quadraticCurveTo(-4, 4, 0, 10);
    ctx.quadraticCurveTo(4, 16, 10, 10);
  } else {
    ctx.moveTo(-8, 8);
    ctx.quadraticCurveTo(0, 14, 8, 8);
  }
  ctx.stroke();

  ctx.restore();
}

// ---------------------------------------------------------------------------
// Cheat pop-out art: the Coal Monster's cackling pose, plus the Santa Naughty
// List and Elf auditor illustrations (keyed out like the villain sheet) with
// simple drawn fallbacks when an image is missing.
// ---------------------------------------------------------------------------

/** The cackling pose column in the villain sheet (slice 5, 0-based index 4). */
export const VILLAIN_CACKLE_INDEX = 4;

/**
 * Draw the Coal Monster's cackling pose from the villain sheet, flipped to face
 * the centre of the screen. Returns false when the sheet is missing so the
 * caller can fall back to the procedural placeholder.
 */
export function drawVillainCackle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  size: number,
  flip = true,
): boolean {
  return drawVillainPose(ctx, img, VILLAIN_CACKLE_INDEX, x, y, size, flip);
}

/**
 * Draw a single supplied illustration (Santa Naughty List / Elf auditor),
 * background keyed out, scaled to fit a `size`×`size` box centred on (x, y).
 * Returns false when the image is missing.
 */
export function drawKeyedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  x: number,
  y: number,
  size: number,
): boolean {
  if (!img || !img.complete || img.naturalWidth === 0) return false;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const scale = size / Math.max(w, h);
  const dw = w * scale;
  const dh = h * scale;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(villainSource(img), x - dw / 2, y - dh / 2, dw, dh);
  ctx.restore();
  return true;
}

/**
 * Simple drawn Santa holding a scroll (the Naughty List), used when the
 * supplied illustration fails to load. Centred on (x, y), `size` ~ height.
 */
export function drawSantaListFallback(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  const s = size / 100;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  // shadow
  ctx.fillStyle = "rgba(10,14,40,0.28)";
  ellipse(ctx, 0, 48, 30, 7);

  // body / coat
  ctx.fillStyle = C.santaRed;
  roundRect(ctx, -26, -6, 52, 54, 16);
  ctx.fill();
  ctx.fillStyle = C.santaRedDark;
  roundRect(ctx, -26, 30, 52, 18, 12);
  ctx.fill();
  // belt
  ctx.fillStyle = C.belt;
  roundRect(ctx, -26, 22, 52, 10, 3);
  ctx.fill();
  ctx.fillStyle = C.buckle;
  roundRect(ctx, -6, 21, 12, 12, 3);
  ctx.fill();

  // head
  ctx.fillStyle = C.santaSkin;
  ellipse(ctx, 0, -26, 20, 20);
  // beard
  ctx.fillStyle = C.white;
  ellipse(ctx, 0, -8, 22, 18);
  // hat
  ctx.fillStyle = C.santaRed;
  ctx.beginPath();
  ctx.moveTo(-20, -38);
  ctx.quadraticCurveTo(0, -66, 22, -40);
  ctx.quadraticCurveTo(0, -46, -20, -38);
  ctx.fill();
  ctx.fillStyle = C.white;
  roundRect(ctx, -22, -42, 44, 8, 4);
  ctx.fill();
  ctx.fillStyle = C.white;
  ellipse(ctx, 22, -40, 6, 6);
  // eyes
  ctx.fillStyle = "#1c1f28";
  ellipse(ctx, -7, -28, 2.6, 3);
  ellipse(ctx, 7, -28, 2.6, 3);
  // nose
  ctx.fillStyle = C.cheek;
  ellipse(ctx, 0, -20, 4, 3.4);

  // scroll (Naughty List) held in front
  ctx.fillStyle = "#f4e6c4";
  roundRect(ctx, -16, 2, 32, 30, 4);
  ctx.fill();
  ctx.strokeStyle = "#c9a86a";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = "#8a6a3a";
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-10, 9 + i * 6);
    ctx.lineTo(10, 9 + i * 6);
    ctx.stroke();
  }
  // red X mark
  ctx.strokeStyle = C.santaRed;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-4, 24);
  ctx.lineTo(4, 30);
  ctx.moveTo(4, 24);
  ctx.lineTo(-4, 30);
  ctx.stroke();

  ctx.restore();
}

/**
 * Simple drawn elf with a clipboard, used when the supplied illustration fails
 * to load. Centred on (x, y), `size` ~ height.
 */
export function drawElfFallback(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
): void {
  const s = size / 100;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  // shadow
  ctx.fillStyle = "rgba(10,14,40,0.28)";
  ellipse(ctx, 0, 48, 28, 7);

  // legs
  ctx.fillStyle = "#2f7d4f";
  roundRect(ctx, -16, 26, 12, 22, 5);
  ctx.fill();
  roundRect(ctx, 4, 26, 12, 22, 5);
  ctx.fill();
  // shoes
  ctx.fillStyle = "#8a3b2a";
  roundRect(ctx, -20, 44, 18, 8, 4);
  ctx.fill();
  roundRect(ctx, 2, 44, 18, 8, 4);
  ctx.fill();

  // tunic
  ctx.fillStyle = "#3fa564";
  roundRect(ctx, -22, -8, 44, 40, 12);
  ctx.fill();
  ctx.fillStyle = "#2f7d4f";
  roundRect(ctx, -22, 20, 44, 8, 4);
  ctx.fill();
  // collar
  ctx.fillStyle = "#f4e6c4";
  roundRect(ctx, -14, -10, 28, 8, 4);
  ctx.fill();

  // head
  ctx.fillStyle = C.santaSkin;
  ellipse(ctx, 0, -28, 18, 18);
  // pointy ears
  ctx.beginPath();
  ctx.moveTo(-16, -30);
  ctx.lineTo(-26, -36);
  ctx.lineTo(-16, -22);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(16, -30);
  ctx.lineTo(26, -36);
  ctx.lineTo(16, -22);
  ctx.closePath();
  ctx.fill();
  // hat
  ctx.fillStyle = "#3fa564";
  ctx.beginPath();
  ctx.moveTo(-18, -40);
  ctx.quadraticCurveTo(0, -70, 20, -44);
  ctx.quadraticCurveTo(0, -48, -18, -40);
  ctx.fill();
  ctx.fillStyle = "#f4e6c4";
  roundRect(ctx, -20, -44, 40, 7, 3);
  ctx.fill();
  ctx.fillStyle = "#f4e6c4";
  ellipse(ctx, 20, -44, 5, 5);
  // eyes
  ctx.fillStyle = "#1c1f28";
  ellipse(ctx, -6, -30, 2.4, 2.8);
  ellipse(ctx, 6, -30, 2.4, 2.8);
  // smile
  ctx.strokeStyle = "#1c1f28";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, -24, 5, 0.15, Math.PI - 0.15);
  ctx.stroke();

  // clipboard
  ctx.fillStyle = "#b98a52";
  roundRect(ctx, -14, 0, 30, 34, 4);
  ctx.fill();
  ctx.fillStyle = "#fbfdff";
  roundRect(ctx, -11, 4, 24, 26, 2);
  ctx.fill();
  ctx.fillStyle = "#8a5f30";
  roundRect(ctx, -6, -2, 14, 6, 2);
  ctx.fill();
  ctx.strokeStyle = "#7a8aa0";
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-7, 10 + i * 5);
    ctx.lineTo(9, 10 + i * 5);
    ctx.stroke();
  }

  ctx.restore();
}
