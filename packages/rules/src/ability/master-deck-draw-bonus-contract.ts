import type {AuthoringAbility,ExecutableCardDefinition} from './types';
import {acceptedOwnerDeckGrant,sameOwnerDeckGrantValue as exact} from './owner-deck-grant';
export const DRAW_BONUS='draw_one_more_when_self_drawn';
export function drawBonusShape(a:AuthoringAbility|undefined):boolean{
 return !!a&&a.kind==='passive'&&exact(a.activation,{trigger:'while_active'})&&exact(a.effects,[{type:DRAW_BONUS}])&&
  exact(a.conditions,[])&&exact(a.targets,[])&&exact(a.cost,[])&&exact(a.ruleModifiers,[])&&exact(a.creates,[])&&
  exact(a.lifecycle,{})&&exact(a.limit,{})&&exact(a.visibility,{})&&exact(a.responseWindow,{order:'turn_order',passBehavior:'decline_this_window'})&&
  exact(a.execution,{mode:'automatic',allowedOperations:[]})&&a.sourceEligibility===undefined&&a.bindings===undefined;
}
export function acceptedDrawBonus(a:AuthoringAbility,d:ExecutableCardDefinition,cards:Record<string,ExecutableCardDefinition>):boolean{
 return a.effects[0]?.type===DRAW_BONUS&&drawBonusShape(a)&&d.mode==='automatic'&&d.ownerId?.startsWith('master.')===true&&
  exact([d.cardType,d.playKind,d.initialZone,d.destinationZone,d.cardFace.cost,d.cardFace.basePower],['master_deck_card','attack',undefined,'attack_area',2,0])&&
  Object.values(cards).some(source=>source.ownerId===d.ownerId&&source.abilities.some(a=>a.effects[4]?.cardId===d.id&&acceptedOwnerDeckGrant(a,source,cards)));
}
export function hasDrawBonusMarker(a:unknown):boolean{if(!a||typeof a!=='object')return false;if(Array.isArray(a))return a.some(hasDrawBonusMarker);const o=a as Record<string,unknown>;return o.type===DRAW_BONUS||Object.values(o).some(hasDrawBonusMarker);}
