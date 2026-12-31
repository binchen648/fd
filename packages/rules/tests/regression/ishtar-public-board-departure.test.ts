import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { automaticEventReceipts, projectAutomaticFacts } from '../../src/projection/automatic-settlement';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';
const auth={persistenceSecret:'ishtar-board-public-audit',persistenceScope:'ishtar-board-public-audit'};
const viewers=['p1','p2','spectator:ishtar-audit'];
const departureType='ishtar_board_departure_committed';
type Room=ReturnType<typeof createMatchSession>;
function send(m:Room,command:Parameters<Room['dispatchPlayerAction']>[1]){
 const result=m.dispatchPlayerAction('p1',command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
}
function fixture(ordinary=false){
 const m=createMatchSession({...auth,seed:73,preserveRosterOrder:true,randomizeInitialSeats:false,
   startingMasterIds:['master.kirei','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.ishtar','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 finishOpeningSession(m);const s=m.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
 advanceAbilityPhase(s,'action',2);for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'shinto';p.mana=12;}
 s.round.prioritySeat=s.players[0]!.seat;s.round.startingSeat=s.players[0]!.seat;initializeActionTurns(s);
 const np=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.ishtar.skill.sc-ishtar-2')!;
 const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!;expect(basic).toBeDefined();
 const baseline=m.projectToClientState(viewers[2]!).logs.length;
 send(m,{type:'skip_normal_move'});
 if(ordinary){
  expect(m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:np.instanceId,faceDown:true}).ok).toBe(false);
  const second=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.instanceId!==basic.instanceId)!;
  send(m,{type:'stage_attack_card',cardInstanceId:second.instanceId});
 }else send(m,{type:'stage_attack_card',cardInstanceId:np.instanceId});
 send(m,{type:'stage_attack_card',cardInstanceId:basic.instanceId,faceDown:true});send(m,{type:'confirm_staged_attack'});
 return {m,baseline,np:np.instanceId,basic:basic.instanceId};
}
function departures(m:Room,viewer:string,baseline:number){
 return m.projectToClientState(viewer).logs.slice(baseline).flatMap(l=>Array.isArray(l.payload?.automaticFacts)?l.payload.automaticFacts:[])
  .filter(f=>f.change?.kind==='board_departure');
}
function check(f:ReturnType<typeof fixture>,m:Room,departed=true){
 for(const viewer of viewers){
  const observed=m.projectToClientState(viewer).view.players.find(p=>p.id==='p1')!;
  expect(observed.locationId).toBe(departed?undefined:'miyama_town');
  const rows=departures(m,viewer,f.baseline);expect(rows).toHaveLength(departed?1:0);
  if(!departed)continue;
  expect(rows[0]).toMatchObject({stage:'action',source:{kind:'rule',id:'player.offboard'},playerId:'p1',audience:'public',change:{kind:'board_departure',from:'miyama_town'},affectedPlayerIds:['p1']});
  expect(rows[0]!.source).toEqual({kind:'rule',id:'player.offboard'});expect(rows[0]!.change).toEqual({kind:'board_departure',from:'miyama_town'});
  expect(JSON.stringify(rows[0])).not.toMatch(/ishtar|cardInstanceId|sourceCardId|sourceCardName|target/);
 }
 expect(m.state.players[0]!.status).toBe('active');
}
it('actual Ishtar face-up attack commits one anonymous public board departure and never replays on signed restore',()=>{
 const f=fixture();const {m}=f;
 expect(m.state.players[0]!.mana).toBe(3);expect(m.state.abilityRuntime!.revealedServants).toContain('p1');
 check(f,m);
 const receipt=m.state.abilityRuntime!.events.find(e=>e.type===departureType)!;expect(receipt).toBeDefined();
 expect(automaticEventReceipts(m.state,'action',[receipt,receipt])).toHaveLength(1);
 for(const invalid of [{...receipt,playerId:'p2'},{...receipt,roundNumber:99},{...receipt,sourceCardId:f.np},
  {...receipt,details:{fromLocationId:'shinto'}},{...receipt,details:{...receipt.details,target:'shinto'}},{...receipt,visibility:'p1'}])
  expect(automaticEventReceipts(m.state,'action',[invalid])).toEqual([]);
 const absent=structuredClone(m.state);absent.abilityRuntime!.events=absent.abilityRuntime!.events.filter(e=>e.type!==departureType);
 expect(automaticEventReceipts(absent,'action',[receipt])).toEqual([]);
 const noPlay=structuredClone(m.state);noPlay.abilityRuntime!.attackPlayFacts=noPlay.abilityRuntime!.attackPlayFacts!.filter(e=>e.instanceId!==f.np);
 expect(automaticEventReceipts(noPlay,'action',[receipt])).toEqual([]);
 expect(automaticEventReceipts(m.state,'preparation',[receipt])).toEqual([]);
 const restored=restoreMatchSession(m.serializeSession(),auth);check(f,restored);
 for(const viewer of viewers)expect(restored.projectToClientState(viewer).recentVisualEvents).toEqual([]);
 // Claim target selection is a separate later action, not a second departure.
 advanceAbilityPhase(restored.state,'battle');restored.state.round.prioritySeat=restored.state.players[0]!.seat;
 send(restored,{type:'activate_ability',cardInstanceId:f.np,abilityId:'sc-ishtar-2.claim-victory'});
 const choice=restored.state.abilityRuntime!.pendingDecision!;
 send(restored,{type:'choose_target',decisionId:choice.id,selectedIds:['shinto']});check(f,restored);
 expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:choice.id,selectedIds:['shinto']}).ok).toBe(false);
 check(f,restoreMatchSession(restored.serializeSession(),auth));
 // Complete the real battle and open the next round; the old fact survives
 // the expired live claim and another signed restore, without a new report.
 let next=restoreMatchSession(restored.serializeSession(),auth);
 const session=next as unknown as {resolveBattlePhase():void;startNextRound():boolean};
 for(let i=0;i<20;i++){
  session.resolveBattlePhase();
  const rt=next.state.abilityRuntime!;
  if(rt.pendingDecision){const d=rt.pendingDecision;expect(next.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}).ok).toBe(true);continue;}
  if(rt.responseWindows.length){const w=rt.responseWindows[0]!;expect(next.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);continue;}
  break;
 }
 expect(session.startNextRound()).toBe(true);finishOpeningSession(next);expect(next.state.round.roundNumber).toBe(3);
 next=restoreMatchSession(next.serializeSession(),auth);
 for(const viewer of viewers)expect(departures(next,viewer,f.baseline)).toHaveLength(1);
},15000);
it('ordinary play and a rejected dark noble phantasm cannot announce an offboard player',()=>{
 const f=fixture(true);check(f,f.m,false);expect(f.m.state.abilityRuntime!.events.filter(e=>e.type===departureType)).toEqual([]);
 const malformed=[{stage:'action',source:{kind:'rule',id:'player.offboard'},playerId:'p1',audience:'public',change:{kind:'board_departure',from:'miyama_town',target:'shinto'}},
 {stage:'action',source:{kind:'rule',id:'player.offboard',name:'secret'},playerId:'p1',audience:'public',change:{kind:'board_departure',from:'miyama_town'}}];
 expect(projectAutomaticFacts(malformed,'p1','fake')).toEqual([]);
},15000);
