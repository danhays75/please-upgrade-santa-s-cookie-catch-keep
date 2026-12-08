import AccessControl "mo:caffeineai-authorization/access-control";

module {
  // Inlined old stable shape (matches 00000000_000000.mo NewActor).
  public type OldActor = { accessControlState : AccessControl.AccessControlState };

  // Inlined new stable shape: adds the score store, session store and settings.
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

  public type NewActor = {
    accessControlState : AccessControl.AccessControlState;
    scoreState : ScoreState;
    sessionState : SessionState;
    gameSettings : GameSettingsState;
  };

  public func migration(old : OldActor) : NewActor {
    {
      accessControlState = old.accessControlState;
      scoreState = { var entries = []; var nextId = 0 };
      sessionState = { var sessions = []; var issuedByCaller = [] };
      gameSettings = {
        var value = {
          pointsPerSecondCap = 40;
          maxSubmissionsPerMinute = 5;
          maxSessionsPerMinute = 10;
          maxScoreEntries = 100;
          topScoresLimit = 20;
        };
      };
    };
  };
};
