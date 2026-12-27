import type { GameState } from '../schema/game';
import { isActiveAbilitySource } from '../core/card-source-state';
import { presentInExactField } from './alice-play-and-loss';
import type { commitObservedAbilityVictoryPoints } from './definition-resource-binding-capability';
import { exactKeys, hasDefaultResponse, isInnateMasterAbilityDefinition } from './native-master-contracts';
import type { AuthoringAbility, ExecutableCardDefinition } from './types';

const MASTER='master.kuzuki', OUTSIDER=MASTER+'.skill.outsider';
export const KUZUKI_WORKSHOP='kuzuki.outsider.workshop';
const BATTLE_END='kuzuki.outsider.battle-end-vp';
function abilityShape(a:AuthoringAbility, id:string):boolean {
  return a.id===id && a.kind==='passive' && a.activation.trigger==='while_active' && exactKeys(a.activation,['trigger']) &&
    !a.conditions.length && !a.targets.length && !a.effects.length && !a.cost.length && !a.creates.length &&
    !a.ruleModifiers.length && !a.bindings?.length && [a.lifecycle,a.limit,a.visibility].every(x=>exactKeys(x,[])) &&
    hasDefaultResponse(a) && a.execution.mode==='automatic' && !a.execution.allowedOperations.length;
}
export function nativeKuzukiOutsiderSource(s:GameState,playerId:string,id=KUZUKI_WORKSHOP):string|undefined {
  const r=s.abilityRuntime, sourceId=playerId+'-'+OUTSIDER;
  if(!r || r.preventEffects || !s.players.some(p=>p.id===playerId&&p.masterCardId===MASTER&&p.status==='active') ||
    !s.cards.some(c=>c.instanceId===sourceId&&c.definitionId===OUTSIDER&&c.zone==='skill'&&
      c.ownerPlayerId===playerId&&c.controllerPlayerId===playerId&&!c.generatedBy) || !isActiveAbilitySource(s,sourceId))return;
  const d=r.pack.cards[OUTSIDER] as ExecutableCardDefinition|undefined;
  return d?.ownerId===MASTER&&isInnateMasterAbilityDefinition(d)&&d.initialZone==='skill'&&d.abilities.some(a=>abilityShape(a,id))?sourceId:undefined;
}
/** Called by the whole battle terminal before cleanup. Only the shared earnings ledger is consulted. */
export function settleKuzukiOutsiderBattleEnd(s:GameState,suppressed:(state:GameState,id:string)=>unknown,commit:typeof commitObservedAbilityVictoryPoints):void {
  const r=s.abilityRuntime;
  if(!r || !s.roundVpCredits || s.round.activePhase!=='battle')return;
  for(const p of s.players){
    const id=nativeKuzukiOutsiderSource(s,p.id,BATTLE_END), round=s.round.roundNumber, key=BATTLE_END+':'+p.id;
    if(!id || suppressed(s,id) || r.abilityUsage[key]===round)continue;
    r.abilityUsage[key]=round;
    if(s.roundVpCredits.some(credit=>credit.playerId===p.id&&credit.amount>0))continue;
    const alone=p.locationId==='magic_workshop'&&!s.players.some(other=>other.id!==p.id&&other.status==='active'&&
      presentInExactField(s,other.id,other.locationId,'magic_workshop'));
    const amount=alone?2:1;
    commit(s,{playerId:p.id,controllerId:p.id,sourceCardId:id,abilityId:BATTLE_END,
      triggerEventId:'battle-phase:'+round+':after_battle_ended',after:p.vp+amount,requestedDelta:amount});
  }
}
