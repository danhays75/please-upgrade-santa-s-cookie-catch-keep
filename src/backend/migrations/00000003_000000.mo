import AccessControl "mo:caffeineai-authorization/access-control";

module {
  // Inlined old stable shape (matches 00000002_000000.mo NewActor).
  public type ScoreEntry = {
    id : Nat;
    name : Text;
    score : Nat;
    level : Nat;
    timestamp : Int;
  };

  public type ScoreState = {
    var entries : [ScoreEntry];
    var nextId : Nat;
  };

  public type Session = {
    startedAt : Int;
    level : Nat;
    var used : Bool;
  };

  public type SessionState = {
    var sessions : [(Text, Session)];
    var issuedByCaller : [(Text, [Int])];
  };

  public type GameSettings = {
    pointsPerSecondCap : Nat;
    maxSubmissionsPerMinute : Nat;
    maxSessionsPerMinute : Nat;
    maxScoreEntries : Nat;
    topScoresLimit : Nat;
  };

  public type GameSettingsState = { var value : GameSettings };

  // New round state introduced by this migration. `seed` is the random seed
  // the drop schedule is derived from; existing rounds default to 0 and are
  // never accepted for a save (a seed-0 round cannot be replayed).
  public type Round = {
    id : Text;
    startedAt : Int;
    level : Nat;
    seed : Nat64;
    used : Bool;
  };

  public type RoundState = {
    var rounds : [(Text, Round)];
    var nextId : Nat;
  };

  public type OldActor = {
    accessControlState : AccessControl.AccessControlState;
    scoreState : ScoreState;
    sessionState : SessionState;
    gameSettings : GameSettingsState;
  };

  // New stable shape: existing fields preserved, plus the new round state.
  public type NewActor = {
    accessControlState : AccessControl.AccessControlState;
    scoreState : ScoreState;
    sessionState : SessionState;
    roundState : RoundState;
    gameSettings : GameSettingsState;
  };

  // Existing scores, sessions and settings carry through unchanged; the round
  // store starts empty.
  public func migration(old : OldActor) : NewActor {
    {
      accessControlState = old.accessControlState;
      scoreState = old.scoreState;
      sessionState = old.sessionState;
      roundState = { var rounds = []; var nextId = 0 };
      gameSettings = old.gameSettings;
    };
  };
};
