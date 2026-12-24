import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import * as rules from '../../src/index';

const cases = [
  { file: 'servant.artoriac.json', card: 'servant.artoriac.skill.sc-artoriac-6',
    ability: 'sc-artoriac-6.gain-vp-if-not-sole-winner', winners: ['p1', 'p2'], amount: 2 },
  { file: 'servant.scathach.playtest.json', card: 'servant.scathach.skill.sc-scathach-2',
    ability: 'sc-scathach-2.death-omen-victory', winners: ['p1'], amount: 2 },
] as const;
type Scenario = typeof cases[number];
const persistence = {
  restorePackKind: 'trusted_authoring_fixture' as const,
  persistenceSecret: 'fb2-49-persistence-secret:' + '6a'.repeat(32),
  persistenceScope: 'fb2-49-persistence-scope:' + '2b'.repeat(32),
};
const eventId = 'battle-phase:1:battle:shinto:1:result';
const participants = ['p1', 'p2', 'p3'];

function setup(test: Scenario, active = true, faceDown = false) {
  const session = afterKiritsuguSetup(rules.createMatchSession({
    ...persistence, seed: 20260904, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'],
  }));
  const { state } = session;
  const pack = rules.loadAuthoringJson(JSON.parse(readFileSync('data/authoring/servants/' + test.file, 'utf8')));
  expect(pack.report).toEqual([]);
  const card = pack.cards[test.card]!;
  expect(card.abilities.find(a => a.id === test.ability)?.kind).toBe('phase_action');
  expect(card.abilities.find(a => a.id === test.ability + '.settle')).toMatchObject({
    kind: 'forced_trigger',
    activation: { trigger: 'after_controller_wins_battle' },
  });
  state.abilityRuntime!.pack.cards[test.card] = card;
  state.round.activePhase = 'battle';
  state.modeState={...state.modeState,cardPlayForbids:[]};
  state.round.prioritySeat = 1;
  const source = state.cards.find(c => c.ownerPlayerId === 'p1' && c.zone === 'hand')!;
  source.definitionId = test.card;
  source.zone = 'attack_area';
  source.visibility = faceDown ? { scope: 'owner_only', ownerPlayerId: 'p1' } : { scope: 'public' };
  state.abilityRuntime!.cardState[source.instanceId] = { active, faceDown, playedRound: state.round.roundNumber };
  return { session, state, source };
}

function declare(state: ReturnType<typeof setup>['state'], source: ReturnType<typeof setup>['source'], ability: string) {
  const action = rules.getLegalActions(state, 'p1').find(entry =>
    entry.type === 'activate_ability' && entry.cardInstanceId === source.instanceId && entry.abilityId === ability);
  if (!action) return false;
  return rules.dispatchAbilityCommand(state, 'p1', action).ok;
}

function result(state: ReturnType<typeof setup>['state'], winners: readonly string[]) {
  rules.processAbilityEvent(state, {
    id: eventId, type: 'after_battle_result_determined', resultId: eventId,
    battlePhaseResolutionId: 'battle-phase:1', battleId: 'battle-phase:1:battle:shinto:1',
    battlefieldId: 'shinto', battleParticipantIds: participants,
    battleResult: { winners: [...winners], loserIds: participants.filter(id => !winners.includes(id)) },
  });
}

function restore(session: ReturnType<typeof rules.createMatchSession>) {
  return rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), persistence);
}

describe.each(cases)('$ability', (test) => {
  it('declares in combat, settles automatically after the shared win, and does not replay', () => {
    const { session, state, source } = setup(test);
    const start = state.players[0]!.vp;
    expect(declare(state, source, test.ability)).toBe(true);
    const restored = restore(session);
    result(restored.state, test.winners);
    expect(restored.state.players[0]!.vp).toBe(start + test.amount);
    expect(restored.state.abilityRuntime!.responseWindows).toEqual([]);
    expect(restored.state.abilityRuntime!.events).toContainEqual(expect.objectContaining({
      type: 'victory_points_adjusted', abilityId: test.ability + '.settle', delta: test.amount,
    }));
    const afterSettlement = restore(restored);
    result(afterSettlement.state, test.winners);
    expect(afterSettlement.state.players[0]!.vp).toBe(start + test.amount);
    expect(afterSettlement.state.abilityRuntime!.events.filter(entry =>
      entry.type === 'victory_points_adjusted' && entry.abilityId === test.ability + '.settle')).toHaveLength(1);
  });

  it('does not award without declaration, for a loss, or for an inactive or concealed source', () => {
    const { state, source } = setup(test);
    result(state, test.winners);
    expect(state.players[0]!.vp).toBe(0);

    for (const [active, faceDown, winners] of [
      [true, false, ['p2']],
      [false, false, test.winners],
      [true, true, test.winners],
    ] as const) {
      const attempted = setup(test, active, faceDown);
      if (declare(attempted.state, attempted.source, test.ability)) result(attempted.state, winners);
      expect(rules.getLegalActions(attempted.state, 'p1').some(a => a.type === 'resolve_response' && a.abilityId === test.ability)).toBe(false);
      expect(attempted.state.players[0]!.vp).toBe(0);
    }
    void source;
  });
});

it('does not award Artoria the shared-victory reward for a sole win', () => {
  const test = cases[0];
  const { state, source } = setup(test);
  expect(declare(state, source, test.ability)).toBe(true);
  result(state, ['p1']);
  expect(state.players[0]!.vp).toBe(0);
});
