import AccessControl "mo:caffeineai-authorization/access-control";
import Principal "mo:core/Principal";
import Time "mo:core/Time";
import Random "mo:core/Random";
import Types "../types/common";
import Scores "../lib/scores";
import Sessions "../lib/sessions";
import Rounds "../lib/rounds";
import Scoring "../lib/scoring";

mixin (
  accessControlState : AccessControl.AccessControlState,
  scoreState : Scores.State,
  sessionState : Sessions.State,
  roundState : Rounds.State,
  refusalState : Rounds.RefusalState,
  gameSettings : { var value : Types.GameSettings },
) {
  // Admin check that never traps for unregistered callers.
  func callerIsAdmin(caller : Principal) : Bool {
    switch (AccessControl.getUserRole(accessControlState, caller)) {
      case (#admin) { true };
      case (_) { false };
    };
  };

  // The first catch's scheduleIndex, when any catch carries one; used to
  // annotate a refusal with the offending index.
  func firstCatchIndex(catches : [Types.CatchEvent]) : ?Nat {
    var found : ?Nat = null;
    for (c in catches.values()) {
      switch (c.scheduleIndex) {
        case (?idx) { if (found == null) { found := ?idx } };
        case null {};
      };
    };
    found;
  };

  // ---- Round lifecycle (backend-authoritative scoring) ----

  // Start a round. Records the backend's own Time.now() start time, issues a
  // single-use round id and a random seed the whole drop schedule is derived
  // from. No sign-in required.
  public shared ({ caller }) func startRound(level : Nat) : async Types.StartRoundResult {
    ignore caller;
    let now = Time.now();
    let seed = await Random.nat64();
    Rounds.start(roundState, level, now, seed);
  };

  // Submit a finished round. The browser sends only the round id, the name, the
  // record of what happened (ordered catches by schedule index, coal hits,
  // power-up/bonus entries and Santa x samples with their times) — never
  // points. The backend validates the submission, replays the seeded schedule,
  // computes the official score and saves it. A round id can save at most one
  // score.
  public shared ({ caller }) func submitRound(submission : Types.RoundSubmission) : async Types.SubmitRoundResult {
    let now = Time.now();
    let key = caller.toText();

    // Name validation (existing rule).
    let trimmedName = switch (Scores.validateName(submission.name)) {
      case (?n) { n };
      case null { return #rejected(#invalidName) };
    };

    // The round must exist and be unused.
    let round = switch (Rounds.find(roundState, submission.roundId)) {
      case (?r) { r };
      case null { return #rejected(#unknownRound) };
    };
    if (round.used) {
      return #rejected(#roundUsed);
    };

    // Backend-measured elapsed time (clamped to >= 0).
    let elapsedNs = now - round.startedAt;
    let elapsedMs = if (elapsedNs <= 0) { 0 } else { (elapsedNs / 1_000_000).toNat() };

    // Validate the submission against the round, physical limits and replay.
    switch (Rounds.validate(round, submission, elapsedMs)) {
      case (?reason) {
        Rounds.recordRefusal(
          refusalState,
          now.toNat(),
          Rounds.reasonCode(reason),
          firstCatchIndex(submission.catches),
          submission.catches.size(),
        );
        return #rejected(reason);
      };
      case null {};
    };

    // Compute the official score from the verified events.
    let sleighStarts = Rounds.stageStarts(submission.powerUps, #sleighDash);
    let score = Scoring.computeScore(submission.catches, sleighStarts);

    // The computed points-per-second must stay under the realistic cap, using
    // the round's server-recorded start level for the factor.
    let elapsedSeconds = elapsedMs / 1000;
    if (not Scores.isScorePossible(score, elapsedSeconds, round.level, gameSettings.value.pointsPerSecondCap)) {
      return #rejected(#pointsPerSecondCap);
    };

    // Existing per-caller submission rate limit.
    if (not Sessions.checkRateLimit(sessionState, key, now, gameSettings.value.maxSubmissionsPerMinute)) {
      return #rejected(#rateLimited);
    };

    // Personal best before this submission.
    let previousBest = Scores.bestFor(scoreState, trimmedName);

    // Consume the round and save the official score.
    Rounds.markUsed(roundState, submission.roundId);
    let saved = Scores.saveScore(scoreState, trimmedName, score, round.level, now, gameSettings.value.maxScoreEntries);

    let best = if (score > previousBest) { score } else { previousBest };
    #ok({
      entry = saved.entry;
      rank = saved.rank;
      best;
      isPersonalBest = score > previousBest;
    });
  };

  // ---- Legacy session-based endpoints (kept for compatibility) ----

  // Issue a fresh game session for the caller (anonymous allowed). Enforces the
  // per-caller sessions-per-minute cap.
  public shared ({ caller }) func startGameSession(level : Nat) : async Types.GameSession {
    let now = Time.now();
    let key = caller.toText();
    if (not Sessions.canIssue(sessionState, key, now, gameSettings.value.maxSessionsPerMinute)) {
      return { id = ""; startedAt = now; level };
    };
    ignore Sessions.checkRateLimit(sessionState, key, now, gameSettings.value.maxSessionsPerMinute);
    Sessions.issue(sessionState, level, now);
  };

  // Legacy save path. The browser-supplied score is no longer authoritative:
  // this endpoint always rejects so a client can never save a score it chose.
  // The round-based submitRound path is the only way to save a score.
  public shared ({ caller }) func saveScore(sessionId : Text, name : Text, score : Nat, level : Nat) : async Types.SaveScoreResult {
    ignore (caller, sessionId, name, score, level);
    #rejected(#tooFast);
  };

  // ---- Board and settings ----

  // Best `topScoresLimit` ranked entries.
  public query func getTopScores() : async [Types.ScoreBoardEntry] {
    Scores.topScores(scoreState, gameSettings.value.topScoresLimit);
  };

  // Current tunable game settings.
  public query func getGameSettings() : async Types.GameSettings {
    gameSettings.value;
  };

  // Admin-only: replace the tunable game settings.
  public shared ({ caller }) func setGameSettings(settings : Types.GameSettings) : async Types.AdminResult {
    if (not callerIsAdmin(caller)) {
      return #unauthorized;
    };
    if (settings.pointsPerSecondCap == 0) {
      return #invalidSettings("pointsPerSecondCap must be greater than 0");
    };
    if (settings.maxScoreEntries == 0) {
      return #invalidSettings("maxScoreEntries must be greater than 0");
    };
    if (settings.topScoresLimit == 0) {
      return #invalidSettings("topScoresLimit must be greater than 0");
    };
    gameSettings.value := settings;
    #ok;
  };

  // Admin-only: clear the score board.
  public shared ({ caller }) func clearScores() : async Types.AdminResult {
    if (not callerIsAdmin(caller)) {
      return #unauthorized;
    };
    Scores.clear(scoreState);
    #ok;
  };

  // Admin-only: the last 20 refused rounds, newest first.
  public query ({ caller }) func getRecentRefusals() : async [Types.RefusalEntry] {
    if (not callerIsAdmin(caller)) {
      return [];
    };
    Rounds.recentRefusals(refusalState);
  };
};
