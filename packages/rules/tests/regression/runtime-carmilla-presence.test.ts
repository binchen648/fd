import { effectDefeatedPlayerIds } from '../../src/ability/effect-defeat';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import hassan from '../../../../data/authoring/servants/servant.hassan.json';
import stheno from '../../../../data/authoring/servants/servant.stheno.json';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { CARMILLA_BLOODBATH, CARMILLA_BLOODBATH_PRINT } from '../../src/ability/carmilla-native-bloodbath';

const blood='servant.carmilla.skill.sc-carmilla-1';
const persistence={persistenceSecret:'real-presence-regression-key',persistenceScope:'real-presence-regression',restorePackKind:'trusted_authoring_fixture' as const};
const timing={phase:'action',window:'controller_play_card_window'};
const battlefieldId='miyama_town' as const;
const nurseryS1='servant.nursery.skill.sc-nursery-1';
const nurseryAbility=nurseryS1+'.restart-round-on-defeat';
const restartAbility={id:nurseryAbility,kind:'forced_trigger',
  printedClause:'Residual: before being defeated, close this and all non-residual attacks then restart at Preparation.',
  activation:{trigger:'before_controller_loses_battle',requiresSourceState:'active'},
  effects:[{type:'restart_round_from_preparation'}],
  lifecycle:{duration:'while_active',starts:'immediate',cleanup:'remain_active'},
  limit:{type:'per_game',uses:1,scope:'this_card'},visibility:{revealTiming:'on_use_declared'},execution:{mode:'automatic'}};
function fixture(archive: typeof hassan | typeof stheno, nursery=false) {
  const room=rules.createMatchSession({...persistence,humanPlayerIds:['p1','p2','p3']});
  const s=createSeededGameState({activeSeats:[1,2,3]});
  s.round.activePhase='battle';s.round.prioritySeat=2;
  s.players[0]!.servantCardId='servant.carmilla';
  s.players[0]!.vp=3;
  s.players[1]!.servantCardId=archive.id;
  if (nursery) s.players[2]!.servantCardId='servant.nursery';
  s.players.slice(0,3).forEach(p=>{p.locationId=battlefieldId;});
  s.currentSituationModifiers=[];s.eventPlacements=[];
  const actual=archive.cards.find(c=>c.abilities.some(a=>a.id.endsWith('.presence-concealment')))!;
  const a=actual.abilities.find(a=>a.id.endsWith('.presence-concealment'))!;
  const alternate=(archive.id===hassan.id?stheno:hassan).cards.find(c=>c.abilities.some(a=>a.id.endsWith('.presence-concealment')))!;
  const pack=rules.loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.carmilla-vs-presence',name:'Native Presence proof',cards:[
    {...actual,abilities:[a]},
    {...alternate,abilities:alternate.abilities.filter(a=>a.id.endsWith('.presence-concealment'))},
    ...(nursery ? [{id:nurseryS1,name:'Nursery Rhyme S1',cardType:'servant_skill',playTiming:timing,
      cardFace:{cost:8,basePower:2,attributes:['\u9b54\u672f','\u5b9d\u5177']},abilities:[restartAbility]}] : []),
    {id:blood,name:'吸血',cardType:'servant_skill',cardFace:{cost:0,basePower:1,attributes:['力量']},playTiming:timing,
      abilities:[{id:CARMILLA_BLOODBATH,printedClause:CARMILLA_BLOODBATH_PRINT,kind:'passive',activation:{},effects:[],execution:{mode:'automatic'}}]},
    ...[1,9].map(n=>({id:'fixture.power.'+n,name:'Power '+n,cardType:'basic_attack',cardFace:{cost:0,basePower:n,attributes:['力量']},playTiming:timing,abilities:[]})),
  ]});
  expect(pack.report).toEqual([]);
  s.cards=[
    {instanceId:'blood',definitionId:blood,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
    {instanceId:'not-the-assassin',definitionId:alternate.id,ownerPlayerId:'p3',controllerPlayerId:'p3',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p3'}},
    ...[['high','fixture.power.9','p1'],['p2-'+actual.id,actual.id,'p2'],['low','fixture.power.1','p3']].map(([instanceId,definitionId,ownerPlayerId])=>
      ({instanceId:instanceId!,definitionId:definitionId!,ownerPlayerId:ownerPlayerId!,controllerPlayerId:ownerPlayerId!,zone:'attack_area',visibility:{scope:'public' as const}})),
  ];
  if(nursery) s.cards.push({instanceId:'real-nursery',definitionId:nurseryS1,ownerPlayerId:'p3',controllerPlayerId:'p3',
    zone:'attack_area',visibility:{scope:'public'}});
  rules.initializeAbilityRuntime(s,pack,{seed:9});
  if(nursery) s.abilityRuntime!.cardState['real-nursery']={active:true,faceDown:false,playedRound:1};
  for (const id of ['high','p2-'+actual.id,'low']) s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:1};
  room.state=s;room.logs=[];room.replay=[];room.replaySnapshots=[];room.battleHistory=[];
  return {room, abilityId:a.id};
}
function declarePresence(room:rules.MatchSession,abilityId:string) {
  const strike=room.getPlayerView('p2').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===abilityId&&a.cardInstanceId==='p2-'+room.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='attack_area')!.definitionId);
  expect(strike).toBeDefined();
  const started=room.dispatchPlayerAction('p2',strike!);
  expect(started.ok,JSON.stringify(started.rejection)).toBe(true);
  expect(JSON.stringify(started)).not.toContain('carmilla_bloodbath');
}
function roundTrip(room:rules.MatchSession) {
  return rules.restoreMatchSession(room.serializeSession(),persistence);
}
describe.each([hassan,stheno])('Carmilla response to actual authored $id Presence',archive=>{
  it.each([true,false])('settles native final winner after signed private accept/decline %s',accept=>{
    let {room,abilityId}=fixture(archive);
    const producerId='p2-'+archive.cards.find(c=>c.abilities.some(a=>a.id===abilityId))!.id;
    room.state.round.prioritySeat=2;
    declarePresence(room,abilityId);
    room.state=rules.resolveBattlefield(room.state,{battlefieldId}).nextState;
    expect(room.state.abilityRuntime!.pendingPresenceConcealmentDefeats).toHaveLength(1);
    expect(room.state.battleResults).toHaveLength(0);
    expect(room.state.players[0]!.vp).toBe(3);
    expect(rules.projectAbilityState(room.state,'p2').responseWindow).toBeUndefined();
    expect(rules.projectAbilityState(room.state,'spectator').responseWindow).toBeUndefined();
    expect(rules.projectAbilityState(room.state,'p2').cards.find(c=>c.instanceId==='blood')?.definitionId).toBeUndefined();
    const saved=room.serializeSession();
    const forged=structuredClone(saved);
    expect(forged.state.abilityRuntime!.responseWindows[0]).toBeDefined();
    forged.state.abilityRuntime!.responseWindows[0]!.event.resultId='battle-result:1:shinto';
    expect(()=>rules.restoreMatchSession(forged,persistence)).toThrow();
    room=roundTrip(room);
    const actions=rules.getLegalActions(room.state,'p1');
    const decision=actions.find(a=>accept ? a.type==='resolve_response'&&a.abilityId===CARMILLA_BLOODBATH : a.type==='decline_this_window');
    expect(decision).toBeDefined();
    expect(rules.dispatchAbilityCommand(room.state,'p1',decision!).ok).toBe(true);
    expect(room.state.players[0]!.vp).toBe(accept?0:3);
    expect(room.state.battleResults).toHaveLength(0);
    room=roundTrip(room);
    const settled=rules.resolveBattlefield(room.state,{battlefieldId}).nextState;
    expect(settled.battleResults).toHaveLength(1);
    expect(settled.battleResults[0]!.winnerPlayerIds).toEqual([accept?'p1':'p2']);
    expect(settled.battleResults[0]!.presenceConcealmentDefeatedPlayerIds).toEqual(accept?undefined:['p1']);
    const reasons=settled.battleResults[0]!.verdicts??[];
    expect(reasons.some(row=>row.kind==='presence'&&row.playerId==='p1')).toBe(!accept);
    expect(JSON.stringify(reasons)).not.toContain(producerId);
    expect(settled.abilityRuntime!.pendingPresenceConcealmentDefeats).toHaveLength(0);
    expect(settled.abilityRuntime!.effectDefeats).toEqual([expect.objectContaining({round:1,battlefieldId,controllerId:'p2',abilityId,sourceCardId:producerId,targetPlayerIds:['p1']})]);
    expect(effectDefeatedPlayerIds(settled,battlefieldId)).toEqual(accept?[]:['p1']);
    room.state=settled;
    if (accept) {
      // Prove semantic restore independently of a valid HMAC and independently of the producer still being active.
      const paid=settled.abilityRuntime!.events.find(e=>e.type==='carmilla_bloodbath_paid')!;
      const nativeProducer=paid.details!.producerId;
      paid.details!.producerId='not-the-assassin';
      expect(()=>roundTrip(room)).toThrow();
      paid.details!.producerId=nativeProducer;
      settled.cards.find(c=>c.instanceId===producerId)!.zone='skill';
      settled.abilityRuntime!.cardState[producerId]!.active=false;
    }
    room=roundTrip(room);
    expect(room.state.battleResults[0]!.winnerPlayerIds).toEqual([accept?'p1':'p2']);
    expect(room.state.cards.find(c=>c.instanceId==='blood')?.zone).toBe(accept?'removed_from_game':'hand');
    expect(room.state.abilityRuntime!.revealedServants).not.toContain('p1');
    expect(rules.dispatchAbilityCommand(room.state,'p1',decision!).ok).toBe(false);
  });
});

it('passes every native MatchSession battle decision, pays privately, scores, and restores round_end',()=>{
  let {room,abilityId}=fixture(hassan);
  room.state.round.prioritySeat=1;
  for (const id of ['p1','p2','p3']) {
    if(id==='p2') declarePresence(room,abilityId);
    const result=room.passPriority(id);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    if (id!=='p1') expect(JSON.stringify(result)).not.toContain('carmilla_bloodbath');
  }
  expect(JSON.stringify(room.getPlayerView('p2'))).not.toContain('bloodbath');
  expect(JSON.stringify(room.getPlayerView('spectator'))).not.toContain('bloodbath');
  room=roundTrip(room);
  const decision=room.getPlayerView('p1').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId===CARMILLA_BLOODBATH);
  expect(decision).toBeDefined();
  expect(room.dispatchPlayerAction('p1',decision!).ok).toBe(true);
  expect(room.runUntilHumanInputOrRoundEnd()).toBe('round_end');
  expect(room.state.round.activePhase).toBe('round_end');
  expect(room.state.battleResults).toHaveLength(0);
  expect(room.state.log.some(e=>e.type==='battle_scored'&&e.payload?.battlefieldId===battlefieldId)).toBe(true);
  expect(room.state.abilityRuntime!.effectDefeatImmunityRoundByPlayer?.p1).toBe(1);
  room=roundTrip(room);
  expect(room.state.round.activePhase).toBe('round_end');
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='carmilla_bloodbath_paid')).toHaveLength(1);
  expect(room.battleHistory.find(b=>b.battlefieldId===battlefieldId)?.winnerPlayerIds).toEqual(['p1']);
});

it('restores a paid Bloodbath as historical only after the exact same-round native Nursery restart',()=>{
  let {room,abilityId}=fixture(hassan,true);
  room.state.round.prioritySeat=1;
  for (const id of ['p1','p2','p3']) {
    if(id==='p2') declarePresence(room,abilityId);
    expect(room.passPriority(id).ok).toBe(true);
  }
  const decision=room.getPlayerView('p1').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId===CARMILLA_BLOODBATH);
  expect(decision).toBeDefined();
  expect(room.dispatchPlayerAction('p1',decision!).ok).toBe(true);
  const originalReady=room.serializeSession();
  room.state.abilityRuntime!.events.push({type:'round_restarted_from_preparation',playerId:'p3',sourceCardId:'real-nursery',abilityId:nurseryAbility});
  delete room.state.abilityRuntime!.effectDefeatImmunityRoundByPlayer;
  expect(()=>roundTrip(room)).toThrow(); // Exact restart-shaped event alone is not an authenticated consumption.
  room=rules.restoreMatchSession(originalReady,persistence);
  expect(room.runUntilHumanInputOrRoundEnd()).toBe('human_input');
  expect(room.state.round).toMatchObject({roundNumber:1,activePhase:'preparation'});
  expect(room.state.battleResults).toHaveLength(0);
  expect(room.battleHistory).toHaveLength(0);
  expect(room.state.players[0]!.vp).toBe(0);
  expect(room.state.cards.find(c=>c.instanceId==='blood')?.zone).toBe('removed_from_game');
  expect(room.state.abilityRuntime!.effectDefeatImmunityRoundByPlayer?.p1).toBeUndefined();
  const next=room.state.abilityRuntime!, paid=next.events.find(e=>e.type==='carmilla_bloodbath_paid')!;
  expect(paid.delta).toBe(-3);
  const restartIndex=next.events.findIndex(e=>e.type==='round_restarted_from_preparation');
  expect(restartIndex).toBeGreaterThan(next.events.indexOf(paid));
  expect(next.events[restartIndex]).toMatchObject({sourceCardId:'real-nursery',abilityId:nurseryAbility});
  room=roundTrip(room);
  expect(room.state.abilityRuntime!.events.filter(e=>e.type==='carmilla_bloodbath_paid')).toEqual([paid]);
  const r=room.state.abilityRuntime!;
  r.effectDefeatImmunityRoundByPlayer={p1:1};
  expect(()=>roundTrip(room)).toThrow(); // History cannot reassert live immunity.
  delete r.effectDefeatImmunityRoundByPlayer;
  r.events.find(e=>e.type==='round_restarted_from_preparation')!.sourceCardId='p2-servant.hassan.skill.sc-hassan-1';
  expect(()=>roundTrip(room)).toThrow(); // Even a newly signed state must match the actual restart source.
});
