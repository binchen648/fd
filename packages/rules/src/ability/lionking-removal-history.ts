import type {GameState} from '../schema/game';
import type {AbilityEvent} from './types';
import {appendProcessedKey,doHasProcessedEvent,processedKeysWithPrefix} from '../do-incremental-capture';
import {currentIndiaCycle,indiaAgeForRound,indiaEventDefinition,printedIndiaSlotId} from './peperoncino-era-cycle';
import {getEventPrintedReward} from './event-printed-reward';
import {matchesEventRuleBattlefieldIdentity,LIONKING_EVENT_WRITER,lionKingWriterKey} from './event-rule';
import {isHistoricalAmakusaCopiedSource} from './amakusa-linked-copy';
import {readMeltCopyOrigin} from './meltryllis-copy-origin';
import {hasSakuraOwnershipAtIndex} from './sakura-master';
import {committedFaceUpAttackPlayIndex,hasFaceUpAttackPlayEventFact,exactBookReplacementEvents} from './attack-entry-facts';
import {isActiveCardSource} from '../core/card-source-state';
import {nativeRoundAttempt} from './round-attempt-event';
export const LIONKING_NP='servant.lionking.skill.sc-lionking-3';
export const LIONKING_REMOVED='lionking_removed_event_vp_updated';
const PLAY='lionking-actual-play:';
const BLESSING='lionking-blessing-committed:';
const BLESSING_EVENT='lionking_blessing_committed';
const BLESSING_ABILITY='sc-lionking-1.blessing-of-world-end';
const BLESSING_SOURCE='servant.lionking.skill.sc-lionking-1';
const FORMAL='lionking_formal_play_committed';
const RETIRED='lionking-event-removal:';
export type LionKingRetiredEvent=[token:string,revision:number,index:number,definitionId:string,instanceId:string|null,amount:number];
type Batch=[round:number,actor:string,source:string,result:string,field:string,play:string,events:LionKingRetiredEvent[]];
function bookBirthActor(s:GameState,source:GameState['cards'][number],round:number,before:number):string|undefined {
 const r=s.abilityRuntime!,ids=[1,2,3].map(n=>`servant.lionking.skill.sc-lionking-${n}`);
 const found=s.players.flatMap(p=>exactBookReplacementEvents(s,p.id).filter(e=>{
  if(e.sourceCardId!==source.generatedBy||e.details?.servantDefinitionId!=='servant.lionking'||e.roundNumber!>round||r.events.indexOf(e)>=before)return false;
  try{const rows:unknown=JSON.parse(e.details.skillInstances??'null');if(!Array.isArray(rows)||rows.length!==3)return false;
   const slots=rows.map((pair,i)=>{if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string'||pair[1]!==ids[i])return;const c=s.cards.find(c=>c.instanceId===pair[0]);return c&&c.definitionId===pair[1]&&c.generatedBy===e.sourceCardId&&/^servant-replace-skill-[1-9]\d*$/.test(c.instanceId)?c.instanceId:undefined;});
   return slots.every(Boolean)&&new Set(slots).size===3&&slots[ids.indexOf(source.definitionId)]===source.instanceId;
  }catch{return false;}
 }).map(()=>p.id));return found.length===1?found[0]:undefined;
}
function sourceAuthority(s:GameState,sourceId:string,actor:string,round:number,before:number,definition=LIONKING_NP):boolean {
 const c=s.cards.find(c=>c.instanceId===sourceId);
 if(c?.definitionId===definition){
  const birth=!c.generatedBy?s.players.find(p=>c.instanceId===p.id+'-'+definition)?.id:bookBirthActor(s,c,round,before);
  if(birth&&(birth===actor||hasSakuraOwnershipAtIndex(s,c,birth,actor,before)))return true;
 }
 return readMeltCopyOrigin(s,sourceId,actor,round,true)?.definitionId===definition||isHistoricalAmakusaCopiedSource(s,actor,sourceId,definition,round,before);
}
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const string=(v:unknown):v is string=>typeof v==='string'&&v.length>0;
function parse(key:string,prefix:string):unknown {try {const value=JSON.parse(key.slice(prefix.length));return JSON.stringify(value)===key.slice(prefix.length)?value:undefined;}catch{return undefined;}}
/** Capture only a real just-committed face-up play. Actual facts are generated independently by native play. */
export function recordLionKingActualPlay(s:GameState,event:AbilityEvent):void {
 const r=s.abilityRuntime,c=s.cards.find(x=>x.instanceId===event.sourceCardId&&x.controllerPlayerId===event.playerId);
 if(!r||c?.definitionId!==LIONKING_NP||!event.playerId||!/^play-[1-9]\d*$/.test(event.id)||!isActiveCardSource(s,c.instanceId)||!hasFaceUpAttackPlayEventFact(event,c.instanceId,event.playerId,'servant_skill'))return;
 const index=committedFaceUpAttackPlayIndex(s,c,event.playerId);if(index===undefined)return;
 const key=PLAY+JSON.stringify([s.round.roundNumber,event.playerId,c.instanceId,index,nativeRoundAttempt(s),event.id]);
 if(!doHasProcessedEvent(r.processedEvents,key)){
  r.events.push({type:FORMAL,roundNumber:s.round.roundNumber,playerId:event.playerId,sourceCardId:c.instanceId,cardInstanceId:c.instanceId,triggerEventId:event.id,visibility:event.playerId,details:{definitionId:c.definitionId,ownerId:c.ownerPlayerId,proof:key}});
  appendProcessedKey(r.processedEvents,key);
 }
}
export function lionKingCurrentPlay(s:GameState,actor:string,source:string):string|undefined {
 const r=s.abilityRuntime;if(!r)return;
 const index=committedFaceUpAttackPlayIndex(s,{instanceId:source,definitionId:LIONKING_NP},actor);if(index===undefined)return;
 return processedKeysWithPrefix(r.processedEvents,PLAY).slice().reverse().find(k=>{const x=parse(k,PLAY);return Array.isArray(x)&&x[0]===s.round.roundNumber&&x[1]===actor&&x[2]===source&&x[3]===index&&x[4]===nativeRoundAttempt(s)&&doHasProcessedEvent(r.processedEvents,x[5]);});
}
/** Freeze the batch only after the authoritative event writer succeeds; token identities never enter public events. */
export function recordLionKingRetiredBatch(s:GameState,actor:string,source:string,event:AbilityEvent,field:string,play:string,events:LionKingRetiredEvent[]):void {
 const r=s.abilityRuntime!;
 const row:Batch=[s.round.roundNumber,actor,source,event.resultId!,field,play,events];
 appendProcessedKey(r.processedEvents,RETIRED+JSON.stringify(row));
}
/** Called only at the exact authored Blessing completion, not on declaration preview. */
export function recordLionKingBlessing(s:GameState,actor:string,source:string):void {
 const r=s.abilityRuntime!,round=s.round.roundNumber,attempt=nativeRoundAttempt(s);
 const key=BLESSING+JSON.stringify([round,actor,source,attempt]);
 if(!doHasProcessedEvent(r.processedEvents,key)){
   r.events.push({type:BLESSING_EVENT,roundNumber:round,playerId:actor,sourceCardId:source,abilityId:BLESSING_ABILITY,visibility:actor,details:{proof:key}});
   appendProcessedKey(r.processedEvents,key);
 }
}
export function validLionKingBlessingHistory(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 const events=r.events.filter(e=>e.type===BLESSING_EVENT),keys=processedKeysWithPrefix(r.processedEvents,BLESSING),seen=new Set<string>(),rounds=new Map<string,number>();
 const historicalBlessingSource=(source:string,actor:string,before:number)=>Array.from({length:s.round.roundNumber},(_,i)=>i+1).some(round=>sourceAuthority(s,source,actor,round,before,BLESSING_SOURCE));
 const effectReceipts=r.events.filter((e,i)=>e.type==='effect_resolved'&&e.abilityId===BLESSING_ABILITY&&!!e.sourceCardId&&!!e.playerId&&historicalBlessingSource(e.sourceCardId,e.playerId,i)),consumed=new Set<typeof effectReceipts[number]>();
 const commits:Array<{round:number;actor:string;source:string;attempt:number}> = [];
 if(keys.length!==events.length||effectReceipts.length!==keys.length*2)return false;
 for(const k of keys){
   const x=parse(k,BLESSING);if(!Array.isArray(x)||x.length!==4||!integer(x[0])||x[0]<1||x[0]>s.round.roundNumber||!string(x[1])||!string(x[2])||!integer(x[3])||x[3]>nativeRoundAttempt(s,x[0])||seen.has(k))return false;
   const matching=events.filter(e=>e.details?.proof===k),e=matching[0];
   if(matching.length!==1||!e||e.roundNumber!==x[0]||e.playerId!==x[1]||e.sourceCardId!==x[2]||e.abilityId!==BLESSING_ABILITY||e.visibility!==x[1]||
       nativeRoundAttempt(s,x[0],r.events.indexOf(e))!==x[3]||!sourceAuthority(s,x[2],x[1],x[0],r.events.indexOf(e),BLESSING_SOURCE))return false;
   const at=r.events.indexOf(e);
   const resolved=r.events.slice(at+1).find(ev=>ev.type===BLESSING_EVENT&&ev.playerId===x[1]&&ev.sourceCardId===x[2]||
     ev.type==='effect_resolved'&&ev.playerId===x[1]&&ev.sourceCardId===x[2]&&ev.abilityId===BLESSING_ABILITY);
   // The authored Blessing resolves its actual +1 mana nested effect, then
   // commits the round prohibition, then resolves its outer effect.
   const manaResolved=r.events.slice(0,at).reverse().find(ev=>ev.type===BLESSING_EVENT&&ev.playerId===x[1]&&ev.sourceCardId===x[2]||
     ev.type==='effect_resolved'&&ev.playerId===x[1]&&ev.sourceCardId===x[2]&&ev.abilityId===BLESSING_ABILITY);
   if(resolved?.type!=='effect_resolved'||manaResolved?.type!=='effect_resolved'||!effectReceipts.includes(resolved)||!effectReceipts.includes(manaResolved)||consumed.has(resolved)||consumed.has(manaResolved))return false;
   consumed.add(manaResolved);consumed.add(resolved);commits.push({round:x[0],actor:x[1],source:x[2],attempt:x[3]});
   if(x[0]===s.round.roundNumber&&x[3]===nativeRoundAttempt(s)){
     const cleanupClosed=s.round.activePhase==='round_end'&&!r.pendingDecision&&!r.responseWindows.length&&!r.hostRequests.length;
     if(r.usedAbilities[x[2]+':'+BLESSING_ABILITY]!==x[0]||!cleanupClosed&&!r.ongoingEffects.some(o=>o.sourceCardId===x[2]&&o.controllerId===x[1]&&o.abilityId===BLESSING_ABILITY&&
       o.startRound===x[0]&&o.duration==='this_round'&&o.sourceMustRemainActive===false&&o.ruleModifiers.some(m=>m.sourceCardId===x[2]&&m.controllerId===x[1]&&m.definition.id==='lionking_blessing_total_power'&&m.definition.rule==='battle.totalPower'&&m.definition.operation==='add'&&m.definition.value===3)))return false;
   }
   seen.add(k);rounds.set(x[1],Math.max(rounds.get(x[1])??0,x[0]));
 }
 for(const [key,round] of Object.entries(r.usedAbilities)){
   const suffix=':'+BLESSING_ABILITY;if(!key.endsWith(suffix))continue;
   const source=key.slice(0,-suffix.length);
   if(s.players.some(p=>sourceAuthority(s,source,p.id,round,r.events.length,BLESSING_SOURCE))&&!commits.some(c=>c.source===source&&c.round===round))return false;
 }
 for(const ongoing of r.ongoingEffects.filter(o=>o.abilityId===BLESSING_ABILITY&&sourceAuthority(s,o.sourceCardId,o.controllerId,o.startRound,r.events.length,BLESSING_SOURCE)||o.ruleModifiers.some(m=>m.definition.id==='lionking_blessing_total_power'))){
   if(ongoing.abilityId!==BLESSING_ABILITY||!commits.some(c=>c.source===ongoing.sourceCardId&&c.actor===ongoing.controllerId&&c.round===ongoing.startRound))return false;
 }
 return s.players.every(p=>r.structuredPlayerFlagsByPlayer?.[p.id]?.lionking_no_vp_round===rounds.get(p.id));
}
/** Cumulative projection is derived from independently committed play, winner and physical-removal evidence. */
export function validLionKingRemovalHistory(s:GameState):boolean {
 const r=s.abilityRuntime;if(!r)return true;
 const totals=new Map<string,number>(),plays=new Set<string>(),tokens=new Set<string>(),results=new Set<string>();
 const formal=r.events.filter(e=>e.type===FORMAL),playIds=new Set<string>();
 if(formal.length!==processedKeysWithPrefix(r.processedEvents,PLAY).length)return false;
 for(const k of processedKeysWithPrefix(r.processedEvents,PLAY)){
  const x=parse(k,PLAY);if(!Array.isArray(x)||x.length!==6||!integer(x[0])||x[0]<1||x[0]>s.round.roundNumber||!string(x[1])||!s.players.some(p=>p.id===x[1])||!string(x[2])||!integer(x[3])||!integer(x[4])||x[4]>nativeRoundAttempt(s,x[0])||!string(x[5])||!/^play-[1-9]\d*$/.test(x[5])||plays.has(k))return false;
  const matches=formal.filter(e=>e.details?.proof===k),proof=matches[0];
  if(matches.length!==1||!proof||proof.roundNumber!==x[0]||proof.playerId!==x[1]||proof.sourceCardId!==x[2]||proof.cardInstanceId!==x[2]||proof.triggerEventId!==x[5]||proof.visibility!==x[1]||proof.details?.definitionId!==LIONKING_NP||proof.details?.ownerId!==x[1]||playIds.has(x[5])||nativeRoundAttempt(s,x[0],r.events.indexOf(proof))!==x[4]||!sourceAuthority(s,x[2],x[1],x[0],r.events.indexOf(proof)))return false;
  playIds.add(x[5]);
  const current=x[0]===s.round.roundNumber&&x[4]===nativeRoundAttempt(s);
  if(current&&committedFaceUpAttackPlayIndex(s,{instanceId:x[2],definitionId:LIONKING_NP},x[1],x[3])===undefined)return false;
  if(!current&&!doHasProcessedEvent(r.processedEvents,x[5]))return false;
  plays.add(k);
 }
 let winner:{playerId:string;sourceCardId:string;round:number;totalRemovedVp:number;resultId:string}|undefined;
 const receipts=r.events.filter(e=>e.type===LIONKING_REMOVED);
 const keys=processedKeysWithPrefix(r.processedEvents,RETIRED),writers=processedKeysWithPrefix(r.processedEvents,LIONKING_EVENT_WRITER);if(keys.length!==receipts.length||writers.length!==keys.length)return false;
 for(const [i,key] of keys.entries()){
  const x=parse(key,RETIRED);if(!Array.isArray(x)||x.length!==7)return false;
  const [round,actor,source,result,field,play,rows]=x as Batch;
  if(!integer(round)||round<1||round>s.round.roundNumber||!string(actor)||!string(source)||!string(result)||!string(field)||!string(play)||!plays.has(play)||!Array.isArray(rows)||!rows.length)return false;
  const pl=parse(play,PLAY);if(!Array.isArray(pl)||pl[0]!==round||pl[1]!==actor||pl[2]!==source||!doHasProcessedEvent(r.processedEvents,pl[5]))return false;
  const win=r.trustedBattleResultSnapshots?.[result];if(!win||win.battlePhaseResolutionId!==`battle-phase:${round}`||win.battlefieldId!==field||!win.winners.includes(actor)||!win.battleParticipantIds.includes(actor)||!doHasProcessedEvent(r.processedEvents,`${result}:win:${actor}`))return false;
  const resultKey=JSON.stringify([source,result]);if(results.has(resultKey))return false;results.add(resultKey);
  let added=0;
  for(const row of rows){
   if(!Array.isArray(row)||row.length!==6)return false;
   const [token,revision,index,definition,instance,amount]=row;
   if(!string(token)||tokens.has(token)||!integer(revision)||revision>=r.eventRuleZoneRevision||!integer(index)||!string(definition)||(instance!==null&&!string(instance))||!integer(amount)||!matchesEventRuleBattlefieldIdentity(token,revision,index,definition,instance??undefined))return false;
   const v=getEventPrintedReward(r.pack,definition),india=indiaEventDefinition(definition);
   if(india){
     const cycle=currentIndiaCycle(s),card=cycle?.cards.find(c=>c.instanceId===instance);
     if(!cycle||!card||card.replacement||card.zone!=='removed'||card.round!==round||printedIndiaSlotId(card)!==definition)return false;
     const expansion=r.events.filter(e=>e.type==='india_expansion_placed'&&e.playerId===cycle.controllerId&&e.details?.eventCardId===definition&&
       e.details?.locationId===field&&e.details?.round===String(round));
     if(expansion.length!==1||r.events.indexOf(expansion[0]!)>=r.events.indexOf(receipts[i]!))return false;
          if(v.kind==='variable'){
       const age=indiaAgeForRound(round),at=r.events.indexOf(expansion[0]!);
       if(expansion[0]?.details?.determinedPrintedVp!==String(amount))return false;
       if(age<5){if(amount!==5-age)return false;}
       else{
         // The expansion's declared X must also equal independent real growth:
         // earlier winning-discard cycle slots plus actual paid Nirvana resolutions
         // before this exact expansion (later size increases do not change it).
         const priorDiscards=cycle.cards.filter(c=>c.zone==='discard'&&typeof c.round==='number'&&c.round<round).length;
         const forceSource=cycle.controllerId+'-master.peperoncino.skill.ascension';
         const earlier=r.events.slice(0,at).filter(e=>e.playerId===cycle.controllerId&&e.sourceCardId===forceSource&&e.abilityId==='peperoncino.nirvana.force-expansion');
         const forced=earlier.filter(e=>e.type==='effect_resolved'),costs=earlier.filter(e=>e.type==='ability_cost_paid');
         if(forced.length!==costs.length||new Set(costs.map(e=>e.details?.paymentKey)).size!==costs.length||
           costs.some(e=>e.resource!=='mana'||e.delta!==-7||!integer(e.before)||!integer(e.after)||e.before-e.after!==7||!string(e.details?.paymentKey))||
           amount!==priorDiscards+forced.length)return false;
       }
     }
   }
   if(v.kind==='unknown'||v.kind==='fixed'&&v.value!==amount||v.kind==='variable'&&!india)return false;
   tokens.add(token);added+=amount;
  }
  const rev=rows[0]![1];if(rows.some(row=>row[1]!==rev)||writers[i]!==lionKingWriterKey({actor,source,result,round},rev,rows.map(row=>[row[0],row[2],row[3],row[4],field,row[5]])))return false;
  const before=totals.get(actor)??0,after=before+added,e=receipts[i];
  if(!Number.isSafeInteger(after)||!e||e.playerId!==actor||e.controllerId!==actor||e.sourceCardId!==source||e.abilityId!=='sc-lionking-3.rhongomyniad-victory'||e.roundNumber!==round||e.resultId!==result||e.battlefieldId!==field||e.triggerEventId!==`${result}:win:${actor}`||e.details?.before!==String(before)||e.details?.added!==String(added)||e.details?.after!==String(after))return false;
  if(winner)return false;
  if(after>12)winner={playerId:actor,sourceCardId:source,round,totalRemovedVp:after,resultId:result};
  totals.set(actor,after);
 }
 for(const p of s.players){const recorded=r.structuredPlayerFlagsByPlayer?.[p.id]?.lionking_removed_event_vp;if(recorded!==undefined&&(!integer(recorded)||recorded!==(totals.get(p.id)??0)))return false;if(recorded===undefined&&totals.has(p.id))return false;}
 const terminal=(s as GameState & {modeState?:Record<string,unknown>}).modeState?.lionkingRhongomyniadVictory;
 if(!winner)return terminal===undefined;
 if(!terminal||typeof terminal!=='object'||Array.isArray(terminal))return false;
 const t=terminal as Record<string,unknown>;
 return Object.keys(t).length===5&&Object.entries(winner).every(([key,value])=>t[key]===value);
}