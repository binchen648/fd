import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import type { AuthoringAbility } from '../../src/ability/types';
import { createSeededGameState } from '../../src/tools/seeded-state';

function legacyOptionalVp(amount = 1, extraThreshold = false): AuthoringAbility {
  return {
    id: 'legacy.optional-vp', kind: 'optional_trigger', printedClause: 'legacy',
    activation: { phase: 'combat', trigger: 'after_battle_result_determined' },
    conditions: [
      { type: 'controller_played_highest_cost_noble_phantasm_in_battle_this_round' },
      ...(extraThreshold ? [{ type: 'highest_cost_noble_phantasm_cost_at_least', value: 4 }] : []),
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

function legacyState(ability: AuthoringAbility, resultId = 'b18-legacy-result') {
  const pack = rules.loadAuthoringJson(legacyRaw);
  pack.cards[LEGACY_CARD]!.abilities = [ability];
  pack.cards[LEGACY_CARD]!.cardFace.attributes = ['宝具'];
  const state = createSeededGameState({ activeSeats: [1, 2] });
  state.cards = [];
  state.round.activePhase = 'battle';
  state.players[0]!.servantCardId = legacyRaw.id;
  state.players[0]!.vp = 4;
  rules.initializeAbilityRuntime(state, pack, { seed: 1818 });
  state.cards.push(
    { instanceId: 'b18-legacy-source', definitionId: LEGACY_CARD, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'b18-legacy-np', definitionId: LEGACY_CARD, ownerPlayerId: 'p1', controllerPlayerId: 'p1',
      zone: 'attack_area', visibility: { scope: 'public' } },
  );
  const r = state.abilityRuntime!;
  r.cardState['b18-legacy-np'] = { active: true, faceDown: false, playedRound: state.round.roundNumber, paidManaOnPlay: 3 };
  r.attackPlayFacts = [{ instanceId: 'b18-legacy-np', definitionId: LEGACY_CARD, playerId: 'p1',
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

function legacyResultEvent(id = 'b18-legacy-result') {
  return {
    id, type: 'after_battle_result_determined' as const,
    battlePhaseResolutionId: 'battle-phase:1', battleId: 'battle-phase:1:battle:shinto:1',
    resultId: id, battleParticipantIds: ['p1', 'p2'], battlefieldId: 'shinto',
    battleResult: { winners: ['p1'], loserIds: ['p2'] },
  };
}

const cards = [
  ['master.sion.skill.new-chaldea.magic-resistance-saber', 'sion.new-chaldea.magic-resistance-saber.noble-bloom'],
  ['servant.altera.skill.sc-altera-3', 'sc-altera-3.noble-bloom'],
  ['servant.arthur.skill.sc-arthur-3', 'sc-arthur-3.noble-bloom'],
  ['servant.artoria-alt.skill.sc-artoria-alt-3', 'sc-artoria-alt-3.noble-bloom'],
  ['servant.bedivere.skill.sc-bedivere-1', 'sc-bedivere-1.noble-bloom'],
  ['servant.gawain.skill.sc-gawain-3', 'sc-gawain-3.noble-bloom'],
  ['servant.mordred.skill.sc-mordred-3', 'sc-mordred-3.noble-bloom'],
  ['servant.saber.skill.sc-saber-1', 'sc-saber-1.noble-bloom'],
  ['servant.saitou.skill.sc-saitou-1', 'sc-saitou-1.noble-bloom'],
] as const;

describe('Noble Bloom phase declaration contract', () => {
  it('fails closed atomically for a malformed same-family legacy amount instead of using the legacy effect path', () => {
    const malformed = legacyOptionalVp(2, false);
    const event = legacyResultEvent('b18-malformed-amount');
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

  it('keeps legacy optional battle-result VP shapes fail-closed for amount or extra-shape drift', () => {
    expect(rules.isOptionalBattleResultVpTriggerSemantic(legacyOptionalVp(1, false))).toBe(true);
    expect(rules.isOptionalBattleResultVpTriggerSemantic(legacyOptionalVp(2, false))).toBe(false);
    expect(rules.isOptionalBattleResultVpTriggerSemantic(legacyOptionalVp(1, true))).toBe(false);
    expect(rules.isOptionalBattleResultExtraVpTriggerSemantic(legacyOptionalVp(1, true))).toBe(true);
    const wrongThreshold = legacyOptionalVp(1, true);
    wrongThreshold.conditions[1] = { type: 'highest_cost_noble_phantasm_cost_at_least', value: 5 };
    expect(rules.isOptionalBattleResultExtraVpTriggerSemantic(wrongThreshold)).toBe(false);
  });

  it.each(cards)('%s declares in combat and settles after the trusted battle result without a response window', (cardId, abilityId) => {
    const card = library.rules.cards[cardId];
    const declaration = card.abilities.find((a: any) => a.id === abilityId);
    expect(declaration).toMatchObject({
      kind: 'passive',
      activation: { phase: 'combat', opens: 'controller_combat_action_window' },
      effects: [],
      responseWindow: {},
    });
    expect(declaration.conditions.some((c: any) => /noble_phantasm|highest_cost|won_battle/.test(String(c.type)))).toBe(false);
    const settlement = (card.abilities as any[]).filter(a =>
      a.id === `${abilityId}.settle` || a.id === `${abilityId}-extra-vp`);
    expect(settlement.length).toBeGreaterThan(0);
    for (const settle of settlement) {
      expect(settle).toMatchObject({
        kind: 'forced_trigger',
        activation: { trigger: 'after_battle_result_determined' },
        responseWindow: {},
      });
      expect(settle.conditions.some((c: any) => c.type === 'source_phase_ability_used_this_round' && c.abilityId === abilityId)).toBe(true);
      expect(settle.conditions.some((c: any) => c.type === 'controller_played_highest_cost_noble_phantasm_in_battle_this_round')).toBe(true);
    }
    expect(card.abilities.some((a: any) => a.id.startsWith(abilityId) && a.kind === 'optional_trigger')).toBe(false);
  });
});
