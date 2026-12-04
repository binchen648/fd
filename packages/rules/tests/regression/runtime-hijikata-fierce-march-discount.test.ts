import { describe, expect, it } from 'vitest';
import { cardManaCost, dispatchAbilityCommand, initializeAbilityRuntime, projectAbilityState } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createSeededGameState } from '../../src/tools/seeded-state';

const flag = 'servant.hijikata.skill.sc-hijikata-2';
const march = 'sc-hijikata-2.fierce-march';
const berserker = 'card.x-berserker';
const differentVariant = 'fixture.berserker.3-7';
const face = { typeLabel: '力量', attributes: ['力量'], cost: 3, basePower: 7 };
const playTiming = { phase: 'action', window: 'controller_play_card_window' };
function fixture(mana: number, sourceId = flag) {
  const raw = {
    schemaVersion: 'fd-card-authoring-v1', id: 'fixture.hijikata.fierce-march', name: 'Fierce March',
    cards: [
      { id: sourceId, name: '诚之旗', cardType: 'servant_skill',
        cardFace: { typeLabel: '宝具', attributes: ['宝具'], cost: 3, basePower: 0 }, playTiming,
        abilities: [{ id: march, kind: 'phase_action', printedClause: '激烈行进-行动阶段：抽一张牌，打出两张手牌。以此法打出的【狂战士】魔力消耗-1。',
          activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
          targets: [{ id: 'play-cards', type: 'card_instance', scope: { zone: 'hand', owner: 'controller' }, count: { min: 0, max: 2 } }],
          effects: [{ type: 'draw_cards', count: 1 }, { type: 'play_selected_cards', target: 'play-cards' }],
          limit: { type: 'per_round', uses: 1, scope: 'this_card' }, execution: { mode: 'automatic' } }] },
      { id: berserker, name: '狂战士', cardType: 'servant_deck_card', cardFace: face, playTiming, abilities: [] },
      { id: differentVariant, name: '狂战士', cardType: 'servant_deck_card', cardFace: face, playTiming, abilities: [] },
    ],
  };
  const pack = loadAuthoringJson(raw);
  expect(pack.report).toEqual([]);
  const state = createSeededGameState({ activeSeats: [1, 2, 3] });
  const owner = state.players[0]!;
  owner.mana = mana;
  owner.locationId = 'miyama_town';
  owner.servantCardId = 'servant.hijikata';
  state.round.activePhase = 'action';
  state.round.prioritySeat = owner.seat;
  state.cards = [
    { instanceId: 'flag', definitionId: sourceId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
    { instanceId: 'berserker', definitionId: berserker, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'drawn', definitionId: differentVariant, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'deck', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
  ];
  initializeAbilityRuntime(state, pack, { seed: 42 });
  state.abilityRuntime!.cardState.flag = { active: true, faceDown: false, playedRound: state.round.roundNumber };
  return state;
}
function start(state: ReturnType<typeof fixture>) {
  const out = dispatchAbilityCommand(state, 'p1', { type: 'activate_ability', cardInstanceId: 'flag', abilityId: march });
  expect(out.ok, JSON.stringify(out.rejection)).toBe(true);
  expect(state.cards.find(card => card.instanceId === 'drawn')?.zone).toBe('hand');
  const pending = state.abilityRuntime!.pendingDecision!;
  expect(pending).toBeDefined();
  return pending;
}
function choose(state: ReturnType<typeof fixture>, decisionId: string, selectedIds: string[]) {
  return dispatchAbilityCommand(state, 'p1', { type: 'choose_target', decisionId, selectedIds });
}

describe('Fierce March source-local Berserker mana cost', () => {
  it('quotes and accepts the actual Berserker at exactly 2 mana without discounting an identity lookalike', () => {
    const state = fixture(2);
    const pending = start(state);
    expect(pending.candidates).toEqual(['berserker']);
    expect(projectAbilityState(state, 'p1').pendingDecision?.playBudget).toEqual({ mana: 2, costs: { berserker: 2 } });
    expect(projectAbilityState(state, 'p2').pendingDecision?.playBudget).toBeUndefined();
    expect(choose(state, pending.id, ['berserker']).ok).toBe(true);
    expect(state.players[0]!.mana).toBe(0);
    expect(state.abilityRuntime!.cardState.berserker?.paidManaOnPlay).toBe(2);
  });
  it('charges 2 + 3 in a mixed batch with authoritative paid provenance; quote survives serializing pending state', () => {
    const state = fixture(5);
    const pending = start(state);
    const rehydrated = JSON.parse(JSON.stringify(state)) as typeof state;
    expect(projectAbilityState(rehydrated, 'p1').pendingDecision?.playBudget?.costs).toEqual({ berserker: 2, drawn: 3 });
    expect(choose(rehydrated, pending.id, ['berserker', 'drawn']).ok).toBe(true);
    expect(rehydrated.players[0]!.mana).toBe(0);
    expect(rehydrated.abilityRuntime!.cardState.berserker?.paidManaOnPlay).toBe(2);
    expect(rehydrated.abilityRuntime!.cardState.drawn?.paidManaOnPlay).toBe(3);
  });
  it('keeps intentional draw but rejects an unaffordable aggregate batch atomically', () => {
    const state = fixture(4);
    const pending = start(state);
    const before = structuredClone(state);
    expect(choose(state, pending.id, ['berserker', 'drawn']).ok).toBe(false);
    expect(state).toEqual(before);
    expect(choose(state, pending.id, ['berserker']).ok).toBe(true);
  });
  it('does not apply to normal play or to another apparent source using the same ability ID', () => {
    const state = fixture(2);
    expect(cardManaCost(state, 'berserker')).toBe(3);
    expect(dispatchAbilityCommand(state, 'p1', { type: 'play_card', cardInstanceId: 'berserker' }).ok).toBe(false);
    const other = fixture(2, 'fixture.lookalike.flag');
    expect(start(other).candidates).not.toContain('berserker');
  });
});