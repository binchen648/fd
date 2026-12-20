import type { GameState } from '../schema/game';
import { isClimaxRound } from '../core/rule-overrides';
import { RIN, RIN_GANDR, RIN_GEM, RIN_GEM_RULE } from './rin-opening';
import type { AuthoringAbility } from './types';

export const RIN_GEM_MANA='rin.gem.mana';
export const RIN_GEM_GANDR='rin.gem.gandr';
export const RIN_GEM_EXCHANGE='rin.gem.exchange';
export const RIN_GEM_HAND='rin_gem_owned_hand';
export const RIN_GEM_MANA_DIRECTIVE='rin_gem_mana';
export const RIN_GEM_GANDR_DIRECTIVE='rin_gem_gandr';
export const RIN_GEM_EXCHANGE_DIRECTIVE='rin_gem_exchange';
export const rinGemDirectives=[RIN_GEM_MANA_DIRECTIVE,RIN_GEM_GANDR_DIRECTIVE,RIN_GEM_EXCHANGE_DIRECTIVE] as const;

export function rinGemDirective(x:unknown):boolean {
  return x===RIN_GEM_MANA_DIRECTIVE || x===RIN_GEM_GANDR_DIRECTIVE || x===RIN_GEM_EXCHANGE_DIRECTIVE;
}

export function isRinGemAbility(rootId:string, defId:string, a:AuthoringAbility):boolean {
  if(rootId!==RIN || defId!==RIN_GEM || (a.id!==RIN_GEM_MANA && a.id!==RIN_GEM_GANDR && a.id!==RIN_GEM_EXCHANGE)) return false;
  const [effect]=a.effects, aMana=a.id===RIN_GEM_MANA, aGandr=a.id===RIN_GEM_GANDR;
  const expectedDirective = aMana ? RIN_GEM_MANA_DIRECTIVE : aGandr ? RIN_GEM_GANDR_DIRECTIVE : RIN_GEM_EXCHANGE_DIRECTIVE;
  if(a.kind!=='phase_action' || a.activation.phase!=='action' || a.activation.opens!=='controller_action_window' ||
    Object.keys(a.activation).length!==2 || a.effects.length!==1 || effect?.type!=='record_master_directive' ||
    effect.directive!==expectedDirective || Object.keys(effect).length!==2 ||
    a.cost.length || a.conditions.length || a.creates.length || a.ruleModifiers.length || a.bindings?.length ||
    Object.keys(a.limit).length || Object.keys(a.visibility).length || Object.keys(a.lifecycle).length ||
    a.execution.mode!=='automatic' || a.execution.allowedOperations.length ||
    Object.entries(a.responseWindow).some(([k,v])=>!(k==='order'&&v==='turn_order')&&!(k==='passBehavior'&&v==='decline_this_window'))) return false;
  if(aMana || aGandr) return a.targets.length===0;
  const [t]=a.targets, scope=t?.scope as Record<string,unknown> | undefined, count=t?.count as Record<string,unknown> | undefined;
  return a.targets.length===1 && t?.id===RIN_GEM_HAND && t.type==='card_instance' &&
    Object.keys(t).length===4 && scope?.zone==='hand' && scope.owner==='controller' && scope.controller==='self' &&
    Object.keys(scope).length===3 && count?.min===0 && count.max===3 && Object.keys(count).length===2;
}
export const rinGemUsed=(cardId:string)=>'rin-gem-used:'+cardId;
export const rinGemRoundUse=(playerId:string,ability:string,round:number)=>'rin-gem-option:'+playerId+':'+ability+':'+round;

export function availableRinGem(s:GameState, playerId:string, sourceId:string,a:AuthoringAbility) {
  const r=s.abilityRuntime, player=s.players.find(p=>p.id===playerId && p.masterCardId===RIN && p.status==='active');
  if(!r || r.preventEffects || !player || s.round.activePhase!=='action' || s.round.prioritySeat!==player.seat) return;
  const source=s.cards.find(c=>c.instanceId===sourceId && c.zone==='skill' && c.ownerPlayerId===playerId && c.controllerPlayerId===playerId &&
    c.definitionId===RIN_GEM && c.generatedBy===playerId+'-'+RIN_GEM_RULE);
  if(!source || !isRinGemAbility(RIN,source.definitionId,a) || r.usedAbilities[rinGemUsed(sourceId)]!==undefined) return;
  const quota=isClimaxRound(s)?3:1;
  if((r.usedAbilities[rinGemRoundUse(playerId,a.id,s.round.roundNumber)]??0)>=quota) return;
  if(a.id===RIN_GEM_GANDR) {
    const gandr=r.pack.cards[RIN_GANDR];
    if(!gandr || gandr.cardType!=='master_skill' || !('ownerId' in gandr) || gandr.ownerId!==RIN ||
      gandr.initialPlacement!=='outside_game') return;
    return {source,hand:[] as string[]};
  }
  const hand=s.cards.filter(c=>c.zone==='hand' && c.ownerPlayerId===playerId && c.controllerPlayerId===playerId).map(c=>c.instanceId);
  return a.id!==RIN_GEM_EXCHANGE || hand.length>0 ? {source,hand} : undefined;
}

