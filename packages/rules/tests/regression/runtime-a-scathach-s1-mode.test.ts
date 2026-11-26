import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import { createSeededGameState } from '../../src/tools/seeded-state';

const cardId = 'fixture.scathach.wisdom';
const sourceId = 'scathach-wisdom';
const stored = { formulaRef: 'card.storedValue', id: 'selected-mode' };
const mode = (lower: number) => [
  { type: 'gt', left: stored, right: lower },
  { type: 'lte', left: stored, right: lower + 1 },
];
const common = {
  cost: [], creates: [], lifecycle: {}, responseWindow: {}, limit: {}, visibility: {},
  execution: { mode: 'automatic' },
};

function archive() {
  return {
    schemaVersion: 'fd-card-authoring-v1', id: 'fixture.scathach', name: 'Scathach', class: 'Lancer',
    cards: [{
      id: cardId, name: 'Wisdom', cardType: 'servant_skill',
      cardFace: { cost: 0, basePower: 1, attributes: ['魔术'] },
      playTiming: { phase: 'action', window: 'controller_play_card_window' }, playRequirements: [],
      abilities: [
        {
          ...common, id: 'remember-mode', kind: 'forced_trigger', printedClause: 'select one mode on play',
          activation: { trigger: 'on_card_played', requiresSourceState: 'active' },
          conditions: [], targets: [], ruleModifiers: [],
          effects: [{ type: 'store_card_value', id: 'selected-mode', value: 1 }],
        },
        {
          ...common, id: 'magic-mode', kind: 'phase_action', printedClause: 'opponent Magic attacks become zero',
          activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
          conditions: mode(0), targets: [], effects: [],
          ruleModifiers: [{
            id: 'magic-zero', type: 'combat_power_modifier', operation: 'set', rule: 'attack.currentPower',
            scope: { controller: 'engaged_opponents_same_battlefield', object: 'attack_card', constraints: [{ type: 'has_attribute', attribute: '魔术' }] },
            value: 0, lifecycle: { duration: 'this_round' },
          }],
        },
        {
          ...common, id: 'movement-mode', kind: 'phase_action', printedClause: 'move to any location',
          activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
          conditions: mode(1),
          targets: [{ id: 'destination', type: 'location', count: { min: 1, max: 1 }, constraints: [{ type: 'any_enabled_location' }] }],
          effects: [{ type: 'move_player', player: 'controller', to: 'destination' }], ruleModifiers: [],
        },
      ],
    }],
  };
}

function setup(selectedMode: number, phase: 'action' | 'combat') {
  const pack = rules.loadAuthoringJson(archive());
  expect(pack.report).toEqual([]);
  const state = createSeededGameState({ activeSeats: [1, 2] });
  state.cards = [{
    instanceId: sourceId, definitionId: cardId, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
    zone: 'field', visibility: { scope: 'public' },
  }];
  state.round.activePhase = phase === 'combat' ? 'battle' : 'action';
  state.round.prioritySeat = 1;
  state.players[0]!.locationId = 'miyama_town';
  state.players[1]!.locationId = 'miyama_town';
  rules.initializeAbilityRuntime(state, pack);
  state.abilityRuntime!.cardState[sourceId] = {
    active: true, faceDown: false, playedRound: state.round.roundNumber,
    values: { 'selected-mode': selectedMode },
  };
  return state;
}

describe('SCA-S1-02 existing-field selected mode consumers', () => {
  it('accepts the two gated existing primitives and still rejects their malformed ungated shapes', () => {
    const pack = rules.loadAuthoringJson(archive());
    expect(pack.report).toEqual([]);
    const [ , magic, movement ] = pack.cards[cardId]!.abilities;
    expect(rules.isMagicResistancePowerModifierSemantic(magic!)).toBe(true);
    expect(rules.isAnyLocationExceptWorkshopMovementSemantic(movement!)).toBe(true);
    const wrongMagic = structuredClone(magic!);
    wrongMagic.conditions[1]!.right = 3;
    expect(rules.isMagicResistancePowerModifierSemantic(wrongMagic)).toBe(false);
    const wrongMove = structuredClone(movement!);
    wrongMove.conditions[0]!.left = { formulaRef: 'cardFace.basePower' };
    expect(rules.isAnyLocationExceptWorkshopMovementSemantic(wrongMove)).toBe(false);
  });

  it('offers all enabled destinations only in movement mode, and rejects an invalid destination without mutation', () => {
    const state = setup(2, 'action');
    const action = rules.getLegalActions(state, 'p1').find(item => item.type === 'activate_ability' && item.abilityId === 'movement-mode');
    expect(action).toBeDefined();
    expect(rules.dispatchAbilityCommand(state, 'p1', action!).ok).toBe(true);
    const decision = rules.projectAbilityState(state, 'p1').pendingDecision!;
    expect(decision.candidates).toContain('magic_workshop');
    expect(decision.candidates).toContain('recon');
    const before = JSON.stringify(state);
    expect(rules.dispatchAbilityCommand(state, 'p1', {
      type: 'choose_target', decisionId: decision.id, selectedIds: ['not-a-location'],
    }).ok).toBe(false);
    expect(JSON.stringify(state)).toBe(before);
    expect(rules.dispatchAbilityCommand(state, 'p1', {
      type: 'choose_target', decisionId: decision.id, selectedIds: ['magic_workshop'],
    }).ok).toBe(true);
    expect(state.players[0]!.locationId).toBe('magic_workshop');
  });

  it('activates magic resistance only in mode 1 and does not offer movement or magic resistance when another mode was selected', () => {
    const combat1 = setup(1, 'combat');
    const magicAction = rules.getLegalActions(combat1, 'p1').find(item => item.type === 'activate_ability' && item.abilityId === 'magic-mode');
    expect(magicAction).toBeDefined();
    expect(rules.dispatchAbilityCommand(combat1, 'p1', magicAction!).ok).toBe(true);
    expect(combat1.abilityRuntime!.ongoingEffects.some(o => o.abilityId === 'magic-mode')).toBe(true);

    const action = setup(3, 'action');
    expect(rules.getLegalActions(action, 'p1').some(item => item.type === 'activate_ability' && item.abilityId === 'movement-mode')).toBe(false);
    const combat = setup(3, 'combat');
    expect(rules.getLegalActions(combat, 'p1').some(item => item.type === 'activate_ability' && item.abilityId === 'magic-mode')).toBe(false);
  });
});
