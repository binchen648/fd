import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import type { GameState } from '../../src/schema/game';
import type { LocationId } from '../../src/schema/location';
import { advanceAbilityPhase, announceEventPlacementReveal, initializeActionTurns, ryuunosukeBlasphemerBattleEffects } from '../../src/ability/interpreter';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { createLostbeltEventPile, drawLostbeltEvent } from '../../src/core/alien-lostbelt-event-pile';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { terrainSlots } from '../../src/ability/terrain-state';
import { dispatch, humans, playPair, referenceSevenMasters, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';

const AUTH={persistenceSecret:'event-printed-consumer-contract',persistenceScope:'event-printed-consumer-contract'};
const FIELD='miyama_town' as const;
const WINTER='event.witch_on_the_holy_night.winter_morning';
const MOUNTAIN='event.alien_god.interstellar_mountain_range';
const ZERO='event.alien_god.proper_human_history';
const BLASPHEMER='ryuunosuke.ascension.blasphemer';
const RYU_ASCENSION='master.ryuunosuke.skill.ascension';
const AMAKUSA='servant.amakusa.skill.sc-amakusa-2';

function fixture(masterIds:readonly string[],servantIds:readonly string[]) {
  const session=createMatchSession({...AUTH,seed:17,preserveRosterOrder:true,humanPlayerIds:humans,
    eventPoolId:'event-set.witch_on_the_holy_night',startingMasterIds:masterIds,startingServantIds:servantIds});
  for(let i=0;i<28&&session.state.round.activePhase==='round_start';i++){
    const {pendingDecision:d,responseWindows:[w]}=session.state.abilityRuntime!;
    expect(d||w).toBeDefined();
    if(d)dispatch(session,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else dispatch(session,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  expect(session.state.round.activePhase).not.toBe('round_start');
  const s=session.state;
  // Bounded formal board; all physical draws below use actual lifecycle writers.
  s.eventPlacements=[];s.currentSituationModifiers=[];
  s.currentSituationCardId='situation.turning_point';
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  for(const [i,p] of s.players.entries()){p.locationId=i<2?FIELD:'magic_workshop';p.mana=12;p.vp=12;}
  s.round.prioritySeat=1;
  return session;
}

function placeLostbelt(session:Session,id:string,locationId:LocationId=FIELD) {
  const s=session.state;
  s.lostbeltEventPile??=createLostbeltEventPile();
  expect(s.lostbeltEventPile.remaining).toContain(id);
  s.lostbeltEventPile.remaining=[id,...s.lostbeltEventPile.remaining.filter(c=>c!==id)];
  expect(drawLostbeltEvent(s)).toBe(id);
  (session as unknown as {recordEventPlacement(s:GameState,id:string,field:LocationId,visibility:'public'):void})
    .recordEventPlacement(s,id,locationId,'public');
  const placed=s.eventPlacements.find(e=>e.eventCardId===id)!;
  expect(placed.ruleInstanceId).toBeTruthy();
  return placed;
}

function placeOrdinary(session:Session,id:string,locationId:LocationId=FIELD,visibility:'public'|'hidden_until_trigger'='public') {
  const s=session.state,pack=s.abilityRuntime!.pack;
  const candidate=listEventRuleCandidates(s,pack,['event_deck']).find(c=>c.eventCardId===id)!;
  expect(candidate).toBeDefined();
  const [placed]=moveEventRuleCandidates(s,pack,[candidate.token],'event_battlefield',{locationId,visibility});
  const actual=s.eventPlacements.find(e=>e.ruleInstanceId===placed!.ruleInstanceId)!;
  expect(actual).toBeDefined();
  return actual;
}

function ryuuNative(){
  const session=fixture(['master.ryuunosuke',...referenceSevenMasters.slice(1)],
    ['servant.shakespeare','servant.astolfo',...referenceSevenServants.slice(2)]);
  const s=session.state;
  s.round.activePhase='action';initializeActionTurns(s);
  const slots=s.map.locations.find(l=>l.id===FIELD)!.terrainBonuses!.map((_,i)=>i===0?'p1':i===1?'p2':null);
  Object.assign(s.modeState!,{terrainAssignments:{[FIELD]:slots},terrainStateVersion:1});
  const unlock=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  dispatch(session,'p1',{type:'activate_ability',cardInstanceId:unlock.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  session.state.players[0]!.mana=12;
  const source=session.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===RYU_ASCENSION)!;
  expect(source).toBeDefined();
  dispatch(session,'p1',{type:'skip_normal_move'});
  playPair(session,'p1',source.instanceId);
  expect(session.state.abilityRuntime!.cardState[source.instanceId]).toMatchObject({active:true,faceDown:false,paidManaOnPlay:1});
  return {session,sourceId:source.instanceId};
}

function chooseBlasphemer(session:Session,physicalId:string,roundtrip=true) {
  const s=session.state;
  const chosen=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_battlefield']).find(c=>c.ruleInstanceId===physicalId)!;
  expect(chosen).toBeDefined();
  const cmd=session.getPlayerView('p1').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===BLASPHEMER)!;
  expect(cmd).toBeDefined();
  dispatch(session,'p1',cmd);
  const d=session.getPlayerView('p1').pendingDecision!;
  expect(d.candidates).toContain(chosen.token);
  expect(session.getPlayerView('p2').pendingDecision).toBeUndefined();
  expect(session.getPlayerView('spectator:printed').pendingDecision).toBeUndefined();
  const restored=roundtrip?restoreMatchSession(session.serializeSession(),AUTH):session;
  const command={type:'choose_target' as const,decisionId:d.id,selectedIds:[chosen.token]};
  dispatch(restored,'p1',command);
  if(!roundtrip)return restored;
  const paid=restoreMatchSession(restored.serializeSession(),AUTH);
  expect(paid.dispatchPlayerAction('p1',command).ok).toBe(false);
  return paid;
}

it.each([[WINTER,2,false],[MOUNTAIN,5,true],[ZERO,0,true]] as const)(
  'preserves exact real Blasphemer fee, physical departure and once-only battle settlement for %s',
  (id,printed,lostbelt)=>{
    const {session}=ryuuNative();
    const physical=lostbelt?placeLostbelt(session,id):placeOrdinary(session,id);
    expect(physical.victoryPoints).toBe(printed);
    const before=session.state.players[0]!.mana;
    const paid=chooseBlasphemer(session,physical.ruleInstanceId!);
    const s=paid.state;
    expect(s.players[0]!.mana).toBe(before-2*printed);
    expect(s.eventPlacements.some(e=>e.ruleInstanceId===physical.ruleInstanceId)).toBe(false);
    if(lostbelt){
      expect(s.lostbeltEventPile?.discarded).toContainEqual({eventCardId:id,ruleInstanceId:physical.ruleInstanceId});
      expect(s.eventDiscardPile?.some(e=>e.eventCardId===id)).toBe(false);
      expect(s.eventDeck??[]).not.toContain(id);expect(s.eventOutsideGame??[]).not.toContain(id);
    }else {
      expect(s.eventDiscardPile?.some(e=>e.ruleInstanceId===physical.ruleInstanceId)).toBe(true);
    }
    s.round.activePhase='battle';
    s.players[1]!.vp=12;
    expect(ryuunosukeBlasphemerBattleEffects(s,FIELD,'p2').map(e=>e.value)).toEqual([printed]);
    expect(terrainSlots(s,FIELD)).toContain('p2');
    const out=resolveBattlefield(s,{battlefieldId:FIELD}).nextState;
    expect(out.players[1]!.vp).toBe(12-printed);
    expect(terrainSlots(out,FIELD)).not.toContain('p2');
    expect(resolveBattlefield(out,{battlefieldId:FIELD}).nextState.players[1]!.vp).toBe(12-printed);
  },
);

it('does not authorize noncatalog/variable/unknown historical paid scope after print lookup is shared',()=>{
  const {session}=ryuuNative();
  const ordinary=placeOrdinary(session,WINTER);
  const paid=chooseBlasphemer(session,ordinary.ruleInstanceId!);
  paid.state.round.activePhase='battle';
  const candidate=paid.state;
  const modifier=candidate.abilityRuntime!.ongoingEffects.find(o=>o.abilityId===BLASPHEMER)!.ruleModifiers[0]!.definition;
  const originalScope={...(modifier.scope as Record<string,unknown>)};
  const originalValue=modifier.value;
  expect(ryuunosukeBlasphemerBattleEffects(paid.state,FIELD,'p2').map(e=>e.value)).toEqual([2]);
  // Negative probes from a genuine paid signed restore. Mutate only the
  // existing registration's identity/value; never count this as legal payment.
  for(const [eventCardId,value] of [
    ['event.india.lotus.1',1],['event.india.rock.1',0],['event.civilization-ruins.harbor',4],
    ['event.india.town.1',2],['event.unknown',2],
  ] as const){
    modifier.scope={...originalScope,eventCardId};
    modifier.value=value;
    expect(ryuunosukeBlasphemerBattleEffects(candidate,FIELD,'p2')).toEqual([]);
    modifier.scope=originalScope;modifier.value=originalValue;
  }
});

it('keeps the paid departure and mana after an actual Astolfo source closure, without terminal loss',()=>{
  const {session,sourceId}=ryuuNative();
  const physical=placeLostbelt(session,MOUNTAIN);
  const before=session.state.players[0]!.mana;
  const paid=chooseBlasphemer(session,physical.ruleInstanceId!,false);
  let s=paid.state;s.round.prioritySeat=2;
  const astolfo=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.astolfo.skill.sc-astolfo-3')!;
  dispatch(paid,'p2',{type:'skip_normal_move'});
  playPair(paid,'p2',astolfo.instanceId);
  s=paid.state;s.round.activePhase='battle';s.round.prioritySeat=2;
  dispatch(paid,'p2',{type:'activate_ability',cardInstanceId:astolfo.instanceId,
    abilityId:'servant.astolfo.skill.sc-astolfo-3.casseur-de-logistille'});
  const d=paid.getPlayerView('p2').pendingDecision!;
  expect(d.candidates).toContain(sourceId);
  dispatch(paid,'p2',{type:'choose_target',decisionId:d.id,selectedIds:[sourceId]});
  for(let i=0;i<8&&paid.state.abilityRuntime!.pendingDecision;i++){
    const current=paid.state.abilityRuntime!.pendingDecision!;
    const value=current.candidates.includes('pay_alone')?'pay_alone':current.candidates.includes('decline')?'decline':undefined;
    expect(value).toBeDefined();
    dispatch(paid,current.controllerId,{type:'choose_target',decisionId:current.id,selectedIds:[value!]});
  }
  const restored=restoreMatchSession(paid.serializeSession(),AUTH);
  s=restored.state;
  expect(s.cards.find(c=>c.instanceId===sourceId)?.zone).toBe('skill');
  expect(s.abilityRuntime!.cardState[sourceId]?.active).toBe(false);
  expect(s.players[0]!.mana).toBe(before-10);
  expect(s.lostbeltEventPile?.discarded).toContainEqual({eventCardId:MOUNTAIN,ruleInstanceId:physical.ruleInstanceId});
  expect(ryuunosukeBlasphemerBattleEffects(s,FIELD,'p2')).toEqual([]);
  const vp=s.players[1]!.vp;
  const out=resolveBattlefield(s,{battlefieldId:FIELD}).nextState;
  expect(out.players[1]!.vp).toBe(vp);
  expect(terrainSlots(out,FIELD)).toContain('p2');
});

it('Amakusa sums actual removed print (including genuine zero), not effective damage, hidden or protected events',()=>{
  const session=fixture(referenceSevenMasters,
    ['servant.amakusa','servant.bedivere','servant.gawain',...referenceSevenServants.slice(3)]);
  let s=session.state;s.round.activePhase='advance';s.round.prioritySeat=2;
  s.players[1]!.locationId='shinto';s.players[2]!.locationId=FIELD;
  const bedivere=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.bedivere.skill.sc-bedivere-2')!;
  const protection={type:'activate_ability' as const,cardInstanceId:bedivere.instanceId,abilityId:'sc-bedivere-2.guardian-oath'};
  expect(session.getPlayerView('p2').legalActions).toContainEqual(protection);
  dispatch(session,'p2',protection);
  const pd=session.getPlayerView('p2').pendingDecision!;
  dispatch(session,'p2',{type:'choose_target',decisionId:pd.id,selectedIds:[pd.candidates[0]!]});
  expect(session.state.cards.find(c=>c.instanceId===pd.candidates[0])?.zone).toBe('discard');

  s=session.state;advanceAbilityPhase(s,'action');
  s.round.prioritySeat=1;initializeActionTurns(s);
  const protectedEvent=placeOrdinary(session,WINTER,'shinto');
  const hidden=placeOrdinary(session,WINTER,FIELD,'hidden_until_trigger');
  const great=placeLostbelt(session,MOUNTAIN);
  const zero=placeLostbelt(session,ZERO);
  const challenged=placeOrdinary(session,'event.witch_on_the_holy_night.seam_rip');
  const payment=s.cards.find(c=>c.ownerPlayerId==='p3'&&(c.zone==='hand'||c.zone==='deck')&&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes?.includes('\u529b\u91cf'))!;
  expect(payment).toBeDefined();payment.zone='hand';payment.visibility={scope:'owner_only',ownerPlayerId:'p3'};
  announceEventPlacementReveal(s,s.eventPlacements.indexOf(challenged));
  const response=session.getPlayerView('p3').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId==='sc-gawain-1.challenge')!;
  expect(response).toBeDefined();
  dispatch(session,'p3',response);
  const gd=session.getPlayerView('p3').pendingDecision!;
  expect(gd.candidates).toContain(payment.instanceId);
  dispatch(session,'p3',{type:'choose_target',decisionId:gd.id,selectedIds:[payment.instanceId]});
  s=session.state;
  expect(s.eventPlacements.find(e=>e.ruleInstanceId===challenged.ruleInstanceId)?.challengedByPlayerIds).toEqual(['p3']);
  expect(s.cards.find(c=>c.instanceId===payment.instanceId)?.zone).toBe('discard');
  // Proper Human History may borrow one ordinary event. Include exactly the
  // actual additional eligible physical entity, using its known catalog print.
  const expected=s.eventPlacements.filter(e=>e.visibility.scope==='public'&&e.locationId===FIELD);
  expect(expected.map(e=>e.eventCardId)).toEqual(expect.arrayContaining([MOUNTAIN,ZERO,challenged.eventCardId]));
  const printedSum=expected.reduce((sum,e)=>sum+s.abilityRuntime!.pack.eventCatalog![e.eventCardId]!.printedReward!,0);
  expect(printedSum).toBeGreaterThanOrEqual(7);
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===AMAKUSA)!;
  s.round.prioritySeat=1;s.players[0]!.mana=12;
  dispatch(session,'p1',{type:'skip_normal_move'});playPair(session,'p1',source.instanceId);
  s=session.state;
  expect(s.abilityRuntime!.cardState[source.instanceId]!.values?.removed_event_power).toBe(printedSum*2);
  expect(s.eventPlacements.map(e=>e.ruleInstanceId).sort()).toEqual([protectedEvent.ruleInstanceId,hidden.ruleInstanceId].sort());
  expect(s.lostbeltEventPile?.removed).toEqual(expect.arrayContaining([
    {eventCardId:MOUNTAIN,ruleInstanceId:great.ruleInstanceId},{eventCardId:ZERO,ruleInstanceId:zero.ruleInstanceId},
  ]));
  expect(s.eventOutsideGame).not.toContain(MOUNTAIN);expect(s.eventOutsideGame).not.toContain(ZERO);
  const facts=(match:Session,viewer:string)=>match.projectToClientState(viewer).logs
    .filter(log=>log.type==='public_board_change').flatMap(log=>log.payload?.tableJournal as unknown[]??[]);
  const expectedFacts=expected.map(placement=>({kind:'public_board_change',actor:'p1',
    change:'event_removed',locationId:placement.locationId,
    eventName:s.abilityRuntime!.pack.eventRules?.[placement.eventCardId]?.name ??
      s.abilityRuntime!.pack.eventCatalog?.[placement.eventCardId]?.name}));
  expect(expectedFacts.every(f=>f.eventName)).toBe(true);
  for (const viewer of ['p1','p2','spectator:journal']) {
    expect(facts(session,viewer)).toEqual(expectedFacts);
    expect(JSON.stringify(facts(session,viewer))).not.toContain(hidden.ruleInstanceId!);
    expect(JSON.stringify(facts(session,viewer))).not.toContain(protectedEvent.ruleInstanceId!);
  }
  expect(s.eventDiscardPile?.some(e=>e.eventCardId===MOUNTAIN||e.eventCardId===ZERO)).toBe(false);
  const restored=restoreMatchSession(session.serializeSession(),AUTH);
  expect(restored.state.abilityRuntime!.cardState[source.instanceId]!.values?.removed_event_power).toBe(2*printedSum);
  expect(restored.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(false);
  expect(restored.state.lostbeltEventPile?.removed).toHaveLength(2);
  for (const viewer of ['p1','p2','spectator:journal']) expect(facts(restored,viewer)).toEqual(expectedFacts);
});


it('Iskandar announces only committed hidden replacement and selected public event, including signed pause recovery',()=>{
  const session=fixture(
    ['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    ['servant.iskandar','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']);
  let s=session.state;
  advanceAbilityPhase(s,'action');s.round.prioritySeat=1;initializeActionTurns(s);
  const hidden=placeOrdinary(session,WINTER,FIELD,'hidden_until_trigger');
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.iskandar.skill.sc-iskandar-2')!;
  dispatch(session,'p1',{type:'skip_normal_move'});
  playPair(session,'p1',source.instanceId);
  const action={type:'activate_ability' as const,cardInstanceId:source.instanceId,abilityId:'sc-iskandar-2.event-replacement'};
  const existing=session.getPlayerView('p1').pendingDecision;
  if(!existing) dispatch(session,'p1',action);
  const removal=session.getPlayerView('p1').pendingDecision!;
  expect(removal.candidates).toHaveLength(1);
  const rows=(match:Session,viewer:string)=>match.projectToClientState(viewer).logs.filter(log=>log.type==='public_board_change')
    .flatMap(log=>log.payload?.tableJournal as Record<string,unknown>[]??[]);
  expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:removal.id,selectedIds:['invalid-location']}).ok).toBe(false);
  expect(rows(session,'p1')).toEqual([]);
  const assertProjectionBoundary=(match:Session)=>{
    for(const viewer of ['p1','p2','spectator:journal']) {
      const json=JSON.stringify(match.projectToClientState(viewer));
      expect(json).not.toContain('public_board_change_committed');
      if(viewer!=='p1') {
        // The discarded definition may legitimately be visible in the event discard zone;
        // its former private physical identity and the private choice tokens may not.
        expect(json).not.toContain(hidden.ruleInstanceId!);
        expect(json).not.toContain('iskandar-drawn:');
      }
    }
  };
  const removalResult=dispatch(session,'p1',{type:'choose_target',decisionId:removal.id,selectedIds:[removal.candidates[0]!]});
  expect(session.state.abilityRuntime!.events.some(e=>e.type==='public_board_change_committed')).toBe(true);
  expect(removalResult.events.some(e=>e.type==='public_board_change_committed')).toBe(false);
  assertProjectionBoundary(session);
  const removed={kind:'public_board_change',actor:'p1',change:'event_removed',locationId:FIELD};
  expect(session.getPlayerView('p1').legalActions.some(a=>a.type==='undo_last_action')).toBe(false);
  expect(session.dispatchPlayerAction('p1',{type:'undo_last_action'}).ok).toBe(false);
  for(const viewer of ['p1','p2','spectator:journal']) expect(rows(session,viewer)).toEqual([removed]);
  const restored=restoreMatchSession(session.serializeSession(),AUTH);
  const choice=restored.getPlayerView('p1').pendingDecision!;
  expect(choice.candidates).toHaveLength(2);
  expect(rows(restored,'spectator:journal')).toEqual([removed]);
  assertProjectionBoundary(restored);
  const placementResult=dispatch(restored,'p1',{type:'choose_target',decisionId:choice.id,selectedIds:[choice.candidates[0]!]});
  expect(placementResult.events.some(e=>e.type==='public_board_change_committed')).toBe(false);
  assertProjectionBoundary(restored);
  s=restored.state;
  const placed=s.eventPlacements.find(e=>e.locationId===FIELD&&e.visibility.scope==='public')!;
  expect(placed).toBeDefined();
  const eventName=s.abilityRuntime!.pack.eventRules?.[placed.eventCardId]?.name ?? s.abilityRuntime!.pack.eventCatalog?.[placed.eventCardId]?.name;
  expect(eventName).toBeTruthy();
  const expected=[removed,{kind:'public_board_change',actor:'p1',change:'event_placed',locationId:FIELD,eventName}];
  for(const viewer of ['p1','p2','spectator:journal']) {
    expect(rows(restored,viewer)).toEqual(expected);
    expect(JSON.stringify(rows(restored,viewer))).not.toContain(hidden.ruleInstanceId!);
    expect(JSON.stringify(rows(restored,viewer))).not.toContain('iskandar-drawn:');
  }
  expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:choice.id,selectedIds:[choice.candidates[0]!]}).ok).toBe(false);
  expect(rows(restored,'spectator:journal')).toEqual(expected);
});


it('Drake announces public and anonymous discarded events exactly once without revealing hidden names',()=>{
  const session=fixture(
    ['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    ['servant.drake','servant.artoriac','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']);
  let s=session.state;advanceAbilityPhase(s,'action');s.round.prioritySeat=1;initializeActionTurns(s);
  // Golden Hind's reward branch requires the controller to be alone on this battlefield.
  s.players.find(p=>p.id==='p2')!.locationId='magic_workshop';
  expect(s.players.filter(p=>p.status==='active'&&p.locationId===FIELD).map(p=>p.id)).toEqual(['p1']);
  const shown=placeOrdinary(session,WINTER,FIELD,'public');
  const hidden=placeOrdinary(session,'event.witch_on_the_holy_night.seam_rip',FIELD,'hidden_until_trigger');
  const name=s.abilityRuntime!.pack.eventRules?.[shown.eventCardId]?.name ?? s.abilityRuntime!.pack.eventCatalog?.[shown.eventCardId]?.name;
  const hiddenName=s.abilityRuntime!.pack.eventRules?.[hidden.eventCardId]?.name ?? s.abilityRuntime!.pack.eventCatalog?.[hidden.eventCardId]?.name;
  expect(name).toBeTruthy();expect(hiddenName).toBeTruthy();
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.drake.skill.sc-drake-2')!;
  dispatch(session,'p1',{type:'skip_normal_move'});playPair(session,'p1',source.instanceId);
  s=session.state;s.round.activePhase='battle';s.round.prioritySeat=1;
  dispatch(session,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-drake-2.reward-and-move'});
  const d=session.getPlayerView('p1').pendingDecision!;
  dispatch(session,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']});
  const expected=[{kind:'public_board_change',actor:'p1',change:'event_removed',locationId:FIELD,eventName:name},
    {kind:'public_board_change',actor:'p1',change:'event_removed',locationId:FIELD}];
  for(const viewer of ['p1','p2','spectator:journal']) {
    const rows=session.projectToClientState(viewer).logs.filter(log=>log.type==='public_board_change').flatMap(log=>log.payload?.tableJournal as unknown[]??[]);
    expect(rows).toEqual(expected);
    expect(JSON.stringify(rows)).not.toContain(hiddenName!);
  }
  expect(session.state.eventPlacements.filter(p=>p.locationId===FIELD)).toEqual([]);
});
