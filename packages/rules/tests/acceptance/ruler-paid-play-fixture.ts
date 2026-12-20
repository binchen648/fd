import type { GameState } from '../../src/schema/game';

/** For tests of downstream interactions: fixture starts after the source's paid, face-up play.
 * Do not use this to test real payment, eligibility, or physical play transitions. */
export function seedPaidRulerPlay(state: GameState, playerId: string, definitionId: string) {
  const source = state.cards.find(c => c.controllerPlayerId === playerId && c.definitionId === definitionId);
  if (!source) throw Error('Missing ruler fixture source: ' + definitionId);
  const runtime = state.abilityRuntime!;
  source.zone = 'attack_area';
  source.visibility = {scope:'public'};
  runtime.cardState[source.instanceId] = {active:true,faceDown:false,playedRound:state.round.roundNumber,
    playedAtSequence:++runtime.sequence,paidManaOnPlay:1,revealedByFaceUpPlay:true};
  (runtime.attackPlayFacts ??= []).push({instanceId:source.instanceId,definitionId,playerId,round:state.round.roundNumber,faceDown:false});
  return source;
}
