import Char "mo:core/Char";
import Nat "mo:core/Nat";
import Text "mo:core/Text";
import Types "../types/common";

module {
  // Stable state for the score store: the best entries kept, plus the id counter.
  public type State = {
    var entries : [Types.ScoreEntry];
    var nextId : Nat;
  };

  // Pure helper: trim a name and validate 2-12 chars of A-Za-z0-9 and spaces.
  // Returns the trimmed name when valid, null otherwise.
  public func validateName(raw : Text) : ?Text {
    let trimmed = raw.trim(#predicate(Char.isWhitespace));
    let chars = trimmed.toArray();
    let len = chars.size();
    if (len < 2 or len > 12) {
      return null;
    };
    let allValid = chars.all(
      func(c) {
        c.isAlphabetic() or c.isDigit() or c == ' ';
      }
    );
    if (allValid) { ?trimmed } else { null };
  };

  // Pure helper: whether `score` is possible for `elapsedSeconds` at `level`
  // under `pointsPerSecondCap`.
  //
  // Level rule: the factor is derived from the session's START level (the level
  // the session was opened at), never from the level the client submits at game
  // over. The frontend opens every run at level 1 and submits the run's final
  // level, so using the submitted level would let a client inflate the cap by
  // claiming a high level. The start level is server-recorded and cannot be
  // forged, so it is the coherent, tamper-proof basis for the factor.
  //
  // The factor grows modestly with the start level: (10 + level) / 10, capped
  // at 3x. `pointsPerSecondCap` is the game's realistic maximum scoring rate
  // (see the default in the migration), so an honest run stays well under it.
  public func isScorePossible(score : Nat, elapsedSeconds : Nat, level : Nat, pointsPerSecondCap : Nat) : Bool {
    if (score == 0) {
      return false;
    };
    let rawFactor = 10 + level;
    let cappedFactor = if (rawFactor > 30) { 30 } else { rawFactor };
    // maxScore = elapsedSeconds * cap * factor / 10
    let maxScore = elapsedSeconds * pointsPerSecondCap * cappedFactor / 10;
    score <= maxScore;
  };

  // Ordering: higher score first; ties earlier timestamp first, then lower id.
  func compareEntry(a : Types.ScoreEntry, b : Types.ScoreEntry) : { #less; #equal; #greater } {
    if (a.score > b.score) {
      #less;
    } else if (a.score < b.score) {
      #greater;
    } else if (a.timestamp < b.timestamp) {
      #less;
    } else if (a.timestamp > b.timestamp) {
      #greater;
    } else {
      Nat.compare(a.id, b.id);
    };
  };

  // Save a validated score, keeping only the best `maxEntries`; returns the
  // stored entry and its 1-based rank.
  public func saveScore(state : State, name : Text, score : Nat, level : Nat, timestamp : Int, maxEntries : Nat) : { entry : Types.ScoreEntry; rank : Nat } {
    let entry : Types.ScoreEntry = {
      id = state.nextId;
      name;
      score;
      level;
      timestamp;
    };
    state.nextId := state.nextId + 1;

    let combined = state.entries.concat([entry]);
    let sorted = combined.sort(compareEntry);
    let kept = if (sorted.size() > maxEntries) {
      sorted.sliceToArray(0, maxEntries.toInt());
    } else {
      sorted;
    };
    state.entries := kept;

    // Find the 1-based rank of the stored entry among kept entries.
    var rank = 0;
    var i = 0;
    for (e in kept.values()) {
      i += 1;
      if (e.id == entry.id) {
        rank := i;
      };
    };
    { entry; rank };
  };

  // The top `limit` entries as ranked board rows.
  public func topScores(state : State, limit : Nat) : [Types.ScoreBoardEntry] {
    let sorted = state.entries.sort(compareEntry);
    let n = if (sorted.size() > limit) { limit } else { sorted.size() };
    let top = sorted.sliceToArray(0, n.toInt());
    var rank = 0;
    top.map(
      func(e) {
        rank += 1;
        {
          rank;
          id = e.id;
          name = e.name;
          score = e.score;
          level = e.level;
          timestamp = e.timestamp;
        };
      }
    );
  };

  // The best stored score for a player name (0 when none).
  public func bestFor(state : State, name : Text) : Nat {
    var best = 0;
    for (e in state.entries.values()) {
      if (e.name == name and e.score > best) {
        best := e.score;
      };
    };
    best;
  };

  // Remove all stored scores.
  public func clear(state : State) : () {
    state.entries := [];
    state.nextId := 0;
  };
};
