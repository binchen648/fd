import type { CardInstance } from '../schema/card';
import type { GameState } from '../schema/game';
import { CORE_INTRUSION } from './event-reward-routing';

const key=(s:GameState,c:CardInstance)=>'neutral-core-retained:'+JSON.stringify([c.instanceId,c.controllerPlayerId,
  s.abilityRuntime?.cardState[c.instanceId]?.playedAtSequence??null,s.abilityRuntime?.cardState[c.instanceId]?.playedRound??null]);

export function canRetainCoreBasic(s:GameState,c:CardInstance,actor:string):boolean {
  const r=s.abilityRuntime,cs=r?.cardState[c.instanceId];
  return !!(r?.pack.eventRules?.[CORE_INTRUSION]&&c.zone==='attack_area'&&c.visibility.scope==='public'&&
    c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&r.pack.cards[c.definitionId]?.cardType==='basic_attack'&&
    cs?.active&&!cs.faceDown&&!cs.temporaryAttack&&!cs.removeAtRoundEnd);
}
export function coreEventRetainedAt(s:GameState,c:CardInstance):number|undefined {
  if(!canRetainCoreBasic(s,c,c.controllerPlayerId))return;
  const value=s.abilityRuntime!.abilityUsage[key(s,c)];
  return Number.isSafeInteger(value)&&value!>=1&&value!<=s.round.roundNumber?value:undefined;
}
export function installCoreRetention(s:GameState,c:CardInstance):void {
  s.abilityRuntime!.abilityUsage[key(s,c)]=s.round.roundNumber;
}
export function removeCoreRetention(s:GameState,c:CardInstance):void {
  if(s.abilityRuntime?.pack.eventRules?.[CORE_INTRUSION])delete s.abilityRuntime.abilityUsage[key(s,c)];
}
