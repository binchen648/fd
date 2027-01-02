import type {GameState} from '../schema/game';
import type {CardInstance} from '../schema/card';
import type {SafeEvent} from './types';
import type {VictoryPointCommit} from '../core/victory-point-transaction';
import {isActiveAbilitySource} from '../core/card-source-state';
import {appendProcessedKey,cloneDoExecutionRuntime,doEventsOfType,doHasProcessedEvent,processedKeysWithPrefix} from '../do-incremental-capture';
import {TOHNO_MASTER,TOHNO_SOURCE,TOHNO_INVASION,TOHNO_DEMON,TOHNO_SERPENT,TOHNO_ASCENSION,TOHNO_CONTROL,TOHNO_SURGE,TOHNO_REGRET,isTohnoAbility} from './shiki-tohno-contract';
import {SLEEP_EVENT_AWARD,VAST_OCEAN} from './event-reward-routing';

const VP='tohno_vp_observed',FORM='tohno_form_committed',PREFIX='tohno-vp-proof:';
type Form='demon'|'serpent';
export function tohnoSource(s:GameState,actor:string,definition:string,ability:string):CardInstance|undefined{
 const r=s.abilityRuntime;
 if(!r||r.preventEffects||!s.players.some(p=>p.id===actor&&p.masterCardId===TOHNO_MASTER&&p.status==='active'))return;
 const src=s.cards.find(c=>c.instanceId===actor+'-'+definition&&c.definitionId===definition&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor);
 return src&&isActiveAbilitySource(s,src.instanceId)&&r.pack.cards[definition]?.abilities.some(a=>a.id===ability&&isTohnoAbility(a,definition))?src:undefined;
}
export function tohnoForm(s:GameState,actor:string):Form|undefined{
 const found=doEventsOfType(s.abilityRuntime?.events??[],FORM).find(e=>e.playerId===actor);
 return found?.details?.form==='demon'?'demon':found?.details?.form==='serpent'?'serpent':undefined;
}
export function tohnoRights(s:GameState,actor:string):number{
 return doEventsOfType(s.abilityRuntime?.events??[],VP).filter(e=>e.playerId===actor).reduce((sum,e)=>sum+Number(e.details?.rightsDelta??0),0);
}
function vpMarker(e:SafeEvent):string{return PREFIX+JSON.stringify([e.playerId,e.sourceCardId,e.abilityId,e.roundNumber,e.triggerEventId,e.before,e.after,e.delta,e.details]);}
function publicRuleReward(s:GameState,input:VictoryPointCommit):boolean {
 if(input.semantic!=='rule'||!input.sourceCardId||!input.abilityId||/steal|transfer|command.spell|refund/.test(input.abilityId))return false;
 return s.eventPlacements.some(p=>(p.ruleInstanceId===input.sourceCardId||p.eventCardId===input.sourceCardId)&&p.visibility.scope==='public')||
   s.currentSituationCardId===input.sourceCardId;
}
function qualifyingScore(s:GameState,input:VictoryPointCommit):boolean{
 if(input.semantic==='score'){
   const reason=input.details?.tohnoScoringLabel;
   if(reason)return reason==='recon.scout'||reason==='location.scout'||reason==='location.reward'||reason===SLEEP_EVENT_AWARD||reason===VAST_OCEAN+'.sole_winner_bonus'||s.map.locations.some(l=>[l.id+'.vp',l.id+'.competition',l.id+'.location'].includes(reason));
   return input.eventType==='recon_reward_scored'; // independent Akasha bonus is a different receipt
 }
 return publicRuleReward(s,input);
}
/** Scoring drafts may not mutate the actual room; fork only when this role exists. */
export function forkTohnoScoringState(s:GameState):void{
 const r=s.abilityRuntime;if(!r||!s.players.some(p=>p.masterCardId===TOHNO_MASTER))return;
 s.cards=s.cards.map(c=>({...c,visibility:{...c.visibility}}));
 s.abilityRuntime=cloneDoExecutionRuntime(r)??{...r,events:[...r.events],processedEvents:[...r.processedEvents],cardState:{...r.cardState}};
}
export function observeTohnoVp(s:GameState,input:VictoryPointCommit,proof:{before:number;after:number;delta:number}):void{
 const r=s.abilityRuntime,actor=input.playerId;
 if(!r||!proof.delta||!s.players.some(p=>p.id===actor&&p.masterCardId===TOHNO_MASTER))return;
 const source=tohnoSource(s,actor,TOHNO_SOURCE,TOHNO_CONTROL);if(!source)return;
 const form=tohnoForm(s,actor),gain=proof.delta>0&&form!=='serpent'&&qualifyingScore(s,input)?Math.max(0,proof.delta-Number(input.details?.tohnoExcludedBonus??0)):0;
 const rights=tohnoRights(s,actor)+gain;
 const event:SafeEvent={type:VP,playerId:actor,sourceCardId:source.instanceId,abilityId:TOHNO_CONTROL,roundNumber:s.round.roundNumber,
   triggerEventId:'tohno-vp:'+ ++r.sequence,...proof,details:{rightsDelta:String(gain),semantic:input.semantic,eventType:input.eventType??'',origin:input.sourceCardId??'',
      originAbility:input.abilityId??'',reason:input.details?.tohnoScoringLabel??'',excluded:input.details?.tohnoExcludedBonus??'0'}};
 r.events.push(event);appendProcessedKey(r.processedEvents,vpMarker(event));
 if(!form&&proof.before<13&&proof.after>=13){
   const next:Form=rights>=13?'demon':'serpent',def=next==='demon'?TOHNO_DEMON:TOHNO_SERPENT;
   const physical=s.cards.find(c=>c.instanceId===actor+'-'+def&&c.definitionId===def&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&c.zone==='outside_game');
   if(!physical)throw Error('Missing owned Tohno form stock');
   // The original form stock is granted once, never a formal play.
   physical.zone='skill';physical.visibility={scope:'public'};
   r.cardState[physical.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
   const row:SafeEvent={type:FORM,playerId:actor,sourceCardId:source.instanceId,abilityId:TOHNO_CONTROL,cardInstanceId:physical.instanceId,roundNumber:s.round.roundNumber,
    triggerEventId:event.triggerEventId!,details:{form:next,rights:String(rights)}};
   r.events.push(row);appendProcessedKey(r.processedEvents,vpMarker(row));
 }
}
export function tohnoInvasion(s:GameState,actor:string,card:CardInstance|undefined):boolean{
 return !!card&&card.generatedBy===actor+'-'+TOHNO_SOURCE&&card.definitionId===TOHNO_INVASION&&card.ownerPlayerId===actor&&card.controllerPlayerId===actor&&
  doEventsOfType(s.abilityRuntime?.events??[],'card_created').filter(e=>e.cardInstanceId===card.instanceId&&e.sourceCardId===card.generatedBy&&e.playerId===actor&&e.abilityId==='shiki-tohno.art-of-blood.provision').length===1&&
  !!s.abilityRuntime?.pack.cards[card.definitionId]?.abilities.some(a=>a.id===TOHNO_SURGE&&isTohnoAbility(a,card.definitionId));
}
export function tohnoBloodCost(s:GameState,actor:string,card:CardInstance|undefined):number{
 return tohnoInvasion(s,actor,card)&&tohnoForm(s,actor)!=='demon'?1:0;
}
export function tohnoSerpent(s:GameState,actor:string):boolean{return tohnoForm(s,actor)==='serpent';}
export function tohnoRegretEffective(s:GameState,actor:string):boolean{return doEventsOfType(s.abilityRuntime?.events??[],'tohno_regret_settled').some(e=>e.playerId===actor);}
export function validTohnoHistory(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 const rights=new Map<string,number>(),forms=new Set<string>(),keys=new Set<string>();
 for(const [i,e] of r.events.entries()){
   if(e.type!==VP&&e.type!==FORM)continue;
   const actor=e.playerId;if(!actor||!s.players.some(p=>p.id===actor&&p.masterCardId===TOHNO_MASTER)||e.sourceCardId!==actor+'-'+TOHNO_SOURCE||e.abilityId!==TOHNO_CONTROL||
      !e.roundNumber||e.roundNumber<1||e.roundNumber>s.round.roundNumber||!e.triggerEventId)return false;
   const marker=vpMarker(e);if(keys.has(marker)||!doHasProcessedEvent(r.processedEvents,marker))return false;keys.add(marker);
   if(e.type===VP){
      const gd=Number(e.details?.rightsDelta);
      if(!Number.isSafeInteger(gd)||gd<0||!Number.isSafeInteger(e.before)||!Number.isSafeInteger(e.after)||e.after!-e.before! !==e.delta||
         gd>Math.max(0,e.delta!)||gd!==0&&gd!==Math.max(0,e.delta!-Number(e.details?.excluded??0)))return false;
      rights.set(actor,(rights.get(actor)??0)+gd);
      if(!forms.has(actor)&&e.before!<13&&e.after!>=13&&(r.events[i+1]?.type!==FORM||r.events[i+1]?.triggerEventId!==e.triggerEventId))return false;
   }else{
      const prev=r.events[i-1],expected=(rights.get(actor)??0)>=13?'demon':'serpent',def=expected==='demon'?TOHNO_DEMON:TOHNO_SERPENT;
      if(forms.has(actor)||prev?.type!==VP||prev.playerId!==actor||prev.before!>=13||prev.after!<13||prev.triggerEventId!==e.triggerEventId||
        e.details?.form!==expected||e.details?.rights!==String(rights.get(actor)??0)||e.cardInstanceId!==actor+'-'+def||
        !s.cards.some(c=>c.instanceId===e.cardInstanceId&&c.definitionId===def&&c.ownerPlayerId===actor&&c.zone!=='outside_game'))return false;
      forms.add(actor);
   }
 }
 return processedKeysWithPrefix(r.processedEvents,PREFIX).length===keys.size;
}
