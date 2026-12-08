import AccessControl "mo:caffeineai-authorization/access-control";

module {
  // Inlined old stable shape (matches 00000003_000000.mo NewActor).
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

  // New refusal-log state introduced by this migration.
  public type RefusalEntry = {
    atMs : Nat;
    reason : Text;
    index : ?Nat;
    catches : Nat;
  };

  public type RefusalState = {
    var entries : [RefusalEntry];
  };

  public type OldActor = {
    accessControlState : AccessControl.AccessControlState;
    scoreState : ScoreState;
    sessionState : SessionState;
    roundState : RoundState;
    gameSettings : GameSettingsState;
  };

  // New stable shape: existing fields preserved, plus the refusal log.
  public type NewActor = {
    accessControlState : AccessControl.AccessControlState;
    scoreState : ScoreState;
    sessionState : SessionState;
    roundState : RoundState;
    refusalState : RefusalState;
    gameSettings : GameSettingsState;
  };

  // Existing state carries through unchanged; the refusal log starts empty.
  public func migration(old : OldActor) : NewActor {
    {
      accessControlState = old.accessControlState;
      scoreState = old.scoreState;
      sessionState = old.sessionState;
      roundState = old.roundState;
      refusalState = { var entries = [] };
      gameSettings = old.gameSettings;
    };
  };
};
