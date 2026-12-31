import type { AuthoringAbility } from './types';
import { sameOwnerDeckGrantValue as exact } from './owner-deck-grant';
export const JULIUS_AGING_SOURCE='master.julius.skill.s1a';
export const JULIUS_AGING='julius.rapid-aging';
export const JULIUS_AGING_EFFECT='julius_rapid_aging';
export const JULIUS_AGING_MODE='julius-aging-mode';
export const JULIUS_AGING_REMOVE='julius-aging-remove';
export const JULIUS_AGING_RANDOM='julius-aging-random';
export const JULIUS_AGING_DISCARD='julius-aging-discard';
export const JULIUS_AGING_TARGETS=[{id:JULIUS_AGING_MODE,type:'choice',options:[
 {id:JULIUS_AGING_REMOVE,label:'移除弃牌堆两张牌'},{id:JULIUS_AGING_RANDOM,label:'随机弃置一张手牌'}],count:{min:1,max:1}},
 {id:JULIUS_AGING_DISCARD,type:'card_instance',scope:{zone:'discard',owner:'controller',controller:'self'},count:{min:2,max:2}}];
export function isJuliusAgingCandidate(a:AuthoringAbility):boolean {
 return a.id===JULIUS_AGING||a.effects.some(e=>e.type===JULIUS_AGING_EFFECT);
}
export function isJuliusAgingAbility(a:AuthoringAbility,definitionId:string):boolean {
 return definitionId===JULIUS_AGING_SOURCE&&a.id===JULIUS_AGING&&a.kind==='forced_trigger'&&exact(a.activation,{trigger:'round_end'})&&
 exact(a.targets,JULIUS_AGING_TARGETS)&&exact(a.effects,[{type:JULIUS_AGING_EFFECT}])&&
 !a.conditions.length&&!a.cost.length&&!a.ruleModifiers.length&&!a.creates.length&&exact(a.lifecycle,{})&&exact(a.limit,{})&&
 exact(a.visibility,{})&&exact(a.responseWindow,{order:'turn_order',passBehavior:'decline_this_window'})&&exact(a.execution,{mode:'automatic',allowedOperations:[]})&&a.bindings===undefined&&a.sourceEligibility===undefined;
}
