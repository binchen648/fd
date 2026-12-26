import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { simulateSeededMatch } from '../../src/tools/simulate';
import { stepGameLoop } from '../../src/core/game-loop';
import { advanceAbilityPhase, dispatchAbilityCommand, getLegalActions, initializeAbilityRuntime } from '../../src/ability/interpreter';
import { assertExecutableCardPack } from '../../src/ability/executable-card-pack';
import { ALTERA, ALTERA_PLACEMENT, ALTERA_SWORD, ALTERA_TEAR } from '../../src/ability/altera-tear';
import { FUJINO_INJURY_SOURCE, fujinoInjuryKey } from '../../src/ability/fujino-injury-draw';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { grantMana } from '../../src/core/rule-overrides';
import { situationById } from '../../src/core/match-situations';
import { markBorrowedEvent, readPhysicalEventDeck, writePhysicalEventDeck } from '../../src/ability/borrowed-event-identity';
import { matchReveal } from '../../src/ability/chaldeas-reveal';

const library = JSON.parse(
  readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json', import.meta.url), 'utf8'),
);
const pack: unknown = library.rules;
assertExecutableCardPack(pack, library);

describe('PR 3: core/game-loop.ts phase entry preserves prior phase for advanceAbilityPhase hooks', () => {
  it('triggers Altera Tear battle-start orbital strike when stepGameLoop transitions action -> battle', () => {
    const s = createSeededGameState({ activeSeats: [1, 2] });
    initializeAbilityRuntime(s, pack, { seed: 301 });
    s.round.roundNumber = 2;
    s.round.activePhase = 'action';
    s.players[0]!.servantCardId = ALTERA;
    s.players[0]!.locationId = 'miyama_town';
    s.players[1]!.locationId = 'miyama_town';
    s.cards.push(
      {
        instanceId: 'p1-sword',
        definitionId: ALTERA_SWORD,
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'skill',
        visibility: { scope: 'public' },
      },
      {
        instanceId: 'p1-tear',
        definitionId: ALTERA_TEAR,
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'field',
        visibility: { scope: 'public' },
      },
    );
    s.abilityRuntime!.cardState['p1-tear'] = {
      active: true,
      faceDown: false,
      playedRound: 1,
      boardLocationId: 'miyama_town',
    };
    s.abilityRuntime!.events.push({
      type: 'card_placed',
      playerId: 'p1',
      sourceCardId: 'p1-sword',
      abilityId: ALTERA_PLACEMENT,
      cardInstanceId: 'p1-tear',
      toZone: 'field',
      details: { round: '1', locationId: 'miyama_town' },
    });

    const result = stepGameLoop(s);
    expect(result.transition).toMatchObject({ from: 'action', to: 'battle' });
    expect(result.nextState.round.activePhase).toBe('battle');
    expect(result.nextState.cards.find((c) => c.instanceId === 'p1-tear')?.zone).toBe('attack_area');
    expect(
      result.nextState.abilityRuntime!.events.filter(
        (e) => e.type === 'altera_orbital_strike_entered' && e.cardInstanceId === 'p1-tear' && e.details?.round === '2',
      ),
    ).toHaveLength(1);
  });

  it('triggers Fujino head injury discard once when stepGameLoop transitions advance -> action', () => {
    const s = createSeededGameState({ activeSeats: [1, 2] });
    initializeAbilityRuntime(s, pack, { seed: 302 });
    s.round.roundNumber = 2;
    s.round.activePhase = 'advance';
    s.eventPlacements = [];
    s.players[0]!.masterCardId = 'master.fujino';
    s.players[0]!.locationId = 'miyama_town';
    s.players[1]!.locationId = 'shinto';

    // Keep only our single known hand card so random head-injury discard deterministically hits it
    s.cards = s.cards.filter((c) => !(c.ownerPlayerId === 'p1' && c.zone === 'hand'));
    s.cards.push(
      {
        instanceId: 'p1-fujino-s1a',
        definitionId: FUJINO_INJURY_SOURCE,
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'skill',
        visibility: { scope: 'public' },
      },
      {
        instanceId: 'p1-hand-card',
        definitionId: 'card.cardq3',
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'hand',
        visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
      },
    );
    s.abilityRuntime!.cardState['p1-fujino-s1a'] = { active: true, faceDown: false, playedRound: 1 };
    s.abilityRuntime!.abilityUsage[fujinoInjuryKey('p1', 'acquired')] = 1;

    const result = stepGameLoop(s);
    expect(result.transition).toMatchObject({ from: 'advance', to: 'action' });
    expect(result.nextState.round.activePhase).toBe('action');
    expect(result.nextState.abilityRuntime!.abilityUsage['fujino-head-action:p1']).toBe(2);
    expect(result.nextState.abilityRuntime!.abilityUsage['action-reveal-settled']).toBe(2);
    expect(result.nextState.cards.find((c) => c.instanceId === 'p1-hand-card')?.zone).toBe('discard');
    expect(
      result.nextState.abilityRuntime!.events.filter((e) => e.type === 'injury_random_discard' && e.playerId === 'p1'),
    ).toHaveLength(1);

    // Idempotency: re-invoking action_reveal_settle in the same round must not discard a second card
    result.nextState.cards.push({
      instanceId: 'p1-hand-card-2',
      definitionId: 'card.cardq3',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'hand',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    });
    advanceAbilityPhase(result.nextState, 'action', 2, undefined, 'action_reveal_settle');
    expect(result.nextState.cards.find((c) => c.instanceId === 'p1-hand-card-2')?.zone).toBe('hand');
    expect(
      result.nextState.abilityRuntime!.events.filter((e) => e.type === 'injury_random_discard' && e.playerId === 'p1'),
    ).toHaveLength(1);
  });

  it('uses advance_entry when transitioning preparation -> advance to establish starting prioritySeat', () => {
    const s = createSeededGameState({ activeSeats: [1, 2] });
    initializeAbilityRuntime(s, pack, { seed: 303 });
    s.round.roundNumber = 1;
    s.round.activePhase = 'preparation';
    s.round.startingSeat = 2;
    s.round.prioritySeat = 1;

    const result = stepGameLoop(s);
    expect(result.transition).toMatchObject({ from: 'preparation', to: 'advance' });
    expect(result.nextState.round.activePhase).toBe('advance');
    expect(result.nextState.round.prioritySeat).toBe(2);
  });
});

const winter='event.witch_on_the_holy_night.winter_morning';
function injuredRoundStart(withChaldeas=false){
  const s=createSeededGameState({activeSeats:[1,2]});
  initializeAbilityRuntime(s,pack,{seed:304});
  s.round={roundNumber:1,activePhase:'round_end',prioritySeat:1,startingSeat:1};
  s.eventPlacements=[];
  s.players[0]!.masterCardId='master.fujino';s.players[0]!.mana=3;
  s.players[0]!.locationId='shinto';s.players[1]!.locationId='miyama_town';
  s.cards=s.cards.filter(c=>!(c.ownerPlayerId==='p1'&&c.zone==='hand'));
  const injury='p1-fujino-s1a';
  s.cards.push({instanceId:injury,definitionId:FUJINO_INJURY_SOURCE,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'public'}},
    {instanceId:'p1-hand-card',definitionId:'card.cardq3',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  s.abilityRuntime!.cardState[injury]={active:true,faceDown:false,playedRound:1};
  s.abilityRuntime!.abilityUsage[fujinoInjuryKey('p1','acquired')]=1;
  if(withChaldeas){
    s.players[1]!.masterCardId='master.olga-marie';
    const chaldeas='p2-chaldeas';
    s.cards.push({instanceId:chaldeas,definitionId:'master.olga-marie.skill.chaldeas',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'skill',visibility:{scope:'public'}});
    s.abilityRuntime!.cardState[chaldeas]={active:false,faceDown:false,playedRound:0};
    s.eventDeck=['event.witch_on_the_holy_night.clock_tower'];
  }
  const opened=stepGameLoop(s,{eventDraws:[{locationId:'shinto',eventCardId:winter,victoryPoints:2}]}).nextState;
  expect(opened.eventPlacements.find(p=>p.eventCardId===winter)?.visibility.scope).toBe('hidden_until_trigger');
  const prep=stepGameLoop(opened).nextState;
  const advance=stepGameLoop(prep).nextState;
  advance.players[0]!.locationId='shinto';advance.players[1]!.locationId='miyama_town';
  return advance;
}
const injuries=(s:ReturnType<typeof injuredRoundStart>)=>s.abilityRuntime!.events.filter(e=>e.type==='injury_random_discard');
const hand=(s:ReturnType<typeof injuredRoundStart>)=>s.cards.find(c=>c.instanceId==='p1-hand-card')?.zone;

it('preserves new-round actual situation mana ledger and cap after old-round cleanup',()=>{
  const s=createSeededGameState({activeSeats:[1,2]});
  initializeAbilityRuntime(s,pack,{seed:305});
  s.round={roundNumber:1,activePhase:'round_end',prioritySeat:1};
  s.eventPlacements=[];s.players[0]!.mana=1;
  s.ruleOverrides={...s.ruleOverrides,roundTotalManaGainCapByPlayer:{p1:{regular:2,climax:4}}};
  const situation=situationById.get('situation.turning_point')!;
  const opened=stepGameLoop(s,{situationCard:{cardId:situation.id,sharedManaReward:situation.mana}}).nextState;
  expect(opened.round).toMatchObject({roundNumber:2,activePhase:'round_start'});
  expect(opened.players[0]!.mana).toBe(3);
  expect(opened.abilityRuntime!.manaGainedThisRound).toMatchObject({round:2,byPlayer:{p1:2}});
  expect(opened.abilityRuntime!.events.filter(e=>e.type==='board_mana_granted'&&e.playerId==='p1'&&e.roundNumber===2)).toHaveLength(1);
  expect(grantMana(opened,'p1',2,{source:'generic'}).actualAmount).toBe(0);
  expect(opened.players[0]!.mana).toBe(3);
});

it('reveals the actual hidden Shinto event before the action opening and gives its mana and head injury once',()=>{
  const s=injuredRoundStart();
  const opened=stepGameLoop(s).nextState;
  expect(opened.round.activePhase).toBe('action');
  expect(opened.eventPlacements.find(p=>p.eventCardId===winter)?.visibility.scope).toBe('public');
  expect(opened.abilityRuntime!.abilityUsage['action-reveal-settled']).toBe(2);
  expect(opened.players[0]!.mana).toBe(5);
  expect(hand(opened)).toBe('discard');
  expect(injuries(opened)).toHaveLength(1);
  expect(stepGameLoop(opened).nextState.round.activePhase).toBe('battle');
});

it('pauses core action entry for the genuine Chaldeas reveal response, then resumes only the same unsettled entry',()=>{
  const s=injuredRoundStart(true);
  const opened=stepGameLoop(s).nextState;
  expect(opened.round.activePhase).toBe('action');
  expect(matchReveal(opened)?.originalId).toBe(winter);
  expect(opened.eventPlacements.find(p=>p.eventCardId===winter)?.visibility.scope).toBe('hidden_until_trigger');
  expect(opened.abilityRuntime!.abilityUsage['action-reveal-settled']).not.toBe(2);
  expect(hand(opened)).toBe('hand');
  expect(injuries(opened)).toHaveLength(0);
  expect(stepGameLoop(opened).nextState).toBe(opened);
  const decline=getLegalActions(opened,'p2').find(a=>a.type==='decline_this_window')!;
  expect(decline).toBeDefined();
  expect(dispatchAbilityCommand(opened,'p2',decline).ok).toBe(true);
  const resumed=stepGameLoop(opened,{action:{type:'move',playerId:'p1',to:'recon',movementKind:'effect'}}).nextState;
  expect(resumed.players[0]!.locationId).toBe('shinto');
  expect(resumed.round.activePhase).toBe('action');
  expect(matchReveal(resumed)).toBeUndefined();
  expect(resumed.eventPlacements.find(p=>p.eventCardId===winter)?.visibility.scope).toBe('public');
  expect(resumed.abilityRuntime!.abilityUsage['action-reveal-settled']).toBe(2);
  expect(resumed.players[0]!.mana).toBe(5);
  expect(hand(resumed)).toBe('discard');
  expect(injuries(resumed)).toHaveLength(1);
  expect(stepGameLoop(resumed).nextState.round.activePhase).toBe('battle');
});
it('stops the offline simulation at a real reveal decision and resumes after decline',()=>{
  const opened=simulateSeededMatch({seed:'reveal',initialState:injuredRoundStart(true),steps:[{type:'step_phase'},{type:'apply_scoring'}]});
  expect(opened.frames).toHaveLength(1);
  expect(opened.frames[0]?.pauseReason).toBe('action_reveal');
  const decline=getLegalActions(opened.finalState,'p2').find(a=>a.type==='decline_this_window')!;
  expect(dispatchAbilityCommand(opened.finalState,'p2',decline).ok).toBe(true);
  const resumed=simulateSeededMatch({seed:'reveal',initialState:opened.finalState,steps:[{type:'step_phase'}]});
  expect(resumed.finalState.round.activePhase).toBe('action');
  expect(injuries(resumed.finalState)).toHaveLength(1);
});

it.each(['same','different-move','different-play'] as const)('returns the actual paid movement and resumes without repeating the action (%s)',(retry)=>{
  const s=createSeededGameState({activeSeats:[1,2]});initializeAbilityRuntime(s,pack,{seed:307});
  s.round={roundNumber:2,activePhase:'action',prioritySeat:1};
  s.players[0]!.servantCardId='servant.jaguarman';s.players[0]!.locationId='magic_workshop';s.players[0]!.mana=20;
  s.players[1]!.locationId='shinto';
  const id='p1-servant.jaguarman.skill.sc-jaguarman-2';s.cards.push({instanceId:id,definitionId:'servant.jaguarman.skill.sc-jaguarman-2',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
  s.abilityRuntime!.cardState[id]={active:false,faceDown:false,playedRound:0};
  const input={action:{type:'move' as const,playerId:'p1',to:'recon' as const,movementKind:'normal' as const}};
  const moved=stepGameLoop(s,input);
  expect(moved.transition).toEqual({from:'action',to:'action'});
  expect(moved.pauseReason).toBe('ability_resolution');
  expect(moved.nextState.players[0]!.locationId).toBe('recon');
  const paid=moved.nextState.players[0]!.mana;
  expect(paid).toBeLessThan(20);
  const movementCount=(state:typeof s)=>state.log.filter(e=>e.type==='movement').length;
  const count=movementCount(moved.nextState);
  const decline=getLegalActions(moved.nextState,'p1').find(a=>a.type==='decline_this_window')!;
  expect(decline).toBeDefined();
  expect(dispatchAbilityCommand(moved.nextState,'p1',decline).ok).toBe(true);
  const retryInput=retry==='same'?input:retry==='different-move'
    ? {action:{type:'move' as const,playerId:'p1',to:'miyama_town' as const,movementKind:'effect' as const}}
    : {action:{type:'play' as const,playerId:'p1',cardInstanceIds:['forged-card'],revealedCardInstanceIds:[]}};
  // Continuation must only enter battle, not execute the newly supplied action.
  const resumed=stepGameLoop(moved.nextState,retryInput);
  expect(resumed.nextState.round.activePhase).toBe('battle');
  expect(resumed.nextState.players[0]!.locationId).toBe('recon');
  expect(resumed.nextState.players[0]!.mana).toBe(paid);
  expect(movementCount(resumed.nextState)).toBe(count);
});
it('retires prior round color tokens and settles the new round-start hook only once',()=>{
  const s=createSeededGameState({activeSeats:[1,2]});initializeAbilityRuntime(s,pack,{seed:308});
  s.round={roundNumber:1,activePhase:'round_end',prioritySeat:1};
  // Bounded already-committed Hokusai token: its legitimate activation/restore is exercised in the Hokusai runtime suite.
  s.currentSituationColorToken='力量';
  s.eventPlacements=[];
  const opened=stepGameLoop(s,{eventDraws:[]}).nextState;
  expect(opened.currentSituationColorToken).toBeUndefined();
  expect(opened.abilityRuntime!.abilityUsage['round-start-settled']).toBe(2);
  const before=opened.abilityRuntime!.revision;
  const events=opened.abilityRuntime!.events.length;
  advanceAbilityPhase(opened,'round_start',2,undefined,'round_start_settle');
  expect(opened.abilityRuntime!.revision).toBe(before);
  expect(opened.abilityRuntime!.events.length).toBe(events);
  expect(stepGameLoop(opened).nextState.round.activePhase).toBe('preparation');
});
it('actually swaps Chaldeas with a legitimate deck-bottom Clock Tower before any action opening hook',()=>{
  const s=injuredRoundStart(true);
  const opened=stepGameLoop(s).nextState;
  const bottom='event.witch_on_the_holy_night.clock_tower';
  expect(pack.eventCatalog?.[bottom]?.printedReward).toBe(3);
  expect(matchReveal(opened)?.bottomId).toBe(bottom);
  const swap=getLegalActions(opened,'p2').find(a=>a.type==='resolve_response'&&a.abilityId==='chaldeas.swap-before-resolve')!;
  expect(swap).toBeDefined();
  expect(dispatchAbilityCommand(opened,'p2',swap).ok).toBe(true);
  expect(opened.eventDeck?.at(-1)).toBe(winter);
  const resumed=stepGameLoop(opened,{eventDraws:[{eventCardId:winter,locationId:'shinto'}]}).nextState;
  expect(resumed.round.activePhase).toBe('action');
  expect(resumed.eventPlacements.find(p=>p.locationId==='shinto')).toMatchObject({eventCardId:bottom,victoryPoints:3,visibility:{scope:'public'}});
  expect(matchReveal(resumed)).toBeUndefined();
  expect(resumed.players[0]!.mana).toBe(3);
  expect(injuries(resumed)).toHaveLength(1);
});
it.each(['ordinary','borrowed-bottom','borrowed-placement'] as const)('keeps physical same-definition reveal identities distinct (%s)',(kind)=>{
  const s=injuredRoundStart(true);
  const placement=s.eventPlacements.find(p=>p.locationId==='shinto')!;
  const borrowedId='event-rule-physical-borrowed';
  // Bounded existing borrowed occurrence, created using the same public identity writer as Proper Human History.
  // The subsequent swap and reveal are the actual native response and core entry; no natural borrow chain is claimed.
  if(kind!=='ordinary')markBorrowedEvent(s,borrowedId);
  if(kind==='borrowed-placement')placement.ruleInstanceId=borrowedId;
  writePhysicalEventDeck(s,[{eventCardId:winter,...(kind==='borrowed-bottom'?{ruleInstanceId:borrowedId}:{})}]);
  const opened=stepGameLoop(s).nextState;
  const swap=getLegalActions(opened,'p2').find(a=>a.type==='resolve_response'&&a.abilityId==='chaldeas.swap-before-resolve')!;
  expect(swap).toBeDefined();
  expect(dispatchAbilityCommand(opened,'p2',swap).ok).toBe(true);
  const resumed=stepGameLoop(opened).nextState;
  const visible=resumed.eventPlacements.find(p=>p.locationId==='shinto')!;
  expect(visible).toMatchObject({eventCardId:winter,visibility:{scope:'public'}});
  const deck=readPhysicalEventDeck(resumed);
  expect(deck).toHaveLength(1);
  expect(deck[0]?.eventCardId).toBe(winter);
  if(kind==='borrowed-bottom'){
    expect(visible.ruleInstanceId).toBe(borrowedId);
    expect(deck[0]?.ruleInstanceId).toBeUndefined();
  }else if(kind==='borrowed-placement'){
    expect(visible.ruleInstanceId).toBeDefined();
    expect(visible.ruleInstanceId).not.toBe(borrowedId);
    expect(deck[0]?.ruleInstanceId).toBe(borrowedId);
  }else{
    expect(visible.ruleInstanceId).toBeDefined();
    expect(deck[0]?.ruleInstanceId).toBeUndefined();
  }
  expect(injuries(resumed)).toHaveLength(1);
});