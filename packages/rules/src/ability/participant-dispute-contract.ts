import type {AuthoringAbility,ExecutableCardDefinition} from './types';
import {sameOwnerDeckGrantValue as exactParticipantValue} from './owner-deck-grant';
import {acceptedDrawBonus} from './master-deck-draw-bonus-contract';
export const PARTICIPANT_DISPUTE_EFFECT='participant_self_defeat_dispute';
export function participantDisputeProducer(a:AuthoringAbility|undefined):boolean {
  return !!a&&a.kind==='passive'&&exactParticipantValue(a.activation,{trigger:'while_active'})&&
    exactParticipantValue(a.effects,[{type:'participant_self_defeat_dispute',minimumHandCount:3,victoryPointLoss:6,sealPayment:1}])&&
    exactParticipantValue(a.conditions,[])&&exactParticipantValue(a.targets,[])&&exactParticipantValue(a.cost,[])&&exactParticipantValue(a.ruleModifiers,[])&&exactParticipantValue(a.creates,[])&&
    exactParticipantValue(a.lifecycle,{})&&exactParticipantValue(a.limit,{})&&exactParticipantValue(a.visibility,{})&&
    exactParticipantValue(a.responseWindow,{order:'turn_order',passBehavior:'decline_this_window'})&&exactParticipantValue(a.execution,{mode:'automatic',allowedOperations:[]})&&
    a.sourceEligibility===undefined&&a.bindings===undefined;
}
export function containsParticipantDispute(v:unknown):boolean {if(!v||typeof v!=='object')return false;if(Array.isArray(v))return v.some(containsParticipantDispute);const o=v as Record<string,unknown>;return o.type===PARTICIPANT_DISPUTE_EFFECT||Object.values(o).some(containsParticipantDispute);}
export function acceptedParticipantDisputeDefinition(a:AuthoringAbility,d:ExecutableCardDefinition,cards:Record<string,ExecutableCardDefinition>):boolean {
 return a.effects[0]?.type===PARTICIPANT_DISPUTE_EFFECT&&participantDisputeProducer(a)&&d.abilities.some(x=>acceptedDrawBonus(x,d,cards));
}