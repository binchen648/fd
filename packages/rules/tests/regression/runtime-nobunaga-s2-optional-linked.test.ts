import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import archive from '../../../../data/authoring/servants/servant.nobunaga.playtest.json';

const source = 'nobu-s2';
const sourceDef = 'servant.nobunaga.skill.sc-nobunaga-2';
const activation = { type: 'activate_ability', cardInstanceId: source, abilityId: 'sc-nobunaga-2.non-magecraft-debuff' } as const;

function setup() {
  const session = rules.createMatchSession({
    startingMasterIds:['master.goredolf','master.irisviel','master.shiki-ryougi','master.zouken','master.olga-marie','master.amakusa','master.sion'],
    startingServantIds:['servant.kintoki','servant.artoriac','servant.tomoe','servant.achilles','servant.ereshkigal','servant.drake','servant.artoria-alt'],
    humanPlayerIds: ['p1', 'p2'], preserveRosterOrder:true, randomizeInitialSeats:false,
    seed: 20261212, restorePackKind: 'trusted_authoring_fixture',
  });
  const state = session.state;
  const production = rules.loadAuthoringJson(archive);
  const attacker = (id: string, basePower: number, attribute = '力量', residual = false) => ({
    id, name: id, cardType: residual ? 'servant_skill' : 'basic_attack',
    cardFace: { typeLabel: attribute, attributes: [attribute], cost: 0, basePower },
    playTiming: { phase: 'action', window: 'controller_play_card_window' },
    abilities: residual ? [{ id: 'residual', kind: 'residual', activation: {},
      lifecycle: { duration: 'while_active' } }] : [],
  });
  const attacks = rules.loadAuthoringJson({
    schemaVersion: 'fd-card-authoring-v1', id: 'nobunaga.test.attacks', name: 'Targets',
    cards: [attacker('zero', 0), attacker('two', 2), attacker('magecraft', 2, '魔术'),
      attacker('residual', 2, '力量', true), attacker('remote', 2)],
  });
  expect(production.report.filter(entry => entry.cardId === sourceDef)).toEqual([]);
  expect(attacks.report).toEqual([]);
  const pack = state.abilityRuntime!.pack;
  state.players.forEach((p, idx) => {
    p.locationId = idx < 5 ? 'miyama_town' : idx === 5 ? 'shinto' : 'magic_workshop';
    p.mana = 10;
    p.vp = 5;
  });
  state.players[0]!.servantCardId = 'servant.nobunaga';
  state.cards = [[source, sourceDef], ['zero', 'zero'], ['two', 'two'],
    ['magecraft', 'magecraft'], ['residual', 'residual'], ['remote', 'remote']].map(([instanceId, definitionId], i) => ({
    instanceId: instanceId!, definitionId: definitionId!, ownerPlayerId: 'p' + (i + 1),
    controllerPlayerId: 'p' + (i + 1), zone: 'attack_area', visibility: { scope: 'public' },
  }));
  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards, ...production.cards, ...attacks.cards } });
  for (const card of state.cards) state.abilityRuntime!.cardState[card.instanceId] = { active: true, faceDown: false, playedRound: 1 };
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  return session;
}

function restore(session: ReturnType<typeof setup>) {
  return rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
    restorePackKind: 'trusted_authoring_fixture',
  });
}
function calculateBattle(state: ReturnType<typeof setup>['state']) {
  rules.processAbilityEvent(state, {
    id: 'power-calc:1:miyama_town', type: 'after_battle_power_calculated',
    battlePhaseResolutionId: 'battle-phase:1', battleId: 'battle:1:miyama_town', battlefieldId: 'miyama_town',
    battleParticipantIds: ['p1', 'p2', 'p3', 'p4', 'p5'],
    battleParticipantPowers: Object.fromEntries(state.cards.slice(0, 5)
      .map(c => [c.controllerPlayerId, rules.calculateCardPower(state, c.instanceId).value])),
  });
}

describe('Nobunaga S2 production card: one combat activation covers both clauses', () => {
  it('does not reduce power or defeat even a pre-existing zero-power attack when not used', () => {
    const session = restore(setup());
    expect(rules.calculateCardPower(session.state, 'two').value).toBe(2);
    // Even an already-zero attack is ineligible without Nobunaga's committed use.
    expect(rules.calculateCardPower(session.state, 'zero').value).toBe(0);
    calculateBattle(session.state);
    expect(session.state.abilityRuntime!.effectDefeats ?? []).toEqual([]);
    expect(session.state.abilityRuntime!.responseWindows).toEqual([]);
  });

  it('applies both clauses after one owner activation, retains them across signed restore, and offers no second activation', () => {
    const session = setup();
    // The accepted use is tied to one physical card, not all matching copies.
    const second = 'nobu-s2-unarmed-copy';
    session.state.cards.push({ ...session.state.cards[0]!, instanceId: second });
    session.state.abilityRuntime!.cardState[second] = { active: true, faceDown: false, playedRound: 1 };
    expect(session.dispatchPlayerAction('p2', activation).ok).toBe(false);
    const result = session.dispatchPlayerAction('p1', activation);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
    const restored = restore(session);
    expect(restored.dispatchPlayerAction('p1', activation).ok).toBe(false);
    const state = restored.state;
    expect(rules.calculateCardPower(state, 'zero').value).toBe(0);
    expect(rules.calculateCardPower(state, 'two').value).toBe(0);
    expect(rules.calculateCardPower(state, 'residual').value).toBe(0);
    expect(rules.calculateCardPower(state, 'magecraft').value).toBe(2);
    expect(rules.calculateCardPower(state, 'remote').value).toBe(2);
    calculateBattle(state);
    expect(state.abilityRuntime!.effectDefeats?.map(effect => [effect.sourceCardId, effect.targetPlayerIds])).toEqual([[source, ['p2','p3']]]);
    expect(state.abilityRuntime!.responseWindows).toEqual([]);
    calculateBattle(state);
    expect(state.abilityRuntime!.effectDefeats?.map(effect => [effect.sourceCardId, effect.targetPlayerIds])).toEqual([[source, ['p2','p3']]]);
  });
});
