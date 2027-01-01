import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { expect,it } from 'vitest';
import { createPostOpeningSession, humans, playPair, dispatch } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase, processAbilityEvent } from '../../src/ability/interpreter';
import { exactVerifiedNurseryRestartReceipt, exactVerifiedNurseryRestartSource } from '../../src/ability/nursery-restart-source';
import { restartBoundaries } from '../../src/ability/round-restart-provenance';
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
function nativeRestart(scenario:'standard'|'sei-history'|'book-owner'='standard'){
 const bookOwner=scenario==='book-owner',seiHistory=scenario==='sei-history';
 const session=bookOwner?createPostOpeningSession({...auth,seed:31,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
   startingMasterIds:['master.shinji','master.sakura','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.nursery','servant.artoria-alt','servant.achilles','servant.drake','servant.ereshkigal','servant.tomoe','servant.kintoki']}):
   createPostOpeningSession({...auth,seed:31,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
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
 const {session,otherId,previous}=nativeRestart('sei-history');
 const restored=restoreMatchSession(session.serializeSession(),auth);
 expect(seiComputeSpringInheritance(restored.state,otherId)).toEqual(previous);
 expect(validSeiBasicHistory(restored.state)).toBe(true);
},20000);

it('a genuine Book retirement after a genuine Nursery restart keeps the verified attempt, but not live authority',()=>{
 const {session,ownerId,otherId}=nativeRestart('book-owner'),s=session.state;
 dispatch(session,ownerId,{type:'deploy_player',locationId:'shinto'});
 dispatch(session,otherId,{type:'deploy_player',locationId:'shinto'});clearDecisions(session);
 const rt=s.abilityRuntime!,restart=rt.events.find(e=>e.type==='round_restarted_from_preparation')!;
 const scoped='action-turn-start:2:'+ownerId+':nursery-attempt:1';
 expect(exactVerifiedNurseryRestartReceipt(s,restart)).toBe(true);
 expect(nativeRoundAttemptEventId(s,'action-turn-start',ownerId)).toBe(scoped);
 expect(validNativeRoundAttemptStateForRestore(s)).toBe(true);
 // Bounded current action-turn setup, but actual last Seal and round-end commands commit the Book.
 const owner=s.players.find(p=>p.id===ownerId)! as (typeof s.players)[number] & {commandSpells:number};
 owner.mana=6;owner.commandSpells=1;s.round.prioritySeat=owner.seat;owner.locationId='miyama_town';
 const lastSeal={type:'activate_ability',cardInstanceId:ownerId+'-master.shinji.command-spell',abilityId:'command-spell.gain-mana'} as const;
 expect(session.getPlayerView(ownerId).legalActions).toContainEqual(expect.objectContaining(lastSeal));
 dispatch(session,ownerId,lastSeal);clearDecisions(session);
 s.round.activePhase='battle';s.round.startingSeat=owner.seat;s.round.prioritySeat=s.players.find(p=>p.id===otherId)!.seat;
 s.currentSituationModifiers=[];s.eventPlacements=[];
 for(const p of s.players)p.locationId='magic_workshop';
 expect(session.passPriority(otherId).ok).toBe(true);
 const after=session.state,r=after.abilityRuntime!,event=r.events.find(e=>e.type==='round_restarted_from_preparation')!;
 const record=r.events.find(e=>e.type==='servant_replaced'&&e.playerId===ownerId)!;
 const retired=after.cards.find(c=>c.instanceId===event.sourceCardId)!;
 expect(after.round.activePhase).toBe('round_end');
 const newId=after.players.find(p=>p.id===ownerId)!.servantCardId;
 expect(newId).not.toBe('servant.nursery');
 expect(after.servantOwnership!['servant.nursery']).toBeNull();
 expect(retired.zone).toBe('removed_from_game');
 expect(r.events.indexOf(record)).toBeGreaterThan(r.events.indexOf(event));
 expect(exactVerifiedNurseryRestartSource(after,ownerId,retired.instanceId,2,r.events.length)).toBe(false);
 expect(r.cardState[ownerId+'-servant.nursery.skill.sc-nursery-2']).toBeUndefined();
 expect(r.cardState[ownerId+'-servant.nursery.skill.sc-nursery-3']).toBeUndefined();
 expect(exactVerifiedNurseryRestartReceipt(after,event)).toBe(true);
 expect(exactVerifiedNurseryRestartReceipt(after,structuredClone(event))).toBe(false);
 expect(nativeRoundAttemptEventId(after,'action-turn-start',ownerId)).toBe(scoped);
 expect(restartBoundaries(after)?.get(2)).toEqual([r.events.indexOf(event)]);
 expect(validNativeRoundAttemptStateForRestore(after)).toBe(true);
 for(const viewer of [otherId,'spectator:nursery-book']){
   const payload=JSON.stringify(session.projectToClientState(viewer));
   expect(payload).not.toContain(newId);
 }
 const restored=restoreMatchSession(session.serializeSession(),auth);
 expect(validNativeRoundAttemptStateForRestore(restored.state)).toBe(true);
 expect(nativeRoundAttemptEventId(restored.state,'action-turn-start',ownerId)).toBe(scoped);
 // An exact historic receipt is accepted, not arbitrary former identity or a plain legacy Book row.
 const rr=r.events.indexOf(record),snapshot=structuredClone(after);
 for(const variant of ['wrong-actor','wrong-round','wrong-former','wrong-new','wrong-slot','missing-old-slot-and-ticket','wrong-new-slot','wrong-new-owner','wrong-retired-state','wrong-unplayed-state','wrong-order','wrong-done','legacy-row'] as const){
   const copy=structuredClone(snapshot),runtime=copy.abilityRuntime!,rep=runtime.events[rr]!;
   if(variant==='wrong-actor')rep.playerId=otherId;
   if(variant==='wrong-round')rep.roundNumber=1;
   if(variant==='wrong-former')rep.details!.previousServantDefinitionId='servant.artoria-alt';
   if(variant==='wrong-new')rep.details!.servantDefinitionId='servant.nursery';
   if(variant==='wrong-slot')rep.details!.retiredNurserySkillInstances='[]';
   if(variant==='missing-old-slot-and-ticket'){
     const missing=ownerId+'-servant.nursery.skill.sc-nursery-2';
     copy.cards=copy.cards.filter(c=>c.instanceId!==missing);
     const slots=JSON.parse(rep.details!.retiredNurserySkillInstances!) as string[][];
     rep.details!.retiredNurserySkillInstances=JSON.stringify(slots.filter(([id])=>id!==missing));
   }
   if(variant==='wrong-new-slot')rep.details!.skillInstances='[]';
   if(variant==='wrong-new-owner'){
     const slots=JSON.parse(rep.details!.skillInstances!) as string[][];
     copy.cards.find(c=>c.instanceId===slots[0]![0])!.ownerPlayerId=otherId;
   }
   if(variant==='wrong-retired-state')runtime.cardState[retired.instanceId]!.active=true;
   if(variant==='wrong-unplayed-state')runtime.cardState[ownerId+'-servant.nursery.skill.sc-nursery-2']={active:true,faceDown:false,playedRound:2};
   if(variant==='wrong-order'){runtime.events.splice(rr,1);runtime.events.unshift(rep);}
   if(variant==='wrong-done')delete runtime.abilityUsage[rep.sourceCardId+':shinji-book-done'];
   if(variant==='legacy-row'){delete rep.roundNumber;delete rep.visibility;delete rep.details;}
   const historical=runtime.events.find(e=>e.type==='round_restarted_from_preparation')!;
   expect(exactVerifiedNurseryRestartReceipt(copy,historical),variant).toBe(false);
   expect(restartBoundaries(copy),variant).toBeUndefined();
   expect(validNativeRoundAttemptStateForRestore(copy),variant).toBe(false);
 }
});
