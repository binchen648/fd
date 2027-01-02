import type {GameState} from '../schema/game';
import type {CardInstance} from '../schema/card';
import type {SafeEvent} from './types';
import type {VictoryPointCommit} from '../core/victory-point-transaction';
import {isActiveAbilitySource} from '../core/card-source-state';
import {appendProcessedKey,cloneDoExecutionRuntime,doEventsOfType,doHasProcessedEvent,processedKeysWithPrefix} from '../do-incremental-capture';
import {TOHNO_MASTER,TOHNO_SOURCE,TOHNO_INVASION,TOHNO_DEMON,TOHNO_SERPENT,TOHNO_ASCENSION,TOHNO_CONTROL,TOHNO_SURGE,TOHNO_REGRET,TOHNO_COMMUNION,isTohnoAbility} from './shiki-tohno-contract';
import {SLEEP_EVENT_AWARD,VAST_OCEAN,LAST_LAUGH} from './event-reward-routing';
import {isAcceptedMasterAscensionUnlockAbility} from './master-ascension-unlock-capability';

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
   if(reason)return reason==='recon.scout'||reason==='location.scout'||reason==='location.reward'||reason===SLEEP_EVENT_AWARD||reason===LAST_LAUGH+'.climax_bonus'||reason===VAST_OCEAN+'.sole_winner_bonus'||s.map.locations.some(l=>[l.id+'.vp',l.id+'.competition',l.id+'.location'].includes(reason));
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
export function historicalTohnoAscension(s:GameState,actor:string,sourceId:string):boolean{
 const r=s.abilityRuntime,c=s.cards.find(c=>c.instanceId===sourceId);
 if(!r||!c||c.definitionId!==TOHNO_ASCENSION||c.instanceId!=='master-ascension:'+actor+':'+TOHNO_ASCENSION||c.ownerPlayerId!==actor||!c.generatedBy)return false;
 const provider=s.cards.find(p=>p.instanceId===c.generatedBy&&p.ownerPlayerId===actor),rows=doEventsOfType(r.events,'card_created').filter(e=>e.cardInstanceId===sourceId);
 return !!provider&&rows.length===1&&rows[0]?.playerId===actor&&rows[0].sourceCardId===provider.instanceId&&rows[0].toZone==='skill'&&rows[0].movedCount===1&&
   !!r.pack.cards[provider.definitionId]?.abilities.some(a=>a.id===rows[0]?.abilityId&&isAcceptedMasterAscensionUnlockAbility(a));
}
export function tohnoRegretMarker(e:SafeEvent):string{return 'tohno-regret:'+JSON.stringify(e);}
export function tohnoRegretEffective(s:GameState,actor:string):boolean{return doEventsOfType(s.abilityRuntime?.events??[],'tohno_regret_settled').some(e=>e.playerId===actor);}
export function validTohnoHistory(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 const rights=new Map<string,number>(),forms=new Map<string,Form>(),keys=new Set<string>();
 for(const [i,e] of r.events.entries()){
   if(e.type!==VP&&e.type!==FORM)continue;
   const actor=e.playerId;if(!actor||!s.players.some(p=>p.id===actor&&p.masterCardId===TOHNO_MASTER)||e.sourceCardId!==actor+'-'+TOHNO_SOURCE||e.abilityId!==TOHNO_CONTROL||
      !e.roundNumber||e.roundNumber<1||e.roundNumber>s.round.roundNumber||!e.triggerEventId)return false;
   const marker=vpMarker(e);if(keys.has(marker)||!doHasProcessedEvent(r.processedEvents,marker))return false;keys.add(marker);
   if(e.type===VP){
      const gd=Number(e.details?.rightsDelta);
      const excluded=Number(e.details?.excluded),semantic=e.details?.semantic,reason=e.details?.reason,eventType=e.details?.eventType;
      if(!Number.isSafeInteger(gd)||gd<0||!Number.isSafeInteger(e.before)||!Number.isSafeInteger(e.after)||e.after!-e.before! !==e.delta||
         !Number.isSafeInteger(excluded)||excluded<0||gd>Math.max(0,e.delta!))return false;
      const sourceReceipt=r.events[i+(r.events[i+1]?.type===FORM?2:1)];
      if(!sourceReceipt||sourceReceipt.resource!=='victory_points'||sourceReceipt.playerId!==actor||sourceReceipt.before!==e.before||
        sourceReceipt.after!==e.after||sourceReceipt.delta!==e.delta||sourceReceipt.details?.vpSemantic!==semantic||
        (sourceReceipt.sourceCardId??'')!==e.details?.origin||(sourceReceipt.abilityId??'')!==e.details?.originAbility||
        (sourceReceipt.details?.tohnoScoringLabel??'')!==reason||(sourceReceipt.details?.tohnoExcludedBonus??'0')!==String(excluded)||
        sourceReceipt.type!==(eventType||(semantic==='ability'?'victory_points_adjusted':'victory_points_committed')))return false;
      const score=semantic==='score'&&(reason==='recon.scout'||reason==='location.scout'||reason==='location.reward'||reason===SLEEP_EVENT_AWARD||
         reason===LAST_LAUGH+'.climax_bonus'||reason===VAST_OCEAN+'.sole_winner_bonus'||
         s.map.locations.some(l=>[l.id+'.vp',l.id+'.competition',l.id+'.location'].includes(reason??''))||(!reason&&eventType==='recon_reward_scored'));
      if(forms.get(actor)==='serpent'&&gd!==0||semantic!=='score'&&semantic!=='rule'&&gd!==0||
        semantic==='score'&&gd!==(score&&forms.get(actor)!=='serpent'?Math.max(0,e.delta!-excluded):0)||
        semantic==='rule'&&gd!==0&&gd!==Math.max(0,e.delta!-excluded))return false;
      rights.set(actor,(rights.get(actor)??0)+gd);
      if(!forms.has(actor)&&e.before!<13&&e.after!>=13&&(r.events[i+1]?.type!==FORM||r.events[i+1]?.triggerEventId!==e.triggerEventId))return false;
   }else{
      const prev=r.events[i-1],expected=(rights.get(actor)??0)>=13?'demon':'serpent',def=expected==='demon'?TOHNO_DEMON:TOHNO_SERPENT;
      if(forms.has(actor)||prev?.type!==VP||prev.playerId!==actor||prev.before!>=13||prev.after!<13||prev.triggerEventId!==e.triggerEventId||
        e.details?.form!==expected||e.details?.rights!==String(rights.get(actor)??0)||e.cardInstanceId!==actor+'-'+def||
        !s.cards.some(c=>c.instanceId===e.cardInstanceId&&c.definitionId===def&&c.ownerPlayerId===actor&&c.zone!=='outside_game'))return false;
      forms.set(actor,expected);
   }
 }
 if(processedKeysWithPrefix(r.processedEvents,PREFIX).length!==keys.size)return false;
 for(const p of s.players.filter(p=>p.masterCardId===TOHNO_MASTER)){
   const form=forms.get(p.id);
   for(const [kind,def] of [['demon',TOHNO_DEMON],['serpent',TOHNO_SERPENT]] as const){
     const stock=s.cards.find(c=>c.instanceId===p.id+'-'+def&&c.definitionId===def);
     if(!stock||((stock.zone!=='outside_game')!==(form===kind)))return false;
   }
 }
 return validTohnoCommunionHistory(s)&&validTohnoRegretHistory(s);
}

function validTohnoCommunionHistory(s:GameState):boolean{
 const r=s.abilityRuntime!,samples=new Map<string,SafeEvent>(),done=new Set<string>(),keys=new Set<string>();
 for(const e of r.events){
  if(e.type!=='tohno_communion_sample'&&e.type!=='tohno_communion_finished')continue;
  const actor=e.playerId,op=e.details?.opponent,id=e.resultId,source=s.cards.find(c=>c.instanceId===e.sourceCardId);
  if(!actor||!op||!id||actor===op||!s.players.some(p=>p.id===actor&&p.masterCardId===TOHNO_MASTER)||!s.players.some(p=>p.id===op)||
    !source||!tohnoInvasion(s,actor,source)||e.abilityId!==TOHNO_COMMUNION||!e.roundNumber||e.roundNumber<1||e.roundNumber>s.round.roundNumber||
    !/^\d+$/.test(e.details?.attempt??''))return false;
  const marker='tohno-communion:'+JSON.stringify(e);
  if(keys.has(marker)||!doHasProcessedEvent(r.processedEvents,marker))return false;keys.add(marker);
  if(e.type==='tohno_communion_sample'){
   if(samples.has(id))return false;
   let pool:unknown;try{pool=JSON.parse(e.details?.pool??'');}catch{return false;}
   if(!Array.isArray(pool)||!pool.length||!pool.every(v=>typeof v==='string'&&s.cards.some(c=>c.instanceId===v))||new Set(pool).size!==pool.length||
     e.revealedCards?.length!==Math.min(3,pool.length)||new Set(e.revealedCards.map(c=>c.instanceId)).size!==e.revealedCards.length||
     !e.revealedCards.every(c=>pool.includes(c.instanceId)&&s.cards.some(p=>p.instanceId===c.instanceId&&p.definitionId===c.definitionId)))return false;
   samples.set(id,e);
  }else{
   const sample=samples.get(id);
   if(!sample||done.has(id)||sample.playerId!==actor||sample.sourceCardId!==e.sourceCardId||sample.roundNumber!==e.roundNumber||
      sample.details?.opponent!==op||sample.details.attempt!==e.details?.attempt)return false;
   if(e.details?.exchanged==='true'){
     const {incoming,outgoing,zone,originalOwner,active,priorOrientation}=e.details;
     if(!incoming||!outgoing||incoming===outgoing||!originalOwner||!s.players.some(p=>p.id===originalOwner)||
        !['hand','attack_area'].includes(zone??'')||!['true','false'].includes(active??'')||!['dark','face_up'].includes(priorOrientation??'')||
        priorOrientation==='dark'&&active!=='false'||zone==='hand'&&(priorOrientation!=='face_up'||active!=='false')||
        !sample.revealedCards?.some(c=>c.instanceId===incoming&&r.pack.cards[c.definitionId]?.cardType==='basic_attack')||
        !s.cards.some(c=>c.instanceId===outgoing&&r.pack.cards[c.definitionId]?.cardType==='basic_attack'))return false;
     // The original actual move's audience encodes the incoming physical orientation.
     // This is a historical movement receipt, not a live card-state predicate.
     if(zone==='attack_area'){
       const between=r.events.slice(r.events.indexOf(sample)+1,r.events.indexOf(e));
       const moves=between.filter(row=>row.type==='visual_card_transition_committed'&&row.sourceCardId===e.sourceCardId&&
         row.abilityId===TOHNO_COMMUNION&&row.cardInstanceId===incoming&&row.fromZone==='discard'&&row.toZone==='attack_area');
       if(moves.length!==1||moves[0]?.visibility!==(priorOrientation==='dark'?actor:'public'))return false;
     }
   }else if(e.details?.exchanged!=='false')return false;
   done.add(id);
  }
 }
 const pending=r.pendingDecision;
 for(const [id,e] of samples)if(!done.has(id)&&(!pending||pending.context.abilityId!==TOHNO_COMMUNION||
   pending.controllerId!==e.playerId||pending.context.sourceCardId!==e.sourceCardId||
   pending.context.selections.tohno_opponent?.[0]!==e.details?.opponent||e.roundNumber!==s.round.roundNumber))return false;
 const transfers=doEventsOfType(r.events,'victory_points_committed').filter(e=>e.abilityId==='shiki-tohno.spirit-of-vengeance'&&e.details?.vpSemantic==='transfer');
 for(const transfer of transfers){
   const sample=transfer.resultId&&samples.get(transfer.resultId);
   if(!sample||transfer.controllerId!==sample.playerId||transfer.sourceCardId!==sample.playerId+'-'+TOHNO_DEMON||
      transfer.roundNumber!==sample.roundNumber||![sample.playerId,sample.details?.opponent].includes(transfer.playerId))return false;
 }
 for(const [id,e] of samples){
   const priorOwn=Number(e.details?.ownVp),priorOp=Number(e.details?.opVp);
   if(!Number.isSafeInteger(priorOwn)||!Number.isSafeInteger(priorOp)||priorOwn<0||priorOp<0)return false;
   const index=r.events.indexOf(e);
   const demon=r.events.slice(0,index).filter(row=>row.type===FORM&&row.playerId===e.playerId).some(row=>row.details?.form==='demon');
   const paid=transfers.filter(t=>t.resultId===id);
   if(paid.length){
     if(!demon||priorOp<=priorOwn||paid.length>2||paid[0]?.playerId!==e.details?.opponent||paid[0]?.before!==priorOp||
       paid[0]?.delta!==-Math.min(2,priorOp)||paid[0]?.after!==Math.max(0,priorOp-2)||
       (paid.length===2&&(paid[1]?.playerId!==e.playerId||paid[1]?.before!==priorOwn||paid[1]?.delta!<1||paid[1]?.delta!>Math.min(2,priorOp)||
       paid[1]?.after!==priorOwn+paid[1]?.delta!)))return false;
   }
 }
 return processedKeysWithPrefix(r.processedEvents,'tohno-communion:').length===keys.size;
}
function validTohnoRegretHistory(s:GameState):boolean{
 const r=s.abilityRuntime!,schedules=new Map<string,SafeEvent>(),done=new Set<string>(),keys=new Set<string>();
 for(const [i,e] of r.events.entries()){
  if(e.type!=='tohno_regret_scheduled'&&e.type!=='tohno_regret_settled')continue;
  const actor=e.playerId,source=e.sourceCardId;
  if(!actor||!source||!s.players.some(p=>p.id===actor&&p.masterCardId===TOHNO_MASTER)||!historicalTohnoAscension(s,actor,source)||
    e.abilityId!==TOHNO_REGRET||!e.roundNumber||e.roundNumber>s.round.roundNumber||!e.triggerEventId||
    !doHasProcessedEvent(r.processedEvents,e.triggerEventId))return false;
  const marker=tohnoRegretMarker(e);
  if(keys.has(marker)||!doHasProcessedEvent(r.processedEvents,marker))return false;keys.add(marker);
  if(e.type==='tohno_regret_scheduled'){
    if(schedules.has(actor)||!/^master-ascension-unlocked-[1-9][0-9]*$/.test(e.triggerEventId)||e.details?.dueRound!==String(e.roundNumber+1))return false;
    schedules.set(actor,e);
  }else{
    const schedule=schedules.get(actor),receipt=r.events[i-1],rights=r.events.slice(0,i).filter(row=>row.type===VP&&row.playerId===actor).reduce((sum,row)=>sum+Number(row.details?.rightsDelta??0),0);
    if(!schedule||done.has(actor)||schedule.sourceCardId!==source||schedule.details?.dueRound!==String(e.roundNumber)||e.details?.schedule!==schedule.triggerEventId||
       e.triggerEventId!=='round-start:'+e.roundNumber||e.details?.rights!==String(rights)||!e.resultId||receipt?.resource!=='victory_points'||
       receipt.playerId!==actor||receipt.sourceCardId!==source||receipt.abilityId!==TOHNO_REGRET||receipt.resultId!==e.resultId||
       receipt.delta!==e.delta||receipt.before!==e.before||receipt.after!==e.after||receipt.details?.vpSemantic!=='ability')return false;
    done.add(actor);
  }
 }
 for(const e of r.events.filter(row=>row.resource==='victory_points'&&row.abilityId===TOHNO_REGRET)){
   if(!e.resultId||!r.events.some(settled=>settled.type==='tohno_regret_settled'&&settled.resultId===e.resultId&&
      settled.playerId===e.playerId&&settled.sourceCardId===e.sourceCardId))return false;
 }
 return processedKeysWithPrefix(r.processedEvents,'tohno-regret:').length===keys.size;
}

/** Preserve the signed full native receipt; only the public transport DTO is reduced. */
export function projectTohnoPublicEvent(event:SafeEvent):SafeEvent{
 if(event.type==='tohno_communion_sample'){
   const {pool:_privatePool,...details}=event.details??{};
   return {...event,details,visibility:'public'};
 }
 if(event.type==='tohno_communion_finished'){
   const {opponent,attempt,exchanged}=event.details??{};
   return {...event,details:{opponent,attempt,exchanged},visibility:'public'};
 }
 return event;
}
