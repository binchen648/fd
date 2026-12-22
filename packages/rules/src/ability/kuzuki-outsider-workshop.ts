import { isActiveAbilitySource } from '../core/card-source-state';

import { isLocationResourceGainForbidden } from '../core/rule-overrides';
import { presentInExactField } from './alice-play-and-loss';
import { commitObservedAbilityVictoryPoints } from './definition-resource-binding-capability';
import type { GameState } from '../schema/game';
import { cardTextSuppressionSource } from './interpreter';

const MASTER = 'master.kuzuki';
const OUTSIDER = MASTER + '.skill.outsider';
const EFFECT = 'kuzuki.outsider.workshop';

/** Source for the two printed workshop clauses; round-end scoring is not part of this check. */
export function hasKuzukiOutsiderWorkshopSource(state: GameState, playerId: string): boolean {
  return nativeOutsiderSource(state,playerId,EFFECT)!==undefined;
}

function nativeOutsiderSource(state:GameState,playerId:string,abilityId:string):string|undefined {
  const runtime = state.abilityRuntime;
  const sourceId = playerId + '-' + OUTSIDER;
  if (!runtime || runtime.preventEffects || !state.cards.some(card =>
    card.instanceId === sourceId && card.definitionId === OUTSIDER && card.zone === 'skill' &&
    card.ownerPlayerId === playerId && card.controllerPlayerId === playerId && !card.generatedBy)) return undefined;
  const definition = runtime.pack.cards[OUTSIDER];
  return !!definition?.abilities.some(ability => ability.id === abilityId && ability.kind === 'passive' &&
    ability.activation.trigger === 'while_active' && ability.execution.mode === 'automatic') &&
    isActiveAbilitySource(state, sourceId) && !cardTextSuppressionSource(state, sourceId) ? sourceId : undefined;
}

const OUTSIDER_BATTLE_END='kuzuki.outsider.battle-end-vp';

/** MatchSession calls once the whole battle and its scoring continuations have settled, before board cleanup. */
export function settleKuzukiOutsiderBattleEnd(state:GameState):void {
  const runtime=state.abilityRuntime;
  if (!runtime || !state.roundVpCredits || state.round.activePhase!=='battle') return;
  for (const player of state.players) {
    if (player.masterCardId!==MASTER || player.status!=='active') continue;
    const sourceCardId=nativeOutsiderSource(state,player.id,OUTSIDER_BATTLE_END);
    const round=state.round.roundNumber;
    const key=OUTSIDER_BATTLE_END+':'+player.id;
    if (!sourceCardId || runtime.abilityUsage[key]===round) continue;
    runtime.abilityUsage[key]=round;
    if (state.roundVpCredits.some(credit=>credit.playerId===player.id && credit.amount>0) || isLocationResourceGainForbidden(state,player.id,'vp')) continue;
    const alone=player.locationId==='magic_workshop' && !state.players.some(other=>other.id!==player.id &&
      other.status==='active' && presentInExactField(state,other.id,other.locationId,'magic_workshop'));
    const amount=alone?2:1;
    commitObservedAbilityVictoryPoints(state,{playerId:player.id,controllerId:player.id,sourceCardId,
      abilityId:OUTSIDER_BATTLE_END,triggerEventId:'battle-phase:'+round+':after_battle_ended',
      after:player.vp+amount,requestedDelta:amount});
  }
}
