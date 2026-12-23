import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { describe, expect, it } from 'vitest';
import { HeuristicPolicy } from '../../src/ai/heuristic-policy';
import type { AiDecisionInput } from '../../src/ai/types';
import type { AbilityPlayerView, LegalAction } from '../../src/ability/types';
import type { MatchClientState } from '../../src/match-session';
import { createAiPublicMemory } from '../../src/ai';
import { isAcceptedCombatOpponentPowerVpRewardAbility } from '../../src/ability/combat-opponent-power-vp-reward';

const phaseAbilities = [
  ['master.bazett.skill.s1c', 'bazett.s1c.win-vp'],
  ['master.bazett.skill.s5', 'bazett.s5.win-vp'],
  ['master.chaos.skill.s6', 'chaos.s6.giant'],
  ['master.chaos.skill.s7', 'chaos.s7.sacrifice'],
  ['master.ciel.skill.s2', 'exorcism-uncontested-win'],
  ['master.sion.skill.s7', 'sion.s7.independent-battle'],
  ['master.zouken.skill.s4', 'zouken.pseudo-vampire.battle-end'],
  ['servant.artoriac.skill.sc-artoriac-6', 'sc-artoriac-6.gain-vp-if-not-sole-winner'],
  ['servant.carmilla.skill.sc-carmilla-1', 'servant.carmilla.skill.sc-carmilla-1.vampirism'],
  ['servant.carmilla.skill.sc-carmilla-3', 'servant.carmilla.skill.sc-carmilla-3.steal-weaker-loser'],
  ['servant.cu.skill.sc-cu-3', 'sc-cu-3.gouging-soaring-spear'],
  ['servant.danzou.skill.sc-danzou-2', 'sc-danzou-2.tactical-reconstruction'],
  ['servant.diarmuid.skill.sc-diarmuid-1', 'sc-diarmuid-1.set-aside'],
  ['servant.mechaeli.skill.sc-mechaeli-2', 'sc-mechaeli-2.uncontested-win'],
  ['servant.scathach.skill.sc-scathach-1', 'sc-scathach-1.defeat-higher-tied'],
  ['servant.scathach.skill.sc-scathach-2', 'sc-scathach-2.death-omen-victory'],
  ['servant.stheno.skill.sc-stheno-2', 'goddess-smile-win-reward'],
  ['servant.spartacus.skill.sc-spartacus-2', 'wounded-beast-roar-reward'],
  ['servant.chiron.skill.sc-chiron-2', 'sc-chiron-2.exchange'],
] as const;

const resultConditionTypes = new Set([
  'controller_won_battle', 'controller_sole_winner', 'controller_alone_at_battlefield',
  'event_location_equals_controller', 'exists_target',
]);

function containsResultCondition(condition: any): boolean {
  if (!condition || typeof condition !== 'object') return false;
  if (resultConditionTypes.has(String(condition.type))) return true;
  if (condition.type === 'not') return containsResultCondition(condition.condition);
  if (condition.type === 'or' || condition.type === 'and') return (condition.conditions ?? []).some(containsResultCondition);
  return false;
}

describe('Commit 2 phase declaration and settlement contracts', () => {
  it.each(phaseAbilities)('%s:%s declares phase-only and settles automatically', (cardId, abilityId) => {
    const abilities = (library.rules.cards as Record<string, { abilities: any[] }>)[cardId]!.abilities;
    const declaration = abilities.find(a => a.id === abilityId)!;
    const settlement = abilities.find(a => a.id === `${abilityId}.settle`)!;
    expect(declaration, `${cardId}:${abilityId}`).toBeDefined();
    expect(declaration.kind).toBe('phase_action');
    expect(declaration.activation).toMatchObject({ phase: 'combat', opens: 'controller_combat_action_window' });
    expect(declaration.effects).toEqual([]);
    expect(declaration.targets).toEqual([]);
    expect(declaration.conditions.some(containsResultCondition)).toBe(false);
    expect(settlement, `${cardId}:${abilityId}.settle`).toBeDefined();
    expect(settlement.kind).toBe('forced_trigger');
    expect(settlement.responseWindow?.opens).toBeUndefined();
    expect(settlement.conditions).toContainEqual({ type: 'source_phase_ability_used_this_round', abilityId });
  });

  it('does not gate the unpreventable loss penalty on a declaration', () => {
    const abilities = (library.rules.cards as Record<string, { abilities: any[] }>)['master.sion.skill.s7']!.abilities;
    const loss = abilities.find(a => a.id === 'sion.s7.independent-loss')!;
    expect(loss.kind).toBe('forced_trigger');
    expect(loss.activation).toEqual({ trigger: 'after_controller_loses_battle' });
    expect(loss.conditions.some(containsResultCondition)).toBe(false);
    expect(loss.conditions.some((c: any) => c.type === 'source_phase_ability_used_this_round')).toBe(false);
  });

  it('replaces Chiron per-attribute declarations with one declaration and settlement', () => {
    const abilities = (library.rules.cards as Record<string, { abilities: { id: string }[] }>)['servant.chiron.skill.sc-chiron-2']!.abilities;
    expect(abilities.map(a => a.id)).toEqual(['sc-chiron-2.exchange', 'sc-chiron-2.exchange.settle']);
  });

  it('keeps the Spartacus settlement mandatory without an optional skip', () => {
    const abilities = (library.rules.cards as Record<string, { abilities: any[] }>)['servant.spartacus.skill.sc-spartacus-2']!.abilities;
    const settle = abilities.find(a => a.id === 'wounded-beast-roar-reward.settle')!;
    expect(isAcceptedCombatOpponentPowerVpRewardAbility(settle, 'compiled')).toBe(true);
    const malformed = structuredClone(settle);
    malformed.effects[0].optional = true;
    expect(isAcceptedCombatOpponentPowerVpRewardAbility(malformed, 'compiled')).toBe(false);
  });

  it('keeps Caules battery phase actions free of battle-result conditions', () => {
    const abilities = (library.rules.cards as Record<string, { abilities: any[] }>)['master.caules.skill.s2']!.abilities;
    for (const [id, phase, opens] of [
      ['caules.s2.recharge', 'advance', 'controller_action_window'],
      ['caules.s2.overhaul', 'advance', 'controller_action_window'],
      ['caules.s2.overload', 'combat', 'controller_combat_action_window'],
    ] as const) {
      const ability = abilities.find(a => a.id === id)!;
      expect(ability.kind).toBe('phase_action');
      expect(ability.activation).toMatchObject({ phase, opens });
      expect(ability.conditions.some(containsResultCondition)).toBe(false);
      if (id !== 'caules.s2.overload') {
        expect(ability.conditions).toEqual([expect.objectContaining({
          type: 'battery_workshop_available', source: 'master.caules.skill.s1', key: 'caules.battery.shared',
        })]);
      } else {
        expect(ability.targets).toEqual([expect.objectContaining({ id: 'definition_variant', type: 'choice' })]);
      }
    }
  });

  it('keeps migrated activate_ability declarations visible to the AI policy', () => {
    const action: LegalAction = {
      type: 'activate_ability',
      cardInstanceId: 'destiny-card',
      abilityId: 'sc-artoriac-6.gain-vp-if-not-sole-winner',
    };
    const view: AbilityPlayerView = {
      phase: 'battle', round: 3, revision: 7,
      players: [{ id: 'p1', seat: 1, vp: 4, mana: 5, manaCap: 12, totalPower: 4, locationId: 'shinto' }],
      cards: [], legalActions: [action],
    };
    const matchView: MatchClientState = {
      view, priorityPlayerId: 'p1', matchId: 'ai-declaration', humanPlayerId: 'p2', round: view.round, phase: view.phase,
      directives: [], zones: [], logs: [], battleBreakdowns: [], interactionWindows: [], replay: [], finalRanking: [],
      contentPack: { id: 'fd-playtest-v1', version: 1, definitionHash: 'test' },
    };
    const input: AiDecisionInput = {
      playerId: 'p1', seed: 1, seat: 1, view, matchView, memory: createAiPublicMemory(),
      config: { difficulty: 'advanced', archetype: 'balanced' },
    };
    expect(new HeuristicPolicy().decide(input).command).toEqual(action);
  });
});
