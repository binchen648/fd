import type { GameState } from '../schema/game';
import type { FixedResourceCost } from './fixed-resource-costs';

export const FOUNDER_CARD='master.zouken.skill.s3';
export function hasFounder(s:GameState,id:string):boolean{
 const p=s.players.find(p=>p.id===id&&p.status==='active');
 if(p?.masterCardId!=='master.zouken') return false;
 const r=s.abilityRuntime;
 return !!r && s.cards.some(c=>c.definitionId===FOUNDER_CARD&&c.ownerPlayerId===id&&c.controllerPlayerId===id&&
   ['skill','field','attack_area'].includes(c.zone)&&r.cardState[c.instanceId]?.faceDown!==true&&
   r.pack.cards[c.definitionId]?.abilities.some(a=>a.id==='zouken.founder'&&a.kind==='passive'&&a.execution.mode==='automatic'&&
     a.effects.length===1&&a.effects[0]?.type==='record_master_directive'&&a.effects[0].directive==='zouken_founder'));
}
/** Translate the classified cost only, never a negative effect or ordinary command spell. */
export function resolvedSealCosts(s:GameState,id:string,sourceId:string,costs:FixedResourceCost[]|undefined):FixedResourceCost[]|undefined{
 if(!costs||!costs.some(c=>c.resource==='command_seals')||!hasFounder(s,id))return costs;
 const source=s.cards.find(c=>c.instanceId===sourceId);
 if(!source||s.abilityRuntime?.pack.cards[source.definitionId]?.cardType==='command_spell') return costs;
 const plan=costs.map(c=>c.resource==='command_seals'?{resource:'mana' as const,amount:c.amount*4,nominalSeals:c.amount}:c);
 return plan.every(c=>Number.isSafeInteger(c.amount))?plan:undefined;
}
