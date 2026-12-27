import type { AuthoringAbility, ExecutableCardDefinition, RuleNode } from './types';
import { exactKeys, hasDefaultResponse, isInnateMasterAbilityDefinition } from './native-master-contracts';
import { isGameStartSkillProvisioningSemantic } from './game-start-skill-provisioning';
import { isRequiredAdditionalPlayMarker } from './required-additional-play';
import { isRedSkillCard } from './skill-copy-stance';
import { TOKIOMI_MASTER } from './tokiomi-contracts';

export const TOKIOMI_ELEMENTALIST=TOKIOMI_MASTER+'.skill.elementalist';
export const TOKIOMI_FIRE=TOKIOMI_MASTER+'.skill.fire-blast';
export const TOKIOMI_CREST=TOKIOMI_MASTER+'.skill.ascension';
export const TOKIOMI_FIRE_PROVISION='tokiomi.elementalist.provision';
export const TOKIOMI_FIRE_APPEND='tokiomi.fire-blast.append-only';
export const TOKIOMI_BURN='tokiomi.fire-blast.burn';
export const TOKIOMI_CREST_ABILITY='tokiomi.ascension.crest';
export const TOKIOMI_BURN_AWARD='tokiomi_burn_award';
export const TOKIOMI_BURN_UPGRADE='tokiomi_burn_upgrade';
export const TOKIOMI_BURN_KEY='tokiomi.burn';

function exactNode(n:RuleNode|undefined,expected:RuleNode):boolean {
  return exactKeys(n,Object.keys(expected))&&Object.entries(expected).every(([key,value])=>n![key]===value);
}
function metadata(a:AuthoringAbility):boolean {
  return a.sourceEligibility===undefined&&a.execution.mode==='automatic'&&!a.execution.allowedOperations.length&&
    !a.cost.length&&!a.targets.length&&!a.conditions.length&&!a.creates.length&&!a.ruleModifiers.length&&!a.bindings?.length&&
    [a.limit,a.lifecycle,a.visibility].every(n=>exactKeys(n,[]))&&hasDefaultResponse(a);
}
function containsBurnNode(value:unknown):boolean {
  if(!value||typeof value!=='object')return false;
  if(Array.isArray(value))return value.some(containsBurnNode);
  const n=value as RuleNode;
  return n.type===TOKIOMI_BURN_AWARD||n.type===TOKIOMI_BURN_UPGRADE||Object.values(n).some(containsBurnNode);
}
export function isTokiomiBurnCandidate(a:AuthoringAbility):boolean {
  return [TOKIOMI_FIRE_PROVISION,TOKIOMI_FIRE_APPEND,TOKIOMI_BURN,TOKIOMI_CREST_ABILITY].includes(a.id)||containsBurnNode(a);
}
export function isTokiomiFireProvision(a:AuthoringAbility):boolean {
  const ids=a.effects[0]?.targetDefinitionIds;
  return a.id===TOKIOMI_FIRE_PROVISION&&metadata(a)&&isGameStartSkillProvisioningSemantic(a)&&
    Array.isArray(ids)&&ids.length===1&&ids[0]===TOKIOMI_FIRE;
}
export function isTokiomiFireAppend(a:AuthoringAbility):boolean {
  return a.id===TOKIOMI_FIRE_APPEND&&metadata(a)&&isRequiredAdditionalPlayMarker(a);
}
export function isTokiomiBurnAward(a:AuthoringAbility):boolean {
  return a.id===TOKIOMI_BURN&&a.kind==='phase_action'&&metadata(a)&&
    exactNode(a.activation,{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'})&&
    a.effects.length===1&&exactNode(a.effects[0],{type:TOKIOMI_BURN_AWARD,selector:'engaged_opponents_same_battlefield',amount:1});
}
export function isTokiomiBurnUpgrade(a:AuthoringAbility):boolean {
  return a.id===TOKIOMI_CREST_ABILITY&&a.kind==='passive'&&metadata(a)&&exactNode(a.activation,{trigger:'while_active'})&&
    a.effects.length===1&&exactNode(a.effects[0],{type:TOKIOMI_BURN_UPGRADE,costBonus:2,powerBonus:2,penaltyPerMark:3,removeManaCost:2});
}
export function validTokiomiBurnAbility(a:AuthoringAbility,definitionId:string):boolean {
  return definitionId===TOKIOMI_ELEMENTALIST&&isTokiomiFireProvision(a)||
    definitionId===TOKIOMI_FIRE&&(isTokiomiFireAppend(a)||isTokiomiBurnAward(a))||
    definitionId===TOKIOMI_CREST&&isTokiomiBurnUpgrade(a);
}
export function isPrintedTokiomiFire(def:ExecutableCardDefinition|undefined):boolean {
  const attrs=def?.cardFace.attributes;
  return !!def&&def.id===TOKIOMI_FIRE&&def.ownerId===TOKIOMI_MASTER&&def.mode==='automatic'&&
    isRedSkillCard(def)&&def.playKind==='attack'&&def.destinationZone==='attack_area'&&def.initialPlacement==='outside_game'&&
    def.initialZone===undefined&&def.cardFace.cost===2&&def.cardFace.basePower===0&&Array.isArray(attrs)&&JSON.stringify(attrs)===JSON.stringify(['魔术'])&&
    exactNode(def.playTiming,{phase:'action',window:'controller_play_card_window'})&&def.playRequirements.length===1&&
    exactNode(def.playRequirements[0],{type:'skill_zone_mana_at_least',value:8})&&
    def.abilities.length===2&&def.abilities.some(isTokiomiFireAppend)&&def.abilities.some(isTokiomiBurnAward);
}
export function completeTokiomiBurnDefinitions(cards:Record<string,ExecutableCardDefinition>):boolean {
  const element=cards[TOKIOMI_ELEMENTALIST],crest=cards[TOKIOMI_CREST];
  return !!element&&isInnateMasterAbilityDefinition(element)&&element.ownerId===TOKIOMI_MASTER&&element.initialZone==='skill'&&
    element.abilities.length===1&&element.abilities.some(isTokiomiFireProvision)&&isPrintedTokiomiFire(cards[TOKIOMI_FIRE])&&
    !!crest&&isInnateMasterAbilityDefinition(crest)&&crest.ownerId===TOKIOMI_MASTER&&crest.initialPlacement==='outside_game'&&
    crest.initialZone===undefined&&crest.ascensionSkill===true&&crest.abilities.length===1&&crest.abilities.some(isTokiomiBurnUpgrade);
}
