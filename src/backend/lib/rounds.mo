import Nat "mo:core/Nat";
import Int "mo:core/Int";
import Text "mo:core/Text";
import Float "mo:core/Float";
import List "mo:core/List";
import Types "../types/common";
import Scoring "scoring";
import Schedule "schedule";

// Round lifecycle and submission validation.
//
// A round is issued by startRound with the backend's own Time.now() start time,
// a single-use id and a random seed. A round id can save at most one score.
// Every submission is validated against the backend-measured elapsed time, the
// physical limits of the game, and a full replay of the seeded drop schedule
// before any score is computed or saved.
module {
  // Stable state for rounds: issued rounds by id, plus the id counter.
  public type State = {
    var rounds : [(Text, Types.Round)];
    var nextId : Nat;
  };

  // Stable state for the refusal log: the last `maxRefusals` refused rounds,
  // newest last. Declared here so the composition root can wire it without a
  // separate module.
  public type RefusalState = {
    var entries : [Types.RefusalEntry];
  };

  // How many refusals the log keeps.
  public let maxRefusals : Nat = 20;

  // Network slack added to the backend-measured elapsed time when checking that
  // no catch/power-up time is in the future (5 s, per the accepted decision).
  public let slackMs : Nat = Schedule.slackMs;

  // Headroom multiplier (x1.5) applied to the physical catch-rate limits.
  let headroomNum : Nat = Schedule.catchHeadroomNum;
  let headroomDen : Nat = Schedule.catchHeadroomDen;

  // Physical maximum number of treats that can be caught per second. The
  // fastest spawn cadence is ~0.42 s (about 2.4/s) and a catch needs the item
  // to fall into Santa's band, so 4/s is a safe physical ceiling before the
  // 1.5x headroom.
  let physicalCatchesPerSecond : Nat = 4;

  // Minimum game-time gap (ms) between accepted zipline-elf sacks. Mirrors the
  // frontend ELF.minGap of 15 seconds.
  public let elfMinGapMs : Nat = 15_000;

  // Maximum Sleigh Dash treats accepted per second (4/s).
  let sleighTreatsPerSecond : Nat = 4;

  // Issue a new round for `level` at `now` (nanoseconds) with the given random
  // `seed`. Returns the round id, start time, level and seed.
  public func start(state : State, level : Nat, now : Int, seed : Nat64) : Types.StartRoundResult {
    let id = now.toText().concat("-").concat(level.toText()).concat("-").concat(state.nextId.toText());
    state.nextId := state.nextId + 1;
    let round : Types.Round = { id; startedAt = now; level; seed; used = false };
    state.rounds := state.rounds.concat([(id, round)]);
    { roundId = id; startedAt = now; level; seed };
  };

  // Look up a round by id.
  public func find(state : State, roundId : Text) : ?Types.Round {
    switch (state.rounds.find(func(pair) = pair.0 == roundId)) {
      case (?(_, round)) { ?round };
      case null { null };
    };
  };

  // Mark a round as used (consumed by a successful save).
  public func markUsed(state : State, roundId : Text) : () {
    state.rounds := state.rounds.map(
      func(pair) {
        if (pair.0 == roundId) {
          (pair.0, { pair.1 with used = true });
        } else {
          pair;
        };
      }
    );
  };

  // The millisecond offsets at which each bonus stage of `kind` began, taken
  // from the power-up entries.
  public func stageStarts(powerUps : [Types.PowerUpEvent], kind : Types.PowerUpKind) : [Nat] {
    powerUps.filter(func(p) = p.kind == kind).map(func(p) = p.atMs);
  };

  // The text code for a reject reason (its variant tag name).
  public func reasonCode(reason : Types.RejectReason) : Text {
    switch (reason) {
      case (#invalidName) { "invalidName" };
      case (#unknownSession) { "unknownSession" };
      case (#sessionUsed) { "sessionUsed" };
      case (#tooFast) { "tooFast" };
      case (#rateLimited) { "rateLimited" };
      case (#unknownRound) { "unknownRound" };
      case (#roundUsed) { "roundUsed" };
      case (#impossibleTiming) { "impossibleTiming" };
      case (#impossibleItem) { "impossibleItem" };
      case (#impossibleRate) { "impossibleRate" };
      case (#pointsPerSecondCap) { "pointsPerSecondCap" };
      case (#unknownScheduleItem) { "unknownScheduleItem" };
      case (#duplicateCatch) { "duplicateCatch" };
      case (#impossibleCatchHeight) { "impossibleCatchHeight" };
      case (#impossibleCatchPosition) { "impossibleCatchPosition" };
      case (#impossibleSpeed) { "impossibleSpeed" };
      case (#missingSamples) { "missingSamples" };
    };
  };

  // Record a refused round in the log, keeping only the newest `maxRefusals`.
  public func recordRefusal(
    state : RefusalState,
    atMs : Nat,
    reason : Text,
    index : ?Nat,
    catches : Nat,
  ) : () {
    let entry : Types.RefusalEntry = { atMs; reason; index; catches };
    let combined = state.entries.concat([entry]);
    let n = combined.size();
    state.entries := if (n > maxRefusals) {
      combined.sliceToArray((n - maxRefusals).toInt(), n.toInt());
    } else {
      combined;
    };
  };

  // The refusal log, newest first, capped at `maxRefusals`.
  public func recentRefusals(state : RefusalState) : [Types.RefusalEntry] {
    state.entries.reverse();
  };

  // Validate a submission against the round and the physical limits. Returns
  // null when the submission is acceptable, or the matching reject reason.
  //
  // `elapsedMs` is the backend-measured time since the round started.
  public func validate(
    round : Types.Round,
    submission : Types.RoundSubmission,
    elapsedMs : Nat,
  ) : ?Types.RejectReason {
    // A round can only be saved once.
    if (round.used) {
      return ?#roundUsed;
    };

    let limitMs = elapsedMs + slackMs;

    // No catch, coal hit, power-up or sample may be in the future beyond slack.
    for (c in submission.catches.values()) {
      if (c.atMs > limitMs) {
        return ?#impossibleTiming;
      };
    };
    for (h in submission.coalHits.values()) {
      if (h.atMs > limitMs) {
        return ?#impossibleTiming;
      };
    };
    for (p in submission.powerUps.values()) {
      if (p.atMs > limitMs) {
        return ?#impossibleTiming;
      };
    };
    for (s in submission.xSamples.values()) {
      if (s.atMs > limitMs) {
        return ?#impossibleTiming;
      };
    };

    // Catch-rate limits: whole-round total and any rolling 5-second window,
    // each with 1.5x headroom over the physical maximum.
    let elapsedSeconds = elapsedMs / 1000;
    let maxTotal = elapsedSeconds * physicalCatchesPerSecond * headroomNum / headroomDen;
    if (submission.catches.size() > maxTotal) {
      return ?#impossibleRate;
    };
    if (windowExceeds(submission.catches, 5_000)) {
      return ?#impossibleRate;
    };

    // Item / power-up / bonus-stage timing feasibility.
    switch (checkItems(submission)) {
      case (?reason) { return ?reason };
      case null {};
    };

    // Full seeded replay: regenerate the schedule and verify every catch.
    switch (replay(round.seed, submission, limitMs)) {
      case (?reason) { return ?reason };
      case null {};
    };

    null;
  };

  // Whether any rolling `windowMs` window holds more catches than the physical
  // maximum (with headroom) allows.
  func windowExceeds(catches : [Types.CatchEvent], windowMs : Nat) : Bool {
    let maxInWindow = windowMs / 1000 * physicalCatchesPerSecond * headroomNum / headroomDen;
    let times = catches.map(func(c) = c.atMs).sort();
    var i = 0;
    while (i < times.size()) {
      let start = times[i];
      let end = start + windowMs;
      var count = 0;
      var j = i;
      while (j < times.size() and times[j] < end) {
        count += 1;
        j += 1;
      };
      if (count > maxInWindow) {
        return true;
      };
      i += 1;
    };
    false;
  };

  // Check that every item, power-up and bonus stage is possible at its time.
  func checkItems(submission : Types.RoundSubmission) : ?Types.RejectReason {
    let sleighStarts = stageStarts(submission.powerUps, #sleighDash);

    // Power-ups cannot appear before their first delay (6 s) and must be
    // ordered; a bonus stage cannot start before the round begins.
    for (p in submission.powerUps.values()) {
      switch (p.kind) {
        case (#present or #nose or #globe) {
          if (p.atMs < 6_000) {
            return ?#impossibleItem;
          };
        };
        case (#cookieStorm or #sleighDash) {
          // Bonus stages are entered during play; they cannot precede the
          // first power-up delay either.
          if (p.atMs < 6_000) {
            return ?#impossibleItem;
          };
        };
      };
    };

    // Zipline-elf sacks: accepted from level 3 (by game clock) and no closer
    // together than the elf's minimum gap. Sleigh treats: only inside a
    // recorded Sleigh Dash window, at most 4 per second. Rooftop kinds
    // (cookie, milk, goldenCookie, coal) are validated by the replay.
    let elfTimes = List.empty<Nat>();
    let sleighTimes = List.empty<Nat>();
    for (c in submission.catches.values()) {
      switch (c.kind) {
        case (#elfSack) {
          if (Scoring.levelAt(c.atMs) < Scoring.elfMinLevel) {
            return ?#impossibleItem;
          };
          elfTimes.add(c.atMs);
        };
        case (#sleighStar or #sleighPresent) {
          if (not inWindow(c.atMs, sleighStarts, Scoring.sleighDurationMs)) {
            return ?#impossibleItem;
          };
          sleighTimes.add(c.atMs);
        };
        case (#cookie or #milk or #goldenCookie or #coal) {
          // Rooftop kinds: validated by the seeded replay.
        };
      };
    };

    // Elf sacks must be at least elfMinGapMs apart in game time.
    let elfSorted = elfTimes.toArray().sort();
    var i = 1;
    while (i < elfSorted.size()) {
      if (elfSorted[i] - elfSorted[i - 1] < elfMinGapMs) {
        return ?#impossibleItem;
      };
      i += 1;
    };

    // Sleigh treats: at most sleighTreatsPerSecond in any rolling 1-second
    // window.
    if (windowExceedsTimes(sleighTimes.toArray(), 1_000, sleighTreatsPerSecond)) {
      return ?#impossibleRate;
    };

    null;
  };

  // Whether any rolling `windowMs` window holds more than `max` times.
  func windowExceedsTimes(times : [Nat], windowMs : Nat, max : Nat) : Bool {
    let sorted = times.sort();
    var i = 0;
    while (i < sorted.size()) {
      let start = sorted[i];
      let end = start + windowMs;
      var count = 0;
      var j = i;
      while (j < sorted.size() and sorted[j] < end) {
        count += 1;
        j += 1;
      };
      if (count > max) {
        return true;
      };
      i += 1;
    };
    false;
  };

  // Whether `atMs` falls inside any window [start, start + durationMs).
  func inWindow(atMs : Nat, starts : [Nat], durationMs : Nat) : Bool {
    starts.any(func(start) = atMs >= start and atMs < start + durationMs);
  };

  // ---- Seeded replay ----

  // Regenerate the schedule from `seed` and verify every rooftop catch against
  // it. Index-less catches (elf sacks, sleigh treats) are validated by
  // checkItems, not here. Returns null when the record is consistent, or the
  // reject reason.
  func replay(seed : Nat64, submission : Types.RoundSubmission, limitMs : Nat) : ?Types.RejectReason {
    // A record with no Santa samples cannot be replayed.
    if (submission.xSamples.size() == 0) {
      return ?#missingSamples;
    };

    // Every Santa sample x must be within the 960-wide reference space.
    for (s in submission.xSamples.values()) {
      if (s.x > Schedule.width) {
        return ?#impossibleCatchPosition;
      };
    };

    let schedule = Schedule.generate(seed);
    let samples = submission.xSamples.sort(func(a, b) = Nat.compare(a.atMs, b.atMs));

    // Each schedule item may be caught at most once.
    let caught = List.empty<Bool>();
    var i = 0;
    while (i < schedule.size()) {
      caught.add(false);
      i += 1;
    };

    for (c in submission.catches.values()) {
      switch (c.scheduleIndex) {
        case (?idx) {
          // The claimed item must be a real schedule entry of the claimed kind.
          if (idx >= schedule.size()) {
            return ?#unknownScheduleItem;
          };
          let entry = schedule[idx];
          if (entry.kind != c.kind) {
            return ?#unknownScheduleItem;
          };
          // Caught at most once.
          if (caught.at(idx)) {
            return ?#duplicateCatch;
          };
          caught.put(idx, true);

          // The item must be at Santa's catch band at that time.
          if (not atCatchBand(entry, c.atMs)) {
            return ?#impossibleCatchHeight;
          };

          // Santa's x (interpolated from the nearest samples) must be within
          // his catch width of the item's x. Both are in the 960-wide reference
          // space (the frontend records Santa's x there), so the comparison is
          // consistent on every viewport. The engine's catch test is in live
          // canvas pixels, so the honest reference-space distance is viewport
          // dependent; the worst-case bounds in schedule.mo cover a narrow phone
          // while still rejecting a catch on the far side of the playfield.
          let santaX = interpolateX(samples, c.atMs);
          let halfWidth = if (inWindow(c.atMs, stageStarts(submission.powerUps, #present), 10_000)) {
            Schedule.catchHalfWidthBigWorstCase;
          } else {
            Schedule.catchHalfWidthWorstCase;
          };
          let dx = if (santaX > entry.spawnX) { santaX - entry.spawnX } else { entry.spawnX - santaX };
          if (dx > halfWidth) {
            return ?#impossibleCatchPosition;
          };
        };
        case null {
          // Only elf sacks and sleigh treats may omit the schedule index; they
          // are validated by checkItems. A rooftop-kind catch with no index
          // cannot be replayed, so refuse it instead of skipping the replay.
          switch (c.kind) {
            case (#elfSack or #sleighStar or #sleighPresent) {};
            case (#cookie or #milk or #goldenCookie or #coal) {
              return ?#unknownScheduleItem;
            };
          };
        };
      };
    };

    // All catch/power-up/bonus/sample times must fit inside elapsed + slack.
    for (c in submission.catches.values()) {
      if (c.atMs > limitMs) { return ?#impossibleTiming };
    };

    null;
  };

  // Whether the item's y at `atMs` falls inside Santa's catch band.
  //
  // The engine records a catch at the reference-space time when the item's
  // reference y equals its on-screen position, so the replay's y is nearly
  // exact. A small headroom (two 60 Hz frames of fall at this entry's speed
  // plus a couple of rounding px) absorbs the fixed-step loop, the spawn delay
  // and Math.round on the submitted integer atMs, without letting a catch far
  // from the band through.
  func atCatchBand(entry : Schedule.ScheduleEntry, atMs : Nat) : Bool {
    if (atMs < entry.spawnAtMs) {
      return false;
    };
    let elapsed = atMs - entry.spawnAtMs;
    // y = SPAWN_Y + fallSpeed * elapsedMs / 1000
    let y = Schedule.spawnY + (entry.fallSpeed * elapsed).toInt() / 1000;
    let headroomPx = (entry.fallSpeed * Schedule.catchFrameHeadroomMs / 1000).toInt() + Schedule.catchRoundingPx;
    let lo = Schedule.santaTop - Schedule.catchBand - headroomPx;
    let hi = Schedule.santaTop + Schedule.catchBand + headroomPx;
    y >= lo and y <= hi;
  };

  // Interpolate Santa's x at `atMs` from the nearest samples.
  func interpolateX(samples : [Types.SantaSample], atMs : Nat) : Nat {
    // Find the last sample at or before atMs and the first after it.
    var before : ?Types.SantaSample = null;
    var after : ?Types.SantaSample = null;
    for (s in samples.values()) {
      if (s.atMs <= atMs) {
        before := ?s;
      } else if (after == null) {
        after := ?s;
      };
    };
    switch (before, after) {
      case (?b, ?a) {
        if (a.atMs == b.atMs) {
          return b.x;
        };
        let span = a.atMs - b.atMs;
        let off = atMs - b.atMs;
        // Linear interpolation between b.x and a.x.
        let bx = b.x.toInt();
        let ax = a.x.toInt();
        let interp = bx + (ax - bx) * off.toInt() / span.toInt();
        if (interp < 0) { 0 } else { interp.toNat() };
      };
      case (?b, null) { b.x };
      case (null, ?a) { a.x };
      case (null, null) { 0 };
    };
  };
};
