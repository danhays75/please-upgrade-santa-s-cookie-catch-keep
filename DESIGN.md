# Design Brief

## Direction

**Rooftop Cookie Run** — a warm, chunky cartoon Christmas night scene where a friendly Santa catches falling treats under a glowing moon, framed by frosted HUD pills and cream "hanging sign" overlays.

## Tone

Playful toy-like maximalism: thick rounded shapes, saturated cherry red and golden cookie tones against a deep indigo night — reads instantly at phone size and feels like a hand-drawn holiday arcade cabinet.

## Differentiation

Every overlay is a cream sign with a thick red border and snow cap, so start/pause/game-over feel like paper signs hung on the rooftop, not generic modals. In v3 the signature is now the **living Santa**: one rigged character whose parts breathe, stride, reach, munch, flinch and laugh.

## Color Palette

| Token      | OKLCH         | Role                                   |
| ---------- | ------------- | -------------------------------------- |
| background | 0.16 0.055 268 | Night sky base (deep indigo)         |
| foreground | 0.97 0.012 95  | Snow-white text on dark              |
| card       | 0.97 0.02 88   | Cream sign / overlay panel           |
| primary    | 0.55 0.21 27   | Santa red — CTAs, title, sign border |
| accent     | 0.82 0.15 82   | Golden cookie / combo gold highlights|
| muted      | 0.26 0.05 268  | HUD pill / inactive control surface  |
| success    | 0.68 0.15 155  | "On" state (Music/Sound)             |
| warning    | 0.82 0.15 82   | Combo flash / lives warning          |

Scene literals (canvas may use these hex): sky `#141a3c`→`#2a3168`→`#3d4a86`, moon `#fdf3d0`, snow `#fbfdff`, cookie `#d99a4e`, chip `#5a3a22`, milk `#f4fbff`, milk tint `#cfe9f7`, coal `#2b2f3d`, santa red `#c8352f`, ice `#9fd4ef`. Rig tokens (`--santa-*` in index.css): red-dark `#b02a25`, trim `#f8fbfd`, skin `#f0b48c`, cheek `#e07a6a`, mitten `#c8352f`, boot `#22252f`, sack `#c39a5c`, soot `#5a5f6b`, eye `#2a2d38`, star `#ffd95e`.

## Typography

- Display: Bricolage Grotesque — titles, buttons, HUD numbers (chunky, rounded).
- Body: Nunito — body copy, labels, how-to (soft, friendly).
- Scale: title `text-4xl md:text-6xl font-extrabold tracking-tight`; overlay heading `text-3xl md:text-4xl`; HUD label `text-[10px] md:text-xs uppercase tracking-widest`; HUD value `text-lg md:text-2xl font-extrabold`; body `text-sm md:text-base`.

## Elevation & Depth

Night scene is layered (sky → skyline → moon glow → snow layers → rooftop → sprites); UI floats above with frosted pills and cream signs that cast a deep soft shadow plus a solid red ring.

## Structural Zones

| Zone            | Background                          | Border                          | Notes                                   |
| --------------- | ----------------------------------- | ------------------------------- | --------------------------------------- |
| HUD top bar     | `hud-pill` frosted indigo, blur     | `border snow/16`                | Overlaid on canvas, safe-area inset top |
| Playfield       | Full-bleed canvas (sky gradient)    | —                               | Whole viewport, no scroll               |
| Overlay screens | Dimmed scene `bg-black/55`          | —                               | Centered `sign-card` cream panel        |
| Footer/ledge    | Canvas rooftop + snow drifts        | —                               | Drawn in canvas, not DOM                |

## Spacing & Rhythm

HUD pills gap `8px` (phone) / `12px` desktop; overlay panel padding `28px` phone / `40px` desktop; buttons min-height `52px` (thumb-safe), stacked full-width on phone, inline on desktop.

## Component Patterns

- Buttons: pill `btn-cartoon`, primary = cherry red bg / cream text; secondary = indigo `muted` bg / snow text; press sinks 4px with spring easing.
- Cards: `sign-card` cream panel, 26px radius, 6px red ring, snow-cap top edge.
- Badges/HUD: frosted pills; lives = 3 Santa-hat icons (full red vs. dimmed 25% opacity); combo shows `x2` gold, `—` when idle.

## Motion

- Entrance: overlay `animate-overlay-in` (0.32s spring); Level banner `animate-banner-pop` (1.6s).
- Hover: buttons brighten + lift 1px (0.14s); press sinks.
- Decorative: 3 snow layers drift at 0.6×/1×/1.6× speed; score pop-ups rise+fade 0.9s; combo flash pulses gold.
- Character: see **Santa Rig Spec** below — all part motion is procedural per-frame in Canvas 2D.

## Constraints

- No copyrighted characters/art — Santa/cookie/milk/coal drawn from simple canvas shapes only.
- No outside audio or image files; all sound synthesized in code.
- Canvas fills viewport; no page scroll, zoom, or text selection during play.
- Rig uses only `ctx.translate/rotate/scale` + `save/restore`; no external sprite assets.

## Signature Detail

The cream hanging-sign overlay with a thick red ring and snow cap — the recurring holiday artifact that unifies start, pause, and game-over. In v3 it is joined by the breathing, blinking, reaching Santa.

---

# Santa Rig Spec (v3 — implement in `sprites.ts`, Canvas 2D)

Character is authored in a **unit box** where `size` = full standing height. All pivots are `(u, v)` in 0..1 of that box, origin at **feet centre** (u=0.5 is centreline, v=0 at feet, v=1 at hat top). Multiply by `size` then translate to `(cx, baseY)`. `facing` flips u about 0.5 (`u' = 1-u`) — or `ctx.scale(facing,1)` on the whole rig; author facing right.

## Part hierarchy & draw order (back → front)

| # | Part | Parent | Pivot (u,v) | Draw |
|---|------|--------|-------------|------|
| 1 | shadow (ellipse) | world | (0.5, 0.02) | static, squash on hop |
| 2 | sack | torso | (0.30, 0.55) | behind body, hangs from shoulder |
| 3 | farLeg → farBoot | torso | hip (0.44,0.42) / ankle (0.44,0.10) | behind body |
| 4 | farUpperArm → farForearm → farMitten | torso | shoulder (0.40,0.70) / elbow / wrist | behind body |
| 5 | torso (coat) | world | (0.5,0.42) | belt + trim baked in |
| 6 | belly | torso | (0.5,0.50) | scale-only overlay on coat |
| 7 | nearLeg → nearBoot | torso | hip (0.56,0.42) / ankle (0.56,0.10) | front |
| 8 | head (face, beard, nose, eyes, brows) | torso | neck (0.5,0.74) | tilts/bobs |
| 9 | hat (brim + cone + bobble) | head | (0.5,0.86) | bobble is child w/ lag |
| 10 | nearUpperArm → nearForearm → nearMitten | torso | shoulder (0.60,0.70) / elbow / wrist | front |
| 11 | held treat (cookie/milk) | nearMitten | wrist | only during eat/drink |
| 12 | FX (stars, crumbs, soot overlay, "Ho Ho Ho") | head/world | — | on top |

**Separate transforms:** legs, upper arms, forearms, mittens, head, hat bobble, sack each get their own `save/translate(pivot)/rotate/restore`. **Grouped:** torso+belly share one transform; beard/face/eyes/nose are one head group (eyes offset inside it); hat brim+cone share one hat transform with the bobble as a nested child (own pivot for lag). Sack attaches to the torso's back-shoulder point and inherits torso sway plus an extra pendulum swing on its own pivot.

## Easing library (name → use)

- `easeOutCubic` `1-(1-t)^3` — reach, grab snap, mitten close, hop launch.
- `easeInOutSine` `-(cos(πt)-1)/2` — idle sway, breathing, head glances.
- `easeOutBack` (overshoot c1=1.7) — squash/stretch pop, victory pose settle.
- `spring` (critically-underdamped, k≈120, c≈14) — hat bobble & beard lag, skid recover.
- `easeInOutQuad` — lean transitions, sleigh tilt.
- Durations: reach 0.18s, grab close 0.08s, eat to mouth 0.22s, munch cycle 0.30s, drink tilt 0.20s, gulp cycle 0.35s, coal flinch 0.25s in / 0.9s hold / 0.35s out, hop 0.45s, victory 1.2s in / hold, skid 0.20s.

## Per-state pose & motion (angles °, offsets × size)

**IDLE** — belly scale `1.0 → 1.035` (x) / `1.0 → 0.985` (y), period 2.6s, `easeInOutSine`. Blink every 2.8–4.5s random, duration 0.12s (eye scaleY 1→0.1→1). Beard sway ±2.5°, hat bobble ±4° trailing via spring, period 3.4s. Glance up every 5–8s: head tilt −8° (chin up) + eye offset (0, −0.02·size), hold 0.7s, easeInOutSine in/out 0.25s. Arms rest: upper 8° out, forearm −6°.

**RUN** — stride period `T = clamp(0.62 - speed*0.28, 0.30, 0.62)` s (faster move → faster cycle). Leg swing ±32° about hip, opposite phase; boot lift = `max(0, sin(phase))·0.06·size`, boot rotates +15° at lift. Arms swing ±26° opposite to same-side leg (upper), forearm +10° bend. Vertical bounce `0.03·size·|sin(2·phase)|`. Coat sway ±5° at hem (skew). Hat bobble lag ±10° spring. Forward lean `min(speed*6, 14)°` toward facing, `easeInOutQuad`. **Skid** on direction reversal: lean back −12°, legs braced (front leg +40°, back −25°), 0.20s easeOutCubic then spring back.

**REACH/GRAB** — treat at `(tx,ty)` relative to torso. Choose nearer arm by sign of `tx - santaX`; if `ty` above shoulder height (v>0.70) use **both** arms. Two-bone IK: `L1=0.16·size` (upper), `L2=0.15·size` (forearm); solve elbow via law of cosines, elbow bends outward (away from body). Mitten target = treat pos − wrist offset. Head tilts toward treat `clamp(atan2, ±25)°`, eyes offset toward treat (max ±0.03·size). Reach 0.18s easeOutCubic; on catch, mitten scale 1→1.15→1 (0.08s easeOutBack) to "close", treat parents to mitten.

**EAT (cookie)** — treat lerps mitten→mouth (0.5,0.80) over 0.22s easeOutCubic. Munch: jaw/cheek puff scale `1.0↔1.18` every 0.30s, 4 cycles. Crumbs: 5–7 particles spawn at mouth, gravity + fade 0.6s. Cheeks use `--santa-cheek`. **DRINK (milk)** — head tilts back −22° over 0.20s easeOutCubic, gulp = throat/belly pulse every 0.35s ×3, milk moustache drawn on lip (`--santa-trim` w/ milk tint) fading alpha 1→0 over 1.2s after finish.

**COAL** — flinch: torso lean back −15°, both arms up 55° defensive, head recoil −10°, 0.25s easeOutCubic in. Soot overlay: semi-transparent `--santa-soot` (alpha 0.45) over coat, beard, face, hat — 0.9s hold then fade 0.35s. Stars: 3 `--santa-star` 5-point stars orbit head pivot, radius `0.12·size`, 1.4 rev/s, 1.2s.

**HAPPY** — hop: squash (scaleY 0.85, scaleX 1.12) 0.08s → launch up `0.18·size` arc 0.45s → land squash easeOutBack. Belly laugh: belly scale pulse `1.0↔1.10` at 0.22s ×3 ("Ho Ho Ho" text pops per pulse). Head bob ±6°. **VICTORY** (new best): one fist raised 120°, chest out (torso scaleX 1.05), huge grin, sparkles ring 1.2s in then hold loop; distinct from combo hop.

**SLEIGH DASH** — same rig seated: legs forward 70° (bent), torso at sleigh anchor; sleigh tilt = `clamp(vx*0.9, ±12)°` easeInOutQuad; Santa leans into tilt opposite +6°; reins drawn from both mittens to sleigh front, bob `sin(t*8)·0.01·size`; bobble/beard lag from acceleration.

**TITLE SCREEN** — plays IDLE loop but amplified: belly breathe ×1.3, bobble sway ×1.5, and a HAPPY hop every ~6s; no reach/eat/coal. Replaces static SVG `TitleSanta()`.

## State names & precedence (high → low)

`victory` > `coal` > `eat`/`drink` > `reach` > `happyHop` > `run` > `idle`.
- `coal` overrides `eat` (interrupts chew). `victory` overrides everything for its duration then returns to prior.
- `happyHop` may play over `idle`/`run` but never over `coal` or `reach` mid-grab.
- `reach` pre-empts `run` arm swing (legs keep striding). `eat`/`drink` lock arms until done (~1.2s), then fall back to `run`/`idle`.
- Extend `SantaAnim` with `{ state, stateT, blinkT, glanceT, reachArm, treatPos, munchPhase, sootT, hopT, victoryT }`; keep existing `run,munch,gulp,dizzy,time,belly` fields mapped.
