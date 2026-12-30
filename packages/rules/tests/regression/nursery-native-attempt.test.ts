import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { expect,it } from 'vitest';
import { createPostOpeningSession, humans, playPair, dispatch } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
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
function nativeRestart(){
 const session=createPostOpeningSession({...auth,seed:31,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
   startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.nursery','servant.artoria-alt','servant.achilles','servant.drake','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=session.state,[owner,other]=s.players,source=s.cards.find(c=>c.ownerPlayerId===owner!.id&&c.definitionId===sourceDefinition)!;
 s.round.activePhase='action';s.round.prioritySeat=owner!.seat;owner!.mana=20;owner!.locationId=location;
 s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
 dispatch(session,owner!.id,{type:'skip_normal_move'});playPair(session,owner!.id,source.instanceId);clearDecisions(session);
 expect(s.abilityRuntime!.cardState[source.instanceId]).toMatchObject({active:true,faceDown:false,playedRound:1});
 advanceAbilityPhase(s,'advance',2);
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
 const supplement=session.getPlayerView(other!.id).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown)!;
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
 return {session,ownerId:owner!.id,otherId:other!.id};
}
it('after a native same-round Nursery restart the actual second ordinary deployment records only the new physical location',()=>{
 const {session,ownerId}=nativeRestart();const s=session.state;
 dispatch(session,ownerId,{type:'deploy_player',locationId:'shinto'});
 expect(s.players.find(p=>p.id===ownerId)!.locationId).toBe('shinto');
 expect(s.abilityRuntime!.deploymentHistoryThisRound?.byPlayer[ownerId]??[]).toEqual(['shinto']);
});
it('the real second action-phase entry after Nursery delivers the new attempt action-start exactly once',()=>{
 const {session,ownerId,otherId}=nativeRestart();const s=session.state;
 dispatch(session,ownerId,{type:'deploy_player',locationId:'shinto'});
 dispatch(session,otherId,{type:'deploy_player',locationId:'shinto'});clearDecisions(session);
 expect(s.round).toMatchObject({roundNumber:2,activePhase:'action'});
 expect(session.logs.filter(e=>e.type==='phase_started'&&e.phase==='action'&&e.round===2)).toHaveLength(2);
 const firstStart=s.abilityRuntime!.processedEvents.filter(id=>id.includes('action-turn-start:2:'+ownerId));
 expect(new Set(firstStart).size).toBe(2);
});
