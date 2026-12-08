import Int "mo:core/Int";
import Nat "mo:core/Nat";
import Text "mo:core/Text";
import Types "../types/common";

module {
  // A live session record: start time, level, and whether it was consumed.
  public type Session = {
    startedAt : Int;
    level : Nat;
    var used : Bool;
  };

  // Stable state for sessions: open sessions by id, plus per-caller issuance
  // timestamps for rate limiting.
  public type State = {
    var sessions : [(Text, Session)];
    var issuedByCaller : [(Text, [Int])];
  };

  // One minute in nanoseconds.
  let minuteNs : Int = 60_000_000_000;

  // Count timestamps within the last minute of `now`.
  func countRecent(times : [Int], now : Int) : Nat {
    var count = 0;
    for (t in times.values()) {
      if (now - t < minuteNs and t <= now) {
        count += 1;
      };
    };
    count;
  };

  // Keep only timestamps within the last minute of `now`.
  func pruneRecent(times : [Int], now : Int) : [Int] {
    times.filter(func(t) = now - t < minuteNs and t <= now);
  };

  // Issue a new session for `level` at `now`; returns the session id and start.
  public func issue(state : State, level : Nat, now : Int) : Types.GameSession {
    let id = now.toText().concat("-").concat(level.toText()).concat("-").concat(state.sessions.size().toText());
    let session : Session = { startedAt = now; level; var used = false };
    state.sessions := state.sessions.concat([(id, session)]);
    { id; startedAt = now; level };
  };

  // Consume a session exactly once. Returns its start time and level when the
  // session exists and was unused; null when unknown or already used.
  public func consume(state : State, sessionId : Text) : ?{ startedAt : Int; level : Nat } {
    switch (state.sessions.find(func(pair) = pair.0 == sessionId)) {
      case (?(_, session)) {
        if (session.used) {
          null;
        } else {
          session.used := true;
          ?{ startedAt = session.startedAt; level = session.level };
        };
      };
      case null { null };
    };
  };

  // Whether the caller may issue another session now under the per-minute cap.
  public func canIssue(state : State, callerKey : Text, now : Int, maxPerMinute : Nat) : Bool {
    let times = switch (state.issuedByCaller.find(func(pair) = pair.0 == callerKey)) {
      case (?(_, ts)) { ts };
      case null { [] };
    };
    countRecent(times, now) < maxPerMinute;
  };

  // Record a submission timestamp for the caller and report whether it is
  // within the per-minute cap.
  public func checkRateLimit(state : State, callerKey : Text, now : Int, maxPerMinute : Nat) : Bool {
    let existing = switch (state.issuedByCaller.find(func(pair) = pair.0 == callerKey)) {
      case (?(_, ts)) { ts };
      case null { [] };
    };
    let recent = pruneRecent(existing, now);
    if (recent.size() >= maxPerMinute) {
      // Over the limit: refresh the pruned list but do not record this attempt.
      state.issuedByCaller := replaceCaller(state.issuedByCaller, callerKey, recent);
      false;
    } else {
      state.issuedByCaller := replaceCaller(state.issuedByCaller, callerKey, recent.concat([now]));
      true;
    };
  };

  // Replace (or insert) the timestamp list for `callerKey`.
  func replaceCaller(entries : [(Text, [Int])], callerKey : Text, times : [Int]) : [(Text, [Int])] {
    let filtered = entries.filter(func(pair) = pair.0 != callerKey);
    filtered.concat([(callerKey, times)]);
  };
};
