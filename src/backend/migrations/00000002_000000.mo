import AccessControl "mo:caffeineai-authorization/access-control";

module {
  // Inlined old stable shape (matches 00000001_000000.mo NewActor).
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

  public type OldActor = {
    accessControlState : AccessControl.AccessControlState;
    scoreState : ScoreState;
    sessionState : SessionState;
    gameSettings : GameSettingsState;
  };

  // New stable shape: identical field shapes; only the default cap value moves.
  public type NewActor = {
    accessControlState : AccessControl.AccessControlState;
    scoreState : ScoreState;
    sessionState : SessionState;
    gameSettings : GameSettingsState;
  };

  // The game's realistic maximum scoring rate is well above the old 40/s
  // default (10-15 per catch doubled by combos, 50 per golden cookie, 100 per
  // elf sack, plus Sleigh Dash bonuses). 200/s with the level factor gives an
  // honest run generous but finite headroom while still rejecting impossible
  // scores. Only the cap is upgraded; every other stored setting is preserved.
  public func migration(old : OldActor) : NewActor {
    let oldSettings = old.gameSettings.value;
    {
      accessControlState = old.accessControlState;
      scoreState = old.scoreState;
      sessionState = old.sessionState;
      gameSettings = {
        var value = {
          pointsPerSecondCap = 200;
          maxSubmissionsPerMinute = oldSettings.maxSubmissionsPerMinute;
          maxSessionsPerMinute = oldSettings.maxSessionsPerMinute;
          maxScoreEntries = oldSettings.maxScoreEntries;
          topScoresLimit = oldSettings.topScoresLimit;
        };
      };
    };
  };
};
