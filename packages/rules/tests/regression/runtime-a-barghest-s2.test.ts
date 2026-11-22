import { describe, expect, it } from 'vitest';
import { calculateCardPower, createMatchSession, dispatchAbilityCommand, initializeAbilityRuntime, initializeActionTurns, loadAuthoringJson, projectAbilityState, restoreMatchSession } from '../../src/index';
import { createSeededGameState } from '../../src/tools/seeded-state';

const sourceId = 'fixture.reveal-power-source';
const abilityId = 'sc-barghest-2.reveal-hand-for-power';

function setup() {
  const archive = {
    schemaVersion: 'fd-card-authoring-v1', id: 'fixture.reveal-power',
    cards: [{
      id: sourceId, name: 'Reveal Power fixture', cardType: 'servant_attack',
      owner: { type: 'servant', id: 'fixture.reveal-power' },
      cardFace: { typeLabel: '力量', attributes: ['力量'], basePower: 7, cost: 0 },
      playTiming: { phase: 'action', window: 'controller_play_card_window' },
      abilities: [{
        id: abilityId, kind: 'phase_action',
        activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
        targets: [{ id: 'hand', type: 'card_instance', scope: { zone: 'hand', owner: 'controller' }, count: { min: 0, max: 3 } }],
        effects: [{ type: 'reveal_selected_hand_for_printed_power', targetRef: 'hand' }],
        execution: { mode: 'automatic' },
      }],
    }],
  };
  const pack = loadAuthoringJson(archive);
  expect(pack.report).toEqual([]);
  const state = createSeededGameState({ activeSeats: [1, 2] });
  state.cards = [];
  state.round.activePhase = 'action';
  state.round.prioritySeat = 1;
  const source = pack.cards[sourceId]!;
  const hands = ['one', 'two', 'three', 'four'];
  hands.forEach((id, index) => {
    pack.cards[id] = { ...source, id, cardType: 'basic_attack', abilities: [],
      cardFace: { ...source.cardFace, basePower: index === 3 ? 5 : 3 } };
  });
  initializeAbilityRuntime(state, pack);
  for (const id of [sourceId, ...hands]) {
    const active = id === sourceId;
    state.cards.push({
      instanceId: id, definitionId: id, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: active ? 'attack_area' : 'hand', visibility: active ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: 'p1' },
    });
    state.abilityRuntime!.cardState[id] = { active, faceDown: false, playedRound: state.round.roundNumber };
  }
  initializeActionTurns(state);
  expect(dispatchAbilityCommand(state, 'p1', { type: 'activate_ability', abilityId, cardInstanceId: sourceId }).ok).toBe(true);
  const decision = state.abilityRuntime!.pendingDecision!;
  expect(projectAbilityState(state, 'p2').pendingDecision).toBeUndefined();
  expect(decision.candidates).toEqual(hands);
  return { state, decision };
}

describe('Selected hand reveal printed power', () => {
  it.each([
    [[], 0],
    [['one'], 3],
    [['one', 'four'], 8],
    [['one', 'two', 'four'], 11],
    [['one', 'two', 'three'], 15],
  ] as const)('adds the correct bonus for selected cards %j', (ids, bonus) => {
    const { state, decision } = setup();
    const command = { type: 'choose_target' as const, decisionId: decision.id, selectedIds: [...ids] };
    expect(dispatchAbilityCommand(state, 'p2', command).ok).toBe(false);
    expect(projectAbilityState(state, 'p2').lastHandReveal).toBeUndefined();
    expect(dispatchAbilityCommand(state, 'p1', command).ok).toBe(true);
    expect(calculateCardPower(state, sourceId).value).toBe(7 + bonus);
    expect(projectAbilityState(state, 'p2').lastHandReveal?.cards.map(entry => entry.cardId) ?? []).toEqual(ids);
    expect(dispatchAbilityCommand(state, 'p1', command).ok).toBe(false);
    expect(calculateCardPower(state, sourceId).value).toBe(7 + bonus);
  });

  it('restores a private selection and rejects stale cards without partial reveal or power', () => {
    const { state, decision } = setup();
    const restoreOptions = { restorePackKind: 'trusted_authoring_fixture' as const };
    const session = createMatchSession({ ...restoreOptions, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'] });
    session.state = state;
    session.logs = []; session.replay = []; session.replaySnapshots = []; session.battleHistory = [];
    const saved = JSON.stringify(session.serializeSession());
    const restored = restoreMatchSession(JSON.parse(saved), restoreOptions);
    expect(projectAbilityState(restored.state, 'p2').pendingDecision).toBeUndefined();
    const command = { type: 'choose_target' as const, decisionId: decision.id, selectedIds: ['one', 'two', 'three'] };
    const live = restoreMatchSession(JSON.parse(saved), restoreOptions);
    live.state.abilityRuntime!.cardState.one!.roundPowerBonus = {
      round: live.state.round.roundNumber, amount: 5, sourceAbilityId: 'fixture.card-power-bonus',
    };
    expect(dispatchAbilityCommand(live.state, 'p1', command).ok).toBe(true);
    expect(calculateCardPower(live.state, sourceId).value).toBe(22);
    expect(projectAbilityState(live.state, 'p2').lastHandReveal?.cards).toHaveLength(3);

    restored.state.cards.find(card => card.instanceId === 'three')!.zone = 'discard';
    const before = structuredClone(restored.state);
    expect(dispatchAbilityCommand(restored.state, 'p1', command).ok).toBe(false);
    expect(restored.state).toEqual(before);
    expect(projectAbilityState(restored.state, 'p2').lastHandReveal).toBeUndefined();
  });

  it('does not reveal the former controller hand after the source changes controller', () => {
    const { state, decision } = setup();
    state.cards.find(entry => entry.instanceId === sourceId)!.controllerPlayerId = 'p2';
    const before = structuredClone(state);
    expect(dispatchAbilityCommand(state, 'p1', {
      type: 'choose_target', decisionId: decision.id, selectedIds: ['one'],
    }).ok).toBe(false);
    expect(state).toEqual(before);
  });

});
