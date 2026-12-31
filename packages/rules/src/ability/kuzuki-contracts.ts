import type { AuthoringAbility, ExecutableCardDefinition, RuleNode } from './types';
import { exactKeys, hasDefaultResponse, isInnateMasterAbilityDefinition } from './native-master-contracts';
import {ARTOIRA_OPENING,ARTOIRA_REVISED_SOURCE,isArtoiraOpeningLuck,isArtoiraCanonicalLuck,isArtoiraRevisedOverviewDefinition} from './artoira-revised-contracts';

export const KUZUKI_OPENING = 'kuzuki.assassination.opening-deck';

function emptyMeta(a: AuthoringAbility): boolean {
  return !a.conditions.length && !a.targets.length && !a.cost.length && !a.ruleModifiers.length &&
    !a.creates.length && !a.bindings?.length && [a.lifecycle,a.limit,a.visibility].every(x=>exactKeys(x,[])) &&
    hasDefaultResponse(a) && a.execution.mode==='automatic' && !a.execution.allowedOperations.length;
}

/** Claim the entire opening-deck creation family, including malformed shapes.
 * This is distinct from the existing single deferred skill provisioning family. */
export function isOpeningDeckProvisionCandidate(a: AuthoringAbility): boolean {
  return a.id===KUZUKI_OPENING || a.id===ARTOIRA_OPENING || a.activation.trigger==='game_start' &&
    a.effects.some(e=>e.type==='create_card' &&
      ((e.to as {zone?:string}|undefined)?.zone==='deck' || e.count!==undefined)) ||
    a.activation.trigger==='game_start' && a.effects.some(e=>e.type==='create_card') &&
    a.effects.some(e=>e.type==='shuffle_deck');
}
export function isOpeningDeckProvision(a: AuthoringAbility): boolean {
  if(a.id===ARTOIRA_OPENING)return isArtoiraOpeningLuck(a);
  const [add,shuffle]=a.effects;
  return isOpeningDeckProvisionCandidate(a) && a.kind==='forced_trigger' &&
    a.activation.trigger==='game_start' && exactKeys(a.activation,['trigger']) && emptyMeta(a) &&
    a.effects.length===2 && add?.type==='create_card' && typeof add.cardId==='string' && add.cardId.length>0 &&
    (a.id!==KUZUKI_OPENING||add.cardId===KUZUKI_SNAKE) &&
    Number.isSafeInteger(add.count) && add.count===2 && exactKeys(add,['type','cardId','count','to']) &&
    exactKeys(add.to,['zone']) && (add.to as {zone:string}).zone==='deck' &&
    shuffle?.type==='shuffle_deck' && exactKeys(shuffle,['type']);
}
/** The reserved printed declaration belongs exclusively to its original master skill. Other complete opening-deck contracts remain reusable. */
export function isOpeningDeckProvisionForSource(a:AuthoringAbility,sourceDefinitionId:string):boolean {
  return isOpeningDeckProvision(a)&&(a.id!==KUZUKI_OPENING||sourceDefinitionId===KUZUKI_MASTER+'.skill.assassination')&&
    (a.id!==ARTOIRA_OPENING||sourceDefinitionId===ARTOIRA_REVISED_SOURCE);
}
export function openingDeckDefinitions(source: ExecutableCardDefinition|undefined, target: ExecutableCardDefinition|undefined): boolean {
  if(source?.id===ARTOIRA_REVISED_SOURCE)return isArtoiraRevisedOverviewDefinition(source)&&isArtoiraCanonicalLuck(target);
  return !!source && !!target && typeof source.ownerId==='string' &&
    isInnateMasterAbilityDefinition(source) && source.initialZone==='skill' &&
    source.ownerId===target.ownerId && target.cardType==='master_deck_card' &&
    target.initialZone===undefined && target.playKind==='attack' && target.mode==='automatic' &&
    (source.id!==KUZUKI_MASTER+'.skill.assassination'||isPrintedKuzukiSnake(target));
}

export const KUZUKI_MASTER='master.kuzuki';
export const KUZUKI_ASC=KUZUKI_MASTER+'.skill.ascension';
export const KUZUKI_SNAKE=KUZUKI_MASTER+'.deck.snake';
export const KUZUKI_GRANT='kuzuki.perfect-breathing.snake-access';
export const KUZUKI_JOIN='kuzuki.perfect-breathing.snake-join';
export const KUZUKI_PURGE='kuzuki.perfect-breathing.purge';
export const KUZUKI_QUICK='kuzuki.perfect-breathing.quick';


/** Shape validation of printed structured nodes; actual card-attribute matching uses color-token helpers. */
function matchesRuleFields(node:RuleNode, expected:RuleNode):boolean {
  return Object.entries(expected).every(([key,value])=>node[key]===value);
}
function semanticMeta(a:AuthoringAbility):boolean {
  return !a.bindings?.length && !a.creates.length && exactKeys(a.visibility,[]) &&
    hasDefaultResponse(a) && a.execution.mode==='automatic' && !a.execution.allowedOperations.length;
}
export function isKuzukiProviderCondition(c:RuleNode):boolean {
  return c.type==='requires_provider' && exactKeys(c,['type','zone','owner','providerDefinitionId','providerAbilityId']) &&
    c.zone==='hand' && c.owner==='controller' && c.providerDefinitionId===KUZUKI_ASC && c.providerAbilityId===KUZUKI_GRANT;
}
export function isKuzukiHandGrantCandidate(a:AuthoringAbility):boolean {
  return a.id===KUZUKI_JOIN || a.conditions.some(c=>c.type==='requires_provider');
}
export function isKuzukiHandGrant(a:AuthoringAbility):boolean {
  const [c]=a.conditions,[e]=a.effects,[cost]=a.cost;
  return a.id===KUZUKI_JOIN && a.kind==='phase_action' && a.activation.phase==='combat' &&
    a.activation.opens==='controller_combat_action_window' && exactKeys(a.activation,['phase','opens']) &&
    a.conditions.length===1 && !!c && isKuzukiProviderCondition(c) && !a.targets.length &&
    a.cost.length===1 && cost?.type==='pay_mana' && cost.amount===6 && exactKeys(cost,['type','amount']) &&
    a.effects.length===1 && e?.type==='move_card' && e.target==='this_card' && e.face==='face_up' &&
    exactKeys(e,['type','target','to','face']) && exactKeys(e.to,['zone']) && (e.to as {zone:string}).zone==='attack_area' &&
    !a.ruleModifiers.length && [a.lifecycle,a.limit].every(x=>exactKeys(x,[])) && semanticMeta(a);
}
export function isKuzukiGrantPolicy(a:AuthoringAbility):boolean {
  return a.id===KUZUKI_GRANT && a.kind==='passive' && a.activation.trigger==='while_active' &&
    exactKeys(a.activation,['trigger']) && a.lifecycle.duration==='while_card_active' && exactKeys(a.lifecycle,['duration']) &&
    !a.targets.length && !a.conditions.length && !a.effects.length && !a.cost.length && !a.ruleModifiers.length &&
    exactKeys(a.limit,[]) && semanticMeta(a);
}
export function isKuzukiQuick(a:AuthoringAbility):boolean {
  const [m]=a.ruleModifiers, scope=m?.scope as RuleNode|undefined;
  return a.id===KUZUKI_QUICK && a.kind==='passive' && a.activation.trigger==='while_active' &&
    exactKeys(a.activation,['trigger']) && a.lifecycle.duration==='while_card_active' && exactKeys(a.lifecycle,['duration']) &&
    !a.targets.length && !a.conditions.length && !a.effects.length && !a.cost.length && a.ruleModifiers.length===1 &&
    m?.rule==='attack.currentPower' && m.operation==='add' && m.value===3 && exactKeys(m,['rule','operation','value','scope']) &&
    exactKeys(scope,['controller','cardType','attribute']) && scope?.controller==='self' && scope.cardType==='basic_attack' &&
    matchesRuleFields(scope,{attribute:'迅捷'}) && exactKeys(a.limit,[]) && semanticMeta(a);
}
export function isKuzukiPurge(a:AuthoringAbility):boolean {
  const zones=['hand','deck','discard'];
  return a.id===KUZUKI_PURGE && a.kind==='forced_trigger' && a.activation.trigger==='after_master_ascension_unlocked' &&
    exactKeys(a.activation,['trigger']) && a.conditions.length===3 &&
    a.conditions[0]?.type==='source_owned' && exactKeys(a.conditions[0],['type']) &&
    a.conditions[1]?.type==='event_source_card_is_source' && exactKeys(a.conditions[1],['type']) &&
    a.conditions[2]?.type==='source_card_in_zone' && a.conditions[2].zone==='skill' && exactKeys(a.conditions[2],['type','zone']) &&
    a.targets.length===3 && a.effects.length===3 && !a.cost.length && !a.ruleModifiers.length &&
    zones.every((zone,i)=>{
      const t=a.targets[i]!, e=a.effects[i]!, sc=t.scope as RuleNode, count=t.count as RuleNode, constraints=t.constraints as RuleNode[];
      return exactKeys(t,['id','type','selection','scope','constraints','count']) && t.id==='magic_'+zone &&
        t.type==='card_instance' && t.selection==='all' && exactKeys(sc,['zone','owner','controller']) &&
        sc.zone===zone && sc.owner==='controller' && sc.controller==='self' &&
        exactKeys(count,['min','max']) && count.min===0 && count.max===1000000 &&
        constraints.length===1 && exactKeys(constraints[0],['type','attribute']) &&
        constraints[0]!.type==='has_attribute' && matchesRuleFields(constraints[0]!,{attribute:'魔术'}) &&
        exactKeys(e,['type','target','to']) && e.type==='move_card' && e.target===t.id &&
        exactKeys(e.to,['zone']) && (e.to as {zone:string}).zone==='removed_from_game';
    }) && exactKeys(a.limit,['type','uses','scope']) && a.limit.type==='per_game' && a.limit.uses===1 &&
    a.limit.scope==='this_card' && exactKeys(a.lifecycle,[]) && semanticMeta(a);
}
/** Exact printed identity; effective color, power, and cost live in card state, never this check. */
export function isPrintedKuzukiSnake(source:ExecutableCardDefinition|undefined):boolean {
  const attrs=source?.cardFace.attributes;
  return !!source && source.id===KUZUKI_SNAKE && source.ownerId===KUZUKI_MASTER && source.cardType==='master_deck_card' &&
    source.playKind==='attack' && source.initialZone===undefined && source.cardFace.cost===0 && source.cardFace.basePower===5 &&
    Array.isArray(attrs) && attrs.length===2 && JSON.stringify([...attrs].sort())===JSON.stringify(['力量','迅捷'].sort());
}
export function validKuzukiGrantDefinitions(source:ExecutableCardDefinition, cards:Record<string,ExecutableCardDefinition>):boolean {
  if(source.id===KUZUKI_SNAKE) return isPrintedKuzukiSnake(source) &&
    source.abilities.length===1 && isKuzukiHandGrant(source.abilities[0]!) &&
    !!cards[KUZUKI_ASC]?.abilities.some(isKuzukiGrantPolicy);
  if(source.id===KUZUKI_ASC) return source.ownerId===KUZUKI_MASTER && isInnateMasterAbilityDefinition(source) &&
    source.initialPlacement==='outside_game' && source.ascensionSkill===true &&
    source.abilities.length===3 && source.abilities.some(isKuzukiGrantPolicy) && source.abilities.some(isKuzukiPurge) &&
    source.abilities.some(isKuzukiQuick);
  return !source.abilities.some(isKuzukiHandGrantCandidate);
}
