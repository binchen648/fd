import { expect, it } from 'vitest';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase, calculateCardPower, initializeActionTurns, unmodifiedPrintedAttackRank } from '../../src/ability/interpreter';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { projectCurrentPlayerPowerBreakdowns, resolveBattlefield } from '../../src/core/combat-resolver';
import { restoreMatchSession } from '../../src/match-session';
import type { AbilityCommand } from '../../src/ability/types';

const HOWL = 'event.witch_on_the_holy_night.howl_at_moon';
const CASTORIA = 'servant.artoriac.skill.sc-artoriac-3';
const LUCK_PROVIDER = 'servant.artoriac.skill.sc-artoriac-4';
const LUCK_ABILITY = 'sc-artoriac-4.unique-passive-luck-on-win';
const cases = [
  ['higher X', 3, 10, 3],
  ['equal X', 5, 10, 10],
  ['lower X', 13, 5, 26],
] as const;
type Session = ReturnType<typeof createPostOpeningSession>;
function send(m: Session, actor: string, command: AbilityCommand) {
  expect(m.dispatchPlayerAction(actor, command).ok, JSON.stringify({ actor, command })).toBe(true);
}
function physical(m: Session, owner: string, definitionId: string) {
  const source = m.state.cards.find(c => c.ownerPlayerId === owner && c.definitionId === definitionId && ['skill', 'hand', 'deck'].includes(c.zone));
  expect(source, definitionId).toBeDefined();
  return source!;
}
function drawFixture(m: Session, owner: string, definitionId: string) {
  // Bound the already-dealt physical card's draw location, not its definition,
  // runtime effects, printed value, or formal play facts.
  const c = physical(m, owner, definitionId);
  expect(['hand', 'deck']).toContain(c.zone);
  c.zone = 'hand'; c.visibility = { scope: 'owner_only', ownerPlayerId: owner };
  return c.instanceId;
}
function drain(m: Session, wantLuck = false) {
  for (let i = 0; i < 30; i++) {
    const r = m.state.abilityRuntime!, d = r.pendingDecision, w = r.responseWindows[0];
    if (d) send(m, d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) });
    else if (w) {
      const choice = wantLuck && m.getPlayerView(w.controllerId).legalActions.find(a => a.type === 'resolve_response' && a.abilityId === LUCK_ABILITY);
      if (choice) { send(m, w.controllerId, choice as AbilityCommand); wantLuck = false; }
      else send(m, w.controllerId, { type: 'decline_this_window', windowId: w.id });
    } else { expect(wantLuck, 'actual win must offer a native pilgrim response').toBe(false); return; }
  }
  throw Error('unsettled native interaction');
}
function board(m: Session, round: number, actor: string) {
  const s = m.state;
  advanceAbilityPhase(s, 'action', round);
  s.round.prioritySeat = s.players.find(p => p.id === actor)!.seat;
  s.eventPlacements = []; s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], terrainAssignments: {} });
  for (const p of s.players) Object.assign(p, { mana: 25, locationId: p.id === 'p1' || p.id === 'p2' ? 'shinto' : 'magic_workshop' });
  initializeActionTurns(s);
  drain(m);
}
function nativePlay(m: Session, actor: string, source: string, skipMove = true) {
  const s=m.state;
  s.round.prioritySeat = s.players.find(p => p.id === actor)!.seat;
  const supplement=s.cards.find(c=>c.ownerPlayerId===actor && c.instanceId!==source && c.definitionId!==LUCK_PROVIDER && ['hand','deck'].includes(c.zone) && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack');
  expect(supplement).toBeDefined();
  supplement!.zone='hand'; supplement!.visibility={scope:'owner_only',ownerPlayerId:actor};
  if(skipMove)send(m, actor, { type: 'skip_normal_move' });
  send(m, actor, { type: 'stage_attack_card', cardInstanceId: source, faceDown: false });
  const dark = m.getPlayerView(actor).legalActions.find(a => a.type === 'stage_attack_card' && a.faceDown &&
    a.cardInstanceId===supplement!.instanceId);
  expect(dark).toBeDefined();
  send(m, actor, dark! as AbilityCommand);
  send(m, actor, { type: 'confirm_staged_attack' });
  drain(m);
  expect(s.abilityRuntime!.attackPlayFacts?.filter(f => f.instanceId === source && f.playerId === actor &&
    f.round === s.round.roundNumber && !f.faceDown)).toHaveLength(1);
}

function prepare(scope: string, fixed: number) {
  const auth={persistenceSecret:'howl-native-x-fixture',persistenceScope:scope};
  const m=createPostOpeningSession({ ...auth, seed:20261230, preserveRosterOrder:true, randomizeInitialSeats:false,
    startingMasterIds:['master.kayneth','master.maiya','master.kiritsugu','master.shinji','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans });
  const s=m.state;
  const internal=m as unknown as {resolveBattlePhase():void;discardRoundAttackAreaCards():void;startRound(round:number):void};
  // Establish one actual earlier battlefield win and take the printed native
  // pilgrim reward. No luck instance, stored X, or final power is fabricated.
  board(m,1,'p1');
  drawFixture(m,'p1',LUCK_PROVIDER);
  const initial=drawFixture(m,'p1','card.carda4');
  nativePlay(m,'p1',initial);
  s.round.activePhase='battle'; internal.resolveBattlePhase();
  drain(m,true);
  expect(m.battleHistory.some(b=>b.winnerPlayerIds.includes('p1'))).toBe(true);
  const luck=s.cards.find(c=>c.ownerPlayerId==='p1' && c.definitionId==='card.luck' && c.zone==='deck');
  expect(luck).toBeDefined();
  expect(s.abilityRuntime!.events.some(e=>e.type==='card_created' && e.abilityId===LUCK_ABILITY && e.cardInstanceId===luck!.instanceId)).toBe(true);
  s.round.activePhase='round_end'; internal.discardRoundAttackAreaCards();
  internal.startRound(2); drain(m);
  board(m,2,'p1');
  const luckId=drawFixture(m,'p1','card.luck');
  nativePlay(m,'p1',luckId);
  s.round.activePhase='round_end'; internal.discardRoundAttackAreaCards();
  expect(s.cards.find(c=>c.instanceId===luckId)?.zone).toBe('discard');
  internal.startRound(3); drain(m);
  board(m,3,'p1');
  const x=physical(m,'p1',CASTORIA).instanceId;
  nativePlay(m,'p1',x);
  expect(s.abilityRuntime!.revealedServants).toContain('p1');
  const fixedDef = fixed===3?'card.cardb2':fixed===5?'card.cardq4':'servant.drake.skill.sc-drake-2';
  const y=fixed===13?physical(m,'p2',fixedDef).instanceId:drawFixture(m,'p2',fixedDef);
  nativePlay(m,'p2',y);
  expect(s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='discard'&&['card.luck','basic.luck'].includes(c.definitionId))).toHaveLength(1);
  expect(calculateCardPower(s,x,0,'shinto').value).toBe(5);
  expect(calculateCardPower(s,y,0,'shinto').value).toBe(fixed);
  const before=projectCurrentPlayerPowerBreakdowns(s,['p1','p2']);
  // Actual event-pool placement entry point, not a fake modifier or power.
  if(!s.eventDeck.includes(HOWL))s.eventDeck.unshift(HOWL);
  const token=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(r=>r.eventCardId===HOWL);
  expect(token).toBeDefined();
  moveEventRuleCandidates(s,s.abilityRuntime!.pack,[token!.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  expect(s.eventPlacements.some(p=>p.eventCardId===HOWL && p.visibility.scope==='public' && p.locationId==='shinto')).toBe(true);
  return {m,s,x,y,before};
}

it.each(cases)('native Castoria variable printed power vs fixed attack (%s)',(scope,fixed,expectedX,expectedFixed)=>{
  const {s,x,y,before}=prepare(scope,fixed);
  const actual=[calculateCardPower(s,x,0,'shinto').value,calculateCardPower(s,y,0,'shinto').value];
  expect(actual,`Howl must rank printed X=5 against fixed ${fixed}, not exclude it`).toEqual([expectedX,expectedFixed]);
  const rows=projectCurrentPlayerPowerBreakdowns(s,['p1','p2']);
  expect(rows.p1!.effectivePower-before.p1!.effectivePower).toBe(expectedX-5);
  expect(rows.p2!.effectivePower-before.p2!.effectivePower).toBe(expectedFixed-fixed);
  expect(unmodifiedPrintedAttackRank(s,s.cards.find(c=>c.instanceId===x)!)).toBe(5);
  const result=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults.at(-1);
  expect(result?.participantBreakdowns.find(p=>p.playerId==='p1')?.effectivePower).toBe(rows.p1!.effectivePower);
  expect(result?.participantBreakdowns.find(p=>p.playerId==='p2')?.effectivePower).toBe(rows.p2!.effectivePower);
  if(scope==='higher X'){
    // Bounded zone/source transitions: use the very Luck instance earned and
    // discarded by actual prior commands. X must track the current discard,
    // and never freeze its old value for the event's rank.
    const luck=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.luck'&&c.zone==='discard')!;
    luck.zone='deck'; luck.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    expect(calculateCardPower(s,x,0,'shinto').value).toBe(0);
    expect(calculateCardPower(s,y,0,'shinto').value).toBe(6);
    luck.zone='discard'; luck.visibility={scope:'public'};
    expect(calculateCardPower(s,x,0,'shinto').value).toBe(10);
    const src=s.cards.find(c=>c.instanceId===x)!;
    src.zone='skill'; s.abilityRuntime!.cardState[x]!.active=false;
    expect(calculateCardPower(s,y,0,'shinto').value).toBe(6);
    src.zone='attack_area'; s.abilityRuntime!.cardState[x]!.active=true;
  }
  const placed=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_battlefield']).find(p=>p.eventCardId===HOWL)!;
  moveEventRuleCandidates(s,s.abilityRuntime!.pack,[placed.token],'event_discard');
  expect([calculateCardPower(s,x,0,'shinto').value,calculateCardPower(s,y,0,'shinto').value]).toEqual([5,fixed]);
});
it('native Drake movement printed X competes independently across signed restore and event removal',()=>{
  const auth={persistenceSecret:'howl-native-x-fixture',persistenceScope:'drake-signed'};
  const m=createPostOpeningSession({ ...auth,seed:20261230,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.kayneth','master.maiya','master.kiritsugu','master.shinji','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans });
  const s=m.state; board(m,1,'p1');
  const fixed=drawFixture(m,'p1','card.carda2');
  nativePlay(m,'p1',fixed);
  const drake=s.players.find(p=>p.id==='p2')!;
  drake.locationId='magic_workshop'; s.round.prioritySeat=drake.seat;
  const movement=m.getPlayerView('p2').legalActions.find(a=>a.type==='normal_move' && a.locationId==='shinto');
  expect(movement).toBeDefined();
  send(m,'p2',movement! as AbilityCommand);
  expect(s.abilityRuntime!.movementDistanceThisRound.p2).toBe(2);
  const x=physical(m,'p2','servant.drake.skill.sc-drake-3').instanceId;
  nativePlay(m,'p2',x,false);
  expect(calculateCardPower(s,x,0,'shinto').value).toBe(8);
  expect(calculateCardPower(s,fixed,0,'shinto').value).toBe(3);
  if(!s.eventDeck.includes(HOWL))s.eventDeck.unshift(HOWL);
  const token=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(r=>r.eventCardId===HOWL)!;
  moveEventRuleCandidates(s,s.abilityRuntime!.pack,[token.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth,true,'parsed_http_json');
  expect([calculateCardPower(restored.state,x,0,'shinto').value,calculateCardPower(restored.state,fixed,0,'shinto').value]).toEqual([16,3]);
  const placed=listEventRuleCandidates(restored.state,restored.state.abilityRuntime!.pack,['event_battlefield']).find(r=>r.eventCardId===HOWL)!;
  moveEventRuleCandidates(restored.state,restored.state.abilityRuntime!.pack,[placed.token],'event_discard');
  expect([calculateCardPower(restored.state,x,0,'shinto').value,calculateCardPower(restored.state,fixed,0,'shinto').value]).toEqual([8,3]);
});
it('native Tristan stores its original on-play X, ties a fixed 2, and drops out when it closes',()=>{
  const auth={persistenceSecret:'howl-native-x-fixture',persistenceScope:'tristan-native'};
  const m=createPostOpeningSession({ ...auth,seed:20261230,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.kayneth','master.maiya','master.kiritsugu','master.shinji','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.tristan','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans });
  const s=m.state; board(m,1,'p1');
  const x=physical(m,'p1','servant.tristan.skill.sc-tristan-2').instanceId;
  nativePlay(m,'p1',x);
  expect(s.abilityRuntime!.cardState[x]?.values?.memory).toBe(2);
  const fixed=drawFixture(m,'p2','card.cardb1');
  nativePlay(m,'p2',fixed);
  expect(calculateCardPower(s,x,0,'shinto').value).toBe(2);
  expect(calculateCardPower(s,fixed,0,'shinto').value).toBe(2);
  if(!s.eventDeck.includes(HOWL))s.eventDeck.unshift(HOWL);
  const token=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(r=>r.eventCardId===HOWL)!;
  moveEventRuleCandidates(s,s.abilityRuntime!.pack,[token.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  expect([calculateCardPower(s,x,0,'shinto').value,calculateCardPower(s,fixed,0,'shinto').value]).toEqual([4,4]);
  // The original stored number is still 2 despite an independent current
  // adjustment and a later discard-zone change.
  s.abilityRuntime!.cardState[x]!.permanentPowerBonus=7;
  expect(unmodifiedPrintedAttackRank(s,s.cards.find(c=>c.instanceId===x)!)).toBe(2);
  expect(calculateCardPower(s,x,0,'shinto').value).toBe(11);
  expect(calculateCardPower(s,fixed,0,'shinto').value).toBe(4);
  advanceAbilityPhase(s,'battle');
  const choice=s.abilityRuntime!.pendingDecision;
  expect(choice).toMatchObject({controllerId:'p1',context:{sourceCardId:x,abilityId:'sc-tristan-2.upkeep'}});
  expect(choice!.candidates).toContain('close');
  send(m,'p1',{type:'choose_target',decisionId:choice!.id,selectedIds:['close']});
  drain(m);
  const src=s.cards.find(c=>c.instanceId===x)!;
  expect(src.zone).toBe('skill');
  expect(s.abilityRuntime!.cardState[x]!.active).toBe(false);
  expect(unmodifiedPrintedAttackRank(s,src)).toBeUndefined();
  expect(calculateCardPower(s,fixed,0,'shinto').value).toBe(4);
});

it('reads each production X formula from its exact unmodified state input, not current power',()=>{
  // Formula-state matrix only; native play/lifecycle is separately covered
  // above for Castoria, Drake and Tristan. No altered printed definitions.
  const m=createPostOpeningSession({seed:20261230,preserveRosterOrder:true,randomizeInitialSeats:false,
    startingMasterIds:['master.kayneth','master.maiya','master.kiritsugu','master.shinji','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    eventPoolId:'event-set.witch_on_the_holy_night',humanPlayerIds:humans });
  const s=m.state, r=s.abilityRuntime!;
  s.round.roundNumber=4;
  const definitions=[
    ['master.chaos.skill.s16',8], [CASTORIA,5], ['servant.drake.skill.sc-drake-3',12],
    ['servant.muramasa.skill.sc-muramasa-1',7], ['servant.oberon.skill.sc-oberon-2',2],
    ['servant.tristan.skill.sc-tristan-2',6], ['servant.andersen.skill.sc-andersen-2',3], ['servant.amakusa.skill.sc-amakusa-2',4],
  ] as const;
  s.cards=[]; r.cardState={};
  const p=s.players.find(p=>p.id==='p1')!; p.vp=11;
  r.movementDistanceThisRound.p1=3;
  (r.structuredPlayerFlagsByPlayer??={}).p1={muramasa_tameshigiri_power:7};
  s.cards.push({instanceId:'formula-luck',definitionId:'card.luck',ownerPlayerId:p.id,controllerPlayerId:p.id,zone:'discard',visibility:{scope:'public'}});
  for(const [definitionId,expected] of definitions){
    const id='rank-fixture:'+definitionId;
    const c={instanceId:id,definitionId,ownerPlayerId:p.id,controllerPlayerId:p.id,zone:'attack_area' as const,visibility:{scope:'public' as const}};
    s.cards.push(c);
    r.cardState[id]={active:true,faceDown:false,playedRound:4,permanentPowerBonus:50,
      values:{'chaos.beast999-power':8,memory:6,removed_event_power:4}};
    (r.firstActivationRoundByCard??={})[id]=2;
    expect(unmodifiedPrintedAttackRank(s,c),definitionId).toBe(expected);
    if(definitionId==='servant.tristan.skill.sc-tristan-2'){
      r.cardState[id]!.values!.memory=Number.NaN;
      expect(()=>unmodifiedPrintedAttackRank(s,c)).toThrow('Stored card value must be finite');
    }
    if(definitionId==='master.chaos.skill.s16'||definitionId==='servant.amakusa.skill.sc-amakusa-2'){
      delete r.cardState[id]!.values;
      expect(unmodifiedPrintedAttackRank(s,c),'uninitialized stored X').toBeUndefined();
      r.cardState[id]!.values={'chaos.beast999-power':0,removed_event_power:0};
      expect(unmodifiedPrintedAttackRank(s,c),'committed zero is a legitimate rank').toBe(0);
    }
  }
  // Exact 999 stored-power ranking, independent from the native beast setup:
  // a positive committed X outranks printed 5, a real zero does not, and an
  // uninitialized source must not prevent the other card from being ranked.
  const beast=s.cards.find(c=>c.definitionId==='master.chaos.skill.s16')!;
  const fixedCard={instanceId:'rank-fixed-five',definitionId:'basic.strength.5',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'attack_area' as const,visibility:{scope:'public' as const}};
  s.cards=[beast,fixedCard]; r.ongoingEffects=[];
  r.cardState[fixedCard.instanceId]={active:true,faceDown:false,playedRound:4};
  r.cardState[beast.instanceId]!.values={'chaos.beast999-power':8};
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const player of s.players)player.locationId=['p1','p2'].includes(player.id)?'shinto':'magic_workshop';
  const base=calculateCardPower(s,beast.instanceId,0,'shinto').value;
  expect(unmodifiedPrintedAttackRank(s,beast)).toBe(8);
  expect(calculateCardPower(s,fixedCard.instanceId,0,'shinto').value).toBe(5);
  if(!s.eventDeck.includes(HOWL))s.eventDeck.unshift(HOWL);
  const token=listEventRuleCandidates(s,r.pack,['event_deck']).find(row=>row.eventCardId===HOWL)!;
  moveEventRuleCandidates(s,r.pack,[token.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
  expect(calculateCardPower(s,beast.instanceId,0,'shinto').value).toBe(base+8);
  expect(calculateCardPower(s,fixedCard.instanceId,0,'shinto').value).toBe(5);
  r.cardState[beast.instanceId]!.values={'chaos.beast999-power':0};
  expect(unmodifiedPrintedAttackRank(s,beast)).toBe(0);
  expect(calculateCardPower(s,fixedCard.instanceId,0,'shinto').value).toBe(10);
  delete r.cardState[beast.instanceId]!.values;
  expect(unmodifiedPrintedAttackRank(s,beast)).toBeUndefined();
  expect(calculateCardPower(s,fixedCard.instanceId,0,'shinto').value).toBe(10);
});