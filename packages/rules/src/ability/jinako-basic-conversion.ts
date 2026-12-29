import {isFaceUpActualAttackPlayFact,isFaceDownPlayIntent} from './attack-entry-facts';
import type { AuthoringAbility,ExecutableCardDefinition } from './types';
import { exactKeys,hasDefaultResponse,isInnateMasterAbilityDefinition } from './native-master-contracts';
import { JINAKO_MASTER } from './jinako-opening-power';

export const JINAKO_CONVERSION_CARD='master.jinako.skill.s2';
export const JINAKO_CONVERSION_ABILITY='jinako.basic-conversion';
export const JINAKO_CONVERSION_RULE='attack.basicConversion';
export function isJinakoConversionCandidate(a:AuthoringAbility):boolean {
  return a.id===JINAKO_CONVERSION_ABILITY||a.ruleModifiers.some(m=>m.rule===JINAKO_CONVERSION_RULE);
}
export function isJinakoConversionAbility(a:AuthoringAbility,id:string):boolean {
  const m=a.ruleModifiers[0];
  const scope=m?.scope as Record<string,unknown>|undefined;
  return id===JINAKO_CONVERSION_CARD && a.id===JINAKO_CONVERSION_ABILITY && a.kind==='phase_action' &&
    exactKeys(a.activation,['phase','opens']) && a.activation.phase==='action' && a.activation.opens==='controller_action_window' &&
    exactKeys(a.limit,['type','uses','scope']) && a.limit.type==='per_game' && a.limit.uses===1 && a.limit.scope==='this_card' &&
    exactKeys(a.lifecycle,['duration']) && a.lifecycle.duration==='this_round' && !Object.keys(a.visibility).length &&
    !a.conditions.length&&!a.targets.length&&!a.cost.length&&!a.effects.length&&!a.creates.length&&!a.bindings?.length &&
    a.sourceEligibility===undefined&&hasDefaultResponse(a)&&a.execution.mode==='automatic'&&!a.execution.allowedOperations.length&&
    a.ruleModifiers.length===1&&!!m&&exactKeys(m,['rule','operation','value','scope']) &&
    m.rule===JINAKO_CONVERSION_RULE&&m.operation==='set'&&m.value===true&&exactKeys(scope,['subject'])&&scope?.subject==='controller';
}
export function isJinakoConversionDefinition(d:ExecutableCardDefinition|undefined):boolean {
  return !!d&&d.id===JINAKO_CONVERSION_CARD&&d.ownerId===JINAKO_MASTER&&d.initialZone==='skill'&&
    isInnateMasterAbilityDefinition(d)&&!d.playRequirements.length&&d.initialPlacement===undefined&&d.ascensionSkill!==true&&
    d.additionalPlay!==true&&d.abilities.length===1&&isJinakoConversionAbility(d.abilities[0]!,d.id);
}

import type { GameState } from '../schema/game';
import type { PlayCardAction } from './types';
import { basicAttackConversionDefinition,basicAttackConversionTarget,type BasicAttackConversionTarget } from './basic-attack-conversion';
export interface CommittedBasicAttackConversion { target:BasicAttackConversionTarget; round:number; sourceId:string; controllerId:string; retainOriginalAttributes:boolean }

/** Previously established same-round activation proof. Elimination cannot erase history. */
function historicalJinakoConversionGrant(s:GameState,actor:string):string|undefined {
  const r=s.abilityRuntime;
  if(!r||!r.pack.contentIdentity||!s.players.some(p=>p.id===actor&&p.masterCardId===JINAKO_MASTER)||
     !r.pack.characters?.[JINAKO_MASTER]?.cardIds.includes(JINAKO_CONVERSION_CARD)||
     !isJinakoConversionDefinition(r.pack.cards[JINAKO_CONVERSION_CARD] as ExecutableCardDefinition|undefined)) return;
  const sourceId=actor+'-'+JINAKO_CONVERSION_CARD;
  const source=s.cards.find(c=>c.instanceId===sourceId&&c.definitionId===JINAKO_CONVERSION_CARD&&c.ownerPlayerId===actor&&c.generatedBy===undefined);
  if(!source||r.usedAbilities[sourceId+':'+JINAKO_CONVERSION_ABILITY]!==s.round.roundNumber||
    !r.ongoingEffects.some(o=>o.sourceCardId===sourceId&&o.abilityId===JINAKO_CONVERSION_ABILITY&&o.controllerId===actor&&o.startRound===s.round.roundNumber&&o.expiresAtRound===s.round.roundNumber+1))return;
  return sourceId;
}
/** Live conversion choice requires an active actor in addition to established S2 proof. */
export function jinakoConversionGrant(s:GameState,actor:string):string|undefined {
  return s.players.some(p=>p.id===actor&&p.status==='active')?historicalJinakoConversionGrant(s,actor):undefined;
}

export function jinakoConversionForPlay(s:GameState,actor:string,choice:PlayCardAction):CommittedBasicAttackConversion|undefined {
  if(!choice.basicAttackConversion||isFaceDownPlayIntent(choice)||choice.declaredAttribute!==undefined||!['action','battle'].includes(s.round.activePhase))return;
  const c=s.cards.find(c=>c.instanceId===choice.cardInstanceId);
  const r=s.abilityRuntime;
  if(!c||!r||c.zone!=='hand'||c.controllerPlayerId!==actor||c.ownerPlayerId!==actor||r.cardState[c.instanceId]?.temporaryAttack)return;
  const target=basicAttackConversionTarget(r.pack.cards[c.definitionId]);
  const grant=jinakoConversionGrant(s,actor);
  if(!grant||target!==choice.basicAttackConversion||!basicAttackConversionDefinition(r.pack.cards[c.definitionId],r.pack.cards[target],false))return;
  return {target,round:s.round.roundNumber,sourceId:grant,controllerId:actor,retainOriginalAttributes:activeJinakoAscension(s,actor)};
}

export function validJinakoConversionsForRestore(s:GameState):boolean {
 const r=s.abilityRuntime;if(!r)return true;
 for(const c of s.cards)if(c.definitionId===JINAKO_ASCENSION_CARD&&!historicallyGrantedJinakoAscension(s,c.ownerPlayerId))return false;
 for(const [id,cs] of Object.entries(r.cardState)){
  const m=cs.basicAttackConversion;if(m===undefined)continue;
  if(!exactKeys(m,['target','round','sourceId','controllerId','retainOriginalAttributes'])||m.round!==s.round.roundNumber||
   typeof m.retainOriginalAttributes!=='boolean'||typeof m.controllerId!=='string'||typeof m.sourceId!=='string')return false;
  const c=s.cards.find(c=>c.instanceId===id);
  if(!c||!['field','attack_area'].includes(c.zone)||c.ownerPlayerId!==m.controllerId||cs.temporaryAttack!==undefined||cs.playedRound!==m.round||
   basicAttackConversionTarget(r.pack.cards[c.definitionId])!==m.target||historicalJinakoConversionGrant(s,m.controllerId)!==m.sourceId||
   !r.attackPlayFacts?.some(f=>f.instanceId===id&&f.definitionId===c.definitionId&&f.playerId===m.controllerId&&f.round===m.round&&isFaceUpActualAttackPlayFact(f)&&f.effectiveDefinitionId===m.target&&Boolean(f.conversionRetainsOriginalAttributes)===m.retainOriginalAttributes))return false;
 }
 for(const fact of r.attackPlayFacts??[]){
  if(fact.effectiveDefinitionId===undefined){if(fact.conversionRetainsOriginalAttributes!==undefined)return false;continue;}
  const physical=s.cards.find(c=>c.instanceId===fact.instanceId);
  if(!physical||!isFaceUpActualAttackPlayFact(fact)||fact.round!==s.round.roundNumber||
    basicAttackConversionTarget(r.pack.cards[fact.definitionId])!==fact.effectiveDefinitionId||historicalJinakoConversionGrant(s,fact.playerId)===undefined||
    fact.conversionRetainsOriginalAttributes!==undefined&&fact.conversionRetainsOriginalAttributes!==true)return false;
  if(fact.conversionRetainsOriginalAttributes===true&&!historicallyGrantedJinakoAscension(s,fact.playerId))return false;
 }
 const staged=(s as unknown as {modeState?:{stagedAttacks?:Record<string,PlayCardAction[]>}}).modeState?.stagedAttacks;
 for(const [actor,choices] of Object.entries(staged??{})){
  if(!Array.isArray(choices))return false;
  for(const choice of choices){
   if(!choice||typeof choice!=='object')return false;
   if(choice.basicAttackConversion!==undefined&&!jinakoConversionForPlay(s,actor,choice))return false;
  }
 }
 return true;
}

import {historicalGrantedMasterSource,liveGrantedMasterSource} from './native-master-granted-source';
export const JINAKO_ASCENSION_CARD='master.jinako.skill.ascension';
export const JINAKO_ASCENSION_SKIP='jinako.ascension.skip-deployment';
export const JINAKO_ASCENSION_RETAIN='jinako.ascension.retain-printed';
export const JINAKO_SKIP_EFFECT='jinako_skip_deployment';
export const JINAKO_RETAIN_RULE='attack.retainPrintedAttributes';
export function isJinakoAscensionCandidate(a:AuthoringAbility):boolean {
 return [JINAKO_ASCENSION_SKIP,JINAKO_ASCENSION_RETAIN].includes(a.id)||a.effects.some(e=>e.type===JINAKO_SKIP_EFFECT)||a.ruleModifiers.some(m=>m.rule===JINAKO_RETAIN_RULE);
}
export function isJinakoAscensionAbility(a:AuthoringAbility,id:string):boolean {
 if(id!==JINAKO_ASCENSION_CARD||a.cost.length||a.targets.length||a.conditions.length||a.creates.length||a.bindings?.length||
    a.sourceEligibility!==undefined||!hasDefaultResponse(a)||Object.keys(a.limit).length||Object.keys(a.visibility).length||
    a.execution.mode!=='automatic'||a.execution.allowedOperations.length)return false;
 const e=a.effects[0],m=a.ruleModifiers[0];
 if(a.id===JINAKO_ASCENSION_SKIP)return a.kind==='phase_action'&&exactKeys(a.activation,['phase','opens'])&&
    a.activation.phase==='advance'&&a.activation.opens==='controller_action_window'&&!Object.keys(a.lifecycle).length&&!a.ruleModifiers.length&&
    a.effects.length===1&&exactKeys(e,['type','definitionId'])&&e?.type===JINAKO_SKIP_EFFECT&&e.definitionId===JINAKO_CONVERSION_CARD;
 const scope=m?.scope as Record<string,unknown>|undefined;
 return a.id===JINAKO_ASCENSION_RETAIN&&a.kind==='passive'&&exactKeys(a.activation,['trigger'])&&a.activation.trigger==='while_active'&&
   !a.effects.length&&exactKeys(a.lifecycle,['duration'])&&a.lifecycle.duration==='while_card_active'&&a.ruleModifiers.length===1&&
   exactKeys(m,['rule','operation','scope'])&&m?.rule===JINAKO_RETAIN_RULE&&m.operation==='add'&&exactKeys(scope,['subject','object'])&&scope?.subject==='controller'&&scope.object==='attack_card';
}
export function isJinakoAscensionDefinition(d:ExecutableCardDefinition|undefined):boolean {
 return !!d&&d.id===JINAKO_ASCENSION_CARD&&d.ownerId===JINAKO_MASTER&&d.initialPlacement==='outside_game'&&d.ascensionSkill===true&&
   isInnateMasterAbilityDefinition(d)&&!d.playRequirements.length&&d.additionalPlay!==true&&d.abilities.length===2&&
   new Set(d.abilities.map(a=>a.id)).size===2&&d.abilities.every(a=>isJinakoAscensionAbility(a,d.id));
}
export function activeJinakoAscension(s:GameState,actor:string):boolean {
 const r=s.abilityRuntime;
 return !!r&&isJinakoAscensionDefinition(r.pack.cards[JINAKO_ASCENSION_CARD] as ExecutableCardDefinition|undefined)&&
   !!liveGrantedMasterSource(s,actor,JINAKO_ASCENSION_CARD,a=>isJinakoAscensionAbility(a,JINAKO_ASCENSION_CARD));
}
function historicallyGrantedJinakoAscension(s:GameState,actor:string):boolean {
 const r=s.abilityRuntime;
 return !!r&&s.players.some(p=>p.id===actor&&p.masterCardId===JINAKO_MASTER)&&isJinakoAscensionDefinition(r.pack.cards[JINAKO_ASCENSION_CARD] as ExecutableCardDefinition|undefined)&&
   !!historicalGrantedMasterSource(s,actor,JINAKO_ASCENSION_CARD,a=>isJinakoAscensionAbility(a,JINAKO_ASCENSION_CARD));
}
export function canJinakoSkipDeployment(s:GameState,actor:string):boolean {
 const p=s.players.find(p=>p.id===actor);
 return !!p&&!p.locationId&&s.round.activePhase==='advance'&&s.round.prioritySeat===p.seat&&activeJinakoAscension(s,actor)&&
   !hasJinakoSkippedDeployment(s,actor)&&s.cards.some(c=>c.instanceId===actor+'-'+JINAKO_CONVERSION_CARD&&c.definitionId===JINAKO_CONVERSION_CARD&&c.ownerPlayerId===actor&&c.generatedBy===undefined);
}
export function hasJinakoSkippedDeployment(s:GameState,actor:string):boolean {
 const r=s.abilityRuntime,id='master-ascension:'+actor+':'+JINAKO_ASCENSION_CARD;
 return !!r&&r.usedAbilities[id+':'+JINAKO_ASCENSION_SKIP]===s.round.roundNumber&&r.events.some(e=>e.type==='jinako_deployment_skipped'&&e.playerId===actor&&e.sourceCardId===id&&e.abilityId===JINAKO_ASCENSION_SKIP&&e.details?.round===String(s.round.roundNumber));
}
