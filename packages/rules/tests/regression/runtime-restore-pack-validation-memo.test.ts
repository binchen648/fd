import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { expect, it, vi } from 'vitest';
import * as executablePack from '../../src/ability/executable-card-pack';
import { createMatchSession, restoreMatchSession, type MatchSessionSnapshot } from '../../src/match-session';
import { referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

function savedRoom() {
  const context = { persistenceScope: 'pack-memo-regression', persistenceSecret: 'pack-memo-test-key' };
  const session = afterKiritsuguSetup(createMatchSession({
    ...context,
    seed: 20260914,
    startingMasterIds: ['master.kiritsugu', 'master.kayneth', 'master.shinji', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
    startingServantIds: referenceSevenServants,
  }));
  const json = JSON.stringify(session.serializeSession());
  const read = () => JSON.parse(json) as MatchSessionSnapshot;
  return { context, json, read };
}

it('reuses only identical verified JSON packs within one restore and keeps signed wire data identical', () => {
  const { context, json, read } = savedRoom();
  expect(read().replaySnapshots.length).toBeGreaterThan(1);
  const fullVerifications = vi.spyOn(executablePack, 'assertExecutableCardPack');
  try {
    expect(JSON.stringify(restoreMatchSession(read(), context).serializeSession())).toBe(json);
    const inProcessChecks = fullVerifications.mock.calls.length;
    expect(inProcessChecks).toBeGreaterThan(1);
    for (let request = 0; request < 2; request += 1) {
      fullVerifications.mockClear();
      expect(JSON.stringify(restoreMatchSession(read(), context, true, 'parsed_http_json').serializeSession())).toBe(json);
      expect(fullVerifications).toHaveBeenCalledTimes(1);
    }
  } finally {
    fullVerifications.mockRestore();
  }
});

it('fully verifies a mismatched historical pack even after seeing repeated valid packs', () => {
  const { context, read } = savedRoom();
  const snapshot = read();
  const historicalPack = snapshot.replaySnapshots.at(-1)!.state.abilityRuntime!.pack;
  Object.values(historicalPack.cards)[0]!.name += ' (mismatched fixture)';
  const fullVerifications = vi.spyOn(executablePack, 'assertExecutableCardPack');
  try {
    expect(() => restoreMatchSession(snapshot, context, true, 'parsed_http_json'))
      .toThrow('Invalid FB2-49 replay snapshot container');
    expect(fullVerifications).toHaveBeenCalledTimes(2);
  } finally {
    fullVerifications.mockRestore();
  }
});

it('still rejects an altered historical state when every pack matches', () => {
  const { context, read } = savedRoom();
  const snapshot = read();
  snapshot.replaySnapshots.at(-1)!.state.players[0]!.mana += 1;
  expect(() => restoreMatchSession(snapshot, context, true, 'parsed_http_json'))
    .toThrow(/replay checkpoint lineage|replay manifest|replay deferred runtime state authority/);
});
