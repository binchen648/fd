import { expect, it } from 'vitest';
import { restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { createPostOpeningSession, dispatch, humans, type Session } from '../acceptance/seven-roster-test-helpers';

it('allows only Pepe and the owner to inspect a real private opponent discard across restore', () => {
  const auth = { persistenceSecret: 'p06-pepe-discard-test', persistenceScope: 'p06-pepe-discard' };
  const room = createPostOpeningSession({
    ...auth, seed: 17, preserveRosterOrder: true, humanPlayerIds: humans,
    startingMasterIds: ['master.irisviel', 'master.peperoncino', 'master.kayneth', 'master.shinji',
      'master.kiritsugu', 'master.maiya', 'master.gatou'],
  });
  const state = room.state;
  expect(state.players.find(p => p.id === 'p2')?.masterCardId).toBe('master.peperoncino');
  expect(state.ruleOverrides?.viewOpponentDiscardPlayerIds).toContain('p2');
  const conversion = state.cards.find(c =>
    c.ownerPlayerId === 'p1' && c.definitionId === 'master.irisviel.skill.conversion-magic',
  )!;
  expect(conversion.zone).toBe('skill');
  advanceAbilityPhase(state, 'advance', state.round.roundNumber);
  state.round.prioritySeat = 1;
  const hand = state.cards.filter(c => c.ownerPlayerId === 'p1' && c.zone === 'hand')
    .map(c => ({ instanceId: c.instanceId, definitionId: c.definitionId }));
  expect(hand.length).toBeGreaterThan(0);
  for (const viewer of ['p2', 'p3', 'spectator:p06']) {
    const prior = room.projectToClientState(viewer);
    expect(prior.view.cards.some(c => hand.some(h => h.instanceId === c.instanceId))).toBe(false);
  }

  // Conversion Magic discards the hand without publishing its faces to everyone.
  dispatch(room, 'p1', { type: 'activate_ability', cardInstanceId: conversion.instanceId, abilityId: 'conversion-magic.preparation' });
  for (const h of hand) {
    expect(state.cards.find(c => c.instanceId === h.instanceId)).toMatchObject({
      zone: 'discard', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    });
  }
  const check = (match: Session) => {
    const owner = match.projectToClientState('p1');
    const pepe = match.projectToClientState('p2');
    const inspection = pepe.zones.find(z => z.id === 'opponent_discard')!;
    for (const c of hand) {
      expect(owner.view.cards.find(item => item.instanceId === c.instanceId)?.definitionId).toBe(c.definitionId);
      expect(inspection.cardIds).toContain(c.instanceId);
      for (const viewer of ['p3', 'spectator:p06']) {
        const raw = JSON.stringify(match.projectToClientState(viewer));
        expect(raw).not.toContain(c.instanceId);
      }
      expect.soft(pepe.view.cards.find(item => item.instanceId === c.instanceId)).toMatchObject({
        definitionId: c.definitionId, zone: 'discard', publiclyVisible: false,
      });
    }
  };
  check(room);
  const restored = restoreMatchSession(room.serializeSession(), auth);
  expect(restored.state.ruleOverrides?.viewOpponentDiscardPlayerIds).toContain('p2');
  check(restored);
});
