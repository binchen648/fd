import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

it('shares only detached immutable replay definitions without changing the saved wire data', () => {
  const session = afterKiritsuguSetup(createMatchSession({
    seed: 20260914,
    startingMasterIds: ['master.kiritsugu', 'master.kayneth', 'master.shinji', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
    startingServantIds: referenceSevenServants,
  }));
  expect(session.replaySnapshots.length).toBeGreaterThan(1);
  const first = session.replaySnapshots[0]!.state.abilityRuntime!.pack;
  const live = session.state.abilityRuntime!.pack;
  expect(first).not.toBe(live);
  expect(Object.isFrozen(first.cards)).toBe(true);
  expect(session.replaySnapshots.every(snapshot => snapshot.state.abilityRuntime!.pack === first)).toBe(true);

  const saved = session.serializeSession();
  expect(saved.replaySnapshots[0]!.state.abilityRuntime!.pack).not.toBe(first);
  const wire = JSON.stringify(saved);
  const restored = restoreMatchSession(JSON.parse(wire));
  const restoredFirst = restored.replaySnapshots[0]!.state.abilityRuntime!.pack;
  expect(restored.replaySnapshots.every(snapshot => snapshot.state.abilityRuntime!.pack === restoredFirst)).toBe(true);
  expect(restored.state.abilityRuntime!.pack).not.toBe(restoredFirst);
  expect(JSON.stringify(restored.serializeSession())).toBe(wire);

  const id = restored.replaySnapshots[0]!.checkpointId;
  expect(restored.restoreToCheckpoint(id)).toBe(true);
  expect(restored.state.abilityRuntime!.pack).not.toBe(restoredFirst);
  expect(restored.state.abilityRuntime!.pack).toEqual(restoredFirst);
});
