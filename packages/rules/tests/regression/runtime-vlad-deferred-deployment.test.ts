import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns, processAbilityEvent } from '../../src/ability/interpreter';
import { assignDeploymentTerrain, occupiedTerrainSlots, ownedTerrainBase } from '../../src/ability/terrain-state';
import { terrainBonusAt } from '../../src/core/terrain-advantage';
import { situationById } from '../../src/core/match-situations';
import { activeMoonMerge } from '../../src/ability/moon-merge';
import type { AbilityCommand, AbilityEvent } from '../../src/ability/types';
import { finishOpening, humans } from '../acceptance/seven-roster-test-helpers';

type Room = ReturnType<typeof createMatchSession>;
const sourceId='p1-servant.vlad.skill.sc-vlad-1';
const field='miyama_town';
const auth={persistenceSecret:'vlad-deployment-signed-evidence',persistenceScope:'vlad-deployment-round-transition'};

function send(room:Room, actor:string, command:AbilityCommand):void {
  const out=room.dispatchPlayerAction(actor,command);
  expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
}
function drain(room:Room):void {
  for(let i=0;i<50;i++){
    const r=room.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(!d&&!w)return;
    if(d)send(room,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else send(room,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  throw Error('Unsettled native window');
}
function boundedRound(winning:boolean,declared:boolean,round=10,field:'miyama_town'|'shinto'='miyama_town'):Room {
  const room=createMatchSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,offlineReplaySnapshots:'none',seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.kayneth','master.maiya','master.kiritsugu','master.shinji','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.vlad','servant.bb','servant.astolfo','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(room);
  advanceAbilityPhase(room.state,'action',round);drain(room);
  const s=room.state;
  // Bounded resources/positions, but use the actual standard situation and
  // production ability, physical terrain slots, combat/scoring and next-round engine.
  s.round.startingSeat=1;s.round.prioritySeat=1;
  s.eventPlacements=[];s.modeState!.terrainAssignments={};
  const situation=situationById.get(round===10?'situation.gate_of_hell':round===9?'situation.fate_night':'situation.turning_point')!;
  const engine=room as unknown as {applySituation(s:typeof room.state,definition:typeof situation):void;applySituationModeState(s:typeof room.state,definition:typeof situation):void};
  engine.applySituation(s,situation);engine.applySituationModeState(s,situation);
  for(const [i,p] of s.players.entries()){
    p.mana=25;p.vp=20-i;
    p.locationId=p.id==='p1'||p.id==='p2'?field:p.id==='p3'?'magic_workshop':undefined;
  }
  const strong=winning?'p1':'p2',weak=winning?'p2':'p1';
  expect(assignDeploymentTerrain(s,strong,field,[0,1,2])).toBe(0);
  expect(assignDeploymentTerrain(s,weak,field,[1,2])).toBe(1);
  initializeActionTurns(s);drain(room);
  send(room,'p1',{type:'skip_normal_move'});
  if(winning) {
    expect(terrainBonusAt(room.state,field,'p1',0)).toBe(3);
    send(room,'p1',{type:'activate_ability',cardInstanceId:sourceId,abilityId:'sc-vlad-1.double-terrain'});drain(room);
    expect(terrainBonusAt(room.state,field,'p1',0)).toBe(6);
  }
  advanceAbilityPhase(room.state,'battle',round);drain(room);room.state.round.prioritySeat=1;
  if(declared){
    const mana=room.state.players[0]!.mana;
    send(room,'p1',{type:'activate_ability',cardInstanceId:sourceId,abilityId:'sc-vlad-1.defend'});drain(room);
    expect(room.state.players[0]!.mana).toBe(mana-1);
    expect(deployments(room)).toEqual([{sourceId,playerId:'p1',locationId:field,round,due:round+1,confirmed:false}]);
  }
  return room;
}
function deployments(room:Room){
  return (room.state.modeState as {vladDeployments?:unknown[]}).vladDeployments??[];
}
function settle(room:Room,location=field){
  (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();drain(room);
  expect(room.state.round.activePhase).toBe('round_end');
  const snapshot=Object.values(room.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(b=>b.battlefieldId===location)!;
  expect(snapshot).toBeDefined();
  expect(room.state.battleResults).toEqual([]); // The real scoring resolver retires this transient array.
  return snapshot;
}
function next(room:Room,prior=10){
  expect((room as unknown as {startNextRound():boolean}).startNextRound()).toBe(true);
  drain(room);
  expect(room.state.round.roundNumber).toBe(prior+1);
  if(prior===10)expect(room.state.currentSituationCardId).toBe('situation.heavens_cup');
  expect(room.state.modeState!.closedLocations??[]).not.toContain(field);
}
it.each([3,6,10])('real Vlad victory in round %s deploys at the highest legal terrain next round after scoring retired its temporary result',(round)=>{
  let room=boundedRound(true,true,round);
  const result=settle(room);
  expect(result.winners).toEqual(['p1']);
  expect(result.battleParticipantIds).toContain('p1');
  const confirmed=structuredClone(deployments(room));
  // Replay the actual scored result after the native queue has been consumed.
  // No duplicate obligation or second deployment may be produced.
  processAbilityEvent(room.state,{type:'after_battle_result_determined',id:result.resultId,
    battlePhaseResolutionId:result.battlePhaseResolutionId,battleId:result.battleId,resultId:result.resultId,
    battlefieldId:result.battlefieldId,locationId:result.battlefieldId,battleParticipantIds:result.battleParticipantIds,
    battleResult:{winners:result.winners,loserIds:result.loserIds}});
  expect(deployments(room)).toEqual(confirmed);
  if(round===10){
    room=restoreMatchSession(JSON.parse(JSON.stringify(room.serializeSession())),auth);
    expect(deployments(room)).toEqual(confirmed);
  }
  next(room,round);
  console.log('Vlad actual transition',JSON.stringify({round,confirmed,location:room.state.players[0]!.locationId,slots:occupiedTerrainSlots(room.state,field),terrain:ownedTerrainBase(room.state,'p1',field),situation:room.state.currentSituationCardId}));
  expect(confirmed).toEqual([{sourceId,playerId:'p1',locationId:field,round,due:round+1,confirmed:true}]);
  expect(room.state.players[0]!.locationId).toBe(field);
  expect(occupiedTerrainSlots(room.state,field)[0]).toBe('p1');
  // The historical row may remain; the authoritative current terrain reader
  // must not carry the paid round-only multiplier into the next round.
  expect(terrainBonusAt(room.state,field,'p1',0)).toBe(3);
  const expired=(room.state.modeState as {terrainMultipliers?:Array<{abilityId:string;expiresAtRound?:number}>}).terrainMultipliers?.filter(v=>v.abilityId==='sc-vlad-1.double-terrain')??[];
  expect(expired.every(v=>v.expiresAtRound===round+1)).toBe(true);
  expect(deployments(room)).toEqual([]);
});
it.each([[false,true],[true,false]])('Vlad cannot deploy next round unless he actually declared and won (win %s, declared %s)',(winning,declared)=>{
  const room=boundedRound(winning,declared);
  const result=settle(room);
  expect(result.winners.includes('p1')).toBe(winning);
  expect(deployments(room)).toEqual(declared?[{sourceId,playerId:'p1',locationId:field,round:10,due:11,confirmed:false}]:[]);
  next(room);
  expect(room.state.players[0]!.locationId).toBeUndefined();
  expect(occupiedTerrainSlots(room.state,field)).not.toContain('p1');
  expect(deployments(room)).toEqual([]);
});
it('a result-shaped callback without the committed scoring queue must not confirm deployment',()=>{
  const room=boundedRound(true,true),s=room.state;
  const resultId='battle-phase:10:battle:miyama_town:99:result';
  const event:AbilityEvent={id:resultId,type:'after_battle_result_determined',battlePhaseResolutionId:'battle-phase:10',
    battleId:resultId.slice(0,-7),resultId,locationId:field,battlefieldId:field,
    battleParticipantIds:['p1','p2'],battleResult:{winners:['p1'],loserIds:['p2']}};
  processAbilityEvent(s,event);
  expect(deployments(room)).toEqual([{sourceId,playerId:'p1',locationId:field,round:10,due:11,confirmed:false}]);
});
it('a real C.C.C. grouped victory confirms the original physical Moon battlefield rather than the scoring group',()=>{
  const room=createMatchSession({seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.kayneth','master.maiya','master.kiritsugu','master.shinji','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.vlad','servant.bb','servant.astolfo','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(room);
  advanceAbilityPhase(room.state,'action',1);drain(room);
  const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  for(const p of s.players){p.mana=25;p.locationId=p.id==='p1'||p.id==='p2'?'shinto':'magic_workshop';}
  s.round.prioritySeat=2;initializeActionTurns(s);drain(room);
  const safe='event.witch_on_the_holy_night.clock_tower';
  if(s.eventDeck?.includes(safe))s.eventDeck=[safe,...s.eventDeck.filter(id=>id!==safe)];
  send(room,'p2',{type:'activate_ability',cardInstanceId:'p2-servant.bb.skill.sc-bb-1',abilityId:'sc-bb-1.move-to-moon'});
  const d=room.state.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toContain('moon_holy_grail');
  send(room,'p2',{type:'choose_target',decisionId:d.id,selectedIds:['moon_holy_grail']});drain(room);
  expect(room.state.locationConfig!.enabledLocationIds).toContain('moon_holy_grail');
  // Enter a bounded second round, keeping BB's actual board-generation receipt.
  advanceAbilityPhase(room.state,'advance',2);drain(room);
  for(const p of room.state.players){p.mana=25;delete p.locationId;}
  Object.assign(room.state.modeState!,{terrainAssignments:{}});
  room.state.round.startingSeat=1;room.state.round.prioritySeat=1;
  send(room,'p1',{type:'deploy_player',locationId:'moon_holy_grail',terrainBid:0});
  room.state.round.prioritySeat=2;
  send(room,'p2',{type:'deploy_player',locationId:'shinto',terrainBid:0});
  for(const p of room.state.players.filter(p=>p.id!=='p1'&&p.id!=='p2'))p.locationId='magic_workshop';
  room.state.eventPlacements=[];room.state.currentSituationModifiers=[];delete room.state.currentSituationCardId;
  Object.assign(room.state.modeState!,{closedLocations:[],cardPlayForbids:[]});
  advanceAbilityPhase(room.state,'action',2);initializeActionTurns(room.state);drain(room);
  // CCC is a real paid attack, not a mock merge-state write.
  room.state.round.prioritySeat=2;
  send(room,'p2',{type:'skip_normal_move'});
  const ccc='p2-servant.bb.skill.sc-bb-3';
  send(room,'p2',{type:'stage_attack_card',cardInstanceId:ccc,faceDown:false});
  const dark=room.getPlayerView('p2').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&room.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'))!;
  expect(dark).toBeDefined();send(room,'p2',dark);send(room,'p2',{type:'confirm_staged_attack'});drain(room);
  expect(activeMoonMerge(room.state)?.other).toBe('shinto');
  room.state.round.prioritySeat=1;
  send(room,'p1',{type:'skip_normal_move'});
  send(room,'p1',{type:'activate_ability',cardInstanceId:sourceId,abilityId:'sc-vlad-1.double-terrain'});drain(room);
  const attack='p1-servant.vlad.skill.sc-vlad-2';
  const own=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&typeof room.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower==='number'&&Number(room.state.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.basePower)>=4)!;
  expect(own).toBeDefined();
  // Fix the physical draw fixture, not its printed value or activation.
  own.zone='hand';own.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  send(room,'p1',{type:'stage_attack_card',cardInstanceId:attack,faceDown:false});
  send(room,'p1',{type:'stage_attack_card',cardInstanceId:own.instanceId,faceDown:false});
  send(room,'p1',{type:'confirm_staged_attack'});drain(room);
  advanceAbilityPhase(room.state,'battle',2);drain(room);room.state.round.prioritySeat=1;
  send(room,'p1',{type:'activate_ability',cardInstanceId:sourceId,abilityId:'sc-vlad-1.defend'});drain(room);
  expect(deployments(room)).toEqual([{sourceId,playerId:'p1',locationId:'moon_holy_grail',round:2,due:3,confirmed:false}]);
  (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();drain(room);
  expect(room.state.round.activePhase).toBe('round_end');
  const result=Object.values(room.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(b=>b.battlefieldId==='shinto')!;
  expect(result.winners).toContain('p1');
  expect(result.battleParticipantIds).toEqual(expect.arrayContaining(['p1','p2']));
  expect(deployments(room)).toEqual([{sourceId,playerId:'p1',locationId:'moon_holy_grail',round:2,due:3,confirmed:true}]);
  expect((room as unknown as {startNextRound():boolean}).startNextRound()).toBe(true);drain(room);
  expect(room.state.round.roundNumber).toBe(3);
  expect(room.state.players[0]!.locationId).toBe('moon_holy_grail');
  expect(occupiedTerrainSlots(room.state,'moon_holy_grail')[0]).toBe('p1');
  expect(occupiedTerrainSlots(room.state,'shinto')).not.toContain('p1');
  expect(deployments(room)).toEqual([]);
},15000);
it('a genuine round-nine Shinto win confirms the obligation but the closed round-ten field still bars automatic deployment',()=>{
  const room=boundedRound(true,true,9,'shinto');
  const result=settle(room,'shinto');
  expect(result.winners).toEqual(['p1']);
  const confirmed=structuredClone(deployments(room));
  next(room,9);
  expect(confirmed).toEqual([{sourceId,playerId:'p1',locationId:'shinto',round:9,due:10,confirmed:true}]);
  expect(room.state.currentSituationCardId).toBe('situation.gate_of_hell');
  expect(room.state.modeState!.closedLocations).toContain('shinto');
  expect(room.state.players[0]!.locationId).toBeUndefined();
  expect(occupiedTerrainSlots(room.state,'shinto')).not.toContain('p1');
  expect(deployments(room)).toEqual([]);
});

it('normal player-chosen deployment still claims terrain independently of the undeclared ability',()=>{
  const room=boundedRound(true,false,3);
  expect(settle(room).winners).toEqual(['p1']);
  next(room,3);
  expect(room.state.players[0]!.locationId).toBeUndefined();
  expect(deployments(room)).toEqual([]);
  advanceAbilityPhase(room.state,'advance',4);drain(room);
  room.state.round.prioritySeat=room.state.players[0]!.seat;
  send(room,'p1',{type:'deploy_player',locationId:field,terrainBid:0});
  expect(room.state.players[0]!.locationId).toBe(field);
  expect(occupiedTerrainSlots(room.state,field)[0]).toBe('p1');
});
it.each([false,true])('a real Nursery same-round restart cancels the unfinished Vlad obligation; only a new use can deploy (new use %s)',(redeclare)=>{
  const room=createMatchSession({seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.kayneth','master.maiya','master.kiritsugu','master.shinji','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.vlad','servant.nursery','servant.astolfo','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(room);
  advanceAbilityPhase(room.state,'action',3);drain(room);
  const s=room.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  for(const [i,p] of s.players.entries()){p.mana=25;p.vp=20-i;p.locationId=p.id==='p1'||p.id==='p2'?field:'magic_workshop';}
  s.round.startingSeat=1;s.round.prioritySeat=1;
  assignDeploymentTerrain(s,'p1',field,[0,1,2]);assignDeploymentTerrain(s,'p2',field,[1,2]);
  initializeActionTurns(s);drain(room);
  for(const [actor,attack] of [['p1','p1-servant.vlad.skill.sc-vlad-2'],['p2','p2-servant.nursery.skill.sc-nursery-1']]){
    room.state.round.prioritySeat=room.state.players.find(p=>p.id===actor)!.seat;
    send(room,actor,{type:'skip_normal_move'});
    send(room,actor,{type:'stage_attack_card',cardInstanceId:attack,faceDown:false});
    const dark=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&room.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'))!;
    expect(dark).toBeDefined();send(room,actor,dark);send(room,actor,{type:'confirm_staged_attack'});drain(room);
  }
  advanceAbilityPhase(room.state,'battle',3);drain(room);room.state.round.prioritySeat=1;
  send(room,'p1',{type:'activate_ability',cardInstanceId:sourceId,abilityId:'sc-vlad-1.defend'});drain(room);
  expect(deployments(room)).toEqual([{sourceId,playerId:'p1',locationId:field,round:3,due:4,confirmed:false}]);
  // Nursery actually loses during native comparison and resets the same round
  // before scoring; no invented restart or synthetic battleResult event.
  (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();drain(room);
  expect(room.state.round).toMatchObject({roundNumber:3,activePhase:'preparation'});
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='round_restarted_from_preparation'&&e.playerId==='p2')).toHaveLength(1);
  expect(room.state.battleResults).toEqual([]);
  const canceled=structuredClone(deployments(room));
  // Play the restarted battle, optionally paying for its own separate obligation.
  advanceAbilityPhase(room.state,'advance',3);drain(room);
  room.state.round.prioritySeat=1;send(room,'p1',{type:'deploy_player',locationId:field,terrainBid:0});
  room.state.round.prioritySeat=2;send(room,'p2',{type:'deploy_player',locationId:field,terrainBid:0});
  advanceAbilityPhase(room.state,'action',3);initializeActionTurns(room.state);drain(room);
  advanceAbilityPhase(room.state,'battle',3);drain(room);room.state.round.prioritySeat=1;
  if(redeclare){
    const mana=room.state.players[0]!.mana;
    send(room,'p1',{type:'activate_ability',cardInstanceId:sourceId,abilityId:'sc-vlad-1.defend'});drain(room);
    expect(room.state.players[0]!.mana).toBe(mana-1);
  }
  const result=settle(room);
  expect(result.winners).toEqual(['p1']);
  const after=structuredClone(deployments(room));
  next(room,3);
  console.log('Vlad Nursery same-round proof',JSON.stringify({redeclare,canceled,after,location:room.state.players[0]!.locationId,slots:occupiedTerrainSlots(room.state,field)}));
  expect(canceled).toEqual([]);
  expect(after).toEqual(redeclare?[{sourceId,playerId:'p1',locationId:field,round:3,due:4,confirmed:true}]:[]);
  expect(room.state.players[0]!.locationId).toBe(redeclare?field:undefined);
  expect(occupiedTerrainSlots(room.state,field).includes('p1')).toBe(redeclare);
},15000);