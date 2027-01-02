import { describe, expect, it } from 'vitest';
import { createMatchSession, initializeAbilityRuntime, initializeActionTurns, loadAuthoringJson, playAbilityCardBatch, restoreMatchSession } from '../../src/index';

const sourceId = 'fixture.water-demon';
const drawId = 'fixture.same-batch-magecraft-draw';

function setup(companionAttributes: string[], companionType: 'basic_attack' | 'servant_deck_card' = 'servant_deck_card', initActionTurn = true) {
  const session = createMatchSession({ restorePackKind: 'trusted_authoring_fixture', seed: 20260904, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'],
    preserveRosterOrder:true, randomizeInitialSeats:false, startingMasterIds:['master.shirou-emiya','master.goredolf','master.fiore','master.irisviel','master.sion','master.celenike','master.caules'],
    startingServantIds:['servant.carmilla','servant.meltryllis','servant.gawain','servant.hijikata','servant.donquixote','servant.passionlip','servant.romulus'] });
  const state = session.state;
  const loaded = loadAuthoringJson({ schemaVersion: 'fd-card-authoring-v1', id: 'fixture.gilles', cards: [
    { id: sourceId, name: 'Water Demon fixture', cardType: 'servant_skill', cardFace: { cost: 0, basePower: 1, attributes: ['宝具'] },
      playTiming: { phase: 'action', window: 'controller_play_card_window' },
      abilities: [{ id: drawId, kind: 'forced_trigger', activation: { trigger: 'on_card_played', requiresSourceState: 'active' },
        conditions: [{ type: 'event_played_card_has_attribute', attribute: '魔术' }],
        effects: [{ type: 'draw_cards', owner: 'controller', count: 1 }], execution: { mode: 'automatic' } }] },
    { id: 'fixture.companion', name: 'Companion', cardType: companionType,
      cardFace: { cost: 0, basePower: 2, attributes: companionAttributes },
      playTiming: { phase: 'action', window: 'controller_play_card_window' }, abilities: [] },
  ] });
  expect(loaded.report).toEqual([]);
  const pack = state.abilityRuntime!.pack;
  state.cards = [
    { instanceId: 'source', definitionId: sourceId, zone: 'skill', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'companion', definitionId: 'fixture.companion', zone: 'hand', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'deck-card', definitionId: 'fixture.companion', zone: 'deck', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
  ];
  delete state.abilityRuntime;
  initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards, ...loaded.cards } });
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
  state.modeState = {};
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  state.players[0]!.mana = 10;
  if (initActionTurn) initializeActionTurns(state);
  return { session, state };
}

function playPair(setupResult: ReturnType<typeof setup>, companionFaceDown = false) {
  const { session } = setupResult;
  expect(session.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).ok).toBe(true);
  expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'source' }).ok).toBe(true);
  expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'companion', faceDown: companionFaceDown }).ok).toBe(true);
  const result = session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}

describe('same-batch Magecraft companion draw', () => {
  it.each(['basic_attack', 'servant_deck_card'] as const)('draws once with a face-up %s Magecraft attack in a real play batch', (cardType) => {
    const fixture = setup(['魔术'], cardType);
    playPair(fixture);
    expect(fixture.state.cards.find(card => card.instanceId === 'deck-card')?.zone).toBe('hand');
    expect(fixture.state.abilityRuntime!.events.filter(event => event.abilityId === drawId && event.type === 'cards_drawn')).toHaveLength(1);
    const after = structuredClone(fixture.state);
    expect(fixture.session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).ok).toBe(false);
    expect(fixture.state).toEqual(after);
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(fixture.session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    expect(restored.state.cards.find(card => card.instanceId === 'deck-card')?.zone).toBe('hand');
    expect(restored.state.abilityRuntime!.events.filter(event => event.abilityId === drawId && event.type === 'cards_drawn')).toHaveLength(1);
  });

  it.each([
    { label: 'unrelated attribute', attributes: ['力量'], faceDown: false },
    { label: 'hidden Magecraft', attributes: ['魔术'], faceDown: true },
  ])('does not draw for $label', ({ attributes, faceDown }) => {
    const fixture = setup(attributes);
    playPair(fixture, faceDown);
    expect(fixture.state.cards.find(card => card.instanceId === 'deck-card')?.zone).toBe('deck');
    expect(fixture.state.abilityRuntime!.events.some(event => event.abilityId === drawId && event.type === 'cards_drawn')).toBe(false);
  });

  it('rejects an unaffordable batch without drawing or moving either attack', () => {
    const fixture = setup(['魔术']);
    fixture.state.abilityRuntime!.pack.cards['fixture.companion']!.cardFace.cost = 11;
    expect(fixture.session.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).ok).toBe(true);
    expect(fixture.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'source' }).ok).toBe(true);
    const before = structuredClone(fixture.state);
    expect(fixture.session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'companion' }).ok).toBe(false);
    expect(fixture.state).toEqual(before);
    expect(fixture.state.cards.find(card => card.instanceId === 'deck-card')?.zone).toBe('deck');
  });

  it('does not count the source own Magecraft attribute as its companion', () => {
    const fixture = setup(['力量']);
    fixture.state.abilityRuntime!.pack.cards[sourceId]!.cardFace.attributes = ['魔术', '宝具'];
    playPair(fixture);
    expect(fixture.state.cards.find(card => card.instanceId === 'deck-card')?.zone).toBe('deck');
  });

  it('still draws only once when two face-up Magecraft companions share the same batch', () => {
    const fixture = setup(['魔术'], 'servant_deck_card', false);
    fixture.state.modeState = { extraAttackPlaysThisRound: { p1: 1 } };
    fixture.state.cards.push(
      { instanceId: 'companion-2', definitionId: 'fixture.companion', zone: 'hand', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'deck-card-2', definitionId: 'fixture.companion', zone: 'deck', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    );
    playAbilityCardBatch(fixture.state, 'p1', [
      { cardInstanceId: 'source' },
      { cardInstanceId: 'companion' },
      { cardInstanceId: 'companion-2' },
    ]);
    const drawn = fixture.state.cards.filter(card => (card.instanceId === 'deck-card' || card.instanceId === 'deck-card-2') && card.zone === 'hand');
    expect(drawn).toHaveLength(1);
    expect(fixture.state.abilityRuntime!.events.filter(event => event.abilityId === drawId && event.type === 'cards_drawn')).toHaveLength(1);
  });

  it('rejects playing the servant skill source face-down and does not draw', () => {
    const fixture = setup(['魔术'], 'servant_deck_card', false);
    expect(() => playAbilityCardBatch(fixture.state, 'p1', [
      { cardInstanceId: 'source', faceDown: true },
      { cardInstanceId: 'companion', faceDown: false },
    ])).toThrow('Card cannot be played in this batch');
    expect(fixture.state.cards.find(card => card.instanceId === 'deck-card')?.zone).toBe('deck');
    expect(fixture.state.abilityRuntime!.events.some(event => event.abilityId === drawId && event.type === 'cards_drawn')).toBe(false);
  });

  it('does not count a previous Magecraft attack already in attack_area as a same-batch companion', () => {
    const fixture = setup(['力量']);
    fixture.state.cards.push({
      instanceId: 'prior-magecraft',
      definitionId: 'fixture.companion',
      zone: 'attack_area',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      visibility: { scope: 'public' },
    });
    fixture.state.abilityRuntime!.pack.cards['fixture.prior'] = {
      ...fixture.state.abilityRuntime!.pack.cards['fixture.companion']!,
      id: 'fixture.prior',
      cardFace: { cost: 0, basePower: 2, attributes: ['魔术'] },
    };
    fixture.state.cards.find(card => card.instanceId === 'prior-magecraft')!.definitionId = 'fixture.prior';
    playPair(fixture);
    expect(fixture.state.cards.find(card => card.instanceId === 'deck-card')?.zone).toBe('deck');
    expect(fixture.state.abilityRuntime!.events.some(event => event.abilityId === drawId && event.type === 'cards_drawn')).toBe(false);
  });

  it('does not draw when another controller plays a face-up Magecraft attack while source is active', () => {
    const fixture = setup(['魔术'], 'servant_deck_card', false);
    fixture.state.cards.push({
      instanceId: 'p2-magecraft',
      definitionId: 'fixture.companion',
      zone: 'hand',
      ownerPlayerId: 'p2',
      controllerPlayerId: 'p2',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p2' },
    });
    fixture.state.players[1]!.mana = 10;
    // p1 plays source alone so it is active in attack_area (no companion -> no draw)
    playAbilityCardBatch(fixture.state, 'p1', [{ cardInstanceId: 'source' }]);
    expect(fixture.state.cards.find(card => card.instanceId === 'deck-card')?.zone).toBe('deck');
    // p2's turn: p2 plays a face-up Magecraft attack
    fixture.state.round.prioritySeat = 2;
    playAbilityCardBatch(fixture.state, 'p2', [{ cardInstanceId: 'p2-magecraft' }]);
    expect(fixture.state.cards.find(card => card.instanceId === 'deck-card')?.zone).toBe('deck');
    expect(fixture.state.abilityRuntime!.events.some(event => event.abilityId === drawId && event.type === 'cards_drawn')).toBe(false);
  });

});
