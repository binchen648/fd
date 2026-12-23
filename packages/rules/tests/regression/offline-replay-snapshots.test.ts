import { describe, expect, it } from 'vitest';
import { createMatchRoom, restoreMatchRoom } from '../../src/match-room';

const MASTERS = [
  'master.kayneth', 'master.waver', 'master.irisviel', 'master.maiya',
  'master.gatou', 'master.shinji', 'master.fiore',
] as const;
const SERVANTS = [
  'servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt',
  'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki',
] as const;

function createRoom(offlineReplaySnapshots?: 'none') {
  const room = createMatchRoom({
    roomId: offlineReplaySnapshots ? 'offline-light-replay' : 'full-replay',
    seed: 20260907,
    emptySeats: true,
    hostClientId: 'host',
    manualAiSteps: true,
    startingMasterIds: MASTERS,
    startingServantIds: SERVANTS,
    persistenceSecret: 'offline-replay-test-secret',
    persistenceScope: 'offline-replay-test-scope',
    ...(offlineReplaySnapshots ? { offlineReplaySnapshots } : {}),
  });
  room.manageBotSeat('host', 'fill_all');
  room.startMatch('host');
  return room;
}

describe('opt-in offline replay snapshots', () => {
  it('keeps full snapshots by default and skips them only for offline none mode while keeping replay metadata', () => {
    const full = createRoom();
    expect(full.session!.replaySnapshots.length).toBeGreaterThan(0);

    const light = createRoom('none');
    const session = light.session!;
    expect(session.replaySnapshots).toHaveLength(0);
    expect(session.replay.length).toBeGreaterThan(0);

    const snapshot = light.serializeRoom(false);
    expect(snapshot.session?.offlineReplaySnapshots).toBe('none');
    expect(snapshot.session?.replaySnapshots).toEqual([]);
    expect(snapshot.session?.replay).toEqual(session.replay);

    const restored = restoreMatchRoom(JSON.parse(JSON.stringify(snapshot)), light.getPersistenceContext());
    const restoredSession = restored.session!;
    expect(restoredSession.replay).toEqual(snapshot.session!.replay);
    expect(restoredSession.replaySnapshots).toHaveLength(0);
    expect(restoredSession.restoreToCheckpoint('checkpoint:1')).toBe(false);

    const beforeReplay = restoredSession.replay.length;
    const passed = restored.endClientTurn('host');
    expect(passed.ok, JSON.stringify(passed.rejection)).toBe(true);
    expect(restoredSession.replay.length).toBeGreaterThan(beforeReplay);
    expect(restoredSession.replaySnapshots).toHaveLength(0);

    const nextSnapshot = restored.serializeRoom(false);
    expect(nextSnapshot.session?.offlineReplaySnapshots).toBe('none');
    expect(nextSnapshot.session?.replaySnapshots).toEqual([]);
    const nextRestored = restoreMatchRoom(JSON.parse(JSON.stringify(nextSnapshot)), restored.getPersistenceContext());
    expect(nextRestored.session!.replaySnapshots).toHaveLength(0);
    expect(nextRestored.session!.serializeSession(false).offlineReplaySnapshots).toBe('none');
  });

  it('still restores a full default-mode snapshot with its replay history intact', () => {
    const full = createRoom();
    const snapshot = full.serializeRoom(false);
    expect(snapshot.session?.offlineReplaySnapshots).toBeUndefined();
    expect(snapshot.session?.replaySnapshots.length).toBeGreaterThan(0);
    const restored = restoreMatchRoom(JSON.parse(JSON.stringify(snapshot)), full.getPersistenceContext());
    expect(restored.session!.replaySnapshots.length).toBe(snapshot.session!.replaySnapshots.length);
  });

  it('rejects mode forgery, stripped mode markers, tampered seals and mixed light snapshots', () => {
    const full = createRoom();
    const light = createRoom('none');
    const fullSnapshot = structuredClone(full.serializeRoom(false));
    const lightSnapshot = structuredClone(light.serializeRoom(false));

    const forgedLightFromFull = structuredClone(fullSnapshot);
    forgedLightFromFull.session!.offlineReplaySnapshots = 'none';
    forgedLightFromFull.session!.replaySnapshots = [];
    expect(() => restoreMatchRoom(forgedLightFromFull, full.getPersistenceContext()))
      .toThrow(/deferred runtime state authority/i);

    const strippedLight = structuredClone(lightSnapshot);
    delete strippedLight.session!.offlineReplaySnapshots;
    expect(() => restoreMatchRoom(strippedLight, light.getPersistenceContext()))
      .toThrow(/replay snapshot container/i);

    const tamperedSeal = structuredClone(lightSnapshot);
    tamperedSeal.session!.deferredRuntimeStateSeal!.mac = '0'.repeat(64);
    expect(() => restoreMatchRoom(tamperedSeal, light.getPersistenceContext()))
      .toThrow(/deferred runtime state authority/i);

    const mixedLight = structuredClone(lightSnapshot);
    mixedLight.session!.replaySnapshots = structuredClone(fullSnapshot.session!.replaySnapshots);
    expect(() => restoreMatchRoom(mixedLight, light.getPersistenceContext()))
      .toThrow(/offline replay metadata/i);
  });
});
