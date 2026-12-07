import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAuthoringJson } from '../../src/ability/loader';
import { advanceAbilityPhase, calculateCardPower, dispatchAbilityCommand, initializeAbilityRuntime, isProtectedFromOpponentEffects, resolveEffect } from '../../src/ability/interpreter';
import type { EffectContext, RuleNode } from '../../src/ability/types';
import type { GameState } from '../../src/schema/game';
import { grantMana, isTimedGlobalResourceSuppressionValidForRestore, timedResourceSuppressed } from '../../src/core/rule-overrides';
import { createSeededGameState } from '../../src/tools/seeded-state';

const GATOU = 'master.gatou.skill.seeker';
const SITONAI = 'servant.sitonai.skill.sc-sitonai-2';
const FREEZE = 'sc-sitonai-2.freeze-draw';
const magic = { type: 'has_attribute', attribute: '魔术' };
const protection = { id: 'ward', rule: 'attack.currentPower', operation: 'ignore',
  scope: { object: 'attack_card', subject: 'controller', constraints: [magic] } };
const ability = (id: string, modifier: RuleNode) => ({
  id, kind: 'phase_action', activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
  lifecycle: { duration: 'this_round' }, ruleModifiers: [modifier], execution: { mode: 'automatic' },
});
const skill = (id: string, abilities: unknown[]) => ({
  id, name: id, cardType: 'servant_skill', cardFace: { cost: 0, basePower: 0 },
  playTiming: { phase: 'action', window: 'controller_play_card_window' }, abilities,
});
const attack = (id: string, attribute: string) => ({
  ...skill(id, []), cardType: 'basic_attack', cardFace: { cost: 0, basePower: 3, attributes: [attribute] },
});
const archive = (path: string) => loadAuthoringJson(JSON.parse(readFileSync(path, 'utf8')));
const fixture = (cards: unknown[]) => loadAuthoringJson({ schemaVersion: 'fd-card-authoring-v1', id: 'fixture.scopes',
  name: 'Scoped effect fixture', cards });
const modifier = (id: string, subject: string, operation: string, value: number) => ({
  id, rule: 'attack.currentPower', operation, value, scope: { object: 'attack_card', subject },
});

function setup(meditation = false) {
  const s = createSeededGameState({ activeSeats: [1, 2, 3] });
  const gatou = archive('data/authoring/masters/master.gatou.json');
  const sitonai = archive('data/authoring/servants/servant.sitonai.playtest.json');
  const extras = fixture([
    skill('fixture.power-ward', [ability('ward', protection), ability('own', modifier('own', 'controller', 'add', 2))]),
    skill('fixture.power-hit', [ability('hit', modifier('other', 'opponents_same_battlefield', 'set', 0))]),
    attack('fixture.magic', '魔术'), attack('fixture.strength', '力量'),
  ]);
  expect([...gatou.report, ...sitonai.report, ...extras.report]).toEqual([]);
  s.cards = [];
  s.round = { roundNumber: 2, activePhase: 'action', prioritySeat: 1 };
  s.players.forEach(p => { p.mana = 8; p.locationId = 'shinto'; });
  s.players.find(p => p.id === 'p2')!.masterCardId = 'master.gatou';
  initializeAbilityRuntime(s, { ...extras, cards: { ...extras.cards, ...gatou.cards, ...sitonai.cards } });
  const mode = s as GameState & { modeState: { masterDirectives?: unknown[] } };
  mode.modeState = meditation ? { masterDirectives: [{ controllerId: 'p2', directive: 'spend_command_spell', round: 2 }] } : {};
  const place = (instanceId: string, definitionId: string, ownerPlayerId: string, zone: 'attack_area'|'skill'|'deck', faceDown = false) => {
    const visibility = faceDown || zone !== 'attack_area' ? { scope: 'owner_only' as const, ownerPlayerId } : { scope: 'public' as const };
    s.cards.push({ instanceId, definitionId, ownerPlayerId, controllerPlayerId: ownerPlayerId, zone, visibility });
    s.abilityRuntime!.cardState[instanceId] = { active: zone === 'attack_area' && !faceDown, faceDown, playedRound: 2 };
  };
  place('gatou', GATOU, 'p2', 'skill');
  place('sitonai', SITONAI, 'p1', 'attack_area');
  place('sitonai-copy', SITONAI, 'p2', 'attack_area');
  place('sitonai-copy-3', SITONAI, 'p3', 'attack_area');
  place('ward', 'fixture.power-ward', 'p2', 'attack_area');
  place('hit', 'fixture.power-hit', 'p1', 'attack_area');
  return { s, place };
}
function activate(s: GameState, playerId: string, cardInstanceId: string, abilityId: string) {
  s.round.prioritySeat = s.players.find(p => p.id === playerId)!.seat;
  const result = dispatchAbilityCommand(s, playerId, { type: 'activate_ability', cardInstanceId, abilityId });
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}
function move(s: GameState, ids: string[], to: string) {
  const ctx: EffectContext = { controllerId: 'p1', sourceCardId: 'sitonai', abilityId: FREEZE, variables: {}, selections: { target: ids } };
  resolveEffect(s, ctx, { type: 'move_card', target: 'target', to: { zone: to }, face: 'face_up', bind: 'moved' });
  return ctx.bindings!.moved!;
}

describe('scoped opponent ability effects', () => {
  it('checks actual recipients of the official freeze and does not overwrite a still-active source', () => {
    const { s, place } = setup(true);
    place('gatou-deck', 'fixture.magic', 'p2', 'deck');
    place('other-deck', 'fixture.magic', 'p3', 'deck');
    activate(s, 'p1', 'sitonai', FREEZE);
    expect(isProtectedFromOpponentEffects(s, 'p2', 'p1')).toBe(true);
    expect(['p1', 'p2', 'p3'].map(id => timedResourceSuppressed(s, 'normal_card_draw', id))).toEqual([true, false, true]);
    const ctx = { controllerId: 'p2', sourceCardId: 'ward', abilityId: 'ward', variables: {}, selections: {} };
    resolveEffect(s, ctx, { type: 'draw_cards', count: 1 });
    expect(s.cards.find(c => c.instanceId === 'gatou-deck')!.zone).toBe('hand');
    activate(s, 'p2', 'sitonai-copy', FREEZE);
    expect(timedResourceSuppressed(s, 'normal_card_draw', 'p2')).toBe(true); // own source is not immune
    activate(s, 'p3', 'sitonai-copy-3', FREEZE);
    expect(timedResourceSuppressed(s, 'normal_card_draw', 'p2')).toBe(true); // later opposing freeze cannot replace own source
    expect(timedResourceSuppressed(s, 'normal_card_draw', 'p3')).toBe(true);
    expect(isTimedGlobalResourceSuppressionValidForRestore(structuredClone(s))).toBe(true);
    advanceAbilityPhase(s, 'round_start', 3);
    expect(timedResourceSuppressed(s, 'normal_card_draw', 'p2')).toBe(true); // Meditation expired
    advanceAbilityPhase(s, 'round_start', 4);
    expect(timedResourceSuppressed(s, 'normal_card_draw', 'p3')).toBe(false);
  });

  it('applies the same source distinction on the reversed resource gain branch', () => {
    const { s } = setup(true);
    s.abilityRuntime!.cardState.sitonai!.reversed = true;
    activate(s, 'p1', 'sitonai', 'sc-sitonai-2.freeze-mana-gain');
    expect(grantMana(s, 'p2', 2).actualAmount).toBe(2);
    expect(grantMana(s, 'p3', 2).actualAmount).toBe(0);
  });

  it('does not flip or report an immune card, but still moves and reveals other legal targets', () => {
    const { s, place } = setup(true);
    place('protected', 'fixture.magic', 'p2', 'attack_area', true);
    place('ordinary', 'fixture.magic', 'p3', 'attack_area', true);
    const binding = move(s, ['protected', 'ordinary'], 'discard');
    expect(s.cards.find(c => c.instanceId === 'protected')).toMatchObject({ zone: 'attack_area', visibility: { scope: 'owner_only' } });
    expect(s.abilityRuntime!.cardState.protected!.faceDown).toBe(true);
    expect(s.cards.find(c => c.instanceId === 'ordinary')).toMatchObject({ zone: 'discard', visibility: { scope: 'public' } });
    expect(binding).toMatchObject({ affectedCount: 1, affectedCardIds: ['ordinary'] });
  });

  it('still allows explicit same-zone activation and records the actual state change', () => {
    const { s, place } = setup();
    place('dark', 'fixture.magic', 'p3', 'attack_area', true);
    const binding = move(s, ['dark'], 'attack_area');
    expect(s.abilityRuntime!.cardState.dark).toMatchObject({ active: true, faceDown: false });
    expect(binding.affectedCardIds).toEqual(['dark']);
    expect(move(s, ['dark'], 'attack_area').affectedCardIds ?? []).toEqual([]);
  });

  it('filters only opposing current-power changes for matching cards, keeping own and environmental additions', () => {
    const { s, place } = setup();
    place('magic', 'fixture.magic', 'p2', 'attack_area');
    place('strength', 'fixture.strength', 'p2', 'attack_area');
    place('other-magic', 'fixture.magic', 'p3', 'attack_area');
    activate(s, 'p1', 'hit', 'hit');
    expect(calculateCardPower(s, 'magic', 1).value).toBe(0);
    activate(s, 'p2', 'ward', 'ward');
    activate(s, 'p2', 'ward', 'own');
    expect(calculateCardPower(s, 'magic', 1)).toMatchObject({ value: 6, lines: expect.arrayContaining([{ label: 'own', value: 6 }]) });
    expect(calculateCardPower(s, 'strength').value).toBe(0);
    expect(calculateCardPower(s, 'other-magic').value).toBe(0);
    advanceAbilityPhase(s, 'round_start', 3);
    expect(calculateCardPower(s, 'magic').value).toBe(3);
  });

  it('rejects a card-current protection with an unconsumed object or unsupported operation', () => {
    const result = fixture([skill('fixture.bad', [
      ability('bad-target', { ...protection, scope: { object: 'all_players', subject: 'controller' } }),
      ability('bad-operation', { ...protection, operation: 'lock' }),
      ability('bad-filter', { ...protection, scope: {...protection.scope,constraints:[{type:'not'}]} }),
      {...ability('bad-lifecycle',protection),kind:'passive',activation:{trigger:'while_active'}},
    ])]);
    expect(result.report.filter(r => r.reason.includes('current-power'))).toHaveLength(4);
  });
});
