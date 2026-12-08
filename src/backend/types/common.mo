module {
  // A saved high-score entry. `timestamp` is nanoseconds since the epoch
  // (Time.now()), signed Int. `score` is always the backend-computed official
  // score, never a client-supplied value.
  public type ScoreEntry = {
    id : Nat;
    name : Text;
    score : Nat;
    level : Nat;
    timestamp : Int;
  };

  // A ranked view of a score for the Top 20 board (rank starts at 1).
  public type ScoreBoardEntry = {
    rank : Nat;
    id : Nat;
    name : Text;
    score : Nat;
    level : Nat;
    timestamp : Int;
  };

  // Why a score submission was rejected. The original variants are kept so
  // existing callers still compile; the new variants cover round-based
  // validation and the seeded replay check. Every rejection maps to the same
  // user-facing message: "Nice try! 🎅 Santa saw that."
  public type RejectReason = {
    // Legacy session-based reasons (kept for compatibility).
    #invalidName;
    #unknownSession;
    #sessionUsed;
    #tooFast;
    #rateLimited;
    // Round-based reasons.
    #unknownRound; // round id was never issued by startRound
    #roundUsed; // round id already consumed by a previous submit
    #impossibleTiming; // a catch/power-up/bonus time exceeds elapsed + slack
    #impossibleItem; // an item/power-up/bonus is impossible at that time
    #impossibleRate; // catch count over the round or a rolling window too high
    #pointsPerSecondCap; // computed points-per-second above the realistic cap
    // Seeded-replay reasons (new).
    #unknownScheduleItem; // scheduleIndex is not a real item in the seeded schedule
    #duplicateCatch; // the same schedule item was caught more than once
    #impossibleCatchHeight; // the item could not be at Santa's catch band at that time
    #impossibleCatchPosition; // Santa's x was outside his catch width of the item
    #impossibleSpeed; // Santa moved faster than his real max speed between samples
    #missingSamples; // the x-sample record is absent or too sparse to replay
  };

  // Result of saving a score: the stored entry plus its rank, or a rejection.
  public type SaveScoreResult = {
    #ok : { entry : ScoreEntry; rank : Nat };
    #rejected : RejectReason;
  };

  // A game session issued by the backend at game start (legacy, kept for
  // compatibility with existing callers).
  public type GameSession = {
    id : Text;
    startedAt : Int;
    level : Nat;
  };

  // A round issued by the backend at game start. `startedAt` is the backend's
  // own Time.now() in nanoseconds (signed Int). `seed` is the random seed the
  // whole drop schedule is derived from (see the PRNG/schedule spec). `used`
  // flips true once a score has been saved for this round, so a round id can
  // save at most one score.
  public type Round = {
    id : Text;
    startedAt : Int;
    level : Nat;
    seed : Nat64;
    used : Bool;
  };

  // The kind of treat/item caught during a round. `#coal` is a coal hit; coal
  // hits are recorded in `RoundSubmission.coalHits`, never in `catches`.
  public type CatchKind = {
    #cookie;
    #milk;
    #goldenCookie;
    #elfSack;
    #sleighStar;
    #sleighPresent;
    #coal;
  };

  // A single catch event: the item kind, how many milliseconds after the round
  // start it happened, and — for rooftop drops only — which seeded schedule
  // item was caught (its index in the schedule generated from the round seed).
  //
  // `scheduleIndex` is optional and is NEVER -1 or 0 as a stand-in:
  //   - Rooftop catches (cookie, milk, goldenCookie, coal) carry `?index` of
  //     the schedule entry they came from.
  //   - Zipline-elf sacks carry `null` with kind #elfSack.
  //   - Sleigh Dash star/present treats carry `null` with kind #sleighStar /
  //     #sleighPresent.
  // No point values are ever sent.
  public type CatchEvent = {
    scheduleIndex : ?Nat;
    kind : CatchKind;
    atMs : Nat;
  };

  // A coal hit: when (ms since round start) the Coal Monster's coal struck
  // Santa. Coal hits are recorded separately from catches.
  public type CoalHit = {
    atMs : Nat;
  };

  // The kind of power-up picked up or bonus stage entered during a round.
  public type PowerUpKind = {
    #present;
    #nose;
    #globe;
    #cookieStorm;
    #sleighDash;
  };

  // A power-up / bonus stage entry: which one and when (ms since round start).
  // `#cookieStorm` and `#sleighDash` are bonus stages; the rest are picked-up
  // power-ups. Both are recorded in `RoundSubmission.powerUps`.
  public type PowerUpEvent = {
    kind : PowerUpKind;
    atMs : Nat;
  };

  // One Santa horizontal-position sample: `atMs` is ms since round start and
  // `x` is Santa's center x in whole CSS pixels (same coordinate space as the
  // canvas, origin at the left edge). Sampled about every 100 ms.
  public type SantaSample = {
    atMs : Nat;
    x : Nat;
  };

  // The full round submission sent by the browser at round end. It carries
  // only the round id, the player name, and the record of what happened — the
  // ordered catch list, coal hits, power-up/bonus entries and Santa x samples
  // with their times — never points, totals or multipliers.
  public type RoundSubmission = {
    roundId : Text;
    name : Text;
    catches : [CatchEvent];
    coalHits : [CoalHit];
    powerUps : [PowerUpEvent];
    xSamples : [SantaSample];
  };

  // Result of startRound: the issued round id, the backend start time
  // (nanoseconds, signed Int), the level, and the random seed the whole drop
  // schedule is derived from.
  public type StartRoundResult = {
    roundId : Text;
    startedAt : Int;
    level : Nat;
    seed : Nat64;
  };

  // Result of submitting a round: the backend-computed official score with its
  // rank and personal-best info, or a rejection reason.
  public type SubmitRoundResult = {
    #ok : {
      entry : ScoreEntry; // the saved entry (score is the official score)
      rank : Nat; // rank on the Top board (1-based)
      best : Nat; // the player's best score after this submission
      isPersonalBest : Bool; // whether this submission set a new personal best
    };
    #rejected : RejectReason;
  };

  // Tunable game settings, admin-editable.
  public type GameSettings = {
    pointsPerSecondCap : Nat;
    maxSubmissionsPerMinute : Nat;
    maxSessionsPerMinute : Nat;
    maxScoreEntries : Nat;
    topScoresLimit : Nat;
  };

  // Result of an admin-only mutation (settings change / board clear).
  public type AdminResult = {
    #ok;
    #unauthorized;
    #invalidSettings : Text;
  };

  // One entry in the owner admin panel's "Recent refusals" log. Recorded each
  // time a round submission is refused, so the owner can see why honest-looking
  // rounds were rejected. Plain record of scalars only (no variants with
  // payloads) to stay Candid-stable-friendly for migration.
  public type RefusalEntry = {
    atMs : Nat; // backend Time.now() in nanoseconds when the refusal happened
    reason : Text; // the RejectReason variant tag as text, e.g. "unknownScheduleItem"
    index : ?Nat; // the offending scheduleIndex when known, else null
    catches : Nat; // number of catch events in the refused submission
  };
};
