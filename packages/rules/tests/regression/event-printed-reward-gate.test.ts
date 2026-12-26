import { expect, it } from 'vitest';
import type { GameState } from '../../src/schema/game';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, announceEventPlacementReveal } from '../../src/ability/interpreter';
import { currentIndiaCycle, prepareEraCycle, type IndiaKind } from '../../src/ability/peperoncino-era-cycle';
import { dispatch, humans } from '../acceptance/seven-roster-test-helpers';

import { collectBattleEventRewardFacts, getEventPrintedReward } from '../../src/ability/event-printed-reward';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { civilizationRuin, CIVILIZATION_RUIN_IDS } from '../../src/ability/altera-tear';
import { createLostbeltEventPile, drawLostbeltEvent } from '../../src/core/alien-lostbelt-event-pile';
import generated from '../../../../data/generated/fd-playtest-v1.content-library.json';

const AUTH={persistenceSecret:'event-printed-reward-contract',persistenceScope:'event-printed-reward-contract'};
const ADVENTURE='sc-donquixote-2.adventure';
const FIELD='miyama_town' as const;

// Bounded later-round fixture: real roster/opening, real native expansion
// via deploy, then the ordinary MatchSession scoring/terminal path.
function expansion(kind:IndiaKind,round:number,locationId:'miyama_town'|'shinto'=FIELD, beforeDeploy?:(s:GameState)=>void) {
  const session=createMatchSession({...AUTH,seed:17,preserveRosterOrder:true,humanPlayerIds:humans,eventPoolId:'event-set.witch_on_the_holy_night',
    startingMasterIds:['master.kayneth','master.peperoncino','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],
    startingServantIds:['servant.donquixote','servant.artoriac','servant.gawain','servant.achilles','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  for (let i=0;i<28 && session.state.round.activePhase==='round_start';i++) {
    const {pendingDecision:d,responseWindows:[w]}=session.state.abilityRuntime!;
    if(!d&&!w)throw new Error('Opening without real interaction: '+JSON.stringify(session.projectToClientState().priorityPlayerId));
    if(d)dispatch(session,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else dispatch(session,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  expect(session.state.round.activePhase).not.toBe('round_start');
  const s=session.state;
  advanceAbilityPhase(s,'advance',round);
  const cycle=currentIndiaCycle(s)!;
  prepareEraCycle(cycle,round);
  expect(cycle.cards.some(c=>c.kind===kind&&c.zone==='cycle')).toBe(true);
  // As in the native India regression, isolate a valid eligible physical slot.
  // Nothing is inserted onto the board by the fixture.
  for(const c of cycle.cards) if(c.zone==='cycle'&&c.kind!==kind)c.zone='reserve';
  s.currentSituationModifiers=[];
  s.currentSituationCardId='situation.turning_point';
  s.eventPlacements=[];
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[]});
  s.players[1]!.locationId=undefined;
  s.round.prioritySeat=s.players[1]!.seat;
  beforeDeploy?.(s);
  dispatch(session,'p2',{type:'deploy_player',locationId});
  const current=session.state;
  expect(currentIndiaCycle(current)?.entryRound).toBe(round);
  const event=current.eventPlacements.find(e=>e.eventCardId==='event.india.'+kind+'.1');
  if(kind==='rock') {
    expect(event).toBeUndefined();
    expect(currentIndiaCycle(current)?.cards.find(c=>c.kind==='rock')?.zone).toBe('removed');
  } else {
    expect(event?.locationId).toBe(locationId);
    expect(current.abilityRuntime!.events.some(e=>e.type==='india_expansion_placed'&&e.details?.eventCardId===event?.eventCardId)).toBe(true);
  }
  return {session,event:event!};
}

function adventureDeltas(s:GameState) {
  return s.abilityRuntime!.events.filter(e=>e.abilityId===ADVENTURE&&e.resource==='victory_points'&&e.playerId==='p1').map(e=>e.delta);
}

function score(session:ReturnType<typeof expansion>['session'], outcome:'win'|'lose'|'solo'='win',otherField?:'shinto') {
  const s=session.state;
  s.round.activePhase='battle';s.round.prioritySeat=1;s.round.startingSeat=1;
  for(const [i,p] of s.players.entries()) {
    p.vp=100;
    p.locationId=i===0?FIELD:i===1&&otherField?otherField:i===1&&outcome!=='solo'?FIELD:'magic_workshop';
  }
  // Bounded power fixture isolates the physical event reward contract;
  // final power/winner and terminal passive are still engine-settled.
  for(const [pid,power] of [['p1',outcome==='lose'?0:30],['p2',outcome==='lose'?30:0]] as const) {
    const attack=s.cards.find(c=>c.ownerPlayerId===pid&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
    attack.zone='attack_area';attack.visibility={scope:'public'};
    s.abilityRuntime!.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,permanentPowerBonus:power};
  }
  for(let n=0;n<23&&session.state.round.activePhase==='battle';n++) {
    const pass=session.passPriority(session.projectToClientState().priorityPlayerId!);
    expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
  }
  expect(session.state.round.activePhase).toBe('round_end');
  const battle=session.battleHistory.find(b=>b.battlefieldId===FIELD)!;
  expect(battle.winnerPlayerIds).toContain(outcome==='lose'?'p2':'p1');
  return battle;
}

it.each([['lotus',2,1],['milk',10,2]] as const)('counts the actual expanded fixed India event %s', (kind,round,printed)=>{
  const {session,event}=expansion(kind,round);
  expect(event.victoryPoints).toBe(printed);
  const battle=score(session);
  expect(battle.battleEventPrintedVp).toEqual([printed]);
  expect(adventureDeltas(session.state)).toEqual([2]);
  expect(battle.eventVpPool).toBe(printed);
  const restored=restoreMatchSession(session.serializeSession(),AUTH);
  expect(adventureDeltas(restored.state)).toEqual([2]);
  const before=restored.state.players[0]!.vp;
  expect(restored.passPriority(restored.projectToClientState().priorityPlayerId??'p1').ok).toBe(false);
  expect(restored.state.players[0]!.vp).toBe(before);
  expect(adventureDeltas(restored.state)).toEqual([2]);
  for(const viewer of ['p1','p2','spectator:printed']) {
    expect(JSON.stringify(restored.projectToClientState(viewer))).not.toContain('battleEventPrintedVp');
  }
});

const WINTER='event.witch_on_the_holy_night.winter_morning';
function placeDeckEvents(s:GameState,id:string,count:number) {
  const pack=s.abilityRuntime!.pack;
  const selected=listEventRuleCandidates(s,pack,['event_deck']).filter(c=>c.eventCardId===id).slice(0,count);
  expect(selected).toHaveLength(count);
  // Real physical deck removal, distinct indexed candidate tokens and stable
  // rule-instance allocation; no fabricated duplicate placement identities.
  const placed=moveEventRuleCandidates(s,pack,selected.map(c=>c.token),'event_battlefield',{locationId:FIELD,visibility:'public'});
  expect(placed).toHaveLength(count);
  return s.eventPlacements.filter(p=>p.eventCardId===id);
}

it('distinguishes printed X from current fixed effective 2',()=>{
  const {session,event}=expansion('town',9);
  expect(event.victoryPoints).toBe(2);
  expect(collectBattleEventRewardFacts(session.state,FIELD)).toEqual([
    {placementIndex:0,printed:{kind:'variable'},placementEffectiveVp:2},
  ]);
  const battle=score(session);
  expect(battle.eventVpPool).toBe(2);
  expect(battle.battleEventPrintedVp).toEqual([]);
  expect(adventureDeltas(session.state)).toEqual([]);
});

it.each(['lose','solo'] as const)('preserves actual %s Adventure eligibility',outcome=>{
  const {session}=expansion('lotus',2);
  const battle=score(session,outcome);
  expect(battle.battleEventPrintedVp).toEqual([1]);
  expect(adventureDeltas(session.state)).toEqual(outcome==='lose'?[]:[2]);
});

it('does not count fixed India events from another battlefield',()=>{
  const {session}=expansion('lotus',2,'shinto');
  const battle=score(session,'solo','shinto');
  expect(battle.battleEventPrintedVp).toEqual([]);
  expect(adventureDeltas(session.state)).toEqual([]);
  expect(session.battleHistory.find(b=>b.battlefieldId==='shinto')?.battleEventPrintedVp).toEqual([1]);
});

it('counts both physical copies of a repeated registered definition',()=>{
  const {session}=expansion('lotus',2);
  const copies=placeDeckEvents(session.state,WINTER,2);
  expect(new Set(copies.map(c=>c.ruleInstanceId)).size).toBe(2);
  expect(copies.map(c=>c.victoryPoints)).toEqual([2,2]);
  const battle=score(session);
  expect(battle.battleEventPrintedVp).toEqual([1,2,2]);
  expect(battle.eventVpPool).toBe(5);
  expect(adventureDeltas(session.state)).toEqual([6]);
});

it('retains ordinary printed 2 on a true Rock replacement with current doubled 4',()=>{
  const {session}=expansion('rock',2,FIELD,s=>placeDeckEvents(s,WINTER,1));
  let s=session.state;
  const removed=s.abilityRuntime!.pendingDecision!;
  expect(removed.target.id).toBe('india_rock_field_event');
  dispatch(session,'p2',{type:'choose_target',decisionId:removed.id,selectedIds:[removed.candidates[0]!]});
  s=session.state;
  expect(currentIndiaCycle(s)?.rockReserve?.eventCardId).toBe(WINTER);
  expect(s.eventPlacements).toHaveLength(0);
  // The deliberately isolated R2 pool has one other originally eligible
  // R1 slot restored before entering the next real era-change event.
  const originalLotus=currentIndiaCycle(s)!.cards.find(c=>c.kind==='lotus')!;
  originalLotus.zone='cycle';
  advanceAbilityPhase(s,'round_start',5);
  const replace=s.abilityRuntime!.pendingDecision!;
  expect(replace.target.id).toBe('india_rock_replace_slot');
  expect(replace.candidates).toContain('event.india.lotus.1');
  dispatch(session,'p2',{type:'choose_target',decisionId:replace.id,selectedIds:['event.india.lotus.1']});
  s=session.state;
  const cycle=currentIndiaCycle(s)!;
  for(const c of cycle.cards)if(c.zone==='cycle'&&c.instanceId!==originalLotus.instanceId)c.zone='reserve';
  advanceAbilityPhase(s,'advance');
  s.players[1]!.locationId=undefined;
  s.round.prioritySeat=s.players[1]!.seat;
  dispatch(session,'p2',{type:'deploy_player',locationId:FIELD});
  s=session.state;
  expect(s.eventPlacements).toHaveLength(1);
  expect(s.eventPlacements[0]).toMatchObject({eventCardId:WINTER,victoryPoints:4});
  expect(s.eventPlacements.some(p=>p.eventCardId==='event.india.rock.1')).toBe(false);
  expect(collectBattleEventRewardFacts(s,FIELD)).toEqual([
    {placementIndex:0,printed:{kind:'fixed',value:2},placementEffectiveVp:4},
  ]);
  const battle=score(session);
  expect(battle.battleEventPrintedVp).toEqual([2]);
  expect(battle.eventVpPool).toBe(4);
  expect(adventureDeltas(session.state)).toEqual([2]);
});

it('uses only actual print metadata, including true zero, variable and unknown',()=>{
  const {session}=expansion('lotus',2);
  const pack=session.state.abilityRuntime!.pack;
  for (const kind of ['lotus','hunting','survey'] as const)for(const copy of [1,2]){
    expect(getEventPrintedReward(pack,'event.india.'+kind+'.'+copy)).toEqual({kind:'fixed',value:1});
  }
  expect(getEventPrintedReward(pack,'event.india.milk.1')).toEqual({kind:'fixed',value:2});
  expect(getEventPrintedReward(pack,'event.india.rock.1')).toEqual({kind:'fixed',value:0});
  for (const kind of ['town','plain']) {
    expect(getEventPrintedReward(pack,'event.india.'+kind+'.1')).toEqual({kind:'variable'});
  }
  for (const id of ['event.india.milk.2','event.india.rock.0','event.india.lotus.3','event.india.unknown.1','nonexistent','__proto__']) {
    expect(getEventPrintedReward(pack,id)).toEqual({kind:'unknown'});
  }
  for(const id of CIVILIZATION_RUIN_IDS) {
    expect(civilizationRuin(id)).toBeDefined();
    expect(getEventPrintedReward(pack,id)).toEqual({kind:'fixed',value:4});
  }
  const catalogIds=Object.keys(pack.eventCatalog!);
  expect(catalogIds.some(id=>id.startsWith('event.alien_god.'))).toBe(true);
  for(const card of generated.cards) {
    if(!catalogIds.includes(card.id))continue;
    const printed=(card as {printedReward?:number}).printedReward;
    expect(getEventPrintedReward(pack,card.id)).toEqual(printed===undefined?{kind:'unknown'}:{kind:'fixed',value:printed});
  }
  for(const printedReward of [-1,Infinity,NaN,1.5,Number.MAX_SAFE_INTEGER+1,undefined]) {
    expect(getEventPrintedReward({eventCatalog:{invalid:{id:'invalid',tags:[],eventSetIds:[],printedReward}}},'invalid')).toEqual({kind:'unknown'});
  }
  expect(getEventPrintedReward({eventCatalog:{zero:{id:'zero',tags:[],eventSetIds:[],printedReward:0}}},'zero')).toEqual({kind:'fixed',value:0});
  // Printed 0 is metadata; actual Rock departed the field in the prior test,
  // and must not be invented as a zero-valued scoring placement.
});
it('keeps a real, paid Gawain +3 challenge separate from event print and Adventure',()=>{
  const {session}=expansion('lotus',2);
  let s=session.state;
  const id='event.witch_on_the_holy_night.seam_rip';
  s.players[2]!.locationId=FIELD;
  // Move a real native basic Strength attack into the hand of Gawain,
  // isolating the reveal-cost fixture (not forging the paid receipt).
  const pack=s.abilityRuntime!.pack;
  const payment=s.cards.find(c=>c.ownerPlayerId==='p3'&&(c.zone==='hand'||c.zone==='deck')&&
    pack.cards[c.definitionId]?.cardType==='basic_attack'&&pack.cards[c.definitionId]?.cardFace.attributes?.includes('\u529b\u91cf'))!;
  expect(payment).toBeDefined();
  payment.zone='hand';payment.visibility={scope:'owner_only',ownerPlayerId:'p3'};
  const [event]=placeDeckEvents(s,id,1);
  expect(event?.victoryPoints).toBe(2);
  announceEventPlacementReveal(s,s.eventPlacements.indexOf(event!));
  const action=session.getPlayerView('p3').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId==='sc-gawain-1.challenge');
  expect(action).toBeDefined();
  dispatch(session,'p3',action!);
  s=session.state;
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toContain(payment.instanceId);
  dispatch(session,'p3',{type:'choose_target',decisionId:d.id,selectedIds:[payment.instanceId]});
  s=session.state;
  expect(s.cards.find(c=>c.instanceId===payment.instanceId)?.zone).toBe('discard');
  expect(s.eventPlacements.find(p=>p.eventCardId===id)?.challengedByPlayerIds).toEqual(['p3']);
  expect(collectBattleEventRewardFacts(s,FIELD)).toEqual([
    {placementIndex:0,printed:{kind:'fixed',value:1},placementEffectiveVp:1},
    {placementIndex:1,printed:{kind:'fixed',value:2},placementEffectiveVp:5},
  ]);
  const battle=score(session);
  expect(battle.battleEventPrintedVp).toEqual([1,2]);
  expect(battle.eventVpPool).toBe(6);
  expect(adventureDeltas(session.state)).toEqual([4]);
});
it('counts actual printed-zero Proper Human History in the dedicated Lostbelt pile',()=>{
  const {session}=expansion('lotus',2);
  const s=session.state;
  const id='event.alien_god.proper_human_history';
  // Bounded event-draw fixture using the real dedicated pile partition and
  // MatchSession's normal physical reveal/placement writer.
  s.lostbeltEventPile=createLostbeltEventPile();
  s.lostbeltEventPile.remaining=[id,...s.lostbeltEventPile.remaining.filter(c=>c!==id)];
  expect(drawLostbeltEvent(s)).toBe(id);
  (session as unknown as {recordEventPlacement(s:GameState,id:string,field:typeof FIELD,visibility:'public'):void})
    .recordEventPlacement(s,id,FIELD,'public');
  expect(s.eventPlacements.find(p=>p.eventCardId===id)).toMatchObject({victoryPoints:0,ruleInstanceId:expect.any(String)});
  const facts=collectBattleEventRewardFacts(s,FIELD);
  const printed=facts.flatMap(f=>f.printed.kind==='fixed'?[f.printed.value]:[]);
  expect(printed.filter(v=>v===0)).toHaveLength(1);
  const expected=2*printed.filter(v=>v<=2).length-2*printed.filter(v=>v>=4).length;
  const battle=score(session);
  expect(battle.battleEventPrintedVp).toEqual(printed);
  expect(adventureDeltas(session.state).reduce((a,b)=>a+(b??0),0)).toBe(expected);
});