import type { AuthoringAbility, ExecutableCardDefinition } from './types';
import { isRedSkillCard } from './skill-copy-stance';
import { sameOwnerDeckGrantValue as exact } from './owner-deck-grant';

export const SHIFT_REFILL='ordinary_refill_at_global_action_start';
export const LIVE_PUBLIC_HAND='reveal_controller_hand_while_source_live';
const markers=new Set([SHIFT_REFILL,LIVE_PUBLIC_HAND]);
export function containsShiftedRefillNode(value:unknown):boolean {
 if(!value||typeof value!=='object')return false;
 if(Array.isArray(value))return value.some(containsShiftedRefillNode);
 const r=value as Record<string,unknown>;
 return markers.has(String(r.type))||Object.values(r).some(containsShiftedRefillNode);
}
export function shiftedRefillShape(a:AuthoringAbility|undefined):boolean {
 return !!a && a.kind==='passive' && exact(a.activation,{trigger:'while_active'}) &&
  exact(a.effects,[{type:SHIFT_REFILL},{type:LIVE_PUBLIC_HAND}]) && exact(a.conditions,[])&&exact(a.targets,[])&&exact(a.cost,[])&&
  exact(a.ruleModifiers,[])&&exact(a.creates,[])&&exact(a.lifecycle,{})&&exact(a.limit,{})&&exact(a.visibility,{})&&
  exact(a.responseWindow,{order:'turn_order',passBehavior:'decline_this_window'})&&
  exact(a.execution,{mode:'automatic',allowedOperations:[]})&&a.bindings===undefined&&a.sourceEligibility===undefined;
}
export function acceptedShiftedRefillDefinition(a:AuthoringAbility,def:ExecutableCardDefinition|undefined):boolean {
 return a.effects[0]?.type===SHIFT_REFILL && !!def && !!def.ownerId?.startsWith('master.') && def.mode==='automatic' &&
  exact({cardType:def.cardType,playKind:def.playKind,timing:def.playTiming.mode,zone:def.initialZone,destination:def.destinationZone},
    {cardType:'master_skill',playKind:'ability_only',timing:'ability_only',zone:'skill',destination:'field'}) &&
  !isRedSkillCard(def)&&shiftedRefillShape(a);
}
