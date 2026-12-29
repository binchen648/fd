import type {AuthoringAbility} from './types';
import {sameOwnerDeckGrantValue as exact} from './owner-deck-grant';
export const ROCHE_ASCENSION='master.roche.skill.ascension';
export const ROCHE_ASCENSION_ABILITY='roche.ascension.sublime-sacrifice';
export const ROCHE_ASCENSION_EFFECT='roche_ascension_transform';
export const ROCHE_BETRAYAL='master.roche.skill.s2';
export const ROCHE_DISPUTE_ABILITY='roche.betrayal.dispute';
export const ROCHE_LOST_SKILLS=['master.roche.skill.s1','master.roche.skill.s1a'] as const;
export function containsRocheAscensionNode(v:unknown):boolean {
 if(!v||typeof v!=='object')return false;if(Array.isArray(v))return v.some(containsRocheAscensionNode);const o=v as Record<string,unknown>;return o.type===ROCHE_ASCENSION_EFFECT||Object.values(o).some(containsRocheAscensionNode);
}
export function acceptsRocheAscension(id:string,a:AuthoringAbility):boolean {
 return id===ROCHE_ASCENSION&&a.id===ROCHE_ASCENSION_ABILITY&&a.kind==='forced_trigger'&&exact(a.activation,{trigger:'after_master_ascension_unlocked'})&&exact(a.effects,[{type:ROCHE_ASCENSION_EFFECT}])&&exact(a.conditions,[])&&exact(a.targets,[])&&exact(a.cost,[])&&exact(a.ruleModifiers,[])&&exact(a.creates,[])&&exact(a.lifecycle,{})&&exact(a.limit,{})&&exact(a.visibility,{})&&exact(a.execution,{mode:'automatic',allowedOperations:[]})&&a.sourceEligibility===undefined&&a.bindings===undefined&&Object.keys(a.responseWindow).every(k=>k==='order'&&a.responseWindow.order==='turn_order'||k==='passBehavior'&&a.responseWindow.passBehavior==='decline_this_window');
}