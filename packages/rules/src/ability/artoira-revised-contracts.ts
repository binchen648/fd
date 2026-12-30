import type {AuthoringAbility, AuthoringCard, ExecutableCardDefinition, RuleNode} from './types';
import {exactKeys,hasDefaultResponse,isInnateMasterAbilityDefinition,isInnateMasterAbilityAuthoringCard,isRedMasterSkillAuthoringCard} from './native-master-contracts';
import {isRequiredAdditionalPlayMarker} from './required-additional-play';
import {sameColorTokenAttribute} from './color-token';

export const ARTOIRA_REVISED='master.artoira';
export const ARTOIRA_REVISED_SOURCE=ARTOIRA_REVISED+'.skill.s1';
export const ARTOIRA_OPENING='artoira.revised.opening-luck';
export const ARTOIRA_BASIC='artoira.revised.basic-power';
export const ARTOIRA_CLIMAX='artoira.revised.climax-power';
export const ARTOIRA_BASIC_EFFECT='artoira_revised_basic_power';
export const ARTOIRA_CLIMAX_EFFECT='artoira_revised_climax_power';

function common(a:AuthoringAbility):boolean {
 return !a.targets.length&&!a.cost.length&&!a.ruleModifiers.length&&!a.creates.length&&!a.bindings?.length&&a.sourceEligibility===undefined&&
   [a.lifecycle,a.limit,a.visibility].every(x=>exactKeys(x,[]))&&hasDefaultResponse(a)&&
   a.execution.mode==='automatic'&&!a.execution.allowedOperations.length;
}
export function isArtoiraOpeningLuck(a:AuthoringAbility):boolean {
 const [add,shuffle]=a.effects, to=add?.to as RuleNode|undefined;
 return a.id===ARTOIRA_OPENING&&a.kind==='forced_trigger'&&exactKeys(a.activation,['trigger'])&&a.activation.trigger==='game_start'&&common(a)&&!a.conditions.length&&
   a.effects.length===2&&exactKeys(add,['type','cardId','count','to'])&&add?.type==='create_card'&&add.cardId==='basic.luck'&&add.count===1&&
   exactKeys(to,['zone'])&&to?.zone==='deck'&&exactKeys(shuffle,['type'])&&shuffle?.type==='shuffle_deck';
}
export function isArtoiraRevisedPassive(a:AuthoringAbility):boolean {
 const basic=a.id===ARTOIRA_BASIC, effect=a.effects[0];
 return (basic||a.id===ARTOIRA_CLIMAX)&&a.kind==='passive'&&exactKeys(a.activation,['trigger'])&&a.activation.trigger==='while_active'&&common(a)&&
   a.effects.length===1&&exactKeys(effect,['type'])&&effect?.type===(basic?ARTOIRA_BASIC_EFFECT:ARTOIRA_CLIMAX_EFFECT)&&
   (basic?a.conditions.length===0:a.conditions.length===1&&exactKeys(a.conditions[0],['type'])&&a.conditions[0]?.type==='round_is_climax');
}
export function isArtoiraRevisedCandidate(a:AuthoringAbility):boolean {
 const visit=(v:unknown):boolean=>!!v&&typeof v==='object'&&(Array.isArray(v)?v.some(visit):
   [ARTOIRA_BASIC_EFFECT,ARTOIRA_CLIMAX_EFFECT].includes(String((v as RuleNode).type))||Object.values(v).some(visit));
 return [ARTOIRA_OPENING,ARTOIRA_BASIC,ARTOIRA_CLIMAX].includes(a.id)||visit(a);
}
function accepts(a:AuthoringAbility):boolean{return isArtoiraOpeningLuck(a)||isArtoiraRevisedPassive(a);}
export function isArtoiraRevisedAuthoringSource(rootId:unknown,raw:RuleNode,a:AuthoringAbility):boolean {
 const owner=raw.owner as RuleNode|undefined;
 return rootId===ARTOIRA_REVISED&&raw.id===ARTOIRA_REVISED_SOURCE&&exactKeys(owner,['type','id'])&&owner?.type==='master'&&owner.id===ARTOIRA_REVISED&&
   isInnateMasterAbilityAuthoringCard(raw as unknown as AuthoringCard)&&raw.initialPlacement===undefined&&raw.ascensionSkill===undefined&&raw.additionalPlay===undefined&&accepts(a);
}
export function isArtoiraRevisedOverviewDefinition(d:ExecutableCardDefinition|undefined):boolean {
 return !!d&&d.id===ARTOIRA_REVISED_SOURCE&&d.ownerId===ARTOIRA_REVISED&&isInnateMasterAbilityDefinition(d)&&
   d.initialZone==='skill'&&d.initialPlacement===undefined&&d.ascensionSkill===undefined&&d.additionalPlay===undefined&&
   d.abilities.length===3&&d.abilities.every(accepts)&&new Set(d.abilities.map(a=>a.id)).size===3;
}
export function isArtoiraCanonicalLuck(d:ExecutableCardDefinition|undefined):boolean {
 return !!d&&d.id==='basic.luck'&&d.cardType==='basic_attack'&&d.ownerId===undefined&&d.playKind==='attack'&&
   d.cardFace.cost===0&&d.cardFace.basePower===4&&Array.isArray(d.cardFace.attributes)&&d.cardFace.attributes.length===1&&sameColorTokenAttribute(d.cardFace.attributes[0]!, '\u7279\u6b8a')&&
   d.abilities.length===1&&d.abilities[0]?.id==='basic.luck.immune-to-defeat';
}
export const MURAMASA_ASCENSION=ARTOIRA_REVISED+'.skill.ascension';
export const MURAMASA_PRINT_REF='card.artoiraMuramasaPrinted';
export const MURAMASA_APPEND='artoira.revised.muramasa-append-only';
export function isMuramasaPrintedValue(value:unknown):boolean {
 const n=value as RuleNode|undefined,f=n?.formula as RuleNode|undefined;
 return exactKeys(n,['formula','printedExpression'])&&n?.printedExpression==='X'&&exactKeys(f,['formulaRef'])&&f?.formulaRef===MURAMASA_PRINT_REF;
}
export function isMuramasaEnvelope(card:AuthoringCard):boolean {
 const face=card.cardFace,req=card.playRequirements?.[0],t=card.playTiming;
 return card.id===MURAMASA_ASCENSION&&isRedMasterSkillAuthoringCard(card)&&card.ascensionSkill===true&&card.additionalPlay===true&&card.initialPlacement==='outside_game'&&
  exactKeys(t,['phase','window'])&&t.phase==='action'&&t.window==='controller_play_card_window'&&face?.cost===4&&isMuramasaPrintedValue(face?.basePower)&&
  Array.isArray(face.attributes)&&face.attributes.length===2&&sameColorTokenAttribute(face.attributes[0]!, '力量')&&sameColorTokenAttribute(face.attributes[1]!, '宝具')&&
  Array.isArray(card.playRequirements)&&card.playRequirements.length===1&&exactKeys(req,['type','value'])&&req?.type==='skill_zone_mana_at_least'&&req.value===8;
}
export function isMuramasaDefinition(card:AuthoringCard|undefined):boolean {
 return !!card&&isMuramasaEnvelope(card)&&card.abilities.length===1&&card.abilities[0]?.id===MURAMASA_APPEND&&isRequiredAdditionalPlayMarker(card.abilities[0]);
}
