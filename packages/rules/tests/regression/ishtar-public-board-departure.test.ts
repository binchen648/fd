import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { automaticAbilityReceipts, automaticEventReceipts, projectAutomaticFacts } from '../../src/projection/automatic-settlement';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';
import { nativeRoundAttempt } from '../../src/ability/round-attempt-event';
import { cloneDoExecutionState } from '../../src/do-incremental-capture';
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

it('reports each real Ishtar departure of a different Nursery attempt at most once',()=>{
 let room=createMatchSession({...auth,seed:73,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingBonusManaByPlayerId:{p1:18,p2:14,p3:14},
    startingMasterIds:['master.kirei','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.ishtar','servant.nursery','servant.artoria-alt','servant.drake','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 finishOpeningSession(room);
 const preferred:Record<string,string>={p1:'servant.ishtar.skill.sc-ishtar-2',p2:'servant.nursery.skill.sc-nursery-1',p3:'servant.artoria-alt.skill.sc-artoria-alt-1'};
 const actor='p1',player=(id:string)=>room.state.players.find(p=>p.id===id)!;
 const source=(id:string)=>room.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===preferred[id])?.instanceId;
 const send=(id:string,command:Parameters<Room['dispatchPlayerAction']>[1])=>{
  const result=room.dispatchPlayerAction(id,command);expect(result.ok,JSON.stringify({id,command,rejection:result.rejection})).toBe(true);
 };
 const claims=()=>room.state.abilityRuntime!.events.filter(e=>e.type===departureType);
 type Command=Parameters<Room['dispatchPlayerAction']>[1];
 const staged=new Set<string>();
 let firstFactId:string|undefined,restarted=false,restored=false,second=false,paidForSecond=false;
 function latestFacts(viewer:string){
  const logs=room.projectToClientState(viewer).logs;
  let lastReset=-1;for(let i=logs.length-1;i>=0;i--)if(logs[i]!.type==='round_restarted'){lastReset=i;break;}
  return logs.slice(lastReset+1).flatMap(l=>Array.isArray(l.payload?.automaticFacts)?l.payload.automaticFacts:[]).filter(f=>f.change?.kind==='board_departure');
 }
 const checkFact=(viewer:string,id?:string)=>{
  const facts=latestFacts(viewer);expect(facts).toHaveLength(1);const f=facts[0]!;
  expect(f).toMatchObject({source:{kind:'rule',id:'player.offboard'},playerId:actor,audience:'public',change:{kind:'board_departure',from:'shinto'},affectedPlayerIds:[actor]});
  expect(JSON.stringify(f)).not.toMatch(/ishtar|sourceCard|cardInstance|claim|attempt|target/);
  if(id)expect(f.id).not.toBe(id);
  return f.id;
 };
 for(let step=0;step<220&&!second;step++){
  const state=room.state,rt=state.abilityRuntime!;
  if(claims().length===1&&!firstFactId){
   expect(player(actor).locationId).toBeUndefined();expect(nativeRoundAttempt(state)).toBe(0);
   // The real native command already committed the public row before the restart.
   firstFactId=checkFact(viewers[0]!);for(const viewer of viewers.slice(1))expect(checkFact(viewer)).toBe(firstFactId);
   const e=claims()[0]!;
   expect(automaticEventReceipts(state,'action',[e,e])).toHaveLength(1);
  }
  if(!restarted&&rt.events.some(e=>e.type==='round_restarted_from_preparation')){
   restarted=true;staged.clear();expect(firstFactId).toBeDefined();
   expect(state.round).toMatchObject({roundNumber:1,activePhase:'preparation'});expect(nativeRoundAttempt(state)).toBe(1);
   expect(automaticEventReceipts(state,'action',claims())).toEqual([]);
   for(const viewer of viewers)expect(latestFacts(viewer)).toEqual([]);
  }
  if(restarted&&!restored&&player(actor).locationId){
   room=restoreMatchSession(room.serializeSession(),auth);restored=true;
   expect(player(actor).locationId).toBe('shinto');
   for(const viewer of viewers)expect(latestFacts(viewer)).toEqual([]);
   continue;
  }
  if(claims().length===2){
   second=true;
   expect(restarted&&restored&&paidForSecond).toBe(true);
   expect(player(actor).locationId).toBeUndefined();expect(nativeRoundAttempt(state)).toBe(1);
   const [old,current]=claims();
   expect(nativeRoundAttempt(state,1,rt.events.indexOf(old!))).toBe(0);
   expect(nativeRoundAttempt(state,1,rt.events.indexOf(current!))).toBe(1);
   expect(automaticEventReceipts(state,'action',[old!])).toEqual([]);
   expect(automaticEventReceipts(state,'action',[structuredClone(current!)])).toEqual([]);
   expect(automaticEventReceipts(state,'action',[old!,current!,current!])).toHaveLength(1);
   // Automatic publication reads the event slice from the same authoritative state.
   // Even a durable fork owns its own archived rows; use those references, never a previous state's event object.
   const at=rt.events.indexOf(current!);
   const fork=cloneDoExecutionState(state,true)!;
   const tail=fork.abilityRuntime!.events.slice(at,at+1);
   expect(automaticAbilityReceipts(fork,'battle',tail)).toEqual([
    {stage:'battle',source:{kind:'rule',id:'player.offboard'},playerId:actor,audience:'public',change:{kind:'board_departure',from:'shinto'}},
   ]);
   expect(automaticEventReceipts(fork,'action',[current!])).toEqual([]);
   const secondId=checkFact(viewers[0]!,firstFactId);for(const viewer of viewers.slice(1))expect(checkFact(viewer,firstFactId)).toBe(secondId);
   room=restoreMatchSession(room.serializeSession(),auth);
   expect(player(actor).locationId).toBeUndefined();
   for(const viewer of viewers)expect(checkFact(viewer,firstFactId)).toBe(secondId);
   expect(room.projectToClientState(viewers[2]!).recentVisualEvents).toEqual([]);
   break;
  }
  const d=rt.pendingDecision,w=rt.responseWindows[0];
  if(d){send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});continue;}
  if(w){send(w.controllerId,{type:'decline_this_window',windowId:w.id});continue;}
  const id=state.players.find(p=>p.seat===state.round.prioritySeat)!.id;
  const actions=room.getPlayerView(id).legalActions;
  let command:Command|undefined;
  if(state.round.activePhase==='advance'){
   const target=id==='p4'?'miyama_town':['p1','p2','p3'].includes(id)?'shinto':'recon';
   command=(actions.find(a=>a.type==='deploy_player'&&a.locationId===target)??actions.find(a=>a.type==='deploy_player')) as Command|undefined;
  }else if(state.round.activePhase==='action'){
   command=actions.find(a=>a.type==='skip_normal_move') as Command|undefined;
   if(!command&&restarted&&id===actor&&!paidForSecond){
    const initialMana=player(actor).mana,initialSeals=player(actor).commandSpells;
    for(let i=0;i<2&&player(actor).mana<9;i++){
     const gain=room.getPlayerView(actor).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId==='command-spell.gain-mana');
     expect(gain).toBeDefined();
     send(actor,gain as Command);
    }
    expect(player(actor).mana).toBeGreaterThanOrEqual(9);
    expect(player(actor).mana).toBe(initialMana+4*(initialSeals-player(actor).commandSpells));
    paidForSecond=true;continue;
   }
   if(!command&&!staged.has(id)){
    const chosen=actions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===source(id)&&!a.faceDown);
    if(chosen){command=chosen as Command|undefined;staged.add(id);}
   }
   if(!command)command=(actions.find(a=>a.type==='confirm_staged_attack')??actions.find(a=>a.type==='complete_empty_regular_play')??actions.find(a=>a.type==='stage_attack_card'&&a.faceDown)??actions.find(a=>a.type==='stage_attack_card')) as Command|undefined;
  }
  if(command)send(id,command);else expect(room.passPriority(id).ok).toBe(true);
  expect(room.state.round.roundNumber).toBe(1);
 }
 expect({restarted,restored,second,paidForSecond}).toEqual({restarted:true,restored:true,second:true,paidForSecond:true});
},60000);
