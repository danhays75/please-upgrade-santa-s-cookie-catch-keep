import AccessControl "mo:caffeineai-authorization/access-control";
import MixinAuthorization "mo:caffeineai-authorization/MixinAuthorization";
import Expose "mo:caffeineai-oql/Expose";
import ArrayEntity "mo:caffeineai-oql/ArrayEntity";
import Entity "mo:caffeineai-oql/Entity";
import RecordValue "mo:caffeineai-oql/RecordValue";
import NatValue "mo:caffeineai-oql/NatValue";
import TextValue "mo:caffeineai-oql/TextValue";
import IntValue "mo:caffeineai-oql/IntValue";
import Types "types/common";
import Scores "lib/scores";
import Sessions "lib/sessions";
import Rounds "lib/rounds";
import ScoresApiMixin "mixins/scores-api";
import ApiDocMixin "mixins/api-doc";

actor {
  let accessControlState : AccessControl.AccessControlState;
  let scoreState : Scores.State;
  let sessionState : Sessions.State;
  let roundState : Rounds.State;
  let refusalState : Rounds.RefusalState;
  let gameSettings : { var value : Types.GameSettings };


  include MixinAuthorization(accessControlState, null);
  include ScoresApiMixin(accessControlState, scoreState, sessionState, roundState, refusalState, gameSettings);
  include Expose({
    entities = [
      scoreState.entries.toEntity<Types.ScoreEntry>("score", "ScoreEntry", "id")
        .sample({ id = 0; name = ""; score = 0; level = 0; timestamp = 0 })
        .public_()
        .build(),
    ];
  });
  include ApiDocMixin();
};
