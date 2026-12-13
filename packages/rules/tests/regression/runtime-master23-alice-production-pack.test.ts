
import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { getLegalActions, projectAbilityState } from '../../src/ability/interpreter';

it('admits Alice in the default pack and preserves the chosen Phantom presence on restore', () => {
  const alice = 'master.alice';
  const source = alice + '.skill.s1';
  const auth = { persistenceSecret: 'alice-admission', persistenceScope: 'alice-admission' };
  const seats = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
  const masters = [alice, 'master.bazett', 'master.kayneth', 'master.shinji',
    'master.kiritsugu', 'master.maiya', 'master.gatou'];
  const servants = Object.entries(pack.rules.decks).filter(([, deck]) => deck.length === 12)
    .slice(0, 7).map(([id]) => id);
  expect(pack.masters.find(master => master.id === alice)?.skillCardIds)
    .toEqual([source, alice + '.skill.s2', alice + '.skill.ascension']);
  const session = new MatchSession({ ...auth, seed: 17, startingMasterIds: masters,
    startingServantIds: servants, humanPlayerIds: seats });
  for (let n = 0; n < 24; n++) {
    const runtime = session.state.abilityRuntime!;
    const pending = runtime.pendingDecision;
    const window = runtime.responseWindows[0];
    if (!pending && !window) break;
    const result = pending
      ? session.dispatchPlayerAction(pending.controllerId, {
          type: 'choose_target', decisionId: pending.id, selectedIds: pending.candidates.slice(0, pending.min),
        })
      : session.dispatchPlayerAction(window!.controllerId, { type: 'decline_this_window', windowId: window!.id });
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  }
  const state = session.state;
  const actor = state.players.find(player => player.masterCardId === alice)!;
  const opponent = state.players.find(player => player.id !== actor.id)!;
  expect(state.players).toHaveLength(7);
  const card = state.cards.find(candidate => candidate.definitionId === source && candidate.ownerPlayerId === actor.id)!;
  expect(card.zone).toBe('skill');
  state.round = { ...state.round, roundNumber: 2, activePhase: 'preparation', prioritySeat: actor.seat };
  for (const player of state.players) player.locationId = player.id === actor.id ? 'miyama_town' : 'magic_workshop';
  const activate = { type: 'activate_ability', cardInstanceId: card.instanceId, abilityId: 'alice.s1.deploy' } as const;
  expect(getLegalActions(state, actor.id)).not.toContainEqual(expect.objectContaining(activate));
  expect(session.dispatchPlayerAction(actor.id, activate).ok).toBe(false);
  state.round.activePhase = 'advance';
  expect(getLegalActions(state, actor.id)).toContainEqual(expect.objectContaining(activate));
  expect(session.dispatchPlayerAction(actor.id, activate).ok).toBe(true);
  const pending = state.abilityRuntime!.pendingDecision!;
  expect(pending.candidates).toContain('shinto');
  expect(projectAbilityState(state, opponent.id).pendingDecision).toBeUndefined();
  expect(session.dispatchPlayerAction(opponent.id, {
    type: 'choose_target', decisionId: pending.id, selectedIds: ['shinto'],
  }).ok).toBe(false);
  expect(session.dispatchPlayerAction(actor.id, {
    type: 'choose_target', decisionId: pending.id, selectedIds: ['shinto'],
  }).ok).toBe(true);
  const restored = restoreMatchSession(session.serializeSession(), auth);
  expect(projectAbilityState(restored.state, opponent.id).extraPlayerPresences).toContainEqual(expect.objectContaining({
    playerId: actor.id, locationId: 'shinto', kind: 'alice_phantom',
  }));
  expect(restored.dispatchPlayerAction(actor.id, activate).ok).toBe(false);
});
