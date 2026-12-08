import Nat "mo:core/Nat";
import Nat32 "mo:core/Nat32";
import Nat64 "mo:core/Nat64";
import Float "mo:core/Float";
import List "mo:core/List";
import Types "../types/common";

// Deterministic drop-schedule generator.
//
// The whole drop schedule for a round is derived from the round's random seed
// with a small mulberry32 PRNG. The frontend implements the exact same PRNG and
// generation order, so the backend regenerates byte-for-byte what the game
// dropped and can replay every claimed catch against it.
//
// All arithmetic is on 32-bit unsigned integers (Nat32) unless stated. The
// stream is consumed strictly in the order documented below; nothing else may
// call `next()`.
module {
  // ---- Canvas / gameplay constants (CSS px) ----
  public let width : Nat = 960;
  public let spawnMargin : Nat = 60;
  public let spawnY : Int = -40;
  public let groundY : Int = 540;
  public let roundMaxMs : Nat = 600_000;

  // Fall speed by level (index 0 unused; level 8+ = 390).
  public let fallSpeedByLevel : [Nat] = [0, 180, 210, 240, 270, 300, 330, 360, 390];

  // Modifier durations (ms).
  public let globeMs : Nat = 6_000;
  public let stormMs : Nat = 5_000;

  // Replay-check gameplay constants.
  public let santaTop : Int = 470;
  public let catchBand : Int = 40;
  public let catchHalfWidth : Nat = 46;
  public let catchHalfWidthBig : Nat = 78;
  // Network slack added to the backend-measured elapsed time. The accepted
  // decision is 5 seconds of slack for every recorded atMs.
  public let slackMs : Nat = 5_000;
  public let catchHeadroomNum : Nat = 3;
  public let catchHeadroomDen : Nat = 2;

  // ---- Honest-play replay tolerances ----
  //
  // The engine records a catch at the reference-space time when the item's
  // reference y equals its on-screen position (the frontend's `catchAtMs`), so
  // the replay's y is nearly exact. The remaining honest variance is:
  //   - Math.round on the submitted integer atMs (+/-0.5 ms -> <0.2 px at the
  //     fastest fall speed),
  //   - the 60 Hz fixed-step loop and the spawn delay (up to ~2 frames of fall),
  //   - the magnet's direct y nudge (already reflected in the recorded time).
  // Two 60 Hz frames of fall plus a couple of rounding px cover all of it while
  // still rejecting a catch far from the band.
  public let catchFrameHeadroomMs : Nat = 34; // two 60 Hz frames
  public let catchRoundingPx : Int = 2;

  // Reference-space catch half-widths for honest play on ANY viewport.
  //
  // The engine's catch test is in live canvas pixels: it accepts a catch when
  // |item.x - santaX| < santaSize*0.34 (0.68 with the Big Present) + itemSize*0.42.
  // The frontend records Santa's x in the 960-wide reference space, so the
  // honest reference-space distance is that canvas tolerance scaled by
  // ref/span, where ref = WIDTH - 2*SPAWN_MARGIN = 840 and span = canvasWidth -
  // 2*margin. On a narrow phone (320 px) span is ~228, so the honest distance
  // reaches ~248 px (normal) / ~416 px (Big Present); on a wide desktop it is
  // far smaller. The backend cannot see the viewport, so it must accept the
  // worst-case honest distance plus one frame of Santa movement (the catch is
  // recorded at the fall-model time, up to one frame before the wall-clock
  // sample) and rounding. These bounds cover a 320 px phone and still reject a
  // catch on the far side of the playfield.
  public let catchHalfWidthWorstCase : Nat = 300;
  public let catchHalfWidthBigWorstCase : Nat = 470;

  // One generated schedule entry.
  public type ScheduleEntry = {
    index : Nat;
    kind : Types.CatchKind;
    spawnAtMs : Nat;
    spawnX : Nat;
    fallSpeed : Nat;
    isThrow : Bool;
  };

  // ---- mulberry32 PRNG over Nat32 ----

  public type Prng = { var s : Nat32 };

  let addConst : Nat32 = 0x6D2B79F5;
  let fallbackSeed : Nat32 = 0x9E3779B9;

  // Derive the initial PRNG state from a Nat64 seed:
  // s0 = (low32(seed) XOR high32(seed)); if 0 use 0x9E3779B9.
  public func seedState(seed : Nat64) : Prng {
    let low = seed.toNat32();
    let high = (seed >> 32).toNat32();
    let s0 = low ^ high;
    { var s = if (s0 == 0) { fallbackSeed } else { s0 } };
  };

  // One mulberry32 step. Returns a Nat32 in [0, 2^32).
  public func next(p : Prng) : Nat32 {
    p.s := p.s +% addConst;
    var t = p.s;
    t := (t ^ (t >> 15)) *% (t | 1);
    t := t ^ (t +% ((t ^ (t >> 7)) *% (t | 61)));
    t ^ (t >> 14);
  };

  // rand01 in [0,1).
  func rand01(p : Prng) : Float {
    next(p).toNat().toFloat() / 4_294_967_296.0;
  };

  // randRange(lo, hi) = lo + rand01 * (hi - lo).
  func randRange(p : Prng, lo : Float, hi : Float) : Float {
    lo + rand01(p) * (hi - lo);
  };

  // ---- Level / cadence / fall-time helpers ----

  public func levelAt(elapsedMs : Nat) : Nat {
    elapsedMs / 30_000 + 1;
  };

  func fallSpeedFor(level : Nat) : Nat {
    if (level >= fallSpeedByLevel.size()) {
      fallSpeedByLevel[fallSpeedByLevel.size() - 1];
    } else {
      fallSpeedByLevel[level];
    };
  };

  func baseCadenceMs(level : Nat) : Nat {
    let dec = (level - 1) * 90;
    if (dec >= 720) { 380 } else { 1_100 - dec };
  };

  // Fall time in ms for an entry: (GROUND_Y - SPAWN_Y) / fallSpeed * 1000.
  public func fallTimeMs(entry : ScheduleEntry) : Nat {
    let dist = (groundY - spawnY).toNat();
    dist * 1000 / entry.fallSpeed;
  };

  // Choose the item kind from a kindRoll in [0,1) for the given level.
  //
  // Rooftop drops are only cookie, milk, goldenCookie and coal. The old
  // elfSack / sleighStar / sleighPresent shares are folded into cookie and
  // milk. These cumulative bound rows mirror the frontend's schedule.ts
  // exactly (KIND_ORDER [cookie, milk, goldenCookie, coal]) so both generators
  // stay in lockstep.
  func chooseKind(level : Nat, roll : Float) : Types.CatchKind {
    let bounds : [Float] = switch (level) {
      case (1) { [0.63, 0.80, 0.88, 1.00] };
      case (2) { [0.58, 0.78, 0.87, 1.00] };
      case (3) { [0.53, 0.76, 0.86, 1.00] };
      case (4) { [0.48, 0.74, 0.85, 1.00] };
      case (5) { [0.44, 0.72, 0.84, 1.00] };
      case (6) { [0.40, 0.70, 0.83, 1.00] };
      case (7) { [0.36, 0.68, 0.82, 1.00] };
      case (_) { [0.33, 0.66, 0.81, 1.00] };
    };
    let kinds : [Types.CatchKind] = [
      #cookie, #milk, #goldenCookie, #coal,
    ];
    var i = 0;
    while (i < bounds.size()) {
      if (roll < bounds[i]) {
        return kinds[i];
      };
      i += 1;
    };
    #coal;
  };

  // ---- Schedule generation ----

  // Generate the full schedule for `seed`. Entries are produced in increasing
  // spawn time; modifiers (Snow Globe / Cookie Storm) are derived from the
  // schedule's own power-up/bonus entries in one forward pass.
  public func generate(seed : Nat64) : [ScheduleEntry] {
    let p = seedState(seed);
    let out = List.empty<ScheduleEntry>();

    var t : Nat = baseCadenceMs(1);
    var index = 0;

    while (t < roundMaxMs) {
      let level = levelAt(t);

      // 1. kind roll
      let kindRoll = rand01(p);
      let kind = chooseKind(level, kindRoll);

      // 2. spawn x
      let spawnXf = randRange(p, spawnMargin.toFloat(), (width - spawnMargin).toFloat());
      let spawnX = spawnXf.toInt().toNat();

      // 3. fall speed (deterministic)
      let fallSpeed = fallSpeedFor(level);

      // 4. coal throw extra draws
      var isThrow = false;
      if (kind == #coal) {
        isThrow := true;
        // throwOffset = randRange(0.5, 2.0) * santaWidth  (one draw)
        ignore randRange(p, 0.5, 2.0);
        // sign draw (one draw)
        ignore rand01(p);
      };

      let entry : ScheduleEntry = {
        index;
        kind;
        spawnAtMs = t;
        spawnX;
        fallSpeed;
        isThrow;
      };
      out.add(entry);

      // Advance the cadence. The schedule carries only treat/coal entries (no
      // power-up entries), so no modifier windows apply here; the cadence is
      // the level base. The frontend uses the same rule.
      t += baseCadenceMs(level);
      index += 1;
    };

    out.toArray();
  };
};
