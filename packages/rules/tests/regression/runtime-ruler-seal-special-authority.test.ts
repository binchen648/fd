import { expect,it } from 'vitest';
import { createPostOpeningSession,humans,referenceSevenMasters,referenceSevenServants,playPair,dispatch,type Session } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase,currentEffectiveServantClass,initializeActionTurns } from '../../src/ability/interpreter';
import { listEventRuleCandidates,moveEventRuleCandidates } from '../../src/ability/event-rule';
import { SION_RULER_GRANT,BISHAMONTEN_SEAL_GRANT } from '../../src/ability/ruler-seal';

function setup(servant:string,master=referenceSevenMasters[0],eventPoolId?:string) {
 const room=createPostOpeningSession({seed:20261226,preserveRosterOrder:true,startingMasterIds:[master,...referenceSevenMasters.slice(1)],startingServantIds:[servant,...referenceSevenServants.slice(1)],humanPlayerIds:humans,...(eventPoolId?{eventPoolId}:{})});
 const s=room.state;s.round.activePhase='action';s.round.prioritySeat=1;
 const r=s.abilityRuntime!,existing=listEventRuleCandidates(s,r.pack,['event_battlefield']);
 if(existing.length)moveEventRuleCandidates(s,r.pack,existing.map(x=>x.token),'event_discard');
 s.currentSituationModifiers=[];s.modeState={...s.modeState,closedLocations:[],cardPlayForbids:[]};
 for(const p of s.players){p.mana=12;p.locationId=p.id==='p1'||p.id==='p2'?'shinto':'magic_workshop';}
 initializeActionTurns(s);return room;
}
function stage(room:Session,id:string){dispatch(room,'p1',{type:'skip_normal_move'});playPair(room,'p1',id);}
function choose(room:Session,actor:string,ids:string[]){const d=room.getPlayerView(actor).pendingDecision!;expect(d).toBeDefined();expect(d.candidates).toEqual(expect.arrayContaining(ids));dispatch(room,actor,{type:'choose_target',decisionId:d.id,selectedIds:ids});}
function settleBattle(room:Session){room.state.round.activePhase='battle';(room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();}
function spend(room:Session,actor:string,bindingId:string){
 const s=room.state;advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;initializeActionTurns(s);
 expect(room.getPlayerView(actor).legalActions).toContainEqual(expect.objectContaining({type:'use_ruler_seal_binding',bindingId}));
 dispatch(room,actor,{type:'use_ruler_seal_binding',bindingId});choose(room,actor,['lock_movement']);
 expect(s.abilityRuntime!.rulerSealBindings.find(b=>b.id===bindingId)?.spent).toBe(true);
}

it('Sion trained temporary authorization remains usable through the trained grant',()=>{
 const room=setup('servant.morgan','master.sion'),s=room.state;
 const school=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.sion.skill.s3')!;
 const origin=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.sion.skill.s1')!;
 const training=s.abilityRuntime!.cardState[school.instanceId]!;
 const originalId=training.trainingCover!.coveredInstanceId;training.sionCafeteriaExperience=2;
 Object.assign(s.round,{roundNumber:3,activePhase:'preparation',prioritySeat:1,startingSeat:1});
 dispatch(room,'p1',{type:'activate_ability',cardInstanceId:origin.instanceId,abilityId:'sion.s1.train-class-ex'});
 expect(s.cards.find(c=>c.instanceId===originalId)?.definitionId).toBe('master.sion.skill.s14');
 advanceAbilityPhase(s,'advance',3);s.round.prioritySeat=1;
 dispatch(room,'p1',{type:'activate_ability',cardInstanceId:originalId,abilityId:SION_RULER_GRANT});choose(room,'p1',['p2']);
 const b=s.abilityRuntime!.rulerSealBindings.find(b=>b.abilityId===SION_RULER_GRANT&&b.issuerPlayerId==='p1')!;expect(b).toBeDefined();
 expect(currentEffectiveServantClass(s,'p1')).toBe('Ruler');spend(room,'p1',b.id);
});

it('Kagetora battle-loser grant gives Rider the precise reverse seal permission',()=>{
 const room=setup('servant.kagetora'),s=room.state;stage(room,'p1-servant.kagetora.skill.sc-kagetora-1');settleBattle(room);
 const d=room.getPlayerView('p1').pendingDecision;expect(d?.context?.abilityId??s.abilityRuntime!.pendingDecision?.context.abilityId).toBe(BISHAMONTEN_SEAL_GRANT);
 choose(room,'p1',['p2']);const b=s.abilityRuntime!.rulerSealBindings.find(b=>b.abilityId===BISHAMONTEN_SEAL_GRANT&&b.issuerPlayerId==='p2')!;expect(b).toBeDefined();
 expect(currentEffectiveServantClass(s,'p2')).toBe('Rider');spend(room,'p2',b.id);
});

it('Angel Heart grants a real Caster winner an independent usable event seal',()=>{
 const room=setup('servant.artoriac',referenceSevenMasters[0],'event-set.midsummer'),s=room.state,r=s.abilityRuntime!;
 const token=listEventRuleCandidates(s,r.pack,['event_deck','event_discard']).find(x=>x.eventCardId==='event.midsummer.angel_heart')!;expect(token).toBeDefined();
 moveEventRuleCandidates(s,r.pack,[token.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 stage(room,'p1-servant.artoriac.skill.sc-artoriac-2');settleBattle(room);
 for(let i=0;i<12;i++){
   const w=s.abilityRuntime!.responseWindows[0];if(!w||w.opens==='event.midsummer.angel_heart.bind_defeated_player')break;
   dispatch(room,w.controllerId,{type:'decline_this_window',windowId:w.id});
 }
 const w=s.abilityRuntime!.responseWindows.find(w=>w.opens==='event.midsummer.angel_heart.bind_defeated_player')!;expect(w).toBeDefined();
 dispatch(room,'p1',{type:'resolve_response',windowId:w.id,cardInstanceId:'p2',abilityId:'event.midsummer.angel_heart.bind_defeated_player'});
 // Settle any unrelated remaining optional winner response without changing the event grant.
 for(let i=0;i<12&&s.abilityRuntime!.responseWindows.length;i++){const x=s.abilityRuntime!.responseWindows[0]!;dispatch(room,x.controllerId,{type:'decline_this_window',windowId:x.id});}
 const b=s.abilityRuntime!.rulerSealBindings.find(b=>b.issuerPlayerId==='p1'&&b.boundPlayerId==='p2'&&b.abilityId.startsWith('event.midsummer.angel_heart'))!;expect(b).toBeDefined();
 expect(currentEffectiveServantClass(s,'p1')).toBe('Caster');spend(room,'p1',b.id);
});
