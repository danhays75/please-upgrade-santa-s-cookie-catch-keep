import Nat "mo:core/Nat";
import Types "../types/common";

// Backend-authoritative scoring engine.
//
// This module reproduces the game's point rules exactly as the frontend
// engine (src/frontend/src/game/engine.ts) applies them, so an honest round
// scores the same number the player saw. The frontend's running score is a
// display-only estimate; the value computed here is the official score.
//
// Rules reproduced (see engine.ts handleCatch / catchSleighItem / endSleigh):
//   - cookie base 10, milk base 15
//   - a catch that alternates the previous treat kind (cookie<->milk) raises
//     the combo; while combo >= 1 the base is doubled (x2)
//   - golden cookie is a flat 50, never doubled
//   - elf sack is a flat 100
//   - coal resets the combo and scores nothing
//   - Cookie Storm: entered when the combo reaches 10; lasts 8 s; during a
//     storm golden cookies may appear
//   - Sleigh Dash: entered at every 4th level; lasts 20 s; sleigh stars score
//     25 and sleigh presents 50, summed and added when the dash ends
//   - level = floor(elapsedSeconds / 30) + 1
module {
  // ---- Point table (single source of truth) ----
  public let cookiePoints : Nat = 10;
  public let milkPoints : Nat = 15;
  public let goldenCookiePoints : Nat = 50;
  public let elfSackPoints : Nat = 100;
  public let sleighStarPoints : Nat = 25;
  public let sleighPresentPoints : Nat = 50;

  // ---- Timing constants (seconds) ----
  public let levelSeconds : Nat = 30;
  public let stormDurationMs : Nat = 8_000;
  public let stormComboTrigger : Nat = 10;
  public let stormLevelEvery : Nat = 3;
  public let sleighDurationMs : Nat = 20_000;
  public let sleighEveryLevels : Nat = 4;
  public let elfMinLevel : Nat = 3;

  // The level reached at `elapsedMs` into the round.
  public func levelAt(elapsedMs : Nat) : Nat {
    elapsedMs / (levelSeconds * 1000) + 1;
  };

  // The score for a single non-golden, non-sack treat given the combo state
  // *before* this catch. `doubled` is true when the combo is at least 1.
  public func treatPoints(kind : Types.CatchKind, doubled : Bool) : Nat {
    let base = switch (kind) {
      case (#cookie) { cookiePoints };
      case (#milk) { milkPoints };
      case (_) { 0 };
    };
    if (doubled) { base * 2 } else { base };
  };

  // Compute the official score for an ordered catch list plus the bonus-stage
  // entries. Catches are processed in the order given (the browser sends them
  // ordered by time). Sleigh star/present catches are only counted while a
  // Sleigh Dash stage is active; their points are summed and added at the end
  // of the dash, matching the engine.
  //
  // `sleighStarts` are the millisecond offsets at which each Sleigh Dash began
  // (derived from the power-up entries by the caller). A catch is "in a dash"
  // when its time falls inside [start, start+duration).
  public func computeScore(
    catches : [Types.CatchEvent],
    sleighStarts : [Nat],
  ) : Nat {
    var score = 0;
    var combo = 0;
    var lastKind : ?Types.CatchKind = null;
    var sleighBonus = 0;

    for (c in catches.values()) {
      let inSleigh = inAnyWindow(c.atMs, sleighStarts, sleighDurationMs);
      switch (c.kind) {
        case (#coal) {
          // Coal resets the combo and scores nothing.
          combo := 0;
          lastKind := null;
        };
        case (#elfSack) {
          score += elfSackPoints;
        };
        case (#goldenCookie) {
          // Flat 50, never doubled; does not touch the combo.
          score += goldenCookiePoints;
        };
        case (#sleighStar) {
          if (inSleigh) { sleighBonus += sleighStarPoints };
        };
        case (#sleighPresent) {
          if (inSleigh) { sleighBonus += sleighPresentPoints };
        };
        case (#cookie or #milk) {
          let alternating = switch (lastKind) {
            case (?prev) { prev != c.kind };
            case null { false };
          };
          if (alternating) {
            combo += 1;
          } else {
            combo := 0;
          };
          lastKind := ?c.kind;
          score += treatPoints(c.kind, combo >= 1);
        };
      };
    };

    score + sleighBonus;
  };

  // Whether `atMs` falls inside any window [start, start + durationMs).
  func inAnyWindow(atMs : Nat, starts : [Nat], durationMs : Nat) : Bool {
    starts.any(func(start) = atMs >= start and atMs < start + durationMs);
  };
};
