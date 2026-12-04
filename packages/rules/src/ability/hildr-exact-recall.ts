import type { GameState } from '../schema/game';
import type { AuthoringAbility, RuleNode } from './types';
import { isCardCloseForbidden } from './card-close-forbid';

export const HILDR_RECALL_ABILITY = 'card.x-commanderhildr.close-and-recall';
export const HILDR_ZONE = 'commander_recall_zone';
const HILDR = 'card.x-commanderhildr';
const COMMANDERS = [HILDR, 'card.x-commanderortlinde', 'card.x-commanderthrud'].sort();
const ZONES = ['removed_from_game','discard'] as const;
export type HildrZone = typeof ZONES[number];
export const hildrTargetId = (zone:HildrZone): string => 'commander_from_'+zone;
export function hildrZone(value: unknown): HildrZone | undefined {
  return value === 'removed_from_game' || value === 'discard' ? value : undefined;
}
function equivalent(a: unknown,b: unknown): boolean {
  if (Array.isArray(a)||Array.isArray(b)) return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((entry,i)=>equivalent(entry,b[i]));
  if (a&&b&&typeof a==='object'&&typeof b==='object'){
    const l=a as RuleNode,r=b as RuleNode;
    return Object.keys(l).length===Object.keys(r).length&&Object.keys(l).every(k=>Object.prototype.hasOwnProperty.call(r,k)&&equivalent(l[k],r[k]));
  }
  return a===b;
}
export function rawHildrRecallAbility(): RuleNode {
  const count={min:1,max:1};
  return {
    id:HILDR_RECALL_ABILITY,kind:'phase_action',
    printedClause:'行动阶段：关闭此牌。将一张游戏外或弃牌堆中的【指挥官】加入手牌。',
    activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},
    targets:[
      {id:HILDR_ZONE,type:'choice',count,options:[{id:'removed_from_game',label:'游戏外'},{id:'discard',label:'弃牌堆'}]},
      ...ZONES.map(zone=>({id:hildrTargetId(zone),type:'card_instance',scope:{zone,owner:'controller',controller:'self'},count,
        constraints:[{type:'or',conditions:COMMANDERS.map(cardId=>({type:'has_card_id',cardId}))}]})),
    ],
    effects:[{type:'branch',branches:ZONES.map(zone=>({
      if:{type:'choice_is',choiceId:HILDR_ZONE,value:zone},
      then:[{type:'close_source_card'},{type:'move_card',target:hildrTargetId(zone),to:{zone:'hand'}}],
    }))}],execution:{mode:'automatic',allowedOperations:[]},
  };
}
export function isHildrRecallAbility(a: AuthoringAbility): boolean {
  const expected=rawHildrRecallAbility();
  return a.id===HILDR_RECALL_ABILITY && a.kind==='phase_action' && a.printedClause===expected.printedClause && a.execution.mode==='automatic' &&
    equivalent(a.responseWindow,{order:'turn_order',passBehavior:'decline_this_window'}) &&
    !a.execution.allowedOperations.length && [a.conditions,a.cost,a.creates,a.ruleModifiers,a.bindings??[]].every(v=>v.length===0) &&
    [a.lifecycle,a.visibility,a.limit].every(v=>Object.keys(v).length===0) &&
    equivalent(a.activation,expected.activation)&&equivalent(a.targets,expected.targets)&&equivalent(a.effects,expected.effects);
}

export function hildrRecallOptions(state:GameState, actorId:string, sourceId:string, zone:HildrZone):string[] {
  const runtime=state.abilityRuntime, source=state.cards.find(c=>c.instanceId===sourceId);
  const physical=runtime?.cardState[sourceId],actor=state.players.find(p=>p.id===actorId);
  if (!runtime||runtime.preventEffects||state.round.activePhase!=='action'||actor?.status!=='active'||
      actor.seat!==state.round.prioritySeat||source?.definitionId!==HILDR||
      source.ownerPlayerId!==actorId||source.controllerPlayerId!==actorId||source.zone!=='attack_area'||
      physical?.active!==true||physical.faceDown||isCardCloseForbidden(state,sourceId)) return [];
  return state.cards.filter(c=>isHildrRecallPhysicalTarget(state,actorId,sourceId,zone,c.instanceId)).map(c=>c.instanceId);
}
export function hildrRecallZones(state:GameState, actorId:string, sourceId:string):HildrZone[] {
  return ZONES.filter(zone=>hildrRecallOptions(state,actorId,sourceId,zone).length>0);
}

export function isHildrRecallPhysicalTarget(state:GameState, actorId:string, sourceId:string, zone:HildrZone, targetId:string):boolean {
  const target=state.cards.find(c=>c.instanceId===targetId);
  return !!target&&target.instanceId!==sourceId&&target.ownerPlayerId===actorId&&target.controllerPlayerId===actorId&&
    target.zone===zone&&COMMANDERS.includes(target.definitionId)&&!!state.abilityRuntime?.pack.cards[target.definitionId];
}
