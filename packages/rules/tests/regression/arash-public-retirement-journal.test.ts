import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,currentEffectiveServantId} from '../../src/ability/interpreter';
import {ARASH,ARASH_STELLA,ARASH_CLAIRVOYANCE,ARASH_DEVOTION,ARASH_DEATH_RECEIPT,isArashServantDead,committedArashRetirement} from '../../src/ability/arash-stella';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {automaticEventReceipts,projectAutomaticFacts} from '../../src/projection/automatic-settlement';
import {finishOpeningSession} from '../../../../e2e/support/fixed-roster-fixture';
const auth={persistenceSecret:'arash-public-audit',persistenceScope:'arash-public-audit'};
type Room=ReturnType<typeof createMatchSession>;
function send(m:Room,actor:string,cmd:Parameters<Room['dispatchPlayerAction']>[1]){const v=m.dispatchPlayerAction(actor,cmd);expect(v.ok,JSON.stringify(v.rejection)).toBe(true);}
function drain(m:Room){for(let i=0;i<20;i++){const rt=m.state.abilityRuntime!;if(!rt.pendingDecision&&!rt.responseWindows.length)break;if(rt.pendingDecision)send(m,rt.pendingDecision.controllerId,{type:'choose_target',decisionId:rt.pendingDecision.id,selectedIds:rt.pendingDecision.candidates.slice(0,rt.pendingDecision.min)});else send(m,rt.responseWindows[0]!.controllerId,{type:'decline_this_window',windowId:rt.responseWindows[0]!.id});}}
function setup(paused=false,solo=false){
 const m=paused?createMatchSession({...auth,seed:20261253,preserveRosterOrder:true,randomizeInitialSeats:false,
  startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
  startingServantIds:['servant.chiron','servant.arash','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']}):
 createMatchSession({...auth,seed:20261253,preserveRosterOrder:true,randomizeInitialSeats:false,
  startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
  startingServantIds:['servant.arash','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 finishOpeningSession(m);const s=m.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{}});
 const actor=paused?'p2':'p1',foe=paused?'p1':'p2';
 for(const p of s.players){p.locationId=solo?p.id===actor?'shinto':['p2','p3'].includes(p.id)?'miyama_town':'recon':['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=paused?25:12;}
 const stella=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===ARASH_STELLA)!;
 expect(currentEffectiveServantId(s,actor)).toBe(ARASH);
 const hands=(id:string)=>s.cards.filter(c=>c.ownerPlayerId===id&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack');
 const match=paused?hands(foe).flatMap(a=>hands(actor).filter(b=>getEffectiveCardAttributes(s,a.instanceId).some(attr=>getEffectiveCardAttributes(s,b.instanceId).includes(attr))).map(b=>[a,b] as const))[0]:undefined;
 if(paused)expect(match).toBeDefined();
 advanceAbilityPhase(s,'action',1);initializeActionTurns(s);
 // Both native active players play actual physical cards; no fake attack facts or death receipt.
 for(const playerId of ['p1','p2']){
  s.round.prioritySeat=s.players.find(p=>p.id===playerId)!.seat;
  const hand=s.cards.filter(c=>c.ownerPlayerId===playerId&&c.zone==='hand');
  const basic=hand.find(c=>s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  const first=playerId===actor?stella:match?.[0]??basic;
  const second=paused&&playerId===actor?match![1]:hand.find(c=>c.instanceId!==first.instanceId)!;
  expect(first).toBeDefined();expect(second).toBeDefined();
  send(m,playerId,{type:'skip_normal_move'});send(m,playerId,{type:'stage_attack_card',cardInstanceId:first.instanceId});
  send(m,playerId,{type:'stage_attack_card',cardInstanceId:second.instanceId,faceDown:!(paused&&playerId===actor)});send(m,playerId,{type:'confirm_staged_attack'});drain(m);
 }
 expect(s.abilityRuntime!.revealedServants).toContain(actor);
 const baseline=m.projectToClientState('spectator:arash-audit').logs.length;
 s.round.activePhase='battle';s.round.prioritySeat=s.players.find(p=>p.id==='p1')!.seat;
 if(paused){const source=s.cards.find(c=>c.ownerPlayerId===foe&&c.definitionId==='servant.chiron.skill.sc-chiron-2')!;send(m,foe,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-chiron-2.exchange'});}
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 return {m,actor,foe,stella:stella.instanceId,baseline};
}
const viewers=['p1','p2','spectator:arash-audit'];
function facts(m:Room,viewer:string,baseline:number){
 return m.projectToClientState(viewer).logs.slice(baseline).flatMap(l=>Array.isArray(l.payload?.automaticFacts)?l.payload.automaticFacts:[])
  .filter(f=>f.change?.kind==='identity'&&f.change.identity==='servant_retired');
}
function check(m:Room,f:ReturnType<typeof setup>){
 const s=m.state;
 expect(isArashServantDead(s,f.actor)).toBe(true);expect(s.players.find(p=>p.id===f.actor)?.status).toBe('active');
 expect(s.cards.find(c=>c.definitionId===ARASH_CLAIRVOYANCE&&c.ownerPlayerId===f.actor)?.zone).toBe('removed_from_game');
 expect(s.cards.find(c=>c.definitionId===ARASH_DEVOTION&&c.ownerPlayerId===f.actor)?.zone).toBe('skill');
 expect(s.abilityRuntime!.events.filter(e=>e.type===ARASH_DEATH_RECEIPT)).toHaveLength(1);
 for(const viewer of viewers){
  const row=m.projectToClientState(viewer).view.players.find(p=>p.id===f.actor);expect(row?.servantDead).toBe(true);
  const observed=facts(m,viewer,f.baseline);expect(observed).toHaveLength(1);const receipt=observed[0]!;
  expect(receipt).toMatchObject({source:{kind:'rule',id:'servant.retired'},stage:'battle',playerId:f.actor,audience:'public',change:{kind:'identity',identity:'servant_retired'},affectedPlayerIds:[f.actor]});
  expect(receipt.source).toEqual({kind:'rule',id:'servant.retired'});expect(receipt.change).toEqual({kind:'identity',identity:'servant_retired'});
  expect(JSON.stringify(receipt)).not.toMatch(/servant\.arash|stella|battleParticipants|sourceCardName|sourceCardId|cardInstanceId|流星一条/);
 }
}
it('automatic native Arash retirement emits one anonymous durable identity, keeps the player active, and survives real next round and restore',()=>{
 const f=setup();drain(f.m);check(f.m,f);
 for(const viewer of viewers){
  const visual=(f.m.projectToClientState(viewer).recentVisualEvents??[]).filter(e=>e.kind==='card_zone_transition'&&e.actorPlayerId===f.actor&&e.transitionKind==='remove_from_game');
  expect(visual).toHaveLength(viewer===f.actor?2:1);
 }
 const receipt=f.m.state.abilityRuntime!.events.find(e=>e.type===ARASH_DEATH_RECEIPT)!;
 expect(committedArashRetirement(f.m.state,receipt)).toBe(true);
 expect(automaticEventReceipts(f.m.state,'battle',[receipt,receipt])).toHaveLength(1);
 for(const forged of [{...receipt,playerId:f.foe},{...receipt,sourceCardId:'forged'},{...receipt,visibility:'p1'},
   {...receipt,details:{...receipt.details,battleParticipants:JSON.stringify([f.actor])}},{...receipt,details:{...receipt.details,battleTerminalEventId:'invalid'}},{...receipt,details:{...receipt.details,playedAtSequence:'99999'}}])
  expect(automaticEventReceipts(f.m.state,'battle',[forged])).toEqual([]);
 const noProof=structuredClone(f.m.state);noProof.abilityRuntime!.events=noProof.abilityRuntime!.events.filter(e=>e.type!==ARASH_DEATH_RECEIPT);
 expect(automaticEventReceipts(noProof,'battle',[receipt])).toEqual([]);
 let room=restoreMatchSession(f.m.serializeSession(),auth);check(room,f);
 for(const viewer of viewers)expect((room.projectToClientState(viewer).recentVisualEvents??[]).filter(e=>e.kind==='card_zone_transition'&&e.actorPlayerId===f.actor&&e.transitionKind==='remove_from_game')).toEqual([]);
 const round=room as unknown as {startNextRound():boolean};expect(round.startNextRound()).toBe(true);finishOpeningSession(room);expect(room.state.round.roundNumber).toBe(2);
 expect(committedArashRetirement(room.state,receipt)).toBe(true);check(room,f);
 room=restoreMatchSession(room.serializeSession(),auth);check(room,f);
},20000);
it('native Chiron result choice pauses before Arash retirement, signed true response resumes once without duplicate output',()=>{
 const f=setup(true);let room=f.m;
 const pending=room.state.abilityRuntime!.pendingDecision!;
 expect(pending?.context.abilityId).toBe('sc-chiron-2.exchange.settle');
 expect(room.state.abilityRuntime!.pendingPostScoringCursor).toBeDefined();
 expect(isArashServantDead(room.state,f.actor)).toBe(false);expect(facts(room,'spectator:arash-audit',f.baseline)).toEqual([]);
 room=restoreMatchSession(room.serializeSession(),auth);
 const command={type:'choose_target' as const,decisionId:pending.id,selectedIds:[pending.candidates[0]!]};
 expect(room.dispatchPlayerAction(f.actor,command).ok).toBe(false);
 send(room,pending.controllerId,command);drain(room);
 room.runUntilHumanInputOrStop();check(room,f);
 expect(room.dispatchPlayerAction(pending.controllerId,command).ok).toBe(false);check(room,f);
 check(restoreMatchSession(room.serializeSession(),auth),f);
},20000);
it('uncontested actual Stella cannot announce false retirement',()=>{
 const f=setup(false,true);drain(f.m);
 expect(isArashServantDead(f.m.state,f.actor)).toBe(false);
 expect(f.m.state.abilityRuntime!.events.filter(e=>e.type===ARASH_DEATH_RECEIPT)).toEqual([]);
 for(const viewer of viewers)expect(facts(f.m,viewer,f.baseline)).toEqual([]);
 const invalid=[{stage:'battle',source:{kind:'rule',id:'servant.retired',name:'private'},playerId:f.actor,audience:'public',change:{kind:'identity',identity:'servant_retired'}},{stage:'battle',source:{kind:'rule',id:'servant.retired'},playerId:f.actor,audience:'owner',ownerId:f.actor,change:{kind:'identity',identity:'servant_retired'}}];
 expect(projectAutomaticFacts(invalid,f.actor,'forged')).toEqual([]);
},20000);
