import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import type { AuthoringAbility } from '../../src/ability/types';
import { createSeededGameState } from '../../src/tools/seeded-state';

function legacyExtraVp(threshold = 4, amount = 1): AuthoringAbility {
  return {
    id: 'legacy.optional-extra-vp', kind: 'optional_trigger', printedClause: 'legacy',
    activation: { phase: 'combat', trigger: 'after_battle_result_determined' },
    conditions: [
      { type: 'controller_played_highest_cost_noble_phantasm_in_battle_this_round' },
      { type: 'highest_cost_noble_phantasm_cost_at_least', value: threshold },
    ],
    targets: [], cost: [], creates: [], ruleModifiers: [], lifecycle: {}, limit: {}, visibility: {},
    responseWindow: { opens: 'after_battle_result_determined', order: 'turn_order', passBehavior: 'decline_this_window' },
    effects: [{ type: 'adjust_victory_points', player: 'controller', amount }],
    execution: { mode: 'automatic', allowedOperations: [] },
  } as AuthoringAbility;
}

const library = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json', 'utf8'));
const legacyRaw = JSON.parse(readFileSync('data/authoring/servants/servant.artoria-alt.json', 'utf8'));
const LEGACY_CARD = 'servant.artoria-alt.skill.sc-artoria-alt-3';

function legacyState(ability: AuthoringAbility, resultId = 'b19-legacy-result') {
  const pack = rules.loadAuthoringJson(legacyRaw);
  pack.cards[LEGACY_CARD]!.abilities = [ability];
  pack.cards[LEGACY_CARD]!.cardFace.attributes = ['宝具'];
  const state = createSeededGameState({ activeSeats: [1, 2] });
  state.cards = [];
  state.round.activePhase = 'battle';
  state.players[0]!.servantCardId = legacyRaw.id;
  state.players[0]!.vp = 4;
  rules.initializeAbilityRuntime(state, pack, { seed: 1919 });
  state.cards.push(
    { instanceId: 'b19-legacy-source', definitionId: LEGACY_CARD, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'b19-legacy-np', definitionId: LEGACY_CARD, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'attack_area', visibility: { scope: 'public' } },
  );
  const r = state.abilityRuntime!;
  r.cardState['b19-legacy-np'] = { active: true, faceDown: false, playedRound: state.round.roundNumber, paidManaOnPlay: 5 };
  r.attackPlayFacts = [{ instanceId: 'b19-legacy-np', definitionId: LEGACY_CARD, playerId: 'p1',
    round: state.round.roundNumber, faceDown: false }];
  r.trustedBattleResultSnapshots = {
    [resultId]: {
      battlePhaseResolutionId: 'battle-phase:1', battleId: 'battle-phase:1:battle:shinto:1', resultId,
      battlefieldId: 'shinto', battleParticipantIds: ['p1', 'p2'], winners: ['p1'], loserIds: ['p2'],
      battleParticipantPowers: { p1: 3, p2: 0 },
    },
  } as typeof r.trustedBattleResultSnapshots;
  return state;
}

function legacyResultEvent(id = 'b19-legacy-result') {
  return {
    id, type: 'after_battle_result_determined' as const,
    battlePhaseResolutionId: 'battle-phase:1', battleId: 'battle-phase:1:battle:shinto:1',
    resultId: id, battleParticipantIds: ['p1', 'p2'], battlefieldId: 'shinto',
    battleResult: { winners: ['p1'], loserIds: ['p2'] },
  };
}

const splitCards = [
  ['master.sion.skill.new-chaldea.magic-resistance-saber', 'sion.new-chaldea.magic-resistance-saber.noble-bloom'],
  ['servant.arthur.skill.sc-arthur-3', 'sc-arthur-3.noble-bloom'],
  ['servant.artoria-alt.skill.sc-artoria-alt-3', 'sc-artoria-alt-3.noble-bloom'],
  ['servant.saber.skill.sc-saber-1', 'sc-saber-1.noble-bloom'],
] as const;

describe('Noble Bloom extra VP auto settlement contract', () => {
  it('fails closed atomically for a malformed same-family legacy threshold', () => {
    const malformed = legacyExtraVp(5, 1);
    const event = legacyResultEvent('b19-malformed-threshold');
    const state = legacyState(malformed, event.id);
    rules.processAbilityEvent(state, event);
    const action = rules.getLegalActions(state, 'p1').find((candidate) =>
      candidate.type === 'resolve_response' && candidate.abilityId === malformed.id);
    expect(action).toBeTruthy();
    rules.projectAbilityState(state, 'p1');
    const before = JSON.stringify(state);
    const result = rules.dispatchAbilityCommand(state, 'p1', action!);
    expect(result.ok).toBe(false);
    expect(result.rejection).toMatchObject({ code: 'resolution_failed', message: 'Unsupported optional battle-result VP semantic shape' });
    expect(JSON.stringify(state)).toBe(before);
    expect(state.players[0]!.vp).toBe(4);
    expect(state.abilityRuntime!.events.some((event) => event.type === 'victory_points_adjusted')).toBe(false);
  });

  it('keeps legacy extra-VP threshold and amount compatibility fail-closed', () => {
    expect(rules.isOptionalBattleResultExtraVpTriggerSemantic(legacyExtraVp(4, 1))).toBe(true);
    expect(rules.isOptionalBattleResultExtraVpTriggerSemantic(legacyExtraVp(5, 1))).toBe(false);
    expect(rules.isOptionalBattleResultExtraVpTriggerSemantic(legacyExtraVp(4, 2))).toBe(false);
    expect(rules.isOptionalBattleResultVpTriggerSemantic(legacyExtraVp(4, 1))).toBe(false);
  });

  it.each(splitCards)('%s settles base +1 and threshold +1 automatically, without optional responses', (cardId, baseId) => {
    const card = library.rules.cards[cardId];
    const settle = card.abilities.find((a: any) => a.id === `${baseId}.settle`);
    const extra = card.abilities.find((a: any) => a.id === `${baseId}-extra-vp`);
    expect(settle).toMatchObject({ kind: 'forced_trigger', activation: { trigger: 'after_battle_result_determined' }, responseWindow: {} });
    expect(extra).toMatchObject({ kind: 'forced_trigger', activation: { trigger: 'after_battle_result_determined' }, responseWindow: {} });
    for (const ability of [settle, extra]) {
      expect(ability.conditions).toContainEqual({ type: 'source_phase_ability_used_this_round', abilityId: baseId });
      expect(ability.conditions).toContainEqual({ type: 'controller_played_highest_cost_noble_phantasm_in_battle_this_round' });
    }
    expect(extra.conditions).toContainEqual({ type: 'highest_cost_noble_phantasm_cost_at_least', value: 4 });
    for (const ability of [settle, extra]) expect(ability.effects).toEqual([{ type: 'adjust_victory_points', player: 'controller', amount: 1 }]);
  });

  it('keeps one combined branch effect for the branch-form cards', () => {
    for (const [cardId, baseId] of [
      ['servant.altera.skill.sc-altera-3', 'sc-altera-3.noble-bloom'],
      ['servant.bedivere.skill.sc-bedivere-1', 'sc-bedivere-1.noble-bloom'],
      ['servant.gawain.skill.sc-gawain-3', 'sc-gawain-3.noble-bloom'],
      ['servant.mordred.skill.sc-mordred-3', 'sc-mordred-3.noble-bloom'],
      ['servant.saitou.skill.sc-saitou-1', 'sc-saitou-1.noble-bloom'],
    ] as const) {
      const card = library.rules.cards[cardId];
      const settle = card.abilities.find((a: any) => a.id === `${baseId}.settle`);
      expect(settle.effects[0].type).toBe('branch');
      expect(settle.effects[0].branches[0].if).toEqual({ type: 'highest_cost_noble_phantasm_cost_at_least', value: 4 });
    }
  });
});
