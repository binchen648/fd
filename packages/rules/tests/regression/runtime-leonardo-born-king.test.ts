import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { isActiveAbilitySource } from '../../src/core/card-source-state';
import { BLUE_MAGIC, BLUE_MAGIC_REWARD, LAST_LAUGH, oceanSoleWinnerAward, type OceanRankRewardFact } from '../../src/ability/event-reward-routing';
import { advanceAbilityPhase, announceEventPlacementReveal, processAbilityEvent, getLegalActions } from '../../src/ability/interpreter';
import { eventPoolComponentAmount, effectiveBattleEventPoolVp, eventManaRewardComponentAmount, fairyRoundTableVpComponentAmount } from '../../src/ability/event-reward-component-bonus';
import { getEventPrintedReward, collectBattleEventRewardFacts } from '../../src/ability/event-printed-reward';
import { GUERRILLA_TACTICS, planNeutralEventMovement, settleNeutralEventMovement } from '../../src/ability/event-movement-effects';
import { nitocrisBuriedEventsOf } from '../../src/ability/nitocris-egyptian-magic';
import { applyBattleScoring } from '../../src/core/scoring-resolver';
import { rewardBlockSources } from '../../src/ability/uolga-gravity-np';
import { isProtectedFromOpponentEffects } from '../../src/ability/interpreter';
import { resolveBattlefield, getTotalPowerBreakdowns } from '../../src/core/combat-resolver';
import { consecutivePriorBattleWins, isAcceptedBornKingAbility } from '../../src/ability/current-round-combat-win-condition';
import { loadAuthoringJson } from '../../src/ability/loader';
import type { AbilityCommand } from '../../src/ability/types';
import { climaxSituations, situationById } from '../../src/core/match-situations';
import { settleOlgaRoundEightReplacement } from '../../src/ability/olga-olive-branch';
import { createLostbeltEventPile } from '../../src/core/alien-lostbelt-event-pile';
import { assignDeploymentTerrain, resetTerrain } from '../../src/ability/terrain-state';
import { judgmentTargetFields } from '../../src/ability/leonardo-judgment';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { finishOpening, humans, referenceSevenMasters, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';
const master='master.leonardo', cardId=master+'.skill.s1';
const auth={persistenceSecret:'leonardo-history-contract',persistenceScope:'leonardo-history-contract'};
function start(withShakespeare=false,withAstolfo=false){
  const room=createMatchSession({...auth, seed:20261226, eventPoolId:'event-set.midsummer', humanPlayerIds:humans,
    preserveRosterOrder:true, startingMasterIds:[master,...referenceSevenMasters.slice(1)],startingServantIds:withShakespeare?['servant.shakespeare',...(withAstolfo?['servant.astolfo',...referenceSevenServants.slice(2)]:referenceSevenServants.slice(1))]:referenceSevenServants});
  finishOpening(room);
  expect(room.state.players[0]?.masterCardId).toBe(master);
  expect(room.state.cards.some(c=>c.definitionId===cardId&&c.controllerPlayerId==='p1')).toBe(true);
  return room;
}
function livePower(room:Session, actor='p1'){
  const src=room.state.cards.find(c=>c.definitionId===cardId)!;
  return getTotalPowerBreakdowns(room.state,{playerId:actor,totalPower:0}).filter(r=>r.payload?.sourceId===src.instanceId+'.total_power').map(r=>r.value);
}
function drain(room:Session){
  for(let i=0;i<30;i++){
    const r=room.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(!d&&!w)return;
    const out=d?room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      room.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
  }
  throw Error('Unresolved real battle response');
}
function resolveRound(room:Session, presence:'solo'|'absent'|'pair'='solo'){
  const round=room.state.round.roundNumber;
  // Bounded battle location fixture, no fabricated battle result, receipt or VP.
  // Preserve all original physical cards; formal MatchSession owns settlement.
  const placements=listEventRuleCandidates(room.state,room.state.abilityRuntime!.pack,['event_battlefield']);
  if(placements.length)moveEventRuleCandidates(room.state,room.state.abilityRuntime!.pack,placements.map(c=>c.token),'event_discard');
  room.state.currentSituationModifiers=[];
  const locations = presence==='solo'?['shinto','miyama_town','magic_workshop','magic_workshop','magic_workshop','magic_workshop','recon']:
    presence==='pair'?['shinto','shinto','magic_workshop','magic_workshop','magic_workshop','miyama_town','recon']:
    ['magic_workshop','shinto','miyama_town','magic_workshop','magic_workshop','magic_workshop','recon'];
  for(const [index,p] of room.state.players.entries())p.locationId=locations[index] as typeof p.locationId;
  room.state.round.prioritySeat=7;
  advanceAbilityPhase(room.state,'battle',round);
  drain(room);
  const expected=livePower(room);
  if(presence!=='absent' && expected.length){
    for(const audience of ['p1','p2','spectator']){
      const view=room.getPlayerView(audience);
      expect(view.battlePowerBreakdownsByPlayer?.p1?.modifiers.filter(row=>row.source==='skill'&&row.value===expected[0])).toHaveLength(1);
    }
  }
  for(let i=0;i<20 && room.state.round.activePhase!=='round_end';i++){
    expect(room.state.round.roundNumber).toBe(round);
    if(room.state.round.activePhase==='battle')room['resolveBattlePhase']();
    else room.advanceToNextDecision();
    drain(room);
  }
  expect(room.state.round.activePhase).toBe('round_end');
  expect(room.logs.some(l=>l.type==='standard_round_end_resolved'&&l.round===round)).toBe(true);
  const facts=Object.values(room.state.abilityRuntime!.trustedBattleResultSnapshots??{}).filter(x=>x.battlePhaseResolutionId==='battle-phase:'+round);
  expect(facts.length).toBeGreaterThan(0);
  const ours=facts.find(f=>f.battleParticipantIds.includes('p1'));
  if(presence==='solo')expect(ours).toMatchObject({battleParticipantIds:['p1'],winners:['p1']});
  if(presence==='pair')expect(ours?.winners).toContain('p1');
  if(presence==='absent')expect(ours).toBeUndefined();
  return ours;
}
function nextRound(room:Session){
  expect(room['startNextRound']()).toBe(true);finishOpening(room);drain(room);
}
it('actual solo victory counts, then two consecutive true victories replace +3 with +5; signed restore and a gap',()=>{
  let room=start();
  expect(livePower(room)).toEqual([]);
  resolveRound(room);
  nextRound(room);
  expect(livePower(room)).toEqual([3]);expect(livePower(room,'p2')).toEqual([]);
  resolveRound(room);
  nextRound(room);
  expect(livePower(room)).toEqual([5]);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(livePower(room)).toEqual([5]);
  processAbilityEvent(room.state,{id:'round-start:3',type:'round_start'});
  expect(livePower(room)).toEqual([5]);
  resolveRound(room,'absent');nextRound(room);expect(livePower(room)).toEqual([]);
});
it('counts a genuine shared or sole winner, rejects a nonparticipant, and no win comes from another player',()=>{
  const room=start();
  const fact=resolveRound(room,'pair');
  expect(fact?.battleParticipantIds).toContain('p2');
  expect(fact?.winners.slice().sort()).toEqual(['p1','p2']);
  nextRound(room);expect(livePower(room)).toEqual([3]);expect(livePower(room,'p2')).toEqual([]);
  const lost=resolveRound(room,'pair');
  expect(lost?.winners).toEqual(['p1']);expect(lost?.loserIds).toContain('p2');
  nextRound(room);expect(consecutivePriorBattleWins(room.state,'p2')).toBe(0);
  expect(livePower(room)).toEqual([5]);
});


it('requires processed result and completed phase keys, rejecting contradictory or absent historical evidence',()=>{
  const room=start();
  const fact=resolveRound(room)!;
  const runtime=room.state.abilityRuntime!;
  const genuine=structuredClone(room.state);
  // Remove an actual result's authorization key, without inventing a
  // positive fact or modifying the query's current state to force a win.
  runtime.processedEvents=runtime.processedEvents.filter(id=>id!==fact.resultId);
  nextRound(room);
  expect(livePower(room)).toEqual([]);
  const prior=structuredClone(genuine);
  prior.round.roundNumber=2;
  expect(consecutivePriorBattleWins(prior,'p1')).toBe(1);
  expect(consecutivePriorBattleWins(prior,'p2')).toBe(1); // genuine solo at other field
  expect(consecutivePriorBattleWins(prior,'p3')).toBe(0); // workshop did not fight
  const missingTerminal=structuredClone(prior);
  missingTerminal.abilityRuntime!.processedEvents=missingTerminal.abilityRuntime!.processedEvents.filter(id=>id!=='battle-phase:1:after_battle_ended');
  expect(consecutivePriorBattleWins(missingTerminal,'p1')).toBe(0);
  const contradicted=structuredClone(prior);
  contradicted.abilityRuntime!.trustedBattleResultSnapshots![fact.resultId]!.loserIds.push('p1');
  expect(consecutivePriorBattleWins(contradicted,'p1')).toBe(0);
  const malformed=structuredClone(prior);
  malformed.abilityRuntime!.trustedBattleResultSnapshots![fact.resultId]!.battleId='fake-battle';
  expect(consecutivePriorBattleWins(malformed,'p1')).toBe(0);
  expect(consecutivePriorBattleWins(prior,'nonexistent')).toBe(0);
});
it('rejects malformed amount, invented count, extra condition and wrong identity in authoring',()=>{
  const path='data/authoring/masters/master.leonardo.json';
  const input=JSON.parse(readFileSync(path,'utf8'));
  expect(loadAuthoringJson(input).report).toEqual([]);
  // Duplicate ids are rejected even earlier by the existing loader invariant.
  const duplicate=structuredClone(input);duplicate.cards[0].abilities[1]=structuredClone(duplicate.cards[0].abilities[0]);
  expect(()=>loadAuthoringJson(duplicate)).toThrow('Invalid or duplicate ability id');
  expect(isAcceptedBornKingAbility({...input.cards[0].abilities[0],conditions:[null]},cardId)).toBe(false);
  for(const mutate of [
    (x:typeof input)=>{x.cards[0].abilities[0].effects[0].modifier.amount=5;},
    (x:typeof input)=>{x.cards[0].abilities[0].conditions[0].count=3;},
    (x:typeof input)=>{x.cards[0].abilities[0].conditions.push({type:'controller_at_battlefield'});},
    (x:typeof input)=>{x.cards[0].abilities[0].conditions=[];},
    (x:typeof input)=>{x.cards[0].abilities[0].conditions=[null];},
    (x:typeof input)=>{x.cards[0].abilities[0].activation={trigger:'game_start'};},
    (x:typeof input)=>{x.cards[0].abilities.pop();},
    (x:typeof input)=>{x.cards[0].id='master.leonardo.skill.other';}
  ]){
    const x=structuredClone(input);mutate(x);
    expect(loadAuthoringJson(x).report.some(issue=>issue.reason.includes('Prior consecutive wins'))).toBe(true);
  }
});

const judgment=master+'.skill.ascension', declaration='leonardo.final-judgment.declare', settlement='leonardo.final-judgment.settle';
function putBattlefield(room:Session){
  const places=listEventRuleCandidates(room.state,room.state.abilityRuntime!.pack,['event_battlefield']);
  if(places.length)moveEventRuleCandidates(room.state,room.state.abilityRuntime!.pack,places.map(c=>c.token),'event_discard');
  room.state.currentSituationModifiers=[];
  for(const [index,p] of room.state.players.entries())p.locationId=(['shinto','shinto','magic_workshop','magic_workshop','magic_workshop','miyama_town','recon'] as const)[index];
  room.state.players.forEach(p=>p.mana=15);
  room.state.round.prioritySeat=1;
}
function commit(room:Session, actor:string, cmd:AbilityCommand){
  const out=room.dispatchPlayerAction(actor,cmd);
  expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
}
function legalJudgment(room:Session, actor='p1'){
  return room.getPlayerView(actor).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===declaration);
}
function battleReady(power:3|4, options:{declare?:boolean;astolfo?:boolean}={}){
  const room=start(true,options.astolfo);
  resolveRound(room);
  nextRound(room);
  putBattlefield(room);
  advanceAbilityPhase(room.state,'action',2);
  drain(room);
  room.state.round.prioritySeat=1;
  const source=room.state.cards.find(c=>c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2' && c.controllerPlayerId==='p1')!;
  expect(source).toBeDefined();
  commit(room,'p1',{type:'skip_normal_move'});
  commit(room,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  const asc=room.state.cards.find(c=>c.definitionId===judgment)!;
  expect(asc).toMatchObject({ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',generatedBy:source.instanceId});
  expect(legalJudgment(room)).toBeUndefined();
  expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:asc.instanceId,abilityId:declaration}).ok).toBe(false);
  const state=room.state;
  const regular=state.cards.find(c=>c.ownerPlayerId==='p1'&&c.controllerPlayerId==='p1'&&['deck','hand'].includes(c.zone)&&
    state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower===power)!;
  expect(regular).toBeDefined();
  // Bounded choice of a real physical attack from the deck for this threshold scenario.
  if(regular.zone==='deck'){
    const old=state.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!;
    old.zone='deck';old.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    regular.zone='hand';regular.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  }
  state.players[0]!.mana=7;
  const staged={type:'stage_attack_card' as const,cardInstanceId:asc.instanceId};
  expect(room.getPlayerView('p1').legalActions).not.toContainEqual(staged);
  expect(room.dispatchPlayerAction('p1',staged).ok).toBe(false);
  room.state.players[0]!.mana=8;const before=room.state.players[0]!.mana;
  commit(room,'p1',staged);
  commit(room,'p1',{type:'stage_attack_card',cardInstanceId:regular.instanceId});
  commit(room,'p1',{type:'confirm_staged_attack'});
  expect(room.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===asc.instanceId&&f.playerId==='p1'&&!f.faceDown)).toBe(true);
  expect(before-room.state.players[0]!.mana).toBe(6);
  const seal=room.state.cards.find(c=>c.definitionId===master+'.command-spell'&&c.ownerPlayerId==='p1')!;
  commit(room,'p1',{type:'activate_ability',cardInstanceId:seal.instanceId,abilityId:'command-spell.power-victory'});
  drain(room);
  if(options.astolfo){
    room.state.round.prioritySeat=2;
    const ast=room.state.cards.find(c=>c.definitionId==='servant.astolfo.skill.sc-astolfo-3'&&c.controllerPlayerId==='p2')!;
    commit(room,'p2',{type:'skip_normal_move'});
    commit(room,'p2',{type:'stage_attack_card',cardInstanceId:ast.instanceId});
    const supplement=room.getPlayerView('p2').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown)!;
    expect(supplement).toBeDefined();commit(room,'p2',supplement as AbilityCommand);
    commit(room,'p2',{type:'confirm_staged_attack'});
  }
  resetTerrain(room.state);
  expect(assignDeploymentTerrain(room.state,'p1','shinto',[0])).toBeDefined();
  room.state.players.find(p=>p.id==='p2')!.vp=10;
  advanceAbilityPhase(room.state,'battle',2);drain(room);room.state.round.prioritySeat=1;
  expect(legalJudgment(room)).toBeDefined();
  if(options.declare!==false)commit(room,'p1',legalJudgment(room)! as AbilityCommand);
  return {room,sourceId:asc.instanceId};
}
function finishPreparedBattle(room:Session){
  for(let i=0;i<20&&room.state.round.activePhase!=='round_end';i++){
    if(room.state.round.activePhase==='battle')room['resolveBattlePhase']();else room.advanceToNextDecision();
    drain(room);
  }
  expect(room.state.round.activePhase).toBe('round_end');
}
it.each([3,4] as const)('actual paid Judgment uses final frozen 19/20 threshold (%i hand power), not raw current or winner status',power=>{
  let {room,sourceId}=battleReady(power);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(legalJudgment(room)).toBeUndefined();
  finishPreparedBattle(room);
  const result=room.state.abilityRuntime!.trustedBattleResultSnapshots;
  const state=Object.values(result??{}).find(x=>x.battlePhaseResolutionId==='battle-phase:2'&&x.battlefieldId==='shinto')!;
  const own=state.battleComparedPowers?.p1??state.battleParticipantPowers?.p1;
  expect(own).toBe(power+16);
  const deltas=room.state.abilityRuntime!.events.filter(e=>e.abilityId===settlement&&e.resource==='victory_points'&&e.playerId==='p2');
  expect(deltas.map(e=>e.delta)).toEqual(power===3?[]:[-3]);
});


it('formal paid attack alone never arms Final Judgment',()=>{
  let {room}=battleReady(4,{declare:false});
  expect(legalJudgment(room)).toBeDefined();
  room=restoreMatchSession(room.serializeSession(),auth);
  finishPreparedBattle(room);
  expect(room.state.abilityRuntime!.events.filter(e=>e.abilityId===settlement&&e.resource==='victory_points')).toEqual([]);
});
it('a duplicate declaration cannot settle twice',()=>{
  let {room,sourceId}=battleReady(4);
  expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:sourceId,abilityId:declaration}).ok).toBe(false);
  finishPreparedBattle(room);
  const rows=room.state.abilityRuntime!.events.filter(e=>e.abilityId===settlement&&e.resource==='victory_points');
  expect(rows.filter(e=>e.playerId==='p2').map(e=>e.delta)).toEqual([-3]);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(room.state.abilityRuntime!.events.filter(e=>e.abilityId===settlement&&e.resource==='victory_points')).toEqual(rows);
});
it('Judgment exact card face and terminal schema reject malformed amount, source role or admission floor',()=>{
  const input=JSON.parse(readFileSync('data/authoring/masters/master.leonardo.json','utf8'));
  for(const mutate of [
    (x:typeof input)=>{x.cards.find((card:{id:string})=>card.id==='master.leonardo.skill.ascension')!.cardFace.cost=8;},
    (x:typeof input)=>{x.cards.find((card:{id:string})=>card.id==='master.leonardo.skill.ascension')!.playTiming.role='support';},
    (x:typeof input)=>{x.cards.find((card:{id:string})=>card.id==='master.leonardo.skill.ascension')!.playRequirements[0].value=6;},
    (x:typeof input)=>{x.cards.find((card:{id:string})=>card.id==='master.leonardo.skill.ascension')!.abilities[1].effects[0].threshold=19;},
    (x:typeof input)=>{x.cards.find((card:{id:string})=>card.id==='master.leonardo.skill.ascension')!.abilities[1].effects[0].amount=4;},
    (x:typeof input)=>{x.cards.find((card:{id:string})=>card.id==='master.leonardo.skill.ascension')!.abilities.shift();}
  ]){
    const x=structuredClone(input);mutate(x);
    expect(loadAuthoringJson(x).report.some(e=>e.reason.includes('Final Judgment'))).toBe(true);
  }
});

it.each([false,true])('actual Astolfo close prevents fresh Judgment yet retains the committed terminal (%s)',declared=>{
  let {room,sourceId}=battleReady(4,{declare:declared,astolfo:true});
  const ast=room.state.cards.find(c=>c.definitionId==='servant.astolfo.skill.sc-astolfo-3'&&c.controllerPlayerId==='p2')!;
  room.state.round.prioritySeat=2;
  commit(room,'p2',{type:'activate_ability',cardInstanceId:ast.instanceId,abilityId:'servant.astolfo.skill.sc-astolfo-3.casseur-de-logistille'});
  const target=room.state.abilityRuntime!.pendingDecision!;
  expect(target.candidates).toContain(sourceId);
  commit(room,'p2',{type:'choose_target',decisionId:target.id,selectedIds:[sourceId]});
  for(let i=0;i<12&&room.state.abilityRuntime!.pendingDecision;i++){
    const d=room.state.abilityRuntime!.pendingDecision!;
    const pick=d.candidates.includes('decline')?'decline':d.candidates.includes('pay_alone')?'pay_alone':d.candidates[0]!;
    commit(room,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:[pick]});
  }
  expect(room.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(room.state.cards.find(c=>c.instanceId===sourceId)?.zone).toBe('skill');
  room.state.round.prioritySeat=1;
  expect(legalJudgment(room)).toBeUndefined();
  expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:sourceId,abilityId:declaration}).ok).toBe(false);
  room=restoreMatchSession(room.serializeSession(),auth);
  finishPreparedBattle(room);
  const rows=room.state.abilityRuntime!.events.filter(e=>e.type==='leonardo_final_judgment_settled'&&e.sourceCardId===sourceId);
  expect(rows).toHaveLength(declared?1:0);
  const proof=Object.values(room.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(x=>x.battlePhaseResolutionId==='battle-phase:2'&&x.battlefieldId==='shinto')!;
  expect(proof.battleComparedPowers?.p1).toBe(12); // source's 8 power gone; already-declared terminal still evaluated.
  expect(room.state.abilityRuntime!.events.filter(e=>e.abilityId===settlement&&e.resource==='victory_points')).toEqual([]);
});
it('signed inconsistent deletion of an actually committed declaration is rejected without reconstructing it',()=>{
  const {room,sourceId}=battleReady(4);
  const r=room.state.abilityRuntime!;
  expect(r.events.some(e=>e.type==='leonardo_final_judgment_declared'&&e.sourceCardId===sourceId)).toBe(true);
  expect(restoreMatchSession(room.serializeSession(),auth).state.abilityRuntime!.events.some(e=>e.type==='leonardo_final_judgment_declared')).toBe(true);
  r.events=r.events.filter(e=>e.type!=='leonardo_final_judgment_declared');
  expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
});
it('real Angel Heart response suspends post-scoring terminal; signed tampered full opponent map rejects',()=>{
  const {room}=battleReady(4);
  const r=room.state.abilityRuntime!;
  const token=listEventRuleCandidates(room.state,r.pack,['event_deck','event_discard']).find(x=>x.eventCardId==='event.midsummer.angel_heart')!;
  expect(token).toBeDefined();
  moveEventRuleCandidates(room.state,r.pack,[token.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  room['resolveBattlePhase']();
  const window=room.state.abilityRuntime!.responseWindows.find(w=>w.opens==='event.midsummer.angel_heart.bind_defeated_player')!;
  expect(window).toBeDefined();
  expect(room.state.abilityRuntime!.pendingBattleTerminalEvent).toBeDefined();
  const canonical=Object.values(room.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(x=>x.battlePhaseResolutionId==='battle-phase:2'&&x.battlefieldId==='shinto')!;
  expect(canonical.battleComparedPowers).toMatchObject({p1:20,p2:0});
  const saved=room.serializeSession();
  const restored=restoreMatchSession(saved,auth);
  const bad=Object.values(room.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(x=>x.resultId===canonical.resultId)!;
  delete bad.battleComparedPowers!.p2;
  expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
  commit(restored,'p1',{type:'resolve_response',windowId:window.id,cardInstanceId:'p2',abilityId:'event.midsummer.angel_heart.bind_defeated_player'});
  finishPreparedBattle(restored);
  expect(restored.state.abilityRuntime!.events.filter(e=>e.abilityId===settlement&&e.resource==='victory_points'&&e.playerId==='p2').map(e=>e.delta)).toEqual([-3]);
});
it('pure complete-field threshold and same-opponent deduplication includes but never penalizes suppressed highest/equal peer',()=>{
  // Structural math contract only: in the real waiver path a suppressed loser
  // must have the highest effectivePower; such a value cannot be a lower target.
  const targets=judgmentTargetFields([
    {field:'shinto',powers:{p1:20,p2:19,p3:20,p4:25}},
    {field:'miyama_town',powers:{p1:23,p2:12,p5:22,p6:23}},
    {field:'moon_holy_grail',powers:{p7:2,p3:5}},
  ],'p1');
  expect([...targets]).toEqual([['p2',['shinto','miyama_town']],['p5',['miyama_town']]]);
  expect(judgmentTargetFields([{field:'shinto',powers:{p1:19,p2:0}}],'p1').size).toBe(0);
});

const winter='event.witch_on_the_holy_night.winter_morning';
const kuonji='event.witch_on_the_holy_night.kuonji_mansion';
const witch='event.witch_on_the_holy_night.witch_on_the_holy_night';
const idle='event.midsummer.idle_rest';
const clockTower='event.witch_on_the_holy_night.clock_tower';

function auraRoom(eventPoolId='event-set.witch_on_the_holy_night',servants:readonly string[]=referenceSevenServants, masters:readonly string[]=[master,...referenceSevenMasters.slice(1)]){
  const room=createMatchSession({...auth,seed:73,eventPoolId,humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:[...masters],startingServantIds:[...servants]});
  finishOpening(room);
  const s=room.state;
  const existing=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_battlefield']);
  if(existing.length)moveEventRuleCandidates(s,s.abilityRuntime!.pack,existing.map(c=>c.token),'event_discard');
  s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],movementLocks:[],terrainAssignments:{}});
  advanceAbilityPhase(s,'advance',2);
  s.round.prioritySeat=1;
  s.round.startingSeat=1;
  for(const [i,p] of s.players.entries()){
    p.locationId=i<2?'miyama_town':i===2?'shinto':'magic_workshop';
    p.mana=3;
    p.vp=i+1;
  }
  return room;
}
function auraPlacement(room:Session,id:string,field:'miyama_town'|'shinto'='miyama_town',visibility:'public'|'hidden'='public'){
  const s=room.state;
  s.eventDeck=[id,...(s.eventDeck??[]).filter(x=>x!==id)];
  room['placeEvent'](s,field,visibility);
  expect(s.eventPlacements.find(x=>x.eventCardId===id&&x.locationId===field)?.ruleInstanceId).toBeTruthy();
}
function manaAt(room:Session,...ids:string[]){return ids.map(id=>room.state.players.find(p=>p.id===id)!.mana);}
function actionStart(room:Session){
  advanceAbilityPhase(room.state,'action');drain(room);
}
function finishAuraBattle(room:Session){
  for(let i=0;i<24&&room.state.round.activePhase==='battle';i++){
    drain(room);
    if(room.state.round.activePhase!=='battle')break;
    const result=room.passPriority(room.projectToClientState().priorityPlayerId!);
    if(!result.ok&&result.rejection?.code==='battle_settling'){room.advanceToNextDecision();continue;}
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  expect(room.state.round.activePhase).toBe('round_end');
}

it('Imperial Bearing: Winter Morning adds one to every original local beneficiary, not the other field; caps and restore keep one award',()=>{
  const room=auraRoom();
  room.state.players[3]!.locationId='miyama_town';room.state.players[3]!.mana=11;
  auraPlacement(room,winter);
  auraPlacement(room,clockTower);
  actionStart(room);
  expect(manaAt(room,'p1','p2','p3','p4')).toEqual([6,6,3,12]);
  const placement=room.state.eventPlacements.find(x=>x.eventCardId===winter)!;
  expect(placement.victoryPoints).toBe(2);
  const boardRewards=room.state.abilityRuntime!.events.filter(e=>e.type==='board_mana_granted'&&e.roundNumber===2&&e.details?.source==='event');
  expect(boardRewards.map(e=>[e.playerId,e.delta])).toEqual([['p1',3],['p2',3],['p4',1]]);
  const restored=restoreMatchSession(room.serializeSession(),auth);
  advanceAbilityPhase(restored.state,'action');drain(restored);
  expect(manaAt(restored,'p1','p2','p3','p4')).toEqual([6,6,3,12]);
});

it('Imperial Bearing: Kuonji first public placement and real new entrant each grant one upgraded component',()=>{
  const room=auraRoom();
  const s=room.state;
  s.players[1]!.locationId=undefined;
  auraPlacement(room,kuonji);
  expect(manaAt(room,'p1','p2','p3')).toEqual([5,3,3]);
  s.round.prioritySeat=2;
  const deploy=room.dispatchPlayerCommand('p2',{type:'deploy_player',locationId:'miyama_town'});
  expect(deploy.ok,JSON.stringify(deploy.rejection)).toBe(true);
  // Shinji's independent Miyama deployment ability still grants its printed 1, not 2.
  expect(manaAt(room,'p1','p2','p3')).toEqual([5,6,3]);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='board_mana_granted'&&e.roundNumber===2&&e.details?.source==='event').map(e=>[e.playerId,e.delta])).toEqual([['p1',2],['p2',2]]);
  expect(s.abilityRuntime!.events.find(e=>e.type==='mana_adjusted'&&e.abilityId==='drain-command.deploy-miyama')).toMatchObject({playerId:'p2',delta:1,before:5,after:6});
  const restored=restoreMatchSession(room.serializeSession(),auth);
  const before=manaAt(restored,'p1','p2','p3');
  const boardRewards=()=>restored.state.abilityRuntime!.events.filter(e=>e.type==='board_mana_granted'&&e.roundNumber===2&&e.details?.source==='event');
  const settled=structuredClone(boardRewards());
  announceEventPlacementReveal(restored.state,restored.state.eventPlacements.findIndex(p=>p.eventCardId===kuonji));
  expect(manaAt(restored,'p1','p2','p3')).toEqual(before);
  processAbilityEvent(restored.state,{id:'aura-kuonji-reentry',type:'after_controller_enters_location',playerId:'p2',locationId:'miyama_town',locationChanged:true});
  // The independently triggered Shinji ability can still earn its 1; Kuonji
  // cannot pay for this placement/entrant a second time.
  expect(boardRewards()).toEqual(settled);
  expect(manaAt(restored,'p1','p2','p3')).toEqual([before[0],before[1]!+1,before[2]]);
});

it('Imperial Bearing: only original Witch bottom-three recipients receive improved battle-opening mana',()=>{
  const room=auraRoom();const s=room.state;
  for(const p of s.players.slice(0,4))p.locationId='miyama_town';
  auraPlacement(room,witch);
  actionStart(room);
  advanceAbilityPhase(s,'battle');drain(room);
  expect(manaAt(room,'p1','p2','p3','p4','p5')).toEqual([7,6,5,3,3]);
  const restored=restoreMatchSession(room.serializeSession(),auth);
  expect(manaAt(restored,'p1','p2','p3','p4','p5')).toEqual([7,6,5,3,3]);
});

it('Imperial Bearing: Idle Rest pays dark play count plus two once, to real battle participants only',()=>{
  const room=auraRoom('event-set.midsummer');const s=room.state;
  s.players[0]!.mana=7;s.players[1]!.mana=7;
  auraPlacement(room,idle);
  actionStart(room);
  const dispatch=(command:AbilityCommand)=>{const result=room.dispatchPlayerAction('p1',command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);};
  dispatch({type:'skip_normal_move'});
  const ids:string[]=[];
  for(let i=0;i<2;i++){
    const a=room.getPlayerView('p1').legalActions.find(x=>x.type==='stage_attack_card'&&x.faceDown===true);
    expect(a?.type).toBe('stage_attack_card');if(a?.type!=='stage_attack_card')throw Error('missing dark attack');
    ids.push(a.cardInstanceId);dispatch(a);
  }
  dispatch({type:'confirm_staged_attack'});
  expect(new Set(ids).size).toBe(2);
  expect(s.abilityRuntime!.attackPlayFacts!.filter(x=>x.playerId==='p1'&&x.faceDown&&x.round===2).map(x=>x.instanceId).sort()).toEqual(ids.sort());
  expect(manaAt(room,'p1','p2')).toEqual([7,7]);
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;finishAuraBattle(room);
  expect(manaAt(room,'p1','p2','p3')).toEqual([11,9,3]);
  const restored=restoreMatchSession(room.serializeSession(),auth);
  expect(manaAt(restored,'p1','p2','p3')).toEqual([11,9,3]);
});

it.each(['other battlefield','closed battlefield','source absent','source inactive','source prevented','non-native instance','unregistered native card'] as const)(
  'Imperial Bearing does not alter normal local awards when %s',kind=>{
  const room=auraRoom();const s=room.state;
  if(kind==='other battlefield')s.players[0]!.locationId='shinto';
  if(kind==='source absent')s.players[0]!.locationId='magic_workshop';
  if(kind==='source inactive'){
    // Negative source-integrity fixture on the real registered native card; no
    // forged positive ability or activation. An inactive source is not a licence.
    const source=s.cards.find(c=>c.definitionId===cardId&&c.ownerPlayerId==='p1')!;
    source.zone='removed_from_game';
  }
  if(kind==='source prevented')s.abilityRuntime!.preventEffects=true;
  if(kind==='non-native instance'){
    // Real production source with deliberately wrong physical identity: the
    // general source-state policy alone accepts it, but this exact native aura must not.
    const source=s.cards.find(c=>c.definitionId===cardId&&c.ownerPlayerId==='p1')!;
    const original=source.instanceId, replacement='aura-invalid-non-native';
    expect(original).toBe('p1-'+cardId);
    source.instanceId=replacement;
    const states=s.abilityRuntime!.cardState;
    if(states[original]!==undefined){states[replacement]=states[original]!;delete states[original];}
    expect(isActiveAbilitySource(s,replacement)).toBe(true);
  }
  if(kind==='unregistered native card'){
    const character=s.abilityRuntime!.pack.characters![master]!;
    expect(character.cardIds).toContain(cardId);
    character.cardIds=character.cardIds.filter(id=>id!==cardId);
  }
  auraPlacement(room,winter);
  if(kind==='closed battlefield')s.modeState!.closedLocations=['miyama_town'];
  actionStart(room);
  expect(manaAt(room,'p2')).toEqual([kind==='closed battlefield'?3:5]);
  expect(manaAt(room,'p3')).toEqual([3]);
});

it('Imperial Bearing loader requires the exact native one-point positive-component marker',()=>{
  const input=JSON.parse(readFileSync('data/authoring/masters/master.leonardo.json','utf8'));
  expect(loadAuthoringJson(input).report).toEqual([]);
  const marker=(x:typeof input)=>x.cards[0].abilities.find((a:{id:string})=>a.id==='leonardo.imperial-bearing');
  for(const mutate of [
    (x:typeof input)=>{marker(x).ruleModifiers[0].value=2;},
    (x:typeof input)=>{marker(x).ruleModifiers[0].scope.rewardKind='all_resource';},
    (x:typeof input)=>{marker(x).ruleModifiers[0].scope.rewardKinds=['positive_text_mana'];},
    (x:typeof input)=>{marker(x).ruleModifiers[0].scope.rewardKinds=['positive_text_mana','all_resource'];},
    (x:typeof input)=>{marker(x).activation.trigger='round_start';},
    (x:typeof input)=>{marker(x).lifecycle.duration='this_round';},
    (x:typeof input)=>{marker(x).effects=[{type:'adjust_mana',amount:1}];},
    (x:typeof input)=>{x.cards[0].abilities.pop();},
    (x:typeof input)=>{x.cards[0].abilities.splice(1,1);},
  ]){
    const changed=structuredClone(input);mutate(changed);
    expect(loadAuthoringJson(changed).report.length).toBeGreaterThan(0);
  }
});

const vastOcean='event.midsummer.vast_ocean';
const oceanPowerLabel=vastOcean+'.bottom_rank_power';
const oceanVpLabel=vastOcean+'.sole_winner_bonus';
type OceanResult=Session['state']['battleResults'][number];

function oceanResult(room:Session):OceanResult {
  const battle=room.state.battleResults.find(b=>b.battlefieldId==='miyama_town')
    ??room.logs.find(l=>l.type==='battle_resolved'&&l.message==='miyama_town')?.payload as OceanResult|undefined;
  expect(battle).toBeDefined();
  return battle!;
}
function oceanRankFixture(room:Session,winnerId:string,rank:number,leoLocal=true,tie=false){
  const s=room.state;
  const winner=s.players.find(p=>p.id===winnerId)!;
  const rival=s.players.find(p=>p.id===(winnerId==='p1'?'p2':'p1'))!;
  winner.vp=rank;rival.vp=7;
  const ranks=[1,2,3,4,5,6].filter(x=>x!==rank);
  for(const p of s.players.filter(p=>p!==winner&&p!==rival))p.vp=ranks.shift()!;
  winner.locationId='miyama_town';rival.locationId='miyama_town';
  if(!leoLocal)s.players[0]!.locationId='shinto';
  if(tie)rival.vp=winner.vp;
  if(rank===4)rival.locationId='magic_workshop';
}
function oceanStartBattle(room:Session){
  actionStart(room);advanceAbilityPhase(room.state,'battle');room.state.round.prioritySeat=1;
}
function oceanAward(battle:OceanResult){return (battle.vpAdjustments??[]).filter(a=>a.label===oceanVpLabel);}

it.each([
  {winner:'p1',rank:1,leoLocal:true,expectPower:4,expectVp:5},
  {winner:'p1',rank:2,leoLocal:true,expectPower:3,expectVp:4},
  {winner:'p2',rank:3,leoLocal:true,expectPower:2,expectVp:3},
  {winner:'p2',rank:1,leoLocal:false,expectPower:4,expectVp:4},
  {winner:'p1',rank:4,leoLocal:true,expectPower:0,expectVp:0},
])('Imperial Bearing Ocean: rank $rank / winner $winner / local $leoLocal upgrades the effective event pool and only the VP (not power) component',({winner,rank,leoLocal,expectPower,expectVp})=>{
  const room=auraRoom('event-set.midsummer');
  oceanRankFixture(room,winner,rank,leoLocal);
  auraPlacement(room,vastOcean);
  const printed=room.state.eventPlacements.find(x=>x.eventCardId===vastOcean)!.victoryPoints;
  expect(printed).toBe(2);
  oceanStartBattle(room);finishAuraBattle(room);
  const battle=oceanResult(room);
  expect(battle.winnerPlayerIds).toEqual([winner]);
  expect(battle.participantBreakdowns.find(p=>p.playerId===winner)!.modifiers.filter(m=>m.label===oceanPowerLabel).map(m=>m.value)).toEqual(expectPower?[expectPower]:[]);
  expect(battle.eventVpPool).toBe(printed+(leoLocal?1:0));

  expect(oceanAward(battle)).toEqual(expectVp?[{playerId:winner,delta:expectVp,source:'battle_vp',label:oceanVpLabel}]:[]);
  for(const viewer of ['p1','p2','spectator:ocean']){
    const scored=room.projectToClientState(viewer).logs.find(l=>l.type==='battle_scored'&&l.payload?.battlefieldId==='miyama_town');
    const awards=(scored?.payload?.specialAwards??[]) as {playerId:string;reasons:{label:string;value:number}[]}[];
    expect(awards.flatMap(a=>a.reasons.filter(r=>r.label===oceanVpLabel).map(r=>[a.playerId,r.value]))).toEqual(expectVp?[[winner,expectVp]]:[]);
  }
});

it('Imperial Bearing Ocean: a real shared victory still yields no sole-winner event component',()=>{
  const room=auraRoom('event-set.midsummer');
  oceanRankFixture(room,'p1',1,true,true);auraPlacement(room,vastOcean);
  oceanStartBattle(room);finishAuraBattle(room);
  expect(oceanResult(room).winnerPlayerIds.slice().sort()).toEqual(['p1','p2']);
  expect(oceanAward(oceanResult(room))).toEqual([]);
});

it('Imperial Bearing Ocean: a real other-field Egyptian Magic decision pauses after the Ocean result and signed resume pays it once',()=>{
  let room=auraRoom('event-set.midsummer',[...referenceSevenServants.slice(0,2),'servant.nitocris',...referenceSevenServants.slice(3)]);
  const s=room.state;
  oceanRankFixture(room,'p1',1);
  s.players[2]!.locationId='shinto';s.players[2]!.mana=7;
  auraPlacement(room,vastOcean);
  auraPlacement(room,'event.midsummer.light_to_sea','shinto');
  actionStart(room);
  s.round.startingSeat=3;s.round.prioritySeat=3;
  const send=(cmd:AbilityCommand)=>{const res=room.dispatchPlayerAction('p3',cmd);expect(res.ok,JSON.stringify(res.rejection)).toBe(true);};
  const source=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='servant.nitocris.skill.sc-nitocris-1')!;
  const companion=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.zone==='hand')!;
  expect(source).toBeDefined();expect(companion).toBeDefined();
  send({type:'skip_normal_move'});
  for(const c of [source,companion])send({type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  send({type:'confirm_staged_attack'});
  send({type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-nitocris-1.egyptian-magic'});
  expect(s.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe('attack_area');
  const before=s.players[0]!.vp;
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=3;
  for(let i=0;i<30&&!room.getPlayerView('p3').pendingDecision;i++){
    const r=room.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    const res=d?room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      w?room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):
      room.passPriority(room.projectToClientState().priorityPlayerId!);
    if(!res.ok&&res.rejection?.code==='battle_settling'){room.advanceToNextDecision();continue;}
    expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
  }
  const pending=room.getPlayerView('p3').pendingDecision;
  expect(pending).toBeDefined();expect(room.getPlayerView('p1').pendingDecision).toBeUndefined();
  expect(room.state.round.activePhase).toBe('battle');
  expect(room.state.players[0]!.vp).toBe(before);
  const frozen=room.state.battleResults.find(b=>b.battlefieldId==='miyama_town')!;
  expect(frozen).toBeDefined();
  expect(oceanAward(frozen)).toEqual([{playerId:'p1',delta:5,source:'battle_vp',label:oceanVpLabel}]);
  const expected=before+frozen.vpReward+(frozen.vpAdjustments??[]).filter(a=>a.playerId==='p1').reduce((sum,a)=>sum+a.delta,0);
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(oceanAward(room.state.battleResults.find(b=>b.battlefieldId==='miyama_town')!)).toEqual(oceanAward(frozen));
  const restored=room.getPlayerView('p3').pendingDecision!;
  expect(restored.id).toBe(pending!.id);
  const choice={type:'choose_target' as const,decisionId:restored.id,selectedIds:[restored.candidates[0]!]};
  expect(room.dispatchPlayerAction('p3',choice).ok).toBe(true);
  drain(room);
  expect(room.state.players[0]!.vp).toBe(expected);
  // Same already-restored authoritative session rejects replay of the paid choice.
  expect(room.dispatchPlayerAction('p3',choice).ok).toBe(false);
  expect(room.state.players[0]!.vp).toBe(expected);
});

it('Imperial Bearing Ocean: contradictory local rank evidence never augments a baseline award or a negative row',()=>{
  const room=auraRoom('event-set.midsummer');oceanRankFixture(room,'p1',1);
  auraPlacement(room,vastOcean);
  const originalPlacement=room.state.eventPlacements.find(p=>p.eventCardId===vastOcean)!.ruleInstanceId!;
  expect(originalPlacement).toBeTruthy();
  oceanStartBattle(room);finishAuraBattle(room);
  const actual=oceanResult(room);
  const winner=actual.participantBreakdowns.find(p=>p.playerId==='p1')!;
  const row=winner.modifiers.find(r=>r.label===oceanPowerLabel)!;
  expect(row.value).toBe(4);
  const fact:OceanRankRewardFact={playerId:'p1',placementRuleInstanceId:originalPlacement,rankValue:4,bonus:1};
  const amounts=(breakdown:typeof winner,facts:readonly OceanRankRewardFact[])=>oceanSoleWinnerAward(['p1'],[breakdown],facts).map(a=>a.delta);
  // These deliberately contradictory inputs are negative pure matcher tests,
  // not a producer or a means of manufacturing a positive settlement receipt.
  expect(amounts(winner,[])).toEqual([4]);
  expect(amounts(winner,[{...fact,rankValue:3}])).toEqual([4]);
  expect(amounts(winner,[fact,fact])).toEqual([4]);
  expect(amounts({...winner,modifiers:[row,{...row}]},[fact,fact])).toEqual([4,4]);
  expect(amounts({...winner,modifiers:[{...row,payload:{...row.payload,sourceId:'wrong-event'}}]},[fact])).toEqual([4]);
  expect(amounts({...winner,modifiers:[{...row,value:-4}]},[fact])).toEqual([]);
});

it('Imperial Bearing: two independently legal Blue Magic winner rewards quote, display and settle five, survive signed restore, and cannot repeat',()=>{
  let room=auraRoom();
  const s=room.state;
  // Real tie: no attack cards or terrain advantage; only two participants in this field.
  for(const p of s.players){p.vp=10;p.mana=12;}
  auraPlacement(room,BLUE_MAGIC);
  oceanStartBattle(room);
  const accepted:string[]=[];
  for(let i=0;i<36&&room.state.round.activePhase==='battle';i++){
    const rt=room.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
    if(w?.opens===BLUE_MAGIC_REWARD){
      const id=w.controllerId;
      expect(['p1','p2']).toContain(id);
      expect(accepted).not.toContain(id);
      expect(JSON.stringify(room.projectToClientState(id))).toContain('魔力上限 +5，恢复 5 魔力');
      room=restoreMatchSession(room.serializeSession(),auth);
      const a=getLegalActions(room.state,id).find(a=>a.type==='resolve_response'&&a.abilityId===BLUE_MAGIC_REWARD)!;
      expect(a).toBeDefined();
      expect(room.dispatchPlayerAction(id==='p1'?'p2':'p1',a).ok).toBe(false);
      expect(room.dispatchPlayerAction(id,a).ok).toBe(true);
      expect(room.state.abilityRuntime!.manaCaps[id]).toBe(17);
      expect(manaAt(room,id)).toEqual([17]);
      expect(room.dispatchPlayerAction(id,a).ok).toBe(false);
      accepted.push(id);
      continue;
    }
    const result=d?room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      w?room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):room.passPriority(room.projectToClientState().priorityPlayerId!);
    if(!result.ok&&result.rejection?.code==='battle_settling'){room.advanceToNextDecision();continue;}
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  expect(accepted.sort()).toEqual(['p1','p2']);
});

it('Imperial Bearing: the effective pool increments each present placement, not the raw printed value, and a zero-valued positive text component stays zero',()=>{
  const room=auraRoom();const s=room.state;
  auraPlacement(room,winter);
  const p=s.eventPlacements.find(p=>p.eventCardId===winter)!;
  const raw=getEventPrintedReward(s.abilityRuntime!.pack,winter);
  expect(raw).toEqual({kind:'fixed',value:2});
  for(const current of [0,1,5]){
    p.victoryPoints=current;
    expect(eventPoolComponentAmount(s,p)).toBe(current+1);
    expect(effectiveBattleEventPoolVp(s,p)).toBe(current+1);
    expect(getEventPrintedReward(s.abilityRuntime!.pack,winter)).toEqual(raw);
    expect(collectBattleEventRewardFacts(s,'miyama_town')).toEqual([{placementIndex:0,printed:raw,placementEffectiveVp:current+1}]);
  }
  expect(eventManaRewardComponentAmount(s,p,'winter_action',0)).toBe(0);
  s.players[0]!.locationId='shinto';
  expect(eventPoolComponentAmount(s,p)).toBe(5);
});

it.each([0,1,3])('Imperial Bearing: Guerrilla movement transfers the actual debited VP at victim balance %i, not a synthetic extra',victimVp=>{
  const room=auraRoom();const s=room.state;
  auraPlacement(room,GUERRILLA_TACTICS);
  s.players[0]!.vp=5;s.players[1]!.vp=victimVp;
  const rows=planNeutralEventMovement(s,[{playerId:'p1',from:'miyama_town',to:'shinto'}]);
  expect(rows).toHaveLength(1);
  // All rows are the normal movement planner output, not a fabricated award.
  settleNeutralEventMovement(s,rows);
  const moved=Math.min(victimVp,2);
  expect(s.players[0]!.vp).toBe(5+moved);
  expect(s.players[1]!.vp).toBe(victimVp-moved);
});

it('Imperial Bearing: climax Last Laugh body adds 3 and the independently effective printed pool adds 1, while the printed identity stays unchanged',()=>{
  const room=auraRoom('event-set.moon_holy_grail');const s=room.state;
  auraPlacement(room,LAST_LAUGH);
  const p=s.eventPlacements.find(p=>p.eventCardId===LAST_LAUGH)!;
  const printed=p.victoryPoints!;
  expect(getEventPrintedReward(s.abilityRuntime!.pack,LAST_LAUGH)).toEqual({kind:'fixed',value:printed});
  s.modeState!.currentSituationIsClimax=true;
  expect(effectiveBattleEventPoolVp(s,p)).toBe(printed+1+3);
  s.players[0]!.locationId='shinto';
  expect(effectiveBattleEventPoolVp(s,p)).toBe(printed+2);
});

it.each([0,1])('Imperial Bearing: Divine Ocean actual chosen mana X=%i gains one extra only when positive, fees remain original and signed window survives',y=>{
  const ocean='event.alien_god.divine_ocean';
  let room=createMatchSession({...auth,seed:17,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.olga-marie','master.peperoncino',master,'master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
  finishOpening(room);
  const s=room.state;
  advanceAbilityPhase(s,'action',8);s.round.prioritySeat=s.players[0]!.seat;s.players[0]!.locationId='miyama_town';
  const card=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:card.instanceId,abilityId:'sc-shakespeare-2.role-reversal'}).ok).toBe(true);
  s.round.activePhase='round_end';const normal=climaxSituations.map(row=>row.id);s.situationDeck=[...normal];
  expect(settleOlgaRoundEightReplacement(s,situationById,normal)?.newCardId).toBe('master.u-olga-marie');
  s.lostbeltEventPile=createLostbeltEventPile();
  const fixed=[ocean,'event.alien_god.unified_human_wisdom'];
  s.lostbeltEventPile.remaining=[...fixed,...s.lostbeltEventPile.remaining.filter(x=>!fixed.includes(x))];s.round.roundNumber=9;
  (room as unknown as {startRound(round:number):void}).startRound(10);
  const opening=s.abilityRuntime!.pendingDecision!;
  expect(room.dispatchPlayerAction('p2',{type:'choose_target',decisionId:opening.id,selectedIds:['skip']}).ok).toBe(true);
  const placement=s.eventPlacements.find(p=>p.eventCardId===ocean)!;
  s.round.activePhase='advance';s.round.prioritySeat=s.players[1]!.seat;
  expect(room.dispatchPlayerAction('p2',{type:'deploy_player',locationId:placement.locationId}).ok).toBe(true);
  // Bounded field fixture: Leo is a native participant on the same real event field.
  s.players[2]!.locationId=placement.locationId;placement.visibility={scope:'public'};
  advanceAbilityPhase(s,'action',10);s.round.prioritySeat=s.players[1]!.seat;s.players[1]!.mana=2;
  const actor='p2',before=s.players[1]!.mana;
  const action={type:'activate_ability' as const,cardInstanceId:placement.ruleInstanceId!,abilityId:ocean+'.exchange-legacy'};
  const legacy=s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p2?.['lostbelt.divine-ocean.legacy']??0;
  expect(room.dispatchPlayerAction(actor,action).ok).toBe(true);
  const first=room.state.abilityRuntime!.pendingDecision!;
  expect(room.dispatchPlayerAction(actor,{type:'choose_target',decisionId:first.id,selectedIds:['power:0']}).ok).toBe(true);
  const second=room.state.abilityRuntime!.pendingDecision!;
  expect(room.getClientProjection(actor).interactionWindows.find(w=>w.id===second.id)?.candidates?.find(c=>c.id==='mana:1')?.label).toContain('获得 2 魔力');
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(room.dispatchPlayerAction(actor,{type:'choose_target',decisionId:second.id,selectedIds:['mana:'+y]}).ok).toBe(true);
  expect(room.state.players[1]!.mana).toBe(before+(y===0?0:y+1));
  expect(room.state.abilityRuntime!.structuredPlayerFlagsByPlayer!.p2!['lostbelt.divine-ocean.legacy']).toBe(legacy+9-y*4);
});

it('Imperial Bearing: Fairy event routes each positive text component through shared amount readers, not its +3 combat power',()=>{
  const room=auraRoom();const s=room.state;
  const fairy='event.alien_god.fairy_round_table';
  auraPlacement(room,fairy);
  const p=s.eventPlacements.find(p=>p.eventCardId===fairy)!;
  expect(eventManaRewardComponentAmount(s,p,'fairy_round_table',3)).toBe(4);
  expect(fairyRoundTableVpComponentAmount(s,p)).toBe(4);
  expect(eventPoolComponentAmount(s,p)).toBe(p.victoryPoints!+1);
  s.players[0]!.locationId='shinto';
  expect(eventManaRewardComponentAmount(s,p,'fairy_round_table',3)).toBe(3);
  expect(fairyRoundTableVpComponentAmount(s,p)).toBe(3);
});

it('Imperial Bearing: actual Don Quixote benefits from the original printed 2 even though local event pool is 3',()=>{
  const room=auraRoom('event-set.midsummer',[...referenceSevenServants.slice(0,1),'servant.donquixote',...referenceSevenServants.slice(2)]);
  oceanRankFixture(room,'p2',1,true);
  auraPlacement(room,vastOcean);
  oceanStartBattle(room);finishAuraBattle(room);
  const battle=room.battleHistory.find(b=>b.battlefieldId==='miyama_town')!;
  expect(battle.eventVpPool).toBe(3);
  expect(battle.battleEventPrintedVp).toEqual([2]);
  expect(room.state.abilityRuntime!.events.filter(e=>e.abilityId==='sc-donquixote-2.adventure'&&e.playerId==='p2'&&e.resource==='victory_points').map(e=>e.delta)).toEqual([2]);
});

it.each([false,true])('Imperial Bearing: actual R10 Fairy battle pays U-Olga both four-mana and four-VP once (loses=%s)',loses=>{
  const fairy='event.alien_god.fairy_round_table';
  const room=createMatchSession({...auth,seed:17,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.olga-marie','master.peperoncino',master,'master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
  finishOpening(room);
  const s=room.state;
  advanceAbilityPhase(s,'action',8);s.round.prioritySeat=s.players[0]!.seat;s.players[0]!.locationId='miyama_town';
  const card=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:card.instanceId,abilityId:'sc-shakespeare-2.role-reversal'}).ok).toBe(true);
  s.round.activePhase='round_end';const normal=climaxSituations.map(row=>row.id);s.situationDeck=[...normal];
  expect(settleOlgaRoundEightReplacement(s,situationById,normal)?.newCardId).toBe('master.u-olga-marie');
  s.lostbeltEventPile=createLostbeltEventPile();
  const fixed=[fairy,'event.alien_god.unified_human_wisdom'];
  s.lostbeltEventPile.remaining=[...fixed,...s.lostbeltEventPile.remaining.filter(x=>!fixed.includes(x))];s.round.roundNumber=9;
  (room as unknown as {startRound(round:number):void}).startRound(10);
  const opening=s.abilityRuntime!.pendingDecision!;
  expect(room.dispatchPlayerAction('p2',{type:'choose_target',decisionId:opening.id,selectedIds:['skip']}).ok).toBe(true);
  const placement=s.eventPlacements.find(p=>p.eventCardId===fairy)!;
  placement.visibility={scope:'public'};
  for(const p of s.players){p.locationId='magic_workshop';p.vp=12;p.mana=1;}
  s.players[0]!.locationId=s.players[2]!.locationId=placement.locationId;
  if(loses){
    // Bounded combat strength fixture; the engine still resolves actual participants/losers.
    const attack=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
    attack.zone='attack_area';attack.visibility={scope:'public'};
    s.abilityRuntime!.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:10,permanentPowerBonus:30};
  }
  advanceAbilityPhase(s,'battle',10);s.round.prioritySeat=1;
  finishAuraBattle(room);
  const receipts=room.logs.flatMap(log=>Array.isArray(log.payload?.automaticReceipts)?log.payload!.automaticReceipts:[]);
  const awards=receipts.filter(f=>f.source?.id===placement.ruleInstanceId&&f.playerId==='p1').map(f=>[f.change.resource,f.change.delta]);
  expect(awards).toEqual([['mana',4],['vp',4]]);
  const battle=room.battleHistory.find(b=>b.battlefieldId===placement.locationId)!;
  expect(battle.winnerPlayerIds.includes('p1')).toBe(!loses);
  const restored=restoreMatchSession(room.serializeSession(),auth);
  const before=restored.state.players[0]!.mana;
  restored['recordCommittedBattle'](battle);
  restored['recordCommittedBattle'](battle);
  expect(restored.state.players[0]!.mana).toBe(before);
  expect(receipts.filter(f=>f.source?.id===placement.ruleInstanceId&&f.playerId==='p3')).toEqual([]);
});

it('admits Leonardo in the actual generated production pack, with only the original identity and command seal available and owner-only ungranted ascension',()=>{
  const room=start(true);
  const s=room.state, id='master.leonardo', intrinsic=s.cards.find(c=>c.definitionId===id+'.skill.s1')!;
  const seal=s.cards.find(c=>c.definitionId===id+'.command-spell')!;
  expect(s.players[0]!.masterCardId).toBe(id);
  expect(intrinsic.instanceId).toBe('p1-'+id+'.skill.s1');
  expect(intrinsic.zone).toBe('skill');
  expect(isActiveAbilitySource(s,intrinsic.instanceId)).toBe(true);
  expect(seal.ownerPlayerId).toBe('p1');
  expect(seal.controllerPlayerId).toBe('p1');
  expect(s.abilityRuntime!.pack.characters?.[id]?.cardIds).toEqual(expect.arrayContaining([intrinsic.definitionId,seal.definitionId,id+'.skill.ascension']));
  expect(s.abilityRuntime!.pack.cards[id+'.skill.s1']?.abilities.map(a=>a.id)).toEqual(expect.arrayContaining(['leonardo.born-king.one','leonardo.born-king.two','leonardo.imperial-bearing']));
  const restored=restoreMatchSession(room.serializeSession(),auth);
  for(const viewer of ['p1','p2','spectator:leo']){
    const projection=restored.projectToClientState(viewer);
    expect(projection.view.cards.some(c=>c.definitionId===id+'.skill.ascension')).toBe(false);
    if(viewer==='p1')expect(projection.ownAscensionPreview?.definitionId).toBe(id+'.skill.ascension');
    else expect(projection.ownAscensionPreview?.definitionId).not.toBe(id+'.skill.ascension');
  }
});

it.each(['paid','unpaid'] as const)('Imperial Bearing: real Rasputin embargo removes only the effective printed pool for unprotected winners (%s)',lane=>{
  const U='master.u-olga-marie', np=U+'.skill.np-rasputin';
  const room=auraRoom('event-set.witch_on_the_holy_night',
    ['servant.shakespeare','servant.drake','servant.achilles','servant.donquixote','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    [U,master,'master.gatou','master.maiya','master.shinji','master.irisviel','master.kayneth']);
  const s=room.state;
  s.players[2]!.locationId='miyama_town';
  auraPlacement(room,winter);
  actionStart(room);s.round.prioritySeat=1;s.players[0]!.mana=12;
  const shakespeare=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  commit(room,'p1',{type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  let d=s.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe('uolga_gravity_choice');
  const base=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===U+'.skill.apostle-rasputin')!;
  commit(room,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[base.instanceId]});
  d=s.abilityRuntime!.pendingDecision!;
  const skill=d.candidates.find(id=>id!==shakespeare.instanceId)!;
  commit(room,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[skill]});
  d=s.abilityRuntime!.pendingDecision!;
  commit(room,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['finish']});
  const src=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===np)!;
  expect(src.zone).toBe('skill');
  if(room.getPlayerView('p1').legalActions.some(a=>a.type==='skip_normal_move'))commit(room,'p1',{type:'skip_normal_move'});
  commit(room,'p1',{type:'stage_attack_card',cardInstanceId:src.instanceId});
  if(!room.getPlayerView('p1').legalActions.some(a=>a.type==='confirm_staged_attack')){
    const companion=room.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId!==src.instanceId&&a.faceDown===true);
    expect(companion,JSON.stringify(room.getPlayerView('p1').legalActions)).toBeDefined();
    commit(room,'p1',companion as AbilityCommand);
  }
  commit(room,'p1',{type:'confirm_staged_attack'});drain(room);
  expect(s.cards.find(c=>c.instanceId===src.instanceId)?.zone).toBe('attack_area');
  if(lane==='paid')commit(room,'p1',{type:'activate_ability',cardInstanceId:src.instanceId,abilityId:'uolga.np-rasputin.action'});
  expect(rewardBlockSources(s)).toEqual(lane==='paid'?['p1']:[]);
  s.round.prioritySeat=3;
  const seal=s.cards.find(c=>c.controllerPlayerId==='p3'&&c.definitionId==='master.gatou.command-spell')!;
  commit(room,'p3',{type:'activate_ability',cardInstanceId:seal.instanceId,abilityId:'command-spell.gain-mana'});
  expect(isProtectedFromOpponentEffects(s,'p3','p1','miyama_town')).toBe(true);
  expect(isProtectedFromOpponentEffects(s,'p2','p1','miyama_town')).toBe(false);
  // The paid source and immunity were established through real commands. Bound only
  // the two winners' final power to isolate the pool/embargo allocation contract.
  s.round.activePhase='battle';
  const resolved=resolveBattlefield(s,{battlefieldId:'miyama_town',participants:[
    {playerId:'p1',totalPower:0,attackTags:[]},{playerId:'p2',totalPower:20,attackTags:[]},{playerId:'p3',totalPower:20,attackTags:[]},
  ]}).nextState;
  const b=resolved.battleResults.at(-1)!;
  expect(b.winnerPlayerIds.slice().sort()).toEqual(['p2','p3']);
  expect(b.eventVpPool).toBe(3);
  expect(b.battleEventPrintedVp).toEqual([2]);
  expect(getEventPrintedReward(s.abilityRuntime!.pack,winter)).toEqual({kind:'fixed',value:2});
  const awards:Record<string,number>={p2:0,p3:0};
  applyBattleScoring(resolved,undefined,undefined,(_,id,reason,before,after)=>{
    if((id==='p2'||id==='p3')&&reason.label==='miyama_town.vp')awards[id]+=after-before;
  });
  expect(awards).toEqual({p2:lane==='paid'?0:2,p3:2});
});

it.each([false,true])('Imperial Bearing: actual Egyptian Magic buries a single event and converts its effective printed pool (local=%s)',local=>{
  let room=auraRoom('event-set.witch_on_the_holy_night',
    ['servant.artoriac','servant.nitocris','servant.achilles','servant.donquixote','servant.ereshkigal','servant.tomoe','servant.kintoki']);
  const s=room.state;
  s.players[0]!.locationId=local?'miyama_town':'shinto';
  s.players[1]!.mana=7;
  auraPlacement(room,winter);
  const physical=s.eventPlacements.find(p=>p.eventCardId===winter)!;
  const source=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.nitocris.skill.sc-nitocris-1')!;
  const companion=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='hand')!;
  actionStart(room);s.round.startingSeat=2;s.round.prioritySeat=2;
  commit(room,'p2',{type:'skip_normal_move'});
  commit(room,'p2',{type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:false});
  commit(room,'p2',{type:'stage_attack_card',cardInstanceId:companion.instanceId,faceDown:false});
  commit(room,'p2',{type:'confirm_staged_attack'});
  commit(room,'p2',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-nitocris-1.egyptian-magic'});
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=2;
  for(let i=0;i<30&&!room.getPlayerView('p2').pendingDecision;i++){
    const r=room.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    const result=d?room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      w?room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):
      room.passPriority(room.projectToClientState().priorityPlayerId!);
    if(!result.ok&&result.rejection?.code==='battle_settling'){room.advanceToNextDecision();continue;}
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  const pending=room.getPlayerView('p2').pendingDecision!;
  expect(pending.id.startsWith('nitocris-burial:')).toBe(true);
  const battle=room.state.battleResults.find(b=>b.battlefieldId==='miyama_town')!;
  expect(battle.winnerPlayerIds).toEqual(['p2']);
  expect(battle.eventVpPool).toBe(local?3:2);
  expect(battle.battleEventPrintedVp).toEqual([2]);
  const beforeMana=room.state.players[1]!.mana;
  const choice={type:'choose_target' as const,decisionId:pending.id,selectedIds:[pending.candidates[0]!]};
  room=restoreMatchSession(room.serializeSession(),auth);
  const result=room.dispatchPlayerAction('p2',choice);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  const row=result.events.find(e=>e.type==='nitocris_event_buried')!;
  expect(row).toMatchObject({requestedDelta:local?3:2,delta:local?3:2,details:{printedVp:'2',ownVpReduction:local?'3':'2'}});
  expect(room.state.players[1]!.mana).toBe(beforeMana+(local?3:2));
  const buried=nitocrisBuriedEventsOf(room.state,'p2');
  expect(buried).toHaveLength(1);
  expect(buried[0]).toMatchObject({printedVp:2,placement:{ruleInstanceId:physical.ruleInstanceId,eventCardId:winter,victoryPoints:2}});
  expect(room.dispatchPlayerAction('p2',choice).ok).toBe(false);
});
