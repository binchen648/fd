import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

it('preserves the opening deck-size receipt for Shuten across round-mode reset and signed restore', () => {
  const startingServantIds = referenceSevenServants.map(id => id === 'servant.tomoe' ? 'servant.shuten' : id);
  const session = createMatchSession({ startingServantIds, seed: 20261126 });
  const before = session.state.abilityRuntime!.shutenStartingDeckSizes;
  expect(before).toEqual(Object.fromEntries(session.state.players.map(p => [p.id,12])));
  session.state.modeState = {};
  const loaded = restoreMatchSession(session.serializeSession());
  expect(loaded.state.abilityRuntime!.shutenStartingDeckSizes).toEqual(before);
  expect(loaded.state.players.some(p => p.servantCardId === 'servant.shuten')).toBe(true);
});

it('does not write a Shuten receipt for a match that merely has her definition in the library', () => {
  const session = createMatchSession({ startingServantIds: referenceSevenServants, seed: 20261126 });
  expect(session.state.abilityRuntime!.shutenStartingDeckSizes).toBeUndefined();
  expect(restoreMatchSession(session.serializeSession()).state.abilityRuntime!.shutenStartingDeckSizes).toBeUndefined();
});
