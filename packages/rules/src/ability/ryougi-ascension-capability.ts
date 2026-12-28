import type { AuthoringAbility, AuthoringCard, RuleNode } from './types';
import { isInnateMasterAbilityAuthoringCard } from './native-master-contracts';

export const RYOUGI_ASCENSION='master.shiki-ryougi.skill.ascension';
export const RYOUGI_ASCENSION_ABILITY='ryougi.ascension.garden';
export const RYOUGI_ASCENSION_MARKER='ryougi_ascension_agility_power_and_bottom_discard';
export const RYOUGI_GRANTED_DISCARD='ryougi.ascension.granted-discard';
export const RYOUGI_DISCARD_EFFECT='ryougi_ascension_discard_deck_bottom';
export const RYOUGI_DISCARD_PLAYER='ryougi-bottom-player';

const row=(v:unknown):RuleNode|undefined=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as RuleNode:undefined;
const exact=(v:unknown,keys:string[])=>!!row(v)&&Object.keys(v as RuleNode).length===keys.length&&keys.every(key=>Object.prototype.hasOwnProperty.call(v,key));
const emptyArray=(v:unknown)=>v===undefined||Array.isArray(v)&&v.length===0;
const emptyObject=(v:unknown)=>v===undefined||exact(v,[]);
export function isRyougiAscensionCandidate(value:unknown):boolean {
  if(Array.isArray(value))return value.some(isRyougiAscensionCandidate);
  const v=row(value);return !!v&&(v.id===RYOUGI_ASCENSION_ABILITY||v.type===RYOUGI_ASCENSION_MARKER||v.id===RYOUGI_GRANTED_DISCARD||v.type===RYOUGI_DISCARD_EFFECT||Object.values(v).some(isRyougiAscensionCandidate));
}
export function isAcceptedRyougiAscensionAbility(value:unknown,id:string|undefined):boolean {
  const a=row(value),ex=row(a?.execution),activation=row(a?.activation),effects=Array.isArray(a?.effects)?a.effects:[];
  return id===RYOUGI_ASCENSION&&a?.id===RYOUGI_ASCENSION_ABILITY&&a.kind==='passive'&&
    exact(activation,['trigger'])&&activation?.trigger==='while_active'&&effects.length===1&&
    exact(effects[0],['type'])&&row(effects[0])?.type===RYOUGI_ASCENSION_MARKER&&
    ['conditions','targets','cost','creates','ruleModifiers','markers','bindings'].every(k=>emptyArray(a[k]))&&
    ['lifecycle','limit','visibility'].every(k=>emptyObject(a[k]))&&
    (emptyObject(a.responseWindow)||exact(a.responseWindow,['order','passBehavior'])&&row(a.responseWindow)?.order==='turn_order'&&row(a.responseWindow)?.passBehavior==='decline_this_window')&&
    ex?.mode==='automatic'&&emptyArray(ex.allowedOperations)&&emptyArray(ex.hostOps)&&a.sourceEligibility===undefined&&a.copies===undefined&&a.transforms===undefined;
}
export function isAcceptedRyougiAscensionCard(value:unknown):boolean {
  const c=row(value);
  return c?.id===RYOUGI_ASCENSION&&isInnateMasterAbilityAuthoringCard(c as unknown as AuthoringCard)&&c.initialPlacement==='outside_game'&&c.ascensionSkill===true&&
    exact(c.owner,['type','id'])&&row(c.owner)?.type==='master'&&row(c.owner)?.id==='master.shiki-ryougi'&&
    emptyObject(c.cardFace)&&
    emptyArray(c.playRequirements)&&c.additionalPlay===undefined&&Array.isArray(c.abilities)&&c.abilities.length===1&&
    isAcceptedRyougiAscensionAbility(c.abilities[0],RYOUGI_ASCENSION);
}
/** A granted ability, never accepted as independently authored on another card. */
export function ryougiGrantedDiscardAbility():AuthoringAbility {
  return {id:RYOUGI_GRANTED_DISCARD,kind:'phase_action',printedClause:'空之境界：战斗阶段，弃置一张你战斗中的一名玩家牌堆底的牌。',
    activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},
    conditions:[],targets:[{id:RYOUGI_DISCARD_PLAYER,type:'player',count:{min:1,max:1}}],cost:[],
    effects:[{type:RYOUGI_DISCARD_EFFECT,target:RYOUGI_DISCARD_PLAYER}],creates:[],ruleModifiers:[],lifecycle:{},
    responseWindow:{order:'turn_order',passBehavior:'decline_this_window'},limit:{type:'per_round',uses:1,scope:'this_card'},visibility:{},
    execution:{mode:'automatic',allowedOperations:[]}};
}
