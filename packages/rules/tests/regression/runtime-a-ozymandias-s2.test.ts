import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { stepGameLoop } from '../../src/core/game-loop';
import { isCardCloseForbidden } from '../../src/ability/card-close-forbid';
import { describe, expect, it } from 'vitest';
import { createMatchSession, loadAuthoringJson, processAbilityEvent, restoreMatchSession, initializeActionTurns } from '../../src/index';

const sourceId = 'test.sphinx';
const entryId = 'sc-ozymandias-2.on-opponent-entry';
const lossId = 'sc-ozymandias-2.on-battle-loss';
const restoreOptions = { restorePackKind: 'trusted_authoring_fixture' as const };

function setup() {
  const session = afterKiritsuguSetup(createMatchSession({ ...restoreOptions, seed: 20260904, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'] }));
  const { state } = session;
  state.round.activePhase = 'battle';
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  const pack = loadAuthoringJson({
    schemaVersion: 'fd-card-authoring-v1', id: 'test.ozymandias',
    cards: [{
      id: sourceId, name: 'Sphinx fixture', cardType: 'servant_skill', owner: { type: 'servant', id: 'test.ozymandias' },
      cardFace: { typeLabel: '力量', attributes: ['力量'], basePower: 2, cost: 0 },
      playTiming: { phase: 'action', window: 'controller_play_card_window' },
      abilities: [
        { id: entryId, kind: 'forced_trigger', activation: { trigger: 'after_controller_enters_location', requiresSourceState: 'active' },
          conditions: [{ type: 'event_player_is_opponent' }, { type: 'event_location_equals_controller' }, { type: 'controller_at_battlefield' }],
          effects: [{ type: 'drain_entering_opponent_mana', amount: 2 }], execution: { mode: 'automatic' } },
        { id: lossId, kind: 'forced_trigger', activation: { trigger: 'after_controller_loses_battle', requiresSourceState: 'active' },
          effects: [{ type: 'grant_same_location_mana_then_close_source', amount: 3 }], execution: { mode: 'automatic' } },
      ],
    }],
  });
  expect(pack.report).toEqual([]);
  Object.assign(state.abilityRuntime!.pack.cards, pack.cards);
  for (const [index, player] of state.players.entries()) {
    player.status = index < 4 ? 'active' : 'eliminated';
    if (index < 4) player.locationId = index === 3 ? 'miyama_town' : 'shinto';
    else delete player.locationId;
    player.mana = 5;
  }
  const put = (playerId: string, definitionId: string) => {
    const card = state.cards.find(entry => entry.controllerPlayerId === playerId && entry.zone === 'deck')!;
    card.definitionId = definitionId;
    card.zone = 'attack_area';
    card.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[card.instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
    return card.instanceId;
  };
  const sourceInstanceId = put('p1', sourceId);
  put('p2', 'basic.strength.5');
  return { session, state, sourceInstanceId };
}

describe('Sphinx residual mana effects', () => {
  it('gives nearby active players mana before source close on settled defeat', () => {
    const { session, state, sourceInstanceId } = setup();
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    const rewarded = state.abilityRuntime!.events.filter(event => event.abilityId === lossId && event.type === 'same_location_mana_granted_before_close');
    expect(rewarded.map(event => event.playerId)).toEqual(['p1', 'p2', 'p3']);
    expect(rewarded.map(event => event.delta)).toEqual([3, 3, 3]);
    const events = state.abilityRuntime!.events;
    expect(events.findIndex(event => event.type === 'attack_closed' && event.sourceCardId === sourceInstanceId))
      .toBeGreaterThan(events.indexOf(rewarded[2]!));
  });

  it('ignores an unchanged location and dedupes a real opponent entry across restore', () => {
    const { state, session } = setup();
    const entrance = { type: 'after_controller_enters_location', id: 'test-entry', playerId: 'p2', locationId: 'shinto', locationChanged: true };
    processAbilityEvent(state, { ...entrance, id: 'same-location', locationChanged: false });
    processAbilityEvent(state, { ...entrance, id: 'own-movement', playerId: 'p1' });
    expect(state.players[1]!.mana).toBe(5);
    processAbilityEvent(state, entrance);
    expect(state.players[1]!.mana).toBe(3);
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), restoreOptions);
    processAbilityEvent(restored.state, entrance);
    expect(restored.state.players[1]!.mana).toBe(3);
    processAbilityEvent(restored.state, { ...entrance, id: 'test-reentry' });
    expect(restored.state.players[1]!.mana).toBe(1);
    processAbilityEvent(restored.state, { ...entrance, id: 'test-third-entry' });
    expect(restored.state.players[1]!.mana).toBe(0);
  });

  it.each(['normal', 'effect'] as const)('drains two mana on a native %s move into the battlefield', route => {
    const { session, state } = setup();
    state.round.activePhase = 'action';
    state.round.prioritySeat = 2;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'magic_workshop';
    state.players[1]!.mana = 20;
    initializeActionTurns(state);
    if (route === 'normal') {
      const result = session.dispatchPlayerAction('p2', { type: 'normal_move', locationId: 'miyama_town' });
      expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
    } else {
      const pack = state.abilityRuntime!.pack;
      const definitionId = 'fixture.effect-move';
      const loaded = loadAuthoringJson({
        schemaVersion: 'fd-card-authoring-v1', id: 'fixture.movement',
        cards: [{ id: definitionId, name: 'Movement fixture', cardType: 'servant_skill',
          cardFace: { cost: 0, basePower: 0 }, playTiming: { phase: 'action', window: 'controller_play_card_window' },
          abilities: [{ id: 'move', kind: 'phase_action', activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            effects: [{ type: 'move_player', player: 'controller', to: 'miyama_town' }], execution: { mode: 'automatic' } }],
        }],
      });
      expect(loaded.report).toEqual([]);
      Object.assign(pack.cards, loaded.cards);
      state.cards.push({ instanceId: definitionId, definitionId, ownerPlayerId: 'p2', controllerPlayerId: 'p2',
        zone: 'field', visibility: { scope: 'public' } });
      state.abilityRuntime!.cardState[definitionId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
      const result = session.dispatchPlayerAction('p2', { type: 'activate_ability', abilityId: 'move', cardInstanceId: definitionId });
      expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
    }
    expect(state.players[1]!.locationId).toBe('miyama_town');
    expect(state.abilityRuntime!.events).toContainEqual(expect.objectContaining({
      type: 'entering_opponent_mana_drained', playerId: 'p2', abilityId: entryId, delta: -2,
    }));
  });

  it('uses existing caps and blocked gains, then rejects repeat loss settlement after restore', () => {
    const { session, state } = setup();
    state.abilityRuntime!.manaCaps.p2 = 6;
    state.abilityRuntime!.manaGainBlocked.push('p3');
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    const runtime = state.abilityRuntime!;
    expect(runtime.events.filter(event => event.type === 'same_location_mana_granted_before_close')
      .map(event => [event.playerId, event.delta])).toEqual([['p1', 3], ['p2', 1]]);
    const loss = Object.values(runtime.trustedBattleResultSnapshots ?? {}).find(result => result.loserIds.includes('p1'))!;
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), restoreOptions);
    processAbilityEvent(restored.state, { ...loss, type: 'after_controller_loses_battle', id: loss.resultId + ':lose:p1', playerId: 'p1',
      battleResult: { winners: loss.winners, loserIds: loss.loserIds } });
    expect(restored.state.abilityRuntime!.events.filter(event => event.type === 'same_location_mana_granted_before_close')).toHaveLength(2);
  });

  it('still closes its own source when that card has close protection', () => {
    const { session, state, sourceInstanceId } = setup();
    const definition = { id: 'fixture.close-protection', operation: 'forbid', rule: 'card_close',
      scope: { controller: 'self', constraints: [{ type: 'has_card_id', cardId: sourceId }] },
      lifecycle: { duration: 'this_round' } };
    state.abilityRuntime!.ongoingEffects.push({
      id: definition.id, sourceCardId: sourceInstanceId, abilityId: definition.id, controllerId: 'p1',
      starts: 'immediate', duration: 'this_round', startRound: state.round.roundNumber,
      expiresAtRound: state.round.roundNumber + 1, cleanup: 'expire_after_duration', publicZones: [],
      ruleModifiers: [{ sourceCardId: sourceInstanceId, controllerId: 'p1', definition }],
    });
    expect(isCardCloseForbidden(state, sourceInstanceId)).toBe(true);
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(state.abilityRuntime!.events.filter(event => event.type === 'same_location_mana_granted_before_close')).toHaveLength(3);
    expect(state.abilityRuntime!.events).toContainEqual(expect.objectContaining({ type: 'attack_closed', sourceCardId: sourceInstanceId }));
  });


  it('keeps a protected entrant and workshop occupants unchanged', () => {
    const { state } = setup();
    const runtime = state.abilityRuntime!;
    const guard = state.cards.find(card => card.controllerPlayerId === 'p2' && card.zone === 'attack_area')!;
    const definition = { id: 'fixture.entry-protection', rule: 'opponent_ability_effects', operation: 'ignore' };
    runtime.ongoingEffects.push({
      id: definition.id, sourceCardId: guard.instanceId, abilityId: definition.id, controllerId: 'p2',
      starts: 'immediate', duration: 'this_round', startRound: state.round.roundNumber, cleanup: 'expire_after_duration', publicZones: [],
      ruleModifiers: [{ sourceCardId: guard.instanceId, controllerId: 'p2', definition }],
    });
    const event = { type: 'after_controller_enters_location', id: 'protected-entry', playerId: 'p2',
      locationId: 'shinto', locationChanged: true };
    processAbilityEvent(state, event);
    expect(state.players[1]!.mana).toBe(5);
    state.abilityRuntime!.ongoingEffects = [];
    state.players[0]!.locationId = 'magic_workshop';
    state.players[1]!.locationId = 'magic_workshop';
    processAbilityEvent(state, { ...event, id: 'workshop-entry', locationId: 'magic_workshop' });
    expect(state.players[1]!.mana).toBe(5);
  });

  it.each(['winner', 'closed'] as const)('does not grant mana for a %s source', variant => {
    const { session, state, sourceInstanceId } = setup();
    if (variant === 'winner') state.abilityRuntime!.pack.cards[sourceId]!.cardFace.basePower = 10;
    else state.abilityRuntime!.cardState[sourceInstanceId]!.active = false;
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(state.abilityRuntime!.events.some(event => event.abilityId === lossId)).toBe(false);
  });


  it('does not drain mana when the core game loop selects the current battlefield', () => {
    const { state } = setup();
    state.round.activePhase = 'action';
    const { nextState } = stepGameLoop(state, { action: {
      type: 'move', playerId: 'p2', to: 'shinto', movementKind: 'effect',
    } });
    expect(nextState.players[1]!.mana).toBe(5);
  });

  it('rejects a canonical loss event before its result and settles the later true loss', () => {
    const resolved = setup();
    (resolved.session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    const loss = Object.values(resolved.state.abilityRuntime!.trustedBattleResultSnapshots ?? {})
      .find(result => result.loserIds.includes('p1'))!;
    const fresh = setup();
    const before = structuredClone(fresh.state);
    processAbilityEvent(fresh.state, { ...loss, type: 'after_controller_loses_battle', id: loss.resultId + ':lose:p1',
      playerId: 'p1', battleResult: { winners: loss.winners, loserIds: loss.loserIds } });
    expect(fresh.state).toEqual(before);
    (fresh.session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(fresh.state.abilityRuntime!.events.filter(event => event.type === 'same_location_mana_granted_before_close')).toHaveLength(3);
  });

});
