import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { expect,it } from 'vitest';
import { createPostOpeningSession, humans, playPair, dispatch } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase, processAbilityEvent } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import { seiComputeSpringInheritance,validSeiBasicHistory } from '../../src/ability/sei-shonagon-abilities';
import { nativeRoundAttemptEventId,isHistoricalNativeRoundAttemptEvent,validNativeRoundAttemptStateForRestore,currentNativeAttemptEventAllowed } from '../../src/ability/round-attempt-event';
import { drawLostbeltEvent, LOSTBELT_EVENT_IDS } from '../../src/core/alien-lostbelt-event-pile';

const auth={persistenceSecret:'native-nursery-attempt',persistenceScope:'native-nursery-attempt'};
const eventId='event.alien_god.creation_destruction_cycle';
const sourceDefinition='servant.nursery.skill.sc-nursery-1';
const location='miyama_town' as const;
const progress={movement:'skipped',regularPlay:'complete'};
type Session=ReturnType<typeof createPostOpeningSession>;
function clearDecisions(session:Session){
 for(let i=0;i<20;i++){
  const d=session.state.abilityRuntime!.pendingDecision,w=session.state.abilityRuntime!.responseWindows[0];
  if(d)dispatch(session,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
  else if(w)dispatch(session,w.controllerId,{type:'decline_this_window',windowId:w.id});
  else return;
 }
 throw new Error('native fixture pending');
}
function nativeRestart(seiHistory=false){
 const session=createPostOpeningSession({...auth,seed:31,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
   startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.nursery','servant.artoria-alt','servant.achilles','servant.drake','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=session.state,[owner,other]=s.players,source=s.cards.find(c=>c.ownerPlayerId===owner!.id&&c.definitionId===sourceDefinition)!;
 s.round.activePhase='action';s.round.prioritySeat=owner!.seat;owner!.mana=20;owner!.locationId=location;
 s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
 dispatch(session,owner!.id,{type:'skip_normal_move'});playPair(session,owner!.id,source.instanceId);clearDecisions(session);
 expect(s.abilityRuntime!.cardState[source.instanceId]).toMatchObject({active:true,faceDown:false,playedRound:1});
 let previous:ReturnType<typeof seiComputeSpringInheritance>|undefined;
 if(seiHistory){
  s.players[1]!.locationId=location;s.players[1]!.mana=12;s.round.prioritySeat=other!.seat;
  const b=s.cards.find(c=>c.ownerPlayerId===other!.id&&c.definitionId==='card.cardb1')!;expect(b).toBeDefined();b.zone='hand';b.visibility={scope:'owner_only',ownerPlayerId:other!.id};
  dispatch(session,other!.id,{type:'skip_normal_move'});playPair(session,other!.id,b.instanceId);clearDecisions(session);
 }
 advanceAbilityPhase(s,'advance',2);
 if(seiHistory){previous=seiComputeSpringInheritance(s,other!.id);expect(previous.power).toBeGreaterThan(0);expect(validSeiBasicHistory(s)).toBe(true);}
 s.lostbeltEventPile={version:1,remaining:[eventId,...LOSTBELT_EVENT_IDS.filter(id=>id!==eventId)],drawn:[]};
 s.round.prioritySeat=owner!.seat;delete s.players[0]!.locationId;delete s.players[1]!.locationId;
 for(const p of s.players.slice(2)){p.status='eliminated';delete p.locationId;}
 dispatch(session,owner!.id,{type:'deploy_player',locationId:location});
 expect(s.abilityRuntime!.deploymentHistoryThisRound?.byPlayer[owner!.id]).toContain(location);
 expect(s.abilityRuntime!.processedEvents).toContain('deploy:2:'+owner!.id);
 s.round.prioritySeat=other!.seat;dispatch(session,other!.id,{type:'deploy_player',locationId:location});clearDecisions(session);
 expect(s.round.activePhase).toBe('action');
 expect(session.logs.filter(e=>e.type==='phase_started'&&e.phase==='action'&&e.round===2)).toHaveLength(1);
 expect(s.abilityRuntime!.processedEvents).toContain('action-turn-start:2:'+owner!.id);
 expect(drawLostbeltEvent(s)).toBe(eventId);
 s.eventPlacements=[{eventCardId:eventId,locationId:location,visibility:{scope:'public'},battleModifiers:[],ruleInstanceId:'lostbelt-public-fixture'}];
 // Bounded action-end setup keeps the real India defeat, official attack and Nursery callback.
 s.players[1]!.mana=20;s.round.prioritySeat=other!.seat;dispatch(session,other!.id,{type:'skip_normal_move'});
 const phantasm=s.cards.find(c=>c.ownerPlayerId===other!.id&&c.definitionId==='servant.artoria-alt.skill.sc-artoria-alt-1')!;
 dispatch(session,other!.id,{type:'stage_attack_card',cardInstanceId:phantasm.instanceId});
 const supplement=session.getPlayerView(other!.id).legalActions.find(a=>a.type==='stage_attack_card'&&(seiHistory?!a.faceDown&&s.abilityRuntime!.pack.cards[s.cards.find(c=>c.instanceId===a.cardInstanceId)!.definitionId]?.cardType==='basic_attack':a.faceDown))!;
 dispatch(session,other!.id,supplement);dispatch(session,other!.id,{type:'confirm_staged_attack'});
 s.round.activePhase='action';s.round.startingSeat=owner!.seat;s.round.prioritySeat=other!.seat;
 Object.assign(s.modeState!,{actionTurns:{version:1,round:2,byPlayer:{[owner!.id]:progress,[other!.id]:progress}}});
 session.advanceToNextDecision();expect(s.round.activePhase).toBe('battle');
 (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(s.round).toMatchObject({roundNumber:2,activePhase:'preparation'});
 expect(s.abilityRuntime!.events.filter(e=>e.type==='round_restarted_from_preparation')).toHaveLength(1);
 expect(s.abilityRuntime!.deploymentHistoryThisRound?.byPlayer[owner!.id]??[]).toEqual([]);
 for(let i=0;i<20&&s.round.activePhase==='preparation';i++){
  clearDecisions(session);if(s.round.activePhase==='preparation')expect(session.passPriority(s.players.find(p=>p.seat===s.round.prioritySeat)!.id).ok).toBe(true);
 }
 expect(s.round.activePhase).toBe('advance');
 if(seiHistory){expect(seiComputeSpringInheritance(s,other!.id)).toEqual(previous);expect(validSeiBasicHistory(s)).toBe(true);expect(s.abilityRuntime!.attackPlayFacts).toEqual([]);}
 return {session,ownerId:owner!.id,otherId:other!.id,previous};
}
it('after a native same-round Nursery restart the actual second ordinary deployment records only the new physical location',()=>{
 const resumed=nativeRestart(),ownerId=resumed.ownerId;
 const session=resumed.session,s=session.state;
 expect(s.abilityRuntime!.processedEvents).toContain('deploy-location:2:'+ownerId);
 dispatch(session,ownerId,{type:'deploy_player',locationId:'shinto'});
 expect(s.players.find(p=>p.id===ownerId)!.locationId).toBe('shinto');
 expect(s.abilityRuntime!.deploymentHistoryThisRound?.byPlayer[ownerId]??[]).toEqual(['shinto']);
 const id=nativeRoundAttemptEventId(s,'deploy-location',ownerId);
 expect(id).toBe('deploy-location:2:'+ownerId+':nursery-attempt:1');
 expect(s.abilityRuntime!.processedEvents).toContain(id);
 const restored=restoreMatchSession(session.serializeSession(),auth),rt=restored.state.abilityRuntime!;
 expect(rt.deploymentHistoryThisRound?.byPlayer[ownerId]).toEqual(['shinto']);
 expect(rt.processedEvents).toContain('deploy-location:2:'+ownerId);
 expect(rt.processedEvents).toContain(id);
 // An action marker cannot precede the actual current attempt action entry.
 const early='action-reveal-settled:nursery-attempt:2:1';rt.abilityUsage[early]=2;
 expect(validNativeRoundAttemptStateForRestore(restored.state)).toBe(false);delete rt.abilityUsage[early];
 // Never permit a stale old event, a forged attempt, or a wrong actor identity to execute a callback.
 const revision=rt.revision,history=structuredClone(rt.deploymentHistoryThisRound);
 expect(currentNativeAttemptEventAllowed(restored.state,{id:nativeRoundAttemptEventId(restored.state,'deploy-location','p2'),type:'after_player_deployed_to_battlefield',playerId:'p2',locationId:'shinto'})).toBe(false);
 for(const ev of [{id:'deploy-location:2:'+ownerId,actor:ownerId},{id:id.replace(/:1$/,':999'),actor:ownerId},{id,actor:'p2'}]){
  processAbilityEvent(restored.state,{id:ev.id,type:'after_player_deployed_to_location',playerId:ev.actor,locationId:'shinto',locationChanged:true});
  expect(restored.state.abilityRuntime!.revision).toBe(revision);
  expect(restored.state.abilityRuntime!.deploymentHistoryThisRound).toEqual(history);
 }
});
function secondNativeAction(){
 const {session,ownerId,otherId}=nativeRestart();const s=session.state;
 dispatch(session,ownerId,{type:'deploy_player',locationId:'shinto'});
 dispatch(session,otherId,{type:'deploy_player',locationId:'shinto'});clearDecisions(session);
 expect(s.round).toMatchObject({roundNumber:2,activePhase:'action'});
 return {session,ownerId};
}
it('the real second action-phase entry after Nursery delivers the new attempt action-start exactly once',()=>{
 const {session,ownerId}=secondNativeAction(),s=session.state;
 expect(session.logs.filter(e=>e.type==='phase_started'&&e.phase==='action'&&e.round===2)).toHaveLength(2);
 const firstStart=s.abilityRuntime!.processedEvents.filter(id=>id.startsWith('action-turn-start:2:'+ownerId));
 expect(new Set(firstStart).size).toBe(2);
 const raw='action-turn-start:2:'+ownerId,scoped=nativeRoundAttemptEventId(s,'action-turn-start',ownerId);
 expect(scoped).toBe(raw+':nursery-attempt:1');
 const boundary=s.abilityRuntime!.events.findIndex(e=>e.type==='round_restarted_from_preparation');
 expect(isHistoricalNativeRoundAttemptEvent(s,raw,'action-turn-start',ownerId,2,boundary)).toBe(true);
 expect(isHistoricalNativeRoundAttemptEvent(s,scoped,'action-turn-start',ownerId,2,boundary)).toBe(false);
 expect(isHistoricalNativeRoundAttemptEvent(s,raw,'action-turn-start',ownerId,2,s.abilityRuntime!.events.length)).toBe(false);
 expect(isHistoricalNativeRoundAttemptEvent(s,scoped,'action-turn-start',ownerId,2,s.abilityRuntime!.events.length)).toBe(true);
 const restored=restoreMatchSession(session.serializeSession(),auth),rt=restored.state.abilityRuntime!;
 expect(rt.processedEvents.filter(id=>id===raw||id===scoped)).toEqual([raw,scoped]);
 (restored as unknown as {finishActionReveal():void}).finishActionReveal();
 expect(restored.logs.filter(e=>e.type==='phase_started'&&e.phase==='action'&&e.round===2)).toHaveLength(2);
 expect(restored.state.abilityRuntime!.processedEvents.filter(id=>id===raw||id===scoped)).toEqual([raw,scoped]);
});
it('a separate genuine second action attempt rejects missing or forged signed dispatch provenance',()=>{
 const {session,ownerId}=secondNativeAction(),s=session.state,rt=s.abilityRuntime!;
 const raw='action-turn-start:2:'+ownerId,scoped=nativeRoundAttemptEventId(s,'action-turn-start',ownerId);
 expect(validNativeRoundAttemptStateForRestore(s)).toBe(true);
 // Signed shape must independently bind all new keys to the real dispatch proof and authenticated restart.
 const originalKeys=[...rt.processedEvents];
 for(const variation of ['high','wrong-actor','old-key','missing-proof','duplicate'] as const){
  const r=session.state.abilityRuntime!;
  r.processedEvents=originalKeys.slice();
  if(variation==='high')r.processedEvents.push(scoped.replace(/:1$/,':999'));
  if(variation==='wrong-actor')r.processedEvents[r.processedEvents.indexOf(scoped)]=scoped.replace(ownerId,'not-a-seat');
  if(variation==='old-key')r.processedEvents[r.processedEvents.indexOf(scoped)]=raw;
  if(variation==='missing-proof')r.processedEvents=r.processedEvents.filter(k=>!(k.startsWith('nursery-attempt-dispatch:')&&k.includes(scoped)));
  if(variation==='duplicate')r.processedEvents.push(scoped);
  expect(validNativeRoundAttemptStateForRestore(session.state),variation).toBe(false);
  if(variation==='missing-proof')expect(()=>restoreMatchSession(session.serializeSession(),auth),variation).toThrow();
 }
 session.state.abilityRuntime!.processedEvents=originalKeys;
 expect(validNativeRoundAttemptStateForRestore(session.state)).toBe(true);
 const marker='action-reveal-settled:nursery-attempt:2:1',value=session.state.abilityRuntime!.abilityUsage[marker];
 expect(value).toBe(2);delete session.state.abilityRuntime!.abilityUsage[marker];
 expect(validNativeRoundAttemptStateForRestore(session.state)).toBe(false);
 session.state.abilityRuntime!.abilityUsage[marker]=value!;
});

it('keeps Sei previous-round real play history through the genuine same-numbered restart, dropping only the aborted current attempt',()=>{
 const {session,otherId,previous}=nativeRestart(true);
 const restored=restoreMatchSession(session.serializeSession(),auth);
 expect(seiComputeSpringInheritance(restored.state,otherId)).toEqual(previous);
 expect(validSeiBasicHistory(restored.state)).toBe(true);
},20000);
