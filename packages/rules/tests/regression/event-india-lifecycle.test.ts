import { beforeAll, describe, expect, it } from 'vitest';
import type { GameState } from '../../src/schema/game';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, announceEventPlacementReveal, initializeActionTurns } from '../../src/ability/interpreter';
import { currentIndiaCycle, prepareEraCycle, takeExpansion, classifyIndiaRoundCleanup, commitIndiaRoundCleanup, optedIndiaRestoreIds, type IndiaKind } from '../../src/ability/peperoncino-era-cycle';
import { splicePhysicalEventDeck, writePhysicalEventDeck } from '../../src/ability/borrowed-event-identity';
import { createLostbeltEventPile, drawLostbeltEvent, recordLostbeltDeparture } from '../../src/core/alien-lostbelt-event-pile';
import { initializeEventRulePlacements, registerEventRulePlacement, neutralEventPowerAdds, listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { dispatch, humans, playPair } from '../acceptance/seven-roster-test-helpers';
import { nitocrisBuriedEventsOf } from '../../src/ability/nitocris-egyptian-magic';
import { removeProperHumanHistoryBorrowedEvents } from '../../src/ability/event-proper-human-history';

const AUTH={persistenceSecret:'india-event-lifecycle',persistenceScope:'india-event-lifecycle'};
const FIELD='miyama_town' as const;
type Session=ReturnType<typeof createMatchSession>;
function game(firstServant='servant.donquixote',eventPoolId='event-set.witch_on_the_holy_night',secondServant='servant.artoriac'){
  const session=createMatchSession({...AUTH,seed:17,preserveRosterOrder:true,humanPlayerIds:humans,eventPoolId,
    startingMasterIds:['master.kayneth','master.peperoncino','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],
    startingServantIds:[firstServant,secondServant,'servant.gawain','servant.achilles','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  for(let i=0;i<28&&session.state.round.activePhase==='round_start';i++){
    const {pendingDecision:d,responseWindows:[w]}=session.state.abilityRuntime!;
    if(d)dispatch(session,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)dispatch(session,w.controllerId,{type:'decline_this_window',windowId:w.id});
    else throw Error('Unexpected opening pause');
  }
  return session;
}
function prepare(session:Session,round:number){
  const s=session.state;
  advanceAbilityPhase(s,'advance',round);
  prepareEraCycle(currentIndiaCycle(s)!,round);
  s.currentSituationCardId='situation.turning_point';s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[]});
  s.eventPlacements=[];
  s.players[1]!.locationId=undefined;s.round.prioritySeat=s.players[1]!.seat;
}
function actualDeploy(session:Session,kind:IndiaKind,slotId?:string,locationId:typeof FIELD|'shinto'=FIELD) {
  const cycle=currentIndiaCycle(session.state)!;
  expect(cycle.cards.some(c=>c.kind===kind&&c.zone==='cycle')).toBe(true);
  // Bounded selection among real eligible native slots, no artificial physical placement.
  const isolated=cycle.cards.filter(c=>c.zone==='cycle'&&(slotId?c.instanceId!==slotId:c.kind!==kind)).map(c=>c.instanceId);
  for(const c of cycle.cards)if(isolated.includes(c.instanceId))c.zone='reserve';
  dispatch(session,'p2',{type:'deploy_player',locationId});
  for(const c of currentIndiaCycle(session.state)!.cards)if(isolated.includes(c.instanceId))c.zone='cycle';
}
function place(session:Session,id:string,locationId:typeof FIELD|'shinto'=FIELD,visibility:'public'|'hidden'='public'){
  // Production reveal/placement writer, after a physical draw.
  (session as unknown as {recordEventPlacement(s:GameState,id:string,field:typeof locationId,visibility:'public'|'hidden'):void})
    .recordEventPlacement(session.state,id,locationId,visibility);
}
function priorWinningDiscard(session:Session,kind:IndiaKind,round:number){
  prepare(session,round);actualDeploy(session,kind);
  const s=session.state,slot=currentIndiaCycle(s)!.cards.find(c=>c.kind===kind&&c.zone==='field')!;
  const physical=s.eventPlacements.find(p=>p.eventCardId==='event.india.'+kind+'.1')!;
  // Bounded already-scored winner fixture, using actual cleanup classification and slot commit,
  // then the same physical transfer as MatchSession's ordinary round-end discard.
  const result=classifyIndiaRoundCleanup(currentIndiaCycle(s)!,round,false,[physical],[{battlefieldId:FIELD,winnerPlayerIds:['p2']}]);
  expect(result.actualDiscard.has(slot.instanceId)).toBe(true);
  s.eventPlacements.splice(s.eventPlacements.indexOf(physical),1);
  (s.eventDiscardPile??=[]).push(physical);
  commitIndiaRoundCleanup(currentIndiaCycle(s)!,round,result.removed,result.actualDiscard);
  expect(slot.zone).toBe('discard');
  return physical;
}

it.each([['hunting',5,1],['town',10,1],['milk',11,2]] as const)('natural extra draw retains fixed printed or variable era numeric reward: %s',(kind,round,expected)=>{
  const session=game();
  const lotus=priorWinningDiscard(session,'lotus',1);
  const extra=priorWinningDiscard(session,kind,kind==='hunting'?2:kind==='town'?8:10);
  // Select the two actual prior discards at the front of the physical event deck.
  const s=session.state;
  prepare(session,round);
  if(kind==='town')currentIndiaCycle(s)!.size=1;
  if(kind==='milk')currentIndiaCycle(s)!.size=4;
  const prior=s.eventDiscardPile!;
  for(const card of [lotus,extra]) prior.splice(prior.indexOf(card),1);
  writePhysicalEventDeck(s,[{eventCardId:lotus.eventCardId,ruleInstanceId:lotus.ruleInstanceId},{eventCardId:extra.eventCardId,ruleInstanceId:extra.ruleInstanceId}]);
  // Consume the real ordinary first draw; the native Lotus reveal must take the second.
  const {eventCardId}=lotus;
  expect(splicePhysicalEventDeck(s,0,1)[0]?.eventCardId).toBe(eventCardId);
  place(session,eventCardId);
  const drawn=s.eventPlacements.find(p=>p.eventCardId===extra.eventCardId)!;
  expect(drawn).toBeDefined();
  expect(drawn.victoryPoints).toBe(expected);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='india_natural_additional_event'&&e.details?.eventCardId===extra.eventCardId)).toHaveLength(1);
  announceEventPlacementReveal(s,s.eventPlacements.indexOf(s.eventPlacements.find(p=>p.eventCardId===eventCardId)!));
  expect(s.eventPlacements.filter(p=>p.eventCardId===extra.eventCardId)).toHaveLength(1);
  expect(restoreMatchSession(session.serializeSession(),AUTH).state.eventPlacements).toEqual(s.eventPlacements);
});

const MOUNTAIN='event.alien_god.interstellar_mountain_range';
function takeRock(eventId=MOUNTAIN,session=game()){
  prepare(session,2);
  const s=session.state;
  // Bounded dedicated opening draw: real production pile partition + actual draw + reveal writer.
  s.lostbeltEventPile=createLostbeltEventPile();
  s.lostbeltEventPile.remaining=[eventId,...s.lostbeltEventPile.remaining.filter(id=>id!==eventId)];
  expect(drawLostbeltEvent(s)).toBe(eventId);
  place(session,eventId);
  const source=s.eventPlacements.find(p=>p.eventCardId===eventId)!;
  const other=s.eventPlacements.filter(p=>p!==source);
  expect(source.ruleInstanceId).toBeTruthy();
  actualDeploy(session,'rock');
  const d=session.state.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe('india_rock_field_event');
  const binding=d.indiaRockTake!.sources.find(c=>c.ruleInstanceId===source.ruleInstanceId)!;
  const candidate='india-rock-board:'+binding.index;
  expect(candidate).toBeDefined();
  dispatch(session,'p2',{type:'choose_target',decisionId:d.id,selectedIds:[candidate]});
  expect(session.state.eventPlacements).toEqual(other);
  return {session,physical:source.ruleInstanceId!,value:source.victoryPoints!};
}
function replaceReservedRock(restoreHeld=false){
  let {session,physical,value}=takeRock();
  expect(currentIndiaCycle(session.state)?.rockReserve).toMatchObject({eventCardId:MOUNTAIN,ruleInstanceId:physical,printedVp:value});
  expect(session.state.eventPlacements).toHaveLength(0);
  expect(session.state.lostbeltEventPile?.removed??[]).toEqual([]);
  if(restoreHeld)session=restoreMatchSession(session.serializeSession(),AUTH);
  let s=session.state;
  const originalLotus=currentIndiaCycle(s)!.cards.find(c=>c.kind==='lotus')!;
  originalLotus.zone='cycle';
  advanceAbilityPhase(s,'round_start',5);
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe('india_rock_replace_slot');
  dispatch(session,'p2',{type:'choose_target',decisionId:d.id,selectedIds:['event.india.lotus.1']});
  s=session.state;
  return {session,physical,value,slotId:originalLotus.instanceId};
}
function expandReservedRock(restoreHeld=false){
  const {session,physical,value,slotId}=replaceReservedRock(restoreHeld);
  const s=session.state;
  advanceAbilityPhase(s,'advance');
  s.players[1]!.locationId=undefined;s.round.prioritySeat=s.players[1]!.seat;
  actualDeploy(session,'lotus',slotId);
  expect(session.state.eventPlacements).toEqual([expect.objectContaining({eventCardId:MOUNTAIN,ruleInstanceId:physical,victoryPoints:2*value})]);
  expect(session.state.eventDeck).not.toContain(MOUNTAIN);
  expect(session.state.eventOutsideGame??[]).not.toContain(MOUNTAIN);
  return {session,physical,value};
}

function expectDedicatedTerminal(session:Session,physical:string,zone:'discarded'|'removed',size:number){
  const s=session.state,cycle=currentIndiaCycle(s)!;
  expect(s.lostbeltEventPile![zone]).toEqual([{eventCardId:MOUNTAIN,ruleInstanceId:physical}]);
  expect(s.lostbeltEventPile![zone==='discarded'?'removed':'discarded']??[]).toEqual([]);
  expect(cycle.cards.find(c=>c.replacement?.eventCardId===MOUNTAIN)?.zone).toBe(zone==='discarded'?'discard':'removed');
  expect(cycle.size).toBe(size);
  expect(s.eventPlacements.some(c=>c.eventCardId===MOUNTAIN)).toBe(false);
  expect(s.eventDeck??[]).not.toContain(MOUNTAIN);
  expect(s.eventDiscardPile?.map(c=>c.eventCardId)??[]).not.toContain(MOUNTAIN);
  expect(s.eventOutsideGame??[]).not.toContain(MOUNTAIN);
  const restored=restoreMatchSession(session.serializeSession(),AUTH);
  expect(currentIndiaCycle(restored.state)).toEqual(cycle);
  expect(restored.state.lostbeltEventPile).toEqual(s.lostbeltEventPile);
  for(const audience of ['p1','p2','spectator:india-rock']){
    const projected=JSON.stringify(restored.projectToClientState(audience));
    expect(projected).not.toContain('lostbeltEventPile');
    expect(projected).not.toContain('rockReserve');
  }
}
function scoreActual(session:Session,wins:boolean,locationId:typeof FIELD|'shinto'){
  const s=session.state;
  s.round.activePhase='battle';s.round.prioritySeat=1;s.round.startingSeat=1;
  for(const [i,p] of s.players.entries()){p.vp=100;p.locationId=i<2?locationId:'magic_workshop';}
  for(const [pid,power] of [['p1',wins?0:100],['p2',wins?100:0]] as const){
    // Same bounded true-power fixture as the existing DonQ battle contract.
    const attack=s.cards.find(c=>c.ownerPlayerId===pid&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
    attack.zone='attack_area';attack.visibility={scope:'public'};
    s.abilityRuntime!.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,permanentPowerBonus:power};
  }
  for(let n=0;n<23&&session.state.round.activePhase==='battle';n++){
    const pass=session.passPriority(session.projectToClientState().priorityPlayerId!);
    expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
  }
  expect(session.state.round.activePhase).toBe('round_end');
  const battle=session.battleHistory.find(b=>b.battlefieldId===locationId)!;
  expect(battle.winnerPlayerIds).toContain(wins?'p2':'p1');
  expect(battle.battleEventPrintedVp).toContain(5);
  expect(battle.eventVpPool).toBe(10);
}
it.each([true,false])('Rock dedicated round-end fate follows real scored outcome, win=%s',wins=>{
  const {session,physical}=expandReservedRock();
  const before=currentIndiaCycle(session.state)!.size;
  scoreActual(session,wins,FIELD);
  expectDedicatedTerminal(session,physical,wins?'discarded':'removed',before+(wins?1:0));
});
it('keeps the exact physical source through a real shared battlefield move and scores at its current field',()=>{
  const {session,physical}=expandReservedRock();
  const s=session.state,pack=s.abilityRuntime!.pack,before=currentIndiaCycle(s)!.size;
  const target=listEventRuleCandidates(s,pack,['event_battlefield']).find(c=>c.eventCardId===MOUNTAIN)!;
  const result=moveEventRuleCandidates(s,pack,[target.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  expect(result).toMatchObject([{ruleInstanceId:physical,locationId:'shinto'}]);
  scoreActual(session,true,'shinto');
  expectDedicatedTerminal(session,physical,'discarded',before+1);
});
it.each(['event_discard','event_outside_game'] as const)('shared %s retires a Rock expansion once and cannot leak into an ordinary deck',destination=>{
  const {session,physical}=expandReservedRock();
  const s=session.state,pack=s.abilityRuntime!.pack,before=currentIndiaCycle(s)!.size;
  const target=listEventRuleCandidates(s,pack,['event_battlefield']).find(c=>c.eventCardId===MOUNTAIN)!;
  expect(()=>moveEventRuleCandidates(s,pack,[target.token],'event_deck')).toThrow();
  expect(s.eventPlacements.find(c=>c.eventCardId===MOUNTAIN)?.ruleInstanceId).toBe(physical);
  expect(moveEventRuleCandidates(s,pack,[target.token],destination)).toMatchObject([{ruleInstanceId:physical,zone:destination}]);
  expect(()=>moveEventRuleCandidates(s,pack,[target.token],destination)).toThrow();
  expectDedicatedTerminal(session,physical,destination==='event_discard'?'discarded':'removed',before+(destination==='event_discard'?1:0));
});
it('rejects a signed legacy missing dedicated identity, and dual physical occupying states',()=>{
  const {session,physical}=takeRock();
  const cycle=currentIndiaCycle(session.state)!;
  const reserved=cycle.rockReserve!;
  delete reserved.ruleInstanceId;
  expect(()=>restoreMatchSession(session.serializeSession(),AUTH)).toThrow();
  reserved.ruleInstanceId=physical;
  session.state.lostbeltEventPile!.discarded=[{eventCardId:MOUNTAIN,ruleInstanceId:physical}];
  expect(()=>restoreMatchSession(session.serializeSession(),AUTH)).toThrow();
});

it('the real zero-printed Proper Human History is held as zero without removing its ordinary borrowed neighbor',()=>{
  const id='event.alien_god.proper_human_history';
  const {session,physical,value}=takeRock(id);
  expect(value).toBe(0);
  expect(currentIndiaCycle(session.state)?.rockReserve).toEqual({eventCardId:id,ruleInstanceId:physical,printedVp:0,round:2});
  expect(session.state.eventPlacements.some(p=>p.eventCardId!==id)).toBe(true);
  expect(session.state.eventPlacements.some(p=>p.eventCardId===id)).toBe(false);
  const restored=restoreMatchSession(session.serializeSession(),AUTH);
  expect(currentIndiaCycle(restored.state)?.rockReserve).toEqual(currentIndiaCycle(session.state)?.rockReserve);
  const before=structuredClone(restored.state.lostbeltEventPile);
  expect(()=>recordLostbeltDeparture(restored.state,[{eventCardId:id,ruleInstanceId:physical}],'removed')).toThrow();
  expect(()=>recordLostbeltDeparture(restored.state,[{eventCardId:id,ruleInstanceId:'event-rule-forged'}],'removed')).toThrow();
  expect(restored.state.lostbeltEventPile).toEqual(before);
});
it('a real unexpanded Era Cycle removal retires the held dedicated slot without earning Size',()=>{
  const {session:original,physical}=replaceReservedRock();
  const session=restoreMatchSession(original.serializeSession(),AUTH);
  const s=session.state,before=currentIndiaCycle(s)!.size;
  advanceAbilityPhase(s,'round_end');
  const d=session.state.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe('india_remove_cycle_event');
  expect(d.candidates).toContain(MOUNTAIN);
  dispatch(session,'p2',{type:'choose_target',decisionId:d.id,selectedIds:[MOUNTAIN]});
  expectDedicatedTerminal(session,physical,'removed',before);
});

it('signed reserve resumes into the same physical active placement and restores without another draw',()=>{
  const {session,physical}=expandReservedRock(true);
  const restored=restoreMatchSession(session.serializeSession(),AUTH);
  expect(restored.state.eventPlacements).toEqual(session.state.eventPlacements);
  expect(restored.state.eventPlacements).toMatchObject([{eventCardId:MOUNTAIN,ruleInstanceId:physical}]);
  expect(restored.state.lostbeltEventPile).toEqual(session.state.lostbeltEventPile);
});

const WINTER='event.witch_on_the_holy_night.winter_morning';
function hiddenRockOffer(dedicated=true){
  const session=game();
  prepare(session,2);
  const s=session.state;
  // Select actual prior ordinary deck entity, and an actual dedicated draw.
  // The standard hidden placement writer creates the ordinary/physical board row.
  const ordinaryIndex=s.eventDeck!.indexOf(WINTER);
  expect(ordinaryIndex).toBeGreaterThanOrEqual(0);
  expect(splicePhysicalEventDeck(s,ordinaryIndex,1)[0]?.eventCardId).toBe(WINTER);
  place(session,WINTER,'shinto','hidden');
  if(dedicated){
    s.lostbeltEventPile=createLostbeltEventPile();
    s.lostbeltEventPile.remaining=[MOUNTAIN,...s.lostbeltEventPile.remaining.filter(id=>id!==MOUNTAIN)];
    expect(drawLostbeltEvent(s)).toBe(MOUNTAIN);
    place(session,MOUNTAIN,'shinto','hidden');
  }
  expect(s.eventPlacements.every(p=>p.visibility.scope==='hidden_until_trigger')).toBe(true);
  actualDeploy(session,'rock',undefined,'shinto');
  const decision=session.state.abilityRuntime!.pendingDecision!;
  expect(decision.target.id).toBe('india_rock_field_event');
  return {session,decision};
}
it('uniform hidden Rock slots disclose neither physical identity nor card family to owner, opponent or spectator',()=>{
  const {session,decision}=hiddenRockOffer(),s=session.state;
  expect(decision.candidates).toEqual(['india-rock-board:0','india-rock-board:1']);
  const physical=s.eventPlacements.find(p=>p.eventCardId===MOUNTAIN)!.ruleInstanceId!;
  const restored=restoreMatchSession(session.serializeSession(),AUTH);
  const view=restored.getPlayerView('p2').pendingDecision!;
  expect(view.candidates).toEqual(decision.candidates);
  const window=restored.getClientProjection('p2').interactionWindows.find(w=>w.id===decision.id)!;
  expect(window.candidates?.map(c=>c.label)).toEqual(['暗置事件牌 1','暗置事件牌 2']);
  for(const projected of [view,window]){
    const serialized=JSON.stringify(projected);
    for(const secret of [WINTER,MOUNTAIN,physical,'indiaRockTake'])expect(serialized).not.toContain(secret);
  }
  for(const other of ['p1','spectator:india-rock-hidden']){
    expect(restored.getPlayerView(other).pendingDecision).toBeUndefined();
    const projection=restored.getClientProjection(other);
    expect(projection.interactionWindows.some(w=>w.id===decision.id)).toBe(false);
    expect(JSON.stringify(projection)).not.toContain('indiaRockTake');
  }
  dispatch(restored,'p2',{type:'choose_target',decisionId:decision.id,selectedIds:['india-rock-board:1']});
  expect(currentIndiaCycle(restored.state)?.rockReserve).toMatchObject({eventCardId:MOUNTAIN,ruleInstanceId:physical});
  expect(restored.state.eventPlacements.map(c=>c.eventCardId)).toEqual([WINTER]);
  const settled=restoreMatchSession(restored.serializeSession(),AUTH);
  for(const viewer of ['p2','p1','spectator:india-rock-hidden']){
    const facts=settled.projectToClientState(viewer).logs.flatMap(log=>
      Array.isArray(log.payload?.tableJournal)?log.payload.tableJournal:[])
      .filter(fact=>fact?.kind==='india_rock_event_removed');
    expect(facts).toEqual([{kind:'india_rock_event_removed',actor:'p2',locationId:'shinto',count:1}]);
  }
});
it('publishes one anonymous Rock removal journal fact to owner, opponent and spectator, through signed restore',()=>{
  const {session,decision}=hiddenRockOffer(false);
  const source=session.state.eventPlacements[0]!;
  expect(source.eventCardId).toBe(WINTER);
  expect(source.visibility.scope).toBe('hidden_until_trigger');
  const beforeDiscard=session.state.eventDiscardPile?.length??0;
  const resumed=restoreMatchSession(session.serializeSession(),AUTH);
  dispatch(resumed,'p2',{type:'choose_target',decisionId:decision.id,selectedIds:['india-rock-board:0']});
  expect(resumed.state.eventPlacements).toHaveLength(0);
  expect(resumed.state.eventDiscardPile?.length??0).toBe(beforeDiscard);
  expect(currentIndiaCycle(resumed.state)?.rockReserve?.eventCardId).toBe(WINTER);
  expect(resumed.state.abilityRuntime!.events.filter(e=>e.type==='india_rock_event_removed')).toHaveLength(1);
  const restored=restoreMatchSession(resumed.serializeSession(),AUTH);
  for(const match of [resumed,restored])for(const viewer of ['p2','p1','spectator:india-rock-journal']){
    const facts=match.projectToClientState(viewer).logs.flatMap(log=>
      Array.isArray(log.payload?.tableJournal)?log.payload.tableJournal:[])
      .filter(fact=>fact?.kind==='india_rock_event_removed');
    expect(facts).toEqual([{kind:'india_rock_event_removed',actor:'p2',locationId:'shinto',count:1}]);
  }
});
it('old hidden index cannot retarget another physical event after the authoritative board revision',()=>{
  const {session,decision}=hiddenRockOffer(),s=session.state,pack=s.abilityRuntime!.pack;
  const original=listEventRuleCandidates(s,pack,['event_battlefield']).find(c=>c.eventCardId===WINTER)!;
  moveEventRuleCandidates(s,pack,[original.token],'event_battlefield',{locationId:'shinto',visibility:'hidden_until_trigger'});
  expect(s.eventPlacements[0]!.eventCardId).toBe(MOUNTAIN);
  expect(session.getPlayerView('p2').legalActions.find(a=>a.type==='choose_target'&&a.decisionId===decision.id)).toBeUndefined();
  expect(session.dispatchPlayerAction('p2',{type:'choose_target',decisionId:decision.id,selectedIds:['india-rock-board:0']}).ok).toBe(false);
  expect(currentIndiaCycle(session.state)?.rockReserve).toBeUndefined();
  expect(()=>restoreMatchSession(session.serializeSession(),AUTH)).toThrow();
});
it('legacy ordinary-only Rock pending shape restores and submits; a missing dedicated binding is never guessed',()=>{
  const ordinary=hiddenRockOffer(false);
  delete ordinary.decision.indiaRockTake;
  const resumed=restoreMatchSession(ordinary.session.serializeSession(),AUTH);
  dispatch(resumed,'p2',{type:'choose_target',decisionId:ordinary.decision.id,selectedIds:['india-rock-board:0']});
  expect(currentIndiaCycle(resumed.state)?.rockReserve).toEqual({eventCardId:WINTER,printedVp:2,round:2});
  const dedicated=hiddenRockOffer();
  delete dedicated.decision.indiaRockTake;
  expect(()=>restoreMatchSession(dedicated.session.serializeSession(),AUTH)).toThrow();
});
it('a signed physical dedicated Rock placement preserves the doubled base at the actual moved field',()=>{
  const {session,physical}=expandReservedRock();
  const s=session.state,pack=s.abilityRuntime!.pack;
  const target=listEventRuleCandidates(s,pack,['event_battlefield']).find(c=>c.ruleInstanceId===physical)!;
  moveEventRuleCandidates(s,pack,[target.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  const actual=s.eventPlacements.find(p=>p.ruleInstanceId===physical)!;
  expect(actual.victoryPoints).toBe(10);
  const resumed=restoreMatchSession(session.serializeSession(),AUTH);
  expect(resumed.state.eventPlacements.find(p=>p.ruleInstanceId===physical)).toMatchObject({
    locationId:'shinto',victoryPoints:10});
  actual.victoryPoints=9;
  expect(()=>restoreMatchSession(session.serializeSession(),AUTH)).toThrow();
});

const HISTORY='event.alien_god.proper_human_history';
const NITO_S1='servant.nitocris.skill.sc-nitocris-1';
const NITO_S2='servant.nitocris.skill.sc-nitocris-2';
function nitocrisActualBurial(){
  const {session,physical}=takeRock(HISTORY,game('servant.nitocris'));
  let s=session.state;
  // Normal cleanup of the authentic borrowed ordinary neighbor; no other native card fabricated.
  expect(removeProperHumanHistoryBorrowedEvents(s)).toBe(1);
  const lotus=currentIndiaCycle(s)!.cards.find(c=>c.kind==='lotus')!;
  lotus.zone='cycle';
  advanceAbilityPhase(s,'round_start',5);
  const replacement=s.abilityRuntime!.pendingDecision!;
  dispatch(session,'p2',{type:'choose_target',decisionId:replacement.id,selectedIds:['event.india.lotus.1']});
  s=session.state;advanceAbilityPhase(s,'advance');s.players[1]!.locationId=undefined;s.round.prioritySeat=s.players[1]!.seat;
  actualDeploy(session,'lotus',lotus.instanceId);
  expect(s.eventPlacements).toEqual([expect.objectContaining({eventCardId:HISTORY,ruleInstanceId:physical,victoryPoints:0})]);
  const size=currentIndiaCycle(s)!.size;
  advanceAbilityPhase(s,'action');s.round.startingSeat=1;s.round.prioritySeat=1;
  for(const [i,p] of s.players.entries()){p.vp=100;p.locationId=i<2?FIELD:'magic_workshop';p.mana=20;}
  initializeActionTurns(s);
  const s1=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===NITO_S1)!;
  dispatch(session,'p1',{type:'skip_normal_move'});
  playPair(session,'p1',s1.instanceId);
  dispatch(session,'p1',{type:'activate_ability',cardInstanceId:s1.instanceId,abilityId:'sc-nitocris-1.egyptian-magic'});
  // Bounded power isolation after the real paid face-up attack and actual S1 declaration.
  session.state.abilityRuntime!.cardState[s1.instanceId]!.permanentPowerBonus=100;
  s=session.state;s.round.activePhase='battle';s.round.prioritySeat=1;
  for(let n=0;n<24&&!session.getPlayerView('p1').pendingDecision;n++){
    const pass=session.passPriority(session.projectToClientState().priorityPlayerId!);
    expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
  }
  const choice=session.getPlayerView('p1').pendingDecision!;
  expect(choice.id).toMatch(/^nitocris-burial:/);
  expect(session.state.battleResults.find(b=>b.battlefieldId===FIELD)?.winnerPlayerIds).toEqual(['p1']);
  expect(choice.candidates).toHaveLength(1);
  const command={type:'choose_target' as const,decisionId:choice.id,selectedIds:choice.candidates};
  expect(session.dispatchPlayerAction('p2',command).ok).toBe(false);
  dispatch(session,'p1',command);
  expect(session.dispatchPlayerAction('p1',command).ok).toBe(false);
  const buried=nitocrisBuriedEventsOf(session.state,'p1');
  expect(buried).toEqual([expect.objectContaining({printedVp:0,placement:expect.objectContaining({eventCardId:HISTORY,ruleInstanceId:physical})})]);
  return {session,physical,size,burialId:buried[0]!.physicalId};
}
describe('real native Egyptian burial and Mirror Codex return',()=>{
let fixture:{snapshot:ReturnType<Session['serializeSession']>;physical:string;size:number;burialId:string};
beforeAll(()=>{
  const {session,physical,size,burialId}=nitocrisActualBurial();
  fixture={snapshot:session.serializeSession(),physical,size,burialId};
});
it('real paid Egyptian Magic burial takes priority over lost India expansion without gaining Size',()=>{
  const {physical,size}=fixture;
  const session=restoreMatchSession(structuredClone(fixture.snapshot),AUTH);
  expect(currentIndiaCycle(session.state)?.cards.find(c=>c.replacement?.ruleInstanceId===physical)?.zone).toBe('removed');
  expect(currentIndiaCycle(session.state)?.size).toBe(size);
  expect(session.state.lostbeltEventPile?.removed??[]).toEqual([]);
  expect(session.state.lostbeltEventPile?.discarded??[]).toEqual([]);
  expect(nitocrisBuriedEventsOf(session.state,'p1')[0]!.placement.ruleInstanceId).toBe(physical);
  // Structural historical-source boundary: do not treat today's servant or
  // physical owner/controller as the actor at the authenticated burial.
  const actor=session.state.players[0]!,native=session.state.cards.find(c=>c.instanceId==='p1-'+NITO_S1)!;
  const saved={servant:actor.servantCardId,owner:native.ownerPlayerId,controller:native.controllerPlayerId};
  actor.servantCardId='servant.artoriac';native.ownerPlayerId='p3';native.controllerPlayerId='p3';
  expect(optedIndiaRestoreIds(session.state)).toBeDefined();
  actor.servantCardId=saved.servant;native.ownerPlayerId=saved.owner;native.controllerPlayerId=saved.controller;
  const receipt=session.state.abilityRuntime!.events.find(e=>e.type==='nitocris_event_buried'&&e.details?.ruleInstanceId===physical)!;
  receipt.details!.ruleInstanceId='event-rule-forged';
  expect(()=>restoreMatchSession(session.serializeSession(),AUTH)).toThrow();
  receipt.details!.ruleInstanceId=physical;
  session.state.eventPlacements.push(structuredClone(nitocrisBuriedEventsOf(session.state,'p1')[0]!.placement));
  expect(()=>restoreMatchSession(session.serializeSession(),AUTH)).toThrow();
},12_000);

it('real paid Mirror Codex returns the same buried dedicated entity with no new India expansion',()=>{
  const {snapshot,physical,size,burialId}=fixture;
  const session=restoreMatchSession(structuredClone(snapshot),AUTH),s=session.state;
  advanceAbilityPhase(s,'action',6);
  s.players[0]!.locationId='shinto';s.players[0]!.mana=20;s.round.startingSeat=1;s.round.prioritySeat=1;
  for(const p of s.players.slice(1))p.locationId='magic_workshop';
  initializeActionTurns(s);
  const s2=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===NITO_S2)!;
  dispatch(session,'p1',{type:'skip_normal_move'});
  playPair(session,'p1',s2.instanceId);
  const returned={type:'activate_ability' as const,cardInstanceId:s2.instanceId,abilityId:'sc-nitocris-2.return-buried-events'};
  expect(session.dispatchPlayerAction('p2',returned).ok).toBe(false);
  dispatch(session,'p1',returned);
  const d=session.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).toEqual([burialId]);
  const choose={type:'choose_target' as const,decisionId:d.id,selectedIds:[burialId]};
  dispatch(session,'p1',choose);
  expect(session.dispatchPlayerAction('p1',choose).ok).toBe(false);
  expect(nitocrisBuriedEventsOf(session.state,'p1')).toEqual([]);
  expect(session.state.eventPlacements).toEqual([expect.objectContaining({eventCardId:HISTORY,ruleInstanceId:physical,victoryPoints:0,locationId:'shinto'})]);
  expect(currentIndiaCycle(session.state)?.size).toBe(size);
  expect(currentIndiaCycle(session.state)?.cards.find(c=>c.replacement?.ruleInstanceId===physical)?.zone).toBe('removed');
  const [missing]=session.state.eventPlacements.splice(0,1);
  expect(()=>restoreMatchSession(session.serializeSession(),AUTH)).toThrow();
  session.state.eventPlacements.push(missing!);
  const target=listEventRuleCandidates(session.state,session.state.abilityRuntime!.pack,['event_battlefield']).find(c=>c.ruleInstanceId===physical)!;
  expect(()=>moveEventRuleCandidates(session.state,session.state.abilityRuntime!.pack,[target.token],'event_deck')).toThrow();
  moveEventRuleCandidates(session.state,session.state.abilityRuntime!.pack,[target.token],'event_discard');
  expect(session.state.lostbeltEventPile?.discarded).toEqual([{eventCardId:HISTORY,ruleInstanceId:physical}]);
  expect(session.state.eventDiscardPile?.map(c=>c.eventCardId)).not.toContain(HISTORY);
  expect(currentIndiaCycle(session.state)?.size).toBe(size);
  const events=session.state.abilityRuntime!.events;
  const buriedIndex=events.findIndex(e=>e.type==='nitocris_event_buried'&&e.details?.ruleInstanceId===physical);
  const returnedIndex=events.findIndex(e=>e.type==='nitocris_buried_event_restored'&&e.details?.ruleInstanceId===physical);
  expect(returnedIndex).toBeGreaterThan(buriedIndex);
  expect(buriedIndex).toBeGreaterThanOrEqual(0);
  // Both facts are actual committed game receipts. Reversing their archive
  // order must fail even if both self-reported round values are untouched.
  [events[buriedIndex],events[returnedIndex]]=[events[returnedIndex]!,events[buriedIndex]!];
  expect(optedIndiaRestoreIds(session.state)).toBeUndefined();
  [events[buriedIndex],events[returnedIndex]]=[events[returnedIndex]!,events[buriedIndex]!];
  expect(restoreMatchSession(session.serializeSession(),AUTH).state.lostbeltEventPile).toEqual(session.state.lostbeltEventPile);
},12_000);
});

const SIDE_KICK='event.witch_on_the_holy_night.side_kick';
const WITCH_UPGRADE='neutral-event.pay-one-to-triple-own-attack-addend';
function resolveSideKickWindows(session:Session){
  for(let n=0;n<20;n++){
    const {pendingDecision:d,responseWindows:[w]}=session.state.abilityRuntime!;
    if(d)dispatch(session,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)dispatch(session,w.controllerId,{type:'decline_this_window',windowId:w.id});
    else break;
  }
}
function expectSideKickCanUpgrade(session:Session){
  const s=session.state;
  const placement=s.eventPlacements.find(p=>p.eventCardId===SIDE_KICK)!;
  expect(placement).toBeDefined();
  expect(placement.visibility.scope).toBe("public");
  resolveSideKickWindows(session);
  advanceAbilityPhase(s,'action');
  resolveSideKickWindows(session);
  s.players.forEach((p,i)=>{p.locationId=i===1?FIELD:'magic_workshop';p.mana=15;});
  s.round.prioritySeat=s.players[1]!.seat;
  initializeActionTurns(s);
  const attacks=s.cards.filter(c=>c.ownerPlayerId==='p2'&&['hand','deck'].includes(c.zone)&&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').sort((a,b)=>{
      const isAgility=(c:typeof a)=>s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes?.includes('迅捷')||
        s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes?.includes('敏捷');
      return Number(isAgility(b))-Number(isAgility(a));
    }).slice(0,2);
  expect(attacks).toHaveLength(2);
  for(const c of attacks)c.zone='hand';
  dispatch(session,'p2',{type:'skip_normal_move'});
  for(const c of attacks)dispatch(session,'p2',{type:'stage_attack_card',cardInstanceId:c.instanceId});
  dispatch(session,'p2',{type:'confirm_staged_attack'});
  const offered=session.getClientProjection('p2').view.legalActions.filter(a=>a.type==='activate_ability'&&a.abilityId===WITCH_UPGRADE);
  expect({id:placement.ruleInstanceId,count:offered.length}).toEqual({id:expect.any(String),count:2});
  const identity=placement.ruleInstanceId!;
  const ids=s.eventPlacements.map(row=>row.ruleInstanceId);
  initializeEventRulePlacements(s,s.abilityRuntime!.pack);
  expect(s.eventPlacements.map(row=>row.ruleInstanceId)).toEqual(ids);
  const assigned=ids.filter(Boolean);
  expect(new Set(assigned).size).toBe(assigned.length);
  const amounts=(match:Session)=>neutralEventPowerAdds(match.state,
    match.state.eventPlacements.find(row=>row.ruleInstanceId===identity)!, 'p2',
    attacks.map(c=>({instanceId:c.instanceId,tags:[...(match.state.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes??[])]})),
    true,()=>0).map(row=>row.amount).sort();
  expect(amounts(session)).toEqual([1,1]);
  const mana=s.players[1]!.mana;
  const selected=offered[0]!;
  expect(session.dispatchPlayerAction('p1',selected).ok).toBe(false);
  dispatch(session,'p2',selected);
  expect(s.players[1]!.mana).toBe(mana-1);
  expect(amounts(session)).toEqual([1,3]);
  expect(session.dispatchPlayerAction('p2',selected).ok).toBe(false);
  expect(s.players[1]!.mana).toBe(mana-1);
  const restored=restoreMatchSession(session.serializeSession(),AUTH);
  expect(restored.state.eventPlacements.find(row=>row.ruleInstanceId===identity)).toEqual(placement);
  expect(amounts(restored)).toEqual([1,3]);
  expect(restored.dispatchPlayerAction('p2',selected).ok).toBe(false);
  expect(restored.getClientProjection('p2').view.legalActions.filter(a=>a.type==='activate_ability'&&a.abilityId===WITCH_UPGRADE)).toHaveLength(1);
}

it('registers ordinary Side Kick selected by real R11 India Judgment',()=>{
  const session=game(), s=session.state;
  currentIndiaCycle(s)!.size=5;
  writePhysicalEventDeck(s,[{eventCardId:SIDE_KICK}]);
  advanceAbilityPhase(s,'round_start',11);
  advanceAbilityPhase(s,'preparation',11);
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe('india_judgment_event');
  dispatch(session,'p2',{type:'choose_target',decisionId:d.id,selectedIds:[SIDE_KICK]});
  expectSideKickCanUpgrade(session);
});

it('registers ordinary Side Kick transferred by real India Rock replacement',()=>{
  const session=game(),s=session.state;
  prepare(session,2);
  writePhysicalEventDeck(s,[{eventCardId:SIDE_KICK}]);
  expect(splicePhysicalEventDeck(s,0,1)[0]?.eventCardId).toBe(SIDE_KICK);
  place(session,SIDE_KICK);
  resolveSideKickWindows(session);
  actualDeploy(session,'rock');
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe('india_rock_field_event');
  dispatch(session,'p2',{type:'choose_target',decisionId:d.id,selectedIds:['india-rock-board:0']});
  expect(currentIndiaCycle(s)!.rockReserve?.eventCardId).toBe(SIDE_KICK);
  const originalLotus=currentIndiaCycle(s)!.cards.find(c=>c.kind==='lotus')!;
  originalLotus.zone='cycle';
  advanceAbilityPhase(s,'round_start',5);
  const choose=s.abilityRuntime!.pendingDecision!;
  expect(choose.target.id).toBe('india_rock_replace_slot');
  dispatch(session,'p2',{type:'choose_target',decisionId:choose.id,selectedIds:['event.india.lotus.1']});
  advanceAbilityPhase(s,'advance');
  s.players[1]!.locationId=undefined;s.round.prioritySeat=s.players[1]!.seat;
  actualDeploy(session,'lotus',originalLotus.instanceId);
  expect(s.eventPlacements.find(p=>p.eventCardId===SIDE_KICK)?.victoryPoints).toBe(4);
  expectSideKickCanUpgrade(session);
});

it('registers ordinary Side Kick from natural India additional draw',()=>{
  const session=game();
  const lotus=priorWinningDiscard(session,'lotus',1);
  const s=session.state;
  prepare(session,5);
  s.eventDiscardPile!.splice(s.eventDiscardPile!.indexOf(lotus),1);
  writePhysicalEventDeck(s,[{eventCardId:lotus.eventCardId},{eventCardId:SIDE_KICK}]);
  expect(splicePhysicalEventDeck(s,0,1)[0]?.eventCardId).toBe(lotus.eventCardId);
  place(session,lotus.eventCardId);
  expectSideKickCanUpgrade(session);
});

it('assigns a distinct physical identity to every compiled event without revealing it or changing its printed fields',()=>{
  const {state:s}=game(), pack=s.abilityRuntime!.pack;
  s.eventPlacements=[];
  const ids=Object.keys(pack.eventRules??{});
  expect(ids).toContain(SIDE_KICK);
  expect(ids).toContain('event.midsummer.swift_writing');
  expect(ids).toContain('event.alien_god.divine_ocean');
  for(const eventCardId of ids){
    registerEventRulePlacement(s,pack,{eventCardId,locationId:FIELD,visibility:{scope:'hidden_until_trigger'},victoryPoints:2});
  }
  registerEventRulePlacement(s,pack,{eventCardId:SIDE_KICK,locationId:FIELD,visibility:{scope:'public'},victoryPoints:4});
  const registered=s.eventPlacements.map(p=>p.ruleInstanceId);
  expect(registered.every(Boolean)).toBe(true);
  expect(new Set(registered).size).toBe(ids.length+1);
  expect(s.eventPlacements.slice(0,-1).every(p=>p.visibility.scope==='hidden_until_trigger'&&p.victoryPoints===2)).toBe(true);
  expect(s.eventPlacements.at(-1)).toMatchObject({eventCardId:SIDE_KICK,visibility:{scope:'public'},victoryPoints:4});
  const prior=structuredClone(s.eventPlacements);
  initializeEventRulePlacements(s,pack);
  expect(s.eventPlacements).toEqual(prior);
});

it('exposes a native free special-basic exchange selected by real R11 India Judgment',()=>{
  const eventCardId='event.midsummer.swift_writing', abilityId=eventCardId+'.exchange-special-basic-for-preparation';
  const session=game('servant.donquixote','event-set.midsummer','servant.drake'),s=session.state;
  const priorIds=new Set(s.eventPlacements.map(p=>p.ruleInstanceId));
  currentIndiaCycle(s)!.size=5;
  writePhysicalEventDeck(s,[{eventCardId}]);
  advanceAbilityPhase(s,'round_start',11);
  advanceAbilityPhase(s,'preparation',11);
  const pending=s.abilityRuntime!.pendingDecision!;
  expect(pending.target.id).toBe('india_judgment_event');
  dispatch(session,'p2',{type:'choose_target',decisionId:pending.id,selectedIds:[eventCardId]});
  const placement=s.eventPlacements.find(p=>p.eventCardId===eventCardId&&!priorIds.has(p.ruleInstanceId))!;
  expect(placement.ruleInstanceId).toBeTruthy();
  resolveSideKickWindows(session);advanceAbilityPhase(s,'action');resolveSideKickWindows(session);
  s.players.forEach((p,i)=>{p.locationId=i===1?FIELD:'magic_workshop';p.mana=15;});
  s.round.prioritySeat=s.players[1]!.seat;initializeActionTurns(s);
  const hand=s.cards.find(c=>c.ownerPlayerId==='p2'&&['hand','deck'].includes(c.zone)&&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&
    s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes?.includes('\u7279\u6b8a'))!;
  expect(hand).toBeDefined();
  hand.zone='hand';hand.visibility={scope:'owner_only',ownerPlayerId:'p2'};
  const offers=(match:Session,viewer:string)=>match.getClientProjection(viewer).view.legalActions.filter(a=>a.type==='activate_ability'&&a.abilityId===abilityId);
  expect(offers(session,'p1')).toEqual([]);
  expect(offers(session,'p2')).toHaveLength(1);
  const selected=offers(session,'p2')[0]!;
  expect(selected).toMatchObject({cardInstanceId:placement.ruleInstanceId});
  const mana=s.players[1]!.mana;
  dispatch(session,'p2',selected);
  const exchange=s.abilityRuntime!.pendingDecision!;
  expect(exchange.candidates).toContain(hand.instanceId);
  const recovered=restoreMatchSession(session.serializeSession(),AUTH);
  dispatch(recovered,'p2',{type:'choose_target',decisionId:exchange.id,selectedIds:[hand.instanceId]});
  expect(recovered.state.cards.find(c=>c.instanceId===hand.instanceId)?.zone).toBe('removed_from_game');
  expect(recovered.state.cards.some(c=>c.definitionId==='basic.preparation'&&c.controllerPlayerId==='p2'&&c.generatedBy===placement.ruleInstanceId&&c.zone==='hand')).toBe(true);
  expect(recovered.state.players[1]!.mana).toBe(mana);
  expect(offers(recovered,'p2')).toEqual([]);
});
