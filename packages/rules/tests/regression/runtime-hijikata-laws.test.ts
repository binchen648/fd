import { describe, expect, it } from 'vitest';
import { dispatchAbilityCommand, getLegalActions, initializeAbilityRuntime, initializeActionTurns, processAbilityEvent, projectAbilityState } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { GameState } from '../../src/schema/game';

const ownerId = 'servant.hijikata';
const s2 = 'servant.hijikata.skill.sc-hijikata-2';
const s3 = 'servant.hijikata.skill.sc-hijikata-3';
const berserker = 'card.x-berserker';
const playTiming = { phase: 'action', window: 'controller_play_card_window' };
const effect = { type: 'remove_source_and_replace_hand_with_cards', cardId: berserker, count: 2 };
const transformDef = 'fixture.law.alter-ego';
function fixture(hasSincerityMarker = true, gateHarmonyByMana = false) {
  const state = createSeededGameState({ activeSeats: [1, 2, 3] });
  const pack = loadAuthoringJson({ schemaVersion: 'fd-card-authoring-v1', id: 'fixture.hijikata.laws', name: 'CHM Hijikata law',
    cards: [
      { id: s2, name: '诚之旗', cardType: 'servant_skill', printedText: '【真名解放】法度：诚-被动：若你于战场打出暗置攻击，违背此法度。激烈行进-行动阶段：抽一张牌，打出两张手牌。以此法打出的【狂战士】魔力消耗-1。',
        cardFace: { typeLabel: '宝具', attributes: ['宝具'], cost: 3, basePower: 0 }, playTiming, abilities: hasSincerityMarker ? [{ id:'sc-hijikata-2.law-of-sincerity', kind:'passive', printedClause:'法度：诚-被动：若你于战场打出暗置攻击，违背此法度。', activation:{}, effects:[], execution:{mode:'automatic'} }] : [] },
      { id: s3, name: '局中法度', cardType: 'servant_skill', printedText: '法度：和-被动：当你控制两张不具有相同属性的基础攻击时，违背此法度。被动：当你违背法度时，将记载该法度的技能牌移除游戏并将所有手牌替换为两张游戏外的力量属性3/7的【狂战士】。此效果于土方岁三不会因任何方式失效。',
        cardFace: { typeLabel: '宝具', attributes: ['宝具'], cost: 0, basePower: 6 }, playTiming,
        abilities: [{ id: s3 + '.law-of-harmony', kind: 'forced_trigger', activation: { trigger: 'after_controller_action_turn_ended' },
          conditions: [{type:'source_card_in_zone',zone:'skill'},{type:'controller_has_two_distinct_attribute_basic_attacks'}, ...(gateHarmonyByMana ? [{type:'controller_mana_at_least',value:99}] : [])],
          effects: [effect], execution: { mode: 'automatic' } }] },
      { id: berserker, name: '狂战士', cardType: 'servant_deck_card', cardFace: { typeLabel:'力量',attributes:['力量'],cost:3,basePower:7 }, playTiming, abilities: [] },
      { id: transformDef, name: 'Alter Ego', cardType: 'servant_skill',
        cardFace: { typeLabel: '\u7279\u6b8a', attributes: ['\u7279\u6b8a'], cost: 0, basePower: 3 }, playTiming,
        abilities: [{ id: transformDef + '.transform', kind: 'optional_trigger',
          activation: { phase:'action', trigger:'on_card_played', requiresSourceState:'active' },
          responseWindow: { opens:'on_card_played' },
          effects: [{type:'transform_event_source_card'}, {type:'close_source_card'}], execution: {mode:'automatic'} }] },
      { id: transformDef + '.peer', name: 'Alter Ego', cardType: 'servant_skill',
        cardFace: { typeLabel: '\u7279\u6b8a', attributes: ['\u7279\u6b8a'], cost: 0, basePower: 3 }, playTiming,
        abilities: [{ id: transformDef + '.peer' + '.transform', kind: 'optional_trigger',
          activation: { phase:'action', trigger:'on_card_played', requiresSourceState:'active' },
          responseWindow: { opens:'on_card_played' },
          effects: [{type:'transform_event_source_card'}, {type:'close_source_card'}], execution: {mode:'automatic'} }] },
      { id: 'fixture.law.ordinary', name: '基础力量攻击', cardType: 'basic_attack',
        cardFace: { typeLabel:'力量', attributes:['力量'], cost:0, basePower:2 }, playTiming, abilities: [] },
      { id:'fixture.law.agility', name:'基础迅捷攻击', cardType:'basic_attack', cardFace:{typeLabel:'迅捷',attributes:['迅捷'],cost:0,basePower:2},playTiming,abilities:[] },
    ] });
  expect(pack.report).toEqual([]);
  for (const p of state.players) { p.locationId = 'miyama_town'; p.mana = 10; }
  state.players[0]!.servantCardId = ownerId;
  state.round.activePhase = 'action';
  state.round.prioritySeat = 1;
  const c = (instanceId: string, definitionId: string, zone: 'hand' | 'skill', player = 'p1') =>
    ({ instanceId, definitionId, zone, ownerPlayerId: player, controllerPlayerId: player,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: player } });
  state.cards = [
    c('flag', s2, 'skill'),
    c('harmony', s3, 'skill'),
    c('attack', 'fixture.law.ordinary', 'hand'),
    c('private-hand', 'fixture.law.ordinary', 'hand'),
    c('opponent-attack', 'fixture.law.ordinary', 'hand', 'p2'),
  ];
  initializeAbilityRuntime(state, pack, {seed:13});
  return state;
}
function play(state: GameState, faceDown: boolean, playerId = 'p1', cardId = 'attack') {
  const result = dispatchAbilityCommand(state, playerId, {type:'play_card',cardInstanceId:cardId,faceDown});
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}
const find = (s: GameState, id: string) => s.cards.find(card => card.instanceId === id);
describe('Hijikata law of sincerity on canonical committed plays', () => {
  it('removes the law source, not the Law of Harmony card, and privately replaces the remaining hand', () => {
    const s = fixture();
    play(s, true);
    expect(find(s,'attack')).toMatchObject({zone:'attack_area',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
    expect(find(s,'flag')).toMatchObject({zone:'removed_from_game',visibility:{scope:'public'}});
    expect(find(s,'harmony')?.zone).toBe('skill');
    expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
    expect(s.abilityRuntime!.cardExposureLedger?.filter(e=>e.scope==='public').map(e=>e.instanceId)).toEqual(['flag']);
    expect(find(s,'private-hand')).toMatchObject({zone:'removed_from_game',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
    const tokens = s.cards.filter(card=>card.ownerPlayerId==='p1'&&card.zone==='hand');
    expect(tokens.map(card=>[card.definitionId,card.generatedBy,card.visibility.scope])).toEqual([[berserker,'flag','owner_only'],[berserker,'flag','owner_only']]);
    const foe = projectAbilityState(s,'p2').cards;
    expect(foe.find(card=>card.instanceId==='private-hand')?.definitionId).toBeUndefined();
    expect(foe.find(card=>card.instanceId==='attack')?.definitionId).toBeUndefined();
    const snapshot = JSON.parse(JSON.stringify(s)) as GameState;
    play(snapshot,true,'p1',tokens[0]!.instanceId);
    expect(snapshot.abilityRuntime!.events.filter(e=>e.type==='law_violated_hand_replaced')).toHaveLength(1);
    expect(snapshot.cards.filter(card=>card.ownerPlayerId==='p1'&&card.zone==='hand')).toHaveLength(1);
  });
  it('does not punish draft staging or withdrawal; applies once when the dark attack batch commits', () => {
    const s = fixture();
    initializeActionTurns(s);
    expect(dispatchAbilityCommand(s,'p1',{type:'skip_normal_move'}).ok).toBe(true);
    const stage = {type:'stage_attack_card',cardInstanceId:'attack',faceDown:true} as const;
    expect(dispatchAbilityCommand(s,'p1',stage).ok).toBe(true);
    expect(find(s,'flag')?.zone).toBe('skill');
    expect(dispatchAbilityCommand(s,'p1',{type:'cancel_staged_attack'}).ok).toBe(true);
    expect(find(s,'flag')?.zone).toBe('skill');
    expect(dispatchAbilityCommand(s,'p1',stage).ok).toBe(true);
    expect(dispatchAbilityCommand(s,'p1',{type:'stage_attack_card',cardInstanceId:'private-hand',faceDown:false}).ok).toBe(true);
    expect(dispatchAbilityCommand(s,'p1',{type:'confirm_staged_attack'}).ok).toBe(true);
    expect(find(s,'flag')?.zone).toBe('removed_from_game');
    expect(s.abilityRuntime!.events.filter(e=>e.type==='law_violated_hand_replaced')).toHaveLength(1);
  });

  it('fails closed without a typed S2 marker, with ambiguous untagged sources, or for a synthesized hand copy', () => {
    const missing = fixture(false);
    play(missing, true);
    expect(find(missing,'flag')?.zone).toBe('skill');

    const duplicate = fixture();
    duplicate.cards.push({ ...find(duplicate,'flag')!, instanceId:'flag-copy', zone:'hand' });
    play(duplicate, true);
    expect(find(duplicate,'flag')?.zone).toBe('skill');
    expect(find(duplicate,'flag-copy')?.zone).toBe('hand');

    const handCopy = fixture();
    Object.assign(find(handCopy,'flag')!, { zone:'hand', generatedBy:'copy-effect' });
    play(handCopy,true);
    expect(find(handCopy,'flag')?.zone).toBe('hand');
    for (const state of [missing, duplicate, handCopy]) {
      expect(state.abilityRuntime!.events.filter(e=>e.type==='law_violated_hand_replaced')).toHaveLength(0);
    }
  });
  it('accepts the unique native flag moved to hand and exposes that passive only, without revealing True Name', () => {
    const state=fixture();
    find(state,'flag')!.zone='hand';
    state.cards.push({ ...find(state,'flag')!, instanceId:'copied-flag', generatedBy:'copy-effect' });
    play(state,true);
    expect(find(state,'flag')).toMatchObject({zone:'removed_from_game',visibility:{scope:'public'}});
    expect(find(state,'copied-flag')).toMatchObject({zone:'removed_from_game',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
    expect(state.abilityRuntime!.revealedServants).not.toContain('p1');
    expect(state.abilityRuntime!.cardExposureLedger?.filter(e=>e.scope==='public').map(e=>e.instanceId)).toEqual(['flag']);
    const foe=projectAbilityState(state,'p2').cards;
    for(const id of ['copied-flag','private-hand','attack']) {
      expect(foe.find(card=>card.instanceId===id)?.definitionId).toBeUndefined();
    }
    expect(state.abilityRuntime!.events.filter(e=>e.type==='law_violated_hand_replaced').map(e=>e.sourceCardId)).toEqual(['flag']);
  });
  it('accepts the unique real active attack source but not a closed or face-down attack source', () => {
    for (const active of [true,false]) {
      const state=fixture();
      find(state,'flag')!.zone='attack_area';
      state.abilityRuntime!.cardState.flag={active,faceDown:!active,playedRound:state.round.roundNumber};
      play(state,true);
      expect(find(state,'flag')?.zone).toBe(active?'removed_from_game':'attack_area');
    }
  });
  it('preserves the generic Law of Harmony path without new explicit exposure ledger behavior', () => {
    const state=fixture();
    const attack=find(state,'attack')!, other=find(state,'opponent-attack')!;
    for(const card of [attack,other]) {
      card.zone='attack_area'; card.ownerPlayerId='p1'; card.controllerPlayerId='p1';
      state.abilityRuntime!.cardState[card.instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
    }
    other.definitionId='fixture.law.agility';
    find(state,'harmony')!.visibility={scope:'public'};
    processAbilityEvent(state,{id:'harmony-end',type:'after_controller_action_turn_ended',playerId:'p1'});
    expect(find(state,'harmony')?.zone).toBe('removed_from_game');
    expect(find(state,'flag')?.zone).toBe('skill');
    expect(state.abilityRuntime!.cardExposureLedger?.find(e=>e.instanceId==='harmony')).toBeUndefined();
    expect(projectAbilityState(state,'p2').cards.find(c=>c.instanceId==='private-hand')?.definitionId).toBeUndefined();
  });
  it('settles Harmony immediately when two different active basic attacks are committed, once per authentic law source', () => {
    const state=fixture();
    find(state,'private-hand')!.definitionId='fixture.law.agility';
    state.cards.push({ ...find(state,'private-hand')!, instanceId:'hidden-spare' });
    play(state,false);
    expect(find(state,'harmony')?.zone).toBe('skill');
    play(state,false,'p1','private-hand');
    expect(find(state,'harmony')).toMatchObject({zone:'removed_from_game',visibility:{scope:'public'}});
    expect(find(state,'hidden-spare')).toMatchObject({zone:'removed_from_game',visibility:{scope:'owner_only'}});
    expect(find(state,'flag')?.zone).toBe('skill');
    const hand=state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand');
    expect(hand.map(c=>[c.definitionId,c.generatedBy])).toEqual([[berserker,'harmony'],[berserker,'harmony']]);
    expect(new Set(hand.map(c=>c.instanceId)).size).toBe(2);
    processAbilityEvent(state,{id:'same-turn-authored-harmony-fallback',type:'after_controller_action_turn_ended',playerId:'p1'});
    expect(state.abilityRuntime!.events.filter(e=>e.type==='law_violated_hand_replaced').map(e=>e.sourceCardId)).toEqual(['harmony']);
  });
  it('does not accelerate a near-match Harmony with an additional unmet authored condition', () => {
    const state=fixture(true,true);
    find(state,'private-hand')!.definitionId='fixture.law.agility';
    play(state,false); play(state,false,'p1','private-hand');
    expect(find(state,'harmony')).toMatchObject({zone:'skill',visibility:{scope:'owner_only'}});
    processAbilityEvent(state,{id:'near-match-harmony-end',type:'after_controller_action_turn_ended',playerId:'p1'});
    expect(find(state,'harmony')?.zone).toBe('skill');
    expect(state.abilityRuntime!.events.some(e=>e.type==='law_violated_hand_replaced')).toBe(false);
  });
  it.each([
    { attribute:'\u8fc5\u6377', competing:false, violated:true },
    { attribute:'\u529b\u91cf', competing:false, violated:false },
    { attribute:'\u8fc5\u6377', competing:true, violated:false },
  ])('checks Harmony after an accepted Alter Ego resolution (competing=$competing, immediate=$violated)', ({ attribute, competing, violated }) => {
      const state = fixture();
      play(state, false);
      state.cards.push({ instanceId:'transform', definitionId:transformDef, ownerPlayerId:'p1', controllerPlayerId:'p1', zone:'attack_area', visibility:{scope:'public'} });
      state.abilityRuntime!.cardState.transform = {active:true,faceDown:false,playedRound:state.round.roundNumber};
      if (competing) {
        state.cards.push({ ...find(state,'transform')!, instanceId:'transform-peer', definitionId:transformDef + '.peer' });
        state.abilityRuntime!.cardState['transform-peer'] = {active:true,faceDown:false,playedRound:state.round.roundNumber};
      }
      play(state, false, 'p1', 'private-hand');
      const response = getLegalActions(state,'p1').find(a=>a.type==='resolve_response' && a.cardInstanceId==='transform');
      expect(response).toBeDefined();
      expect(dispatchAbilityCommand(state,'p1',response!).ok).toBe(true);
      const choice = getLegalActions(state,'p1').find(a=>a.type==='choose_target');
      expect(choice).toBeDefined();
      expect(find(state,'harmony')?.zone).toBe('skill');
      const picked = dispatchAbilityCommand(state,'p1',{type:'choose_target',decisionId:choice!.decisionId,selectedIds:[attribute]});
      expect(picked.ok, JSON.stringify({attribute, rejection:picked.rejection})).toBe(true);
      expect(find(state,'transform')?.zone).toBe('skill');
      expect(state.abilityRuntime!.cardState['private-hand']?.attributeOverrides).toEqual([attribute]);
      expect(find(state,'harmony')?.zone).toBe(violated ? 'removed_from_game' : 'skill');
      expect(state.cards.filter(c=>c.zone==='hand' && c.generatedBy==='harmony')).toHaveLength(violated ? 2 : 0);
      if (competing) {
        expect(getLegalActions(state,'p1').some(a=>a.type==='resolve_response' && a.cardInstanceId==='transform-peer')).toBe(true);
      }
    });
  it('keeps permanent violation payout after Harmony was removed; it does not reuse either prior physical replacement', () => {
    const state=fixture();
    find(state,'private-hand')!.definitionId='fixture.law.agility';
    play(state,false); play(state,false,'p1','private-hand');
    const prior=state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand');
    expect(prior).toHaveLength(2);
    state.round.roundNumber += 1; // Bounded next-round state; this test does not simulate the round driver.
    play(state,true,'p1',prior[0]!.instanceId);
    expect(find(state,'harmony')?.zone).toBe('removed_from_game');
    expect(find(state,'flag')?.zone).toBe('removed_from_game');
    expect(state.abilityRuntime!.events.filter(e=>e.type==='law_violated_hand_replaced').map(e=>e.sourceCardId)).toEqual(['harmony','flag']);
    const hand=state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand');
    expect(hand.map(c=>[c.definitionId,c.generatedBy])).toEqual([[berserker,'flag'],[berserker,'flag']]);
    expect(hand.every(c=>prior.every(old=>old.instanceId!==c.instanceId))).toBe(true);
  });
  it('does not fire on face-up play, opponent play, or ordinary workshop play', () => {
    const shown=fixture();
    play(shown,false);
    expect(find(shown,'flag')?.zone).toBe('skill');
    const other=fixture();
    other.round.prioritySeat=2;
    play(other,true,'p2','opponent-attack');
    expect(find(other,'flag')?.zone).toBe('skill');
    const outside=fixture();
    outside.players[0]!.locationId='magic_workshop';
    play(outside,true);
    expect(find(outside,'flag')?.zone).toBe('skill');
  });
});