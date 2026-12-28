
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import content from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, dispatchAbilityCommand, initializeActionTurns } from '../../src/ability/interpreter';
import { currentDeploymentBonus } from '../../src/core/terrain-advantage';
import { effectiveLocationRestrictionAuthority } from '../../src/ability/effective-location-restriction-capability';
import { loadAuthoringJson } from '../../src/ability/loader';
import type { GameState } from '../../src/schema/game';

const MASTER='master.araya';
const auth={persistenceSecret:'araya-local-production-qa',persistenceScope:'fd-araya-local-pack'};
const ids=[MASTER,'master.bazett','master.amakusa','master.kayneth','master.shinji','master.kiritsugu','master.maiya'];
const servants=['servant.shakespeare',...Object.entries(content.rules.decks).filter(([k,v])=>k!=='servant.shakespeare'&&v.length===12).slice(0,6).map(([k])=>k)];
const choose=(s:GameState,playerId:string,cardInstanceId:string,abilityId:string)=>dispatchAbilityCommand(s,playerId,{type:'activate_ability',cardInstanceId,abilityId});
function fixture(shakespeare=false) {
  for(let n=0;n<servants.length;n++){
    const session=createMatchSession({...auth,seed:81,startingMasterIds:ids,startingServantIds:[...servants.slice(n),...servants.slice(0,n)],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
    const s=session.state, owner=s.players.find(p=>p.masterCardId===MASTER)!;
    if(shakespeare&&owner.servantCardId!=='servant.shakespeare')continue;
    for(let k=0;k<30;k++){
      const d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
      if(!d&&!w)break;
      const out=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
        session.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
      expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
    }
    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(s.players.map(p=>p.masterCardId).sort()).toEqual([...ids].sort());
    expect(s.cards.filter(c=>c.ownerPlayerId===owner.id&&c.definitionId.startsWith(MASTER+'.skill.')).map(c=>c.definitionId).sort())
      .toEqual([MASTER+'.skill.s1',MASTER+'.skill.s1a']);
    s.eventPlacements=[]; s.currentSituationModifiers=[];
    for(const p of s.players)if(p.id!==owner.id)delete p.locationId;
    s.modeState.terrainAssignments={};
    return {session,s,pid:owner.id,seat:owner.seat};
  }
  throw Error('No Araya / Shakespeare pairing');
}
function setupAction(s:GameState,id:string,seat:number,move:'pending'|'skipped'='skipped'){
  advanceAbilityPhase(s,'action',s.round.roundNumber);
  initializeActionTurns(s);s.round.prioritySeat=seat;
  s.modeState.actionTurns!.byPlayer[id]={movement:move,regularPlay:'pending'};
}
function deployAt(session:ReturnType<typeof createMatchSession>,pid:string,seat:number,round:number,locationId='miyama_town'){
  const s=session.state;
  s.round.activePhase='advance';s.round.roundNumber=round;s.round.prioritySeat=seat;
  s.modeState.closedLocations=[];
  delete s.players.find(p=>p.id===pid)!.locationId;
  s.modeState.terrainAssignments={};
  const result=session.dispatchPlayerAction(pid,{type:'deploy_player',locationId,terrainBid:0});
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
}
function terminal(session:ReturnType<typeof createMatchSession>){
  const s=session.state;
  s.round.activePhase='battle'; s.eventPlacements=[];s.currentSituationModifiers=[];s.battleResults=[];
  (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
}
function addBasic(s:GameState,owner:string,zone:'attack_area'|'hand',id:string,faceDown=false,active=zone==='attack_area',cost=1){
  const def=Object.values(s.abilityRuntime!.pack.cards).find(c=>c.cardType==='basic_attack'&&c.cardFace.cost===cost)!;
  expect(def).toBeDefined();
  s.cards.push({instanceId:id,definitionId:def.id,ownerPlayerId:owner,controllerPlayerId:owner,zone,
    visibility:faceDown||zone==='hand'?{scope:'owner_only',ownerPlayerId:owner}:{scope:'public'}});
  s.abilityRuntime!.cardState[id]={active,faceDown,playedRound:s.round.roundNumber,paidManaOnPlay:0};
  return id;
}
it('admits the frozen owner without fake numerical stats and rejects an altered recycle contract',()=>{
  const pack=content.rules;
  expect(content.masters.filter(m=>m.id===MASTER)).toHaveLength(1);
  expect(pack.cards[MASTER+'.skill.ascension'].initialPlacement).toBe('outside_game');
  const archive=JSON.parse(readFileSync('data/authoring/masters/master.araya.playtest.json','utf8'));
  expect(archive.cards).toHaveLength(3);
  for(const card of archive.cards)expect(card.cardFace).not.toHaveProperty('cost');
  const mine=archive.cards.find(c=>c.id===MASTER+'.skill.s1a')!;
  (mine.abilities[0]!.effects[0] as {printedCostMultiplier:number}).printedCostMultiplier=3;
  expect(loadAuthoringJson(archive).report).toContainEqual(expect.objectContaining({path:'originStillness.gateway'}));
});
it('replaces the printed slot, accumulates separately per location, caps at 5, and restores signed',()=>{
  const {session,s,pid,seat}=fixture();
  const init=s.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId===MASTER+'.skill.s1')!;
  deployAt(session,pid,seat,1);
  const get=(loc='miyama_town')=>s.abilityRuntime!.persistentLocationTerrainByPlayer?.[pid]?.[loc]?.value;
  expect(get()).toBe(1);
  expect(currentDeploymentBonus(s,pid)).toBe(1);
  expect(s.cards.find(c=>c.instanceId===init.instanceId)?.visibility.scope).toBe('public');
  deployAt(session,pid,seat,2,'shinto');
  expect(get('shinto')).toBe(1);
  expect(get()).toBe(1);
  for(let round=3;round<=8;round++)deployAt(session,pid,seat,round);
  expect(get()).toBe(5);
  expect(currentDeploymentBonus(s,pid)).toBe(5);
  const restored=restoreMatchSession(session.serializeSession(),auth);
  expect(restored.state.abilityRuntime!.persistentLocationTerrainByPlayer?.[pid]).toEqual(s.abilityRuntime!.persistentLocationTerrainByPlayer?.[pid]);
});
it('uses the real battle terminal: private same-owner active face-up basic, signed selection, printed rather than paid cost',()=>{
  const {session,s,pid}=fixture();
  s.players.find(p=>p.id===pid)!.locationId='miyama_town';
  const opponent=s.players.find(p=>p.id!==pid)!;
  opponent.locationId='miyama_town';
  addBasic(s,pid,'attack_area','araya-test-valid');
  addBasic(s,pid,'attack_area','araya-test-inactive',false,false);
  addBasic(s,pid,'attack_area','araya-test-hidden',true,true);
  addBasic(s,opponent.id,'attack_area','araya-test-other');
  const selected=s.cards.find(c=>c.instanceId==='araya-test-valid')!;
  expect(s.abilityRuntime!.pack.cards[selected.definitionId]?.cardFace.cost).toBe(1);
  expect(s.abilityRuntime!.cardState[selected.instanceId]?.paidManaOnPlay).toBe(0);
  const high=s.abilityRuntime!.pack.cards['card.cardb5']!;
  expect(high).toMatchObject({cardType:'servant_deck_card',playKind:'attack',cardFace:{cost:3,basePower:7}});
  s.cards.push({ ...selected, instanceId:'araya-test-nonbasic', definitionId:high.id });
  s.abilityRuntime!.cardState['araya-test-nonbasic']={ ...s.abilityRuntime!.cardState[selected.instanceId]! };
  s.players.find(p=>p.id===pid)!.mana=1;
  terminal(session);
  const pending=s.abilityRuntime!.pendingDecision!;
  expect(pending.context.abilityId).toBe('araya.s1a.origin-stillness');
  expect(pending.candidates).toEqual([selected.instanceId]);
  const terminalId=`battle-phase:${s.round.roundNumber}:after_battle_ended`;
  expect(s.abilityRuntime!.pendingPostScoringCursor).toMatchObject({rootId:terminalId,stage:'finish',step:1});
  expect(s.abilityRuntime!.pendingBattleTerminalEvent?.id).toBe(terminalId);
  expect(session.logs.filter(log=>log.type==='battle_terminal_event_dispatched'&&log.message===terminalId)).toHaveLength(1);
  // Use the real session checkpoint writer while the genuine native choice is paused.
  (session as unknown as {checkpoint:(label:string)=>void}).checkpoint('paused native terminal');
  const snapshot=session.serializeSession();
  const checkpoint=snapshot.replaySnapshots.at(-1)!;
  expect(checkpoint.state.abilityRuntime!.pendingPostScoringCursor?.rootId).toBe(terminalId);
  for(const missing of [false,true]){
    const forged=structuredClone(snapshot);
    const logs=forged.replaySnapshots.at(-1)!.logs;
    const index=logs.findIndex(log=>log.type==='battle_terminal_event_dispatched'&&log.message===terminalId);
    expect(index).toBeGreaterThanOrEqual(0);
    if(missing)logs.splice(index,1);else logs[index]!.message=terminalId+':forged';
    expect(()=>restoreMatchSession(forged,auth)).toThrow('Invalid FB2-49 replay snapshot container');
  }
  const restored=restoreMatchSession(snapshot,auth);
  const command={type:'choose_target',decisionId:pending.id,selectedIds:[selected.instanceId]} as const;
  expect(restored.dispatchPlayerAction(opponent.id,{...command,selectedIds:[...command.selectedIds]}).ok).toBe(false);
  const mana=restored.state.players.find(p=>p.id===pid)!.mana;
  const out=restored.dispatchPlayerAction(pid,{...command,selectedIds:[...command.selectedIds]});
  expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
  expect(restored.state.cards.find(c=>c.instanceId===selected.instanceId)?.zone).toBe('deck');
  expect(restored.state.players.find(p=>p.id===pid)!.mana-mana).toBe(2);
  expect(restored.dispatchPlayerAction(pid,{...command,selectedIds:[...command.selectedIds]}).ok).toBe(false);
  restored.runUntilHumanInputOrStop();
  expect(restored.state.abilityRuntime!.pendingPostScoringCursor).toBeUndefined();
  expect(restored.logs.filter(log=>log.type==='battle_terminal_event_dispatched'&&log.message===terminalId)).toHaveLength(1);
  expect(()=>restoreMatchSession(restored.serializeSession(),auth)).not.toThrow();
});
it('activates real ascension, then blocks same-location movement and all-face-up standard play only while source is live',()=>{
  const {session,s,pid,seat}=fixture(true);
  for(let round=1;round<=5;round++)deployAt(session,pid,seat,round);
  setupAction(s,pid,seat);
  const sh=s.cards.find(c=>c.ownerPlayerId===pid&&c.zone==='skill'&&s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension')))!;
  const grant=s.abilityRuntime!.pack.cards[sh.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!;
  expect(choose(s,pid,sh.instanceId,grant.id)).toMatchObject({ok:true});
  const asc=s.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId===MASTER+'.skill.ascension')!;
  expect(asc).toMatchObject({zone:'skill',visibility:{scope:'public'},generatedBy:sh.instanceId});
  expect(effectiveLocationRestrictionAuthority(s,pid)?.actualLocationId).toBe('miyama_town');
  const foe=s.players.find(p=>p.id!==pid)!;foe.locationId='miyama_town';foe.mana=20;
  for(const c of s.cards.filter(c=>c.ownerPlayerId===foe.id&&c.zone==='hand'))c.zone='deck';
  const one=addBasic(s,foe.id,'hand','araya-test-play-one',false,false,1);
  const two=addBasic(s,foe.id,'hand','araya-test-play-two',false,false,1);
  setupAction(s,foe.id,foe.seat,'pending');
  expect(session.dispatchPlayerAction(foe.id,{type:'normal_move',locationId:'shinto'}).ok).toBe(false);
  expect(s.players.find(p=>p.id===foe.id)?.locationId).toBe('miyama_town');
  s.modeState.actionTurns!.byPlayer[foe.id]!.movement='skipped';
  expect(dispatchAbilityCommand(s,foe.id,{type:'stage_attack_card',cardInstanceId:two,faceDown:true})).toMatchObject({ok:true});
  expect(dispatchAbilityCommand(s,foe.id,{type:'confirm_staged_attack'})).toMatchObject({ok:false});
  expect(dispatchAbilityCommand(s,foe.id,{type:'stage_attack_card',cardInstanceId:one,faceDown:true})).toMatchObject({ok:false});
  expect(s.cards.find(c=>c.instanceId===one)?.zone).toBe('hand');
  expect(s.players.find(p=>p.id===foe.id)?.mana).toBe(20);
  expect(dispatchAbilityCommand(s,foe.id,{type:'cancel_staged_attack'})).toMatchObject({ok:true});
  expect(dispatchAbilityCommand(s,foe.id,{type:'stage_attack_card',cardInstanceId:one})).toMatchObject({ok:true});
  expect(dispatchAbilityCommand(s,foe.id,{type:'stage_attack_card',cardInstanceId:two})).toMatchObject({ok:false});
  expect(dispatchAbilityCommand(s,foe.id,{type:'stage_attack_card',cardInstanceId:two,faceDown:true})).toMatchObject({ok:true});
  expect(dispatchAbilityCommand(s,foe.id,{type:'confirm_staged_attack'})).toMatchObject({ok:true});
  expect(s.abilityRuntime!.cardState[two]?.faceDown).toBe(true);
  s.cards.find(c=>c.instanceId===asc.instanceId)!.zone='discard';
  expect(effectiveLocationRestrictionAuthority(s,pid)).toBeUndefined();
});


it.each(['direct','staged','outside'] as const)('permits exactly the sole legal required dark attack through %s', mode=>{
  const {s,pid,seat,session}=fixture(true);
  for(let round=1;round<=5;round++)deployAt(session,pid,seat,round);
  setupAction(s,pid,seat);
  const source=s.cards.find(c=>c.ownerPlayerId===pid&&c.zone==='skill'&&s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension')))!;
  const unlock=s.abilityRuntime!.pack.cards[source.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!;
  expect(choose(s,pid,source.instanceId,unlock.id)).toMatchObject({ok:true});
  const foe=s.players.find(p=>p.id!==pid)!;
  foe.locationId=mode==='outside'?'shinto':'miyama_town';
  foe.mana=1;
  for(const card of s.cards.filter(c=>c.ownerPlayerId===foe.id&&c.zone==='hand'))card.zone='deck';
  const id=addBasic(s,foe.id,'hand','araya-test-only-attack',false,false,1);
  setupAction(s,foe.id,foe.seat);
  const action={type:mode==='staged'?'stage_attack_card':'play_card',cardInstanceId:id} as const;
  if(mode==='outside'){
    const result=dispatchAbilityCommand(s,foe.id,action);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    expect(s.abilityRuntime!.cardState[id]?.faceDown).toBe(false);
    return;
  }
  expect(dispatchAbilityCommand(s,foe.id,action)).toMatchObject({ok:false});
  expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('hand');
  expect(s.players.find(p=>p.id===foe.id)?.mana).toBe(1);
  const dark=dispatchAbilityCommand(s,foe.id,{...action,faceDown:true});
  expect(dark.ok,JSON.stringify(dark.rejection)).toBe(true);
  if(mode==='staged'){const confirm=dispatchAbilityCommand(s,foe.id,{type:'confirm_staged_attack'});expect(confirm.ok,JSON.stringify(confirm.rejection)).toBe(true);}
  expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('attack_area');
  expect(s.abilityRuntime!.cardState[id]?.faceDown).toBe(true);
  expect(s.players.find(p=>p.id===foe.id)?.mana).toBe(1);
});
it('does not reveal the recycle ability or open a selection when nothing is eligible at actual battle end',()=>{
  const {s,pid,session}=fixture();
  const source=s.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId===MASTER+'.skill.s1a')!;
  s.players.find(p=>p.id===pid)!.locationId='miyama_town';
  addBasic(s,pid,'attack_area','araya-test-only-dark',true);
  terminal(session);
  expect(s.abilityRuntime!.pendingDecision?.context.abilityId).not.toBe('araya.s1a.origin-stillness');
  expect(s.cards.find(c=>c.instanceId===source.instanceId)?.visibility.scope).not.toBe('public');
});

it.each([[11,1],[12,0]] as const)('records only actual mana from the private Origin Stillness recycle at %s mana', (startingMana, applied) => {
  const {session,s,pid}=fixture();
  s.players.find(p=>p.id===pid)!.locationId='miyama_town';
  const opponent=s.players.find(p=>p.id!==pid)!;
  opponent.locationId='miyama_town';
  const selected=addBasic(s,pid,'attack_area','araya-receipt-selected');
  const hidden=addBasic(s,pid,'attack_area','araya-receipt-hidden',true);
  s.players.find(p=>p.id===pid)!.mana=startingMana;
  terminal(session);
  const pending=s.abilityRuntime!.pendingDecision!;
  expect(pending.context.abilityId).toBe('araya.s1a.origin-stillness');
  expect(pending.candidates).toEqual([selected]);
  const saved=restoreMatchSession(session.serializeSession(),auth);
  const before=saved.state.players.find(p=>p.id===pid)!.mana;
  expect(before).toBe(startingMana);
  const eventIndex=saved.state.abilityRuntime!.events.length;
  const command={type:'choose_target' as const,decisionId:pending.id,selectedIds:[selected]};
  const result=saved.dispatchPlayerAction(pid,command);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(saved.state.cards.find(c=>c.instanceId===selected)?.zone).toBe('deck');
  expect(saved.state.players.find(p=>p.id===pid)!.mana).toBe(before+applied);
  const history=(match:typeof saved,viewer:string)=>match.projectToClientState(viewer).logs
    .filter(row=>row.type==='dispatch_ok'&&row.message===pid+':choose_target').at(-1);
  for (const viewer of [opponent.id,'spectator']) {
    const projected=history(saved,viewer);
    expect(projected).toBeDefined();
    expect(JSON.stringify(projected)).not.toContain(selected);
    expect(JSON.stringify(saved.projectToClientState(viewer))).not.toContain(hidden);
  }
  const current=saved.state.abilityRuntime!.events.slice(eventIndex)
    .filter(e=>e.resource==='mana'&&e.sourceCardId===pending.context.sourceCardId&&e.abilityId===pending.context.abilityId);
  expect(current).toHaveLength(applied?1:0);
  if (applied) expect(current[0]).toMatchObject({playerId:pid,controllerId:pid,before,after:before+applied,delta:applied,requestedDelta:2});
  const replay=restoreMatchSession(saved.serializeSession(),auth);
  expect(replay.state.abilityRuntime!.events).toEqual(saved.state.abilityRuntime!.events);
  expect(history(replay,opponent.id)).toEqual(history(saved,opponent.id));
});
