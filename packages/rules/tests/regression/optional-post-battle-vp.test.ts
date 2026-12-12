import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import * as rules from '../../src/index';

const cases = [
  { file: 'servant.artoriac.json', card: 'servant.artoriac.skill.sc-artoriac-6',
    ability: 'sc-artoriac-6.gain-vp-if-not-sole-winner', winners: ['p1', 'p2'], amount: 2 },
  { file: 'servant.stheno.json', card: 'servant.stheno.skill.sc-stheno-2',
    ability: 'goddess-smile-win-reward', winners: ['p1'], amount: 4 },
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
  expect(card.abilities.find(a => a.id === test.ability)?.kind).toBe('optional_trigger');
  state.abilityRuntime!.pack.cards[test.card] = card;
  state.round.activePhase = 'battle';
  const source = state.cards.find(c => c.ownerPlayerId === 'p1' && c.zone === 'hand')!;
  source.definitionId = test.card;
  source.zone = 'attack_area';
  source.visibility = faceDown ? { scope: 'owner_only', ownerPlayerId: 'p1' } : { scope: 'public' };
  state.abilityRuntime!.cardState[source.instanceId] = { active, faceDown, playedRound: state.round.roundNumber };
  return { session, state };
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
  it.each([true, false])('offers the owner alone, survives signed restore, and settles only on acceptance (%s)', (accept) => {
    const { session, state } = setup(test);
    const start = state.players[0]!.vp;
    result(state, test.winners);
    expect(state.players[0]!.vp).toBe(start);

    const restored = restore(session);
    const action = rules.getLegalActions(restored.state, 'p1').find(entry =>
      entry.type === 'resolve_response' && entry.abilityId === test.ability)!;
    expect(action).toBeDefined();
    expect(rules.getLegalActions(restored.state, 'p2')).not.toContainEqual(action);
    expect(rules.dispatchAbilityCommand(restored.state, 'p2', action).ok).toBe(false);
    const decline = rules.getLegalActions(restored.state, 'p1').find(entry =>
      entry.type === 'decline_this_window' && entry.windowId === action.windowId)!;
    expect(decline).toBeDefined();
    expect(rules.dispatchAbilityCommand(restored.state, 'p1', accept ? action : decline).ok).toBe(true);
    expect(restored.state.players[0]!.vp).toBe(start + (accept ? test.amount : 0));
    expect(restored.state.abilityRuntime!.events.filter(entry =>
      entry.type === 'victory_points_adjusted' && entry.abilityId === test.ability)).toHaveLength(accept ? 1 : 0);

    const afterSettlement = restore(restored);
    result(afterSettlement.state, test.winners);
    expect(rules.dispatchAbilityCommand(afterSettlement.state, 'p1', action).ok).toBe(false);
    expect(afterSettlement.state.players[0]!.vp).toBe(start + (accept ? test.amount : 0));
  });

  it('does not offer rewards for a loss, an inactive or concealed source, or a standalone win', () => {
    for (const [active, faceDown, winners] of [
      [true, false, ['p2']],
      [false, false, test.winners],
      [true, true, test.winners],
    ] as const) {
      const { state } = setup(test, active, faceDown);
      result(state, winners);
      expect(rules.getLegalActions(state, 'p1').some(a => a.type === 'resolve_response' && a.abilityId === test.ability)).toBe(false);
    }
    const { state } = setup(test);
    rules.processAbilityEvent(state, {
      id: eventId + ':win:p1', type: 'after_controller_wins_battle', playerId: 'p1',
      resultId: eventId, battlePhaseResolutionId: 'battle-phase:1',
      battleId: 'battle-phase:1:battle:shinto:1', battlefieldId: 'shinto',
      battleParticipantIds: participants, battleResult: { winners: [...test.winners], loserIds: ['p3'] },
    });
    expect(rules.getLegalActions(state, 'p1').some(a => a.type === 'resolve_response' && a.abilityId === test.ability)).toBe(false);
  });
});

it('does not offer Artoria her shared-victory reward for a sole win', () => {
  const test = cases[0];
  const { state } = setup(test);
  result(state, ['p1']);
  expect(rules.getLegalActions(state, 'p1').some(a => a.type === 'resolve_response' && a.abilityId === test.ability)).toBe(false);
});
