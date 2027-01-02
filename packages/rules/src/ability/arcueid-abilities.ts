import type {GameState} from '../schema/game';
import type {CardInstance} from '../schema/card';
import type {SafeEvent} from './types';
import {isActiveAbilitySource} from '../core/card-source-state';
import {isAcceptedMasterAscensionUnlockAbility} from './master-ascension-unlock-capability';
import {nativeRoundAttempt} from './round-attempt-event';
import {doHasProcessedEvent,processedKeysWithPrefix} from '../do-incremental-capture';
import {trustedBattleOutcome} from './trusted-battle-outcome';
import {ARCUEID_MASTER,ARCUEID_ANCESTOR,ARCUEID_FANTASY,ARCUEID_BLOOD,ARCUEID_CASTLE,ARCUEID_MOON,ARCUEID_DECLARE,ARCUEID_RESPONSE,isArcueidAbility} from './arcueid-contract';

export const ARCUEID_GRANTED='arcueid_fantasy_granted',ARCUEID_MOON_USED='arcueid_moon_committed',ARCUEID_DECLARED='arcueid_fantasy_declared',ARCUEID_CLOSED='arcueid_fantasy_closed',ARCUEID_DRAWN='arcueid_fantasy_drawn',ARCUEID_FINISHED='arcueid_fantasy_finished',ARCUEID_DECLINED='arcueid_fantasy_declined',ARCUEID_BLOOD_ENDED='arcueid_blood_ended',ARCUEID_BLOOD_LOSS='arcueid_blood_loss';
const nativeIds=[ARCUEID_ANCESTOR,ARCUEID_MOON,ARCUEID_FANTASY,ARCUEID_BLOOD];
const declarationWitnessPrefix='arcueid-fantasy-declared:';
export function arcueidDeclarationWitness(e:SafeEvent):string{return declarationWitnessPrefix+JSON.stringify([e.playerId,e.sourceCardId,e.roundNumber,e.details?.attempt,e.triggerEventId]);}
export function arcueidPhysical(s:GameState,actor:string,def:string):CardInstance|undefined{
 if(!s.players.some(p=>p.id===actor&&p.masterCardId===ARCUEID_MASTER))return;
 const r=s.abilityRuntime;if(!r||!r.pack.cards[def]?.abilities.some(a=>isArcueidAbility(a,def)))return;
 if(nativeIds.includes(def))return s.cards.find(c=>c.definitionId===def&&c.instanceId===actor+'-'+def&&!c.generatedBy&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor);
 if(def!==ARCUEID_CASTLE)return;
 return s.cards.find(c=>c.definitionId===def&&c.instanceId==='master-ascension:'+actor+':'+def&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&!!c.generatedBy&&
   r.events.some(e=>e.type==='card_created'&&e.cardInstanceId===c.instanceId&&e.playerId===actor&&e.sourceCardId===c.generatedBy&&e.toZone==='skill'&&e.movedCount===1&&
   s.cards.some(p=>p.instanceId===c.generatedBy&&p.ownerPlayerId===actor&&r.pack.cards[p.definitionId]?.abilities.some(a=>a.id===e.abilityId&&isAcceptedMasterAscensionUnlockAbility(a)))));
}
export function arcueidSource(s:GameState,actor:string,def:string):CardInstance|undefined{
 const c=arcueidPhysical(s,actor,def);
 return c&&!s.abilityRuntime?.preventEffects&&s.players.some(p=>p.id===actor&&p.status==='active')&&isActiveAbilitySource(s,c.instanceId)?c:undefined;
}
export function arcueidCurrentDeclaration(s:GameState,actor:string):SafeEvent|undefined{
 const r=s.abilityRuntime,c=arcueidSource(s,actor,ARCUEID_FANTASY);if(!r||!c)return;
 const row=r.events.filter(e=>e.type===ARCUEID_DECLARED&&e.playerId===actor&&e.sourceCardId===c.instanceId&&e.abilityId===ARCUEID_DECLARE&&e.roundNumber===s.round.roundNumber&&e.details?.attempt===String(nativeRoundAttempt(s))).slice(-1)[0];
 if(!row||!row.triggerEventId||!doHasProcessedEvent(r.processedEvents,arcueidDeclarationWitness(row)))return;
 const acquired=r.events.filter(e=>[ARCUEID_GRANTED,ARCUEID_MOON_USED].includes(e.type)&&e.playerId===actor).slice(-1)[0];
 return acquired&&r.events.indexOf(acquired)<r.events.indexOf(row)?row:undefined;
}
export function arcueidBloodMultiplier(s:GameState,actor:string):number{
 const r=s.abilityRuntime,c=arcueidSource(s,actor,ARCUEID_BLOOD);if(!r||!c)return 0;
 const moon=r.events.filter(e=>e.type===ARCUEID_MOON_USED&&e.playerId===actor).slice(-1)[0],end=r.events.filter(e=>e.type===ARCUEID_BLOOD_ENDED&&e.playerId===actor).slice(-1)[0];
 if(!moon||end&&r.events.indexOf(end)>r.events.indexOf(moon))return 0;
 return arcueidSource(s,actor,ARCUEID_CASTLE)?2:1;
}
export function arcueidStepRows(s:GameState,actor:string):SafeEvent[]{
 const decl=arcueidCurrentDeclaration(s,actor);return decl?s.abilityRuntime!.events.filter(e=>e.type===ARCUEID_CLOSED&&e.playerId===actor&&e.sourceCardId===decl.sourceCardId&&e.abilityId===ARCUEID_RESPONSE&&e.details?.declaration===decl.triggerEventId):[];
}
export function arcueidCurrentStep(s:GameState,actor:string):SafeEvent|undefined{
 const rows=arcueidStepRows(s,actor),r=s.abilityRuntime;if(!r||!rows.length)return;
 const row=rows[rows.length-1]!;
 return r.events.some(e=>e.type===ARCUEID_FINISHED&&e.triggerEventId===row.triggerEventId)?undefined:row;
}
export function arcueidDrawParent(s:GameState,actor:string,source:string,sourceAbility:string,recipient:string|undefined,parent:string|undefined,historicalRound?:number):boolean{
 const r=s.abilityRuntime,f=arcueidPhysical(s,actor,ARCUEID_FANTASY);
 if(!r||!f||f.instanceId!==source||sourceAbility!==ARCUEID_RESPONSE||!recipient||!parent)return false;
 const row=r.events.find(e=>e.type===ARCUEID_CLOSED&&e.triggerEventId===parent&&e.playerId===actor&&e.sourceCardId===source&&e.abilityId===sourceAbility&&e.details?.recipient===recipient);
 if(!row||!row.cardInstanceId||row.roundNumber!==(historicalRound??s.round.roundNumber))return false;
 const eventIndex=r.events.indexOf(row);
 const d=r.events.find(e=>e.type===ARCUEID_DECLARED&&e.triggerEventId===row.details?.declaration&&e.playerId===actor&&e.sourceCardId===source&&e.roundNumber===row.roundNumber&&e.details?.attempt===row.details?.attempt);
 if(!d||r.events.indexOf(d)>=eventIndex||nativeRoundAttempt(s,row.roundNumber,eventIndex)!==Number(row.details?.attempt)||!r.events.some((e,i)=>i<eventIndex&&i>r.events.indexOf(d)&&e.type==='attack_closed'&&e.sourceCardId===row.cardInstanceId&&e.playerId===recipient&&e.abilityId===ARCUEID_RESPONSE))return false;
 return historicalRound!==undefined||s.round.activePhase==='battle'&&arcueidCurrentStep(s,actor)===row;
}
/** A committed close can lack its terminal receipt only at the exact still-open draw continuation. */
function authenticUnfinishedFantasy(s:GameState,actor:string,step:SafeEvent):boolean {
 const r=s.abilityRuntime;if(!r||!step.triggerEventId||!step.sourceCardId||!step.details?.recipient||
   s.round.activePhase!=='battle'||arcueidCurrentStep(s,actor)!==step)return false;
 const recipient=step.details.recipient,d=r.pendingDecision,m=d?.interaction;
 if(d&&m&&(m.kind==='participant_dispute_v1'||m.kind==='automatic_recycle_keep_v1')){
   const chain=m.drawChain;
   if(chain?.operation==='arcueid_fantasy_draw'&&chain.parentTransactionId===step.triggerEventId&&chain.drawingPlayerId===recipient&&
      d.context.controllerId===actor&&d.context.sourceCardId===step.sourceCardId&&d.context.abilityId===ARCUEID_RESPONSE)return true;
 }
 // The common draw route may stop for a real Volumen draw response before resuming the same Fantasy step.
 const draw=r.events.filter(e=>e.type==='ordinary_draw_chain_committed'&&e.details?.operation==='arcueid_fantasy_draw'&&e.details?.parentTransactionId===step.triggerEventId&&e.sourceCardId===step.sourceCardId&&e.abilityId===ARCUEID_RESPONSE&&e.playerId===recipient).slice(-1)[0];
 if(!draw?.cardInstanceId)return false;
 const event=[d?.context.event,...r.responseWindows.map(w=>w.event)].find(e=>e?.type==='kayneth_volumen_servant_draw'&&e.playerId===recipient&&e.sourceCardId===draw.cardInstanceId);
 return !!event&&r.events.some(e=>e.type===event.type&&e.triggerEventId===event.id&&e.cardInstanceId===draw.cardInstanceId&&e.playerId===recipient&&r.events.indexOf(e)>r.events.indexOf(draw));
}
export function validArcueidHistory(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 const owners=s.players.filter(p=>p.masterCardId===ARCUEID_MASTER);
 const proofs=r.events.filter(e=>e.type===ARCUEID_DECLARED).map(arcueidDeclarationWitness);
 const witnesses=processedKeysWithPrefix(r.processedEvents,declarationWitnessPrefix);if(new Set(proofs).size!==proofs.length||proofs.length!==witnesses.length||proofs.some(key=>!witnesses.includes(key)))return false;
 for(const p of owners){
   const f=arcueidPhysical(s,p.id,ARCUEID_FANTASY),b=arcueidPhysical(s,p.id,ARCUEID_BLOOD);
   if(!f||!b||s.cards.filter(c=>c.definitionId===ARCUEID_FANTASY&&c.ownerPlayerId===p.id&&!c.generatedBy).length!==1||s.cards.filter(c=>c.definitionId===ARCUEID_BLOOD&&c.ownerPlayerId===p.id&&!c.generatedBy).length!==1)return false;
   const grant=r.events.filter(e=>e.type===ARCUEID_GRANTED&&e.playerId===p.id);if(grant.length>1)return false;
   if(grant.length===0&&(f.zone!=='outside_game'||b.zone!=='outside_game'))return false;
   let obtained=false,used=false,blood=false;const declIds=new Set<string>(),steps=new Map<string,number>(),finished=new Set<string>();
   for(const [index,e] of r.events.entries()){
     if(e.playerId!==p.id||![ARCUEID_GRANTED,ARCUEID_MOON_USED,ARCUEID_DECLARED,ARCUEID_CLOSED,ARCUEID_DRAWN,ARCUEID_FINISHED,ARCUEID_DECLINED,ARCUEID_BLOOD_ENDED,ARCUEID_BLOOD_LOSS].includes(e.type))continue;
     if(!e.roundNumber||e.roundNumber>s.round.roundNumber)return false;
     if(e.type===ARCUEID_GRANTED){if(obtained||e.sourceCardId!==p.id+'-'+ARCUEID_ANCESTOR||e.cardInstanceId!==f.instanceId||e.triggerEventId!=='match-session-game-start')return false;obtained=true;}
     else if(e.type===ARCUEID_MOON_USED){if(!obtained||e.sourceCardId!==p.id+'-'+ARCUEID_MOON||e.cardInstanceId!==b.instanceId||Number(e.details?.attempt)!==nativeRoundAttempt(s,e.roundNumber,index))return false;used=false;blood=true;}
     else if(e.type===ARCUEID_BLOOD_ENDED){if(!blood||e.sourceCardId!==b.instanceId||!e.resultId||!e.triggerEventId||!e.battleId||!e.battlePhaseResolutionId||!e.battlefieldId||!trustedBattleOutcome(s,{type:'after_controller_wins_battle',id:e.triggerEventId,playerId:p.id,resultId:e.resultId,battleId:e.battleId,battlePhaseResolutionId:e.battlePhaseResolutionId,battlefieldId:e.battlefieldId},p.id,'win'))return false;blood=false;}
     else if(e.type===ARCUEID_BLOOD_LOSS){if(!blood||e.sourceCardId!==b.instanceId||e.abilityId!=='arcueid.blood-loss'||e.resource!=='victory_points'||typeof e.before!=='number'||e.after!==Math.max(0,e.before-2)||e.delta!==e.after-e.before||r.events.slice(0,index).some(q=>q.type===ARCUEID_BLOOD_LOSS&&q.playerId===p.id&&q.roundNumber===e.roundNumber))return false;}
     else if(e.type===ARCUEID_DECLARED){if(!obtained||used||blood||!e.triggerEventId||declIds.has(e.triggerEventId)||e.sourceCardId!==f.instanceId||e.abilityId!==ARCUEID_DECLARE||Number(e.details?.attempt)!==nativeRoundAttempt(s,e.roundNumber,index))return false;used=true;declIds.add(e.triggerEventId);}
     else if(e.type===ARCUEID_CLOSED){const d=e.details?.declaration;if(!d||!declIds.has(d)||!e.triggerEventId||!arcueidDrawParent(s,p.id,f.instanceId,ARCUEID_RESPONSE,e.details?.recipient,e.triggerEventId,e.roundNumber))return false;const n=(steps.get(d)??0)+1;if(n>2||e.details?.step!==String(n))return false;steps.set(d,n);}
     else if(e.type===ARCUEID_DRAWN){if(!e.triggerEventId||finished.has(e.triggerEventId)||!r.events.slice(0,index).some(q=>q.type===ARCUEID_CLOSED&&q.triggerEventId===e.triggerEventId&&q.playerId===p.id))return false;}
     else if(e.type===ARCUEID_DECLINED){if(!e.triggerEventId||!declIds.has(e.triggerEventId)||r.events.slice(0,index).some(q=>q.type===ARCUEID_DECLINED&&q.triggerEventId===e.triggerEventId))return false;}
     else if(e.type===ARCUEID_FINISHED){if(!e.triggerEventId||finished.has(e.triggerEventId)||!r.events.slice(0,index).some(q=>q.type===ARCUEID_CLOSED&&q.triggerEventId===e.triggerEventId&&q.playerId===p.id))return false;finished.add(e.triggerEventId);}
   }
   const unfinished=r.events.filter(e=>e.type===ARCUEID_CLOSED&&e.playerId===p.id&&!finished.has(e.triggerEventId??''));
   if(unfinished.length>1||unfinished.some(step=>!authenticUnfinishedFantasy(s,p.id,step)))return false;
   if(blood!==(b.zone==='skill'))return false;
 }
 return r.events.filter(e=>[ARCUEID_GRANTED,ARCUEID_MOON_USED,ARCUEID_DECLARED,ARCUEID_CLOSED,ARCUEID_DRAWN,ARCUEID_FINISHED,ARCUEID_DECLINED,ARCUEID_BLOOD_ENDED,ARCUEID_BLOOD_LOSS].includes(e.type)).every(e=>owners.some(p=>p.id===e.playerId));
}
