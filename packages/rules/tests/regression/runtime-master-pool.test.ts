import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/playtest-pack-loader';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import type { MatchSession } from '../../src/match-session';

async function withPool(size: number) {
  const { library } = compileLoadedPlaytestPack(loadPlaytestContentPack(
    'data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() },
  ));
  // These synthetic pools always start from the original seven, not the current
  // production roster, so size 7 and size 8 stay exact after later admissions.
  const originalIds = [...referenceSevenMasters];
  const admitted = new Set<string>(originalIds);
  const omitted = library.masters.filter(master => !admitted.has(master.id)).map(master => master.id);
  library.masters = library.masters.filter(master => admitted.has(master.id));
  library.rules.archives = library.rules.archives.filter(archive => !omitted.includes(archive.id));
  library.cards = library.cards.filter(card => !omitted.some(id => card.id.startsWith(id + '.')));
  expect(library.masters.map(master => master.id).sort()).toEqual([...originalIds].sort());
  // Structural pool fixtures only: none represents one of B's 23 candidates,
  // and no authoring/pack/library file is changed or granted admission.
  const extraIds: string[] = [];
  for (let index = originalIds.length; index < size; index++) {
    const id = `master.pool-fixture-${index}`;
    extraIds.push(id);
    library.rules.archives.push({
      schemaVersion: 'fd-card-authoring-v1', archiveType: 'master_skill_card_archive',
      id, name: id, publicInformation: { type: 'master_package', initialMana: 4 },
      cards: [{
        id: `${id}.source`, name: 'Structural source', cardType: 'master_skill',
        owner: { type: 'master', id }, printedText: 'Pool geometry fixture only.',
        cardFace: { cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [], abilities: [],
      }],
    } as any);
  }
  const rules = compileExecutableCardPack(library);
  expect(Object.values(rules.characters).filter(character => character.kind === 'master')).toHaveLength(size);
  vi.resetModules();
  vi.doMock('../../../../data/generated/fd-playtest-v1.content-library.json', () => ({ default: { ...library, rules } }));
  const session = await import('../../src/match-session');
  const room = await import('../../src/match-room');
  return { ...session, ...room, originalIds, extraIds, allIds: [...originalIds, ...extraIds] };
}

afterEach(() => {
  vi.doUnmock('../../../../data/generated/fd-playtest-v1.content-library.json');
  vi.resetModules();
});

function checkSeven(session: MatchSession) {
  expect(session.state.players).toHaveLength(7);
  expect(session.pairings).toHaveLength(7);
  expect(new Set(session.pairings.map(pairing => pairing.master.id)).size).toBe(7);
  expect(new Set(session.pairings.map(pairing => pairing.servant.id)).size).toBe(7);
  expect(Object.keys(session.state.servantOwnership ?? {})).toHaveLength(7);
  expect(session.state.cards.every(card => session.state.players.some(player => player.id === card.ownerPlayerId))).toBe(true);
}

describe('production master pool selection and seven-seat Session/Room', () => {
  it.each([8, 30])('draws seven unique masters from a pool of %i without extra seats or pairings', async size => {
    const runtime = await withPool(size);
    const first = runtime.createMatchSession({ seed: 120202, humanPlayerIds: ['p1'] });
    checkSeven(first);
    const repeated = runtime.createMatchSession({ seed: 120202, humanPlayerIds: ['p1'] });
    expect(repeated.pairings).toEqual(first.pairings);
    expect(first.pairings.every(pairing => runtime.allIds.includes(pairing.master.id))).toBe(true);
  });

  it('accepts a server-selected seven-master subset and restores the same authoritative roster', async () => {
    const runtime = await withPool(30);
    const selected = runtime.extraIds.slice(0, 7);
    const session = runtime.createMatchSession({ seed: 120202, startingMasterIds: selected });
    checkSeven(session);
    expect(session.pairings.map(pairing => pairing.master.id).sort()).toEqual([...selected].sort());
    const restored = runtime.restoreMatchSession(session.serializeSession());
    expect(restored.pairings).toEqual(session.pairings);
    expect(restored.state.players.map(player => player.masterCardId)).toEqual(session.state.players.map(player => player.masterCardId));
  });

  it('rejects invalid explicit pools instead of falling back to random production masters', async () => {
    const runtime = await withPool(30);
    const seven = runtime.extraIds.slice(0, 7);
    for (const ids of [[], seven.slice(1), [...seven, runtime.extraIds[8]], seven.map(() => seven[0]),
      [...seven.slice(1), 'master.unregistered'], [...seven.slice(1), 'servant.euryale'],
      [...seven.slice(1), 'master.ciel'], null, 'all']) {
      expect(() => runtime.createMatchSession({ startingMasterIds: ids } as any)).toThrow(/Starting master pool/);
    }
  });

  it('copies Room selection, preserves it through lobby restoration, and never redraws a running restore', async () => {
    const runtime = await withPool(30);
    const selected = runtime.extraIds.slice(0, 7);
    const expected = [...selected];
    const room = runtime.createMatchRoom({ seed: 120202, hostClientId: 'host', startingMasterIds: selected });
    selected[0] = 'master.unregistered';
    const snapshot = room.serializeRoom();
    const restored = runtime.restoreMatchRoom(snapshot);
    const before = structuredClone(restored.serializeRoom());
    expect(() => restored.startMatch('other')).toThrow(/Host permission/);
    expect(restored.serializeRoom()).toEqual(before);
    restored.selectSeat('host', 1);
    restored.startMatch('host');
    checkSeven(restored.session!);
    expect(restored.session!.pairings.map(pairing => pairing.master.id).sort()).toEqual(expected.sort());
    const running = runtime.restoreMatchRoom(restored.serializeRoom());
    expect(running.session!.pairings).toEqual(restored.session!.pairings);
    const mismatched = restored.serializeRoom();
    mismatched.startingMasterIds = runtime.extraIds.slice(1, 8);
    const reconcile = vi.spyOn(runtime.MatchSession.prototype, 'reconcileReplayPersistenceTrust');
    try {
      expect(() => runtime.restoreMatchRoom(mismatched)).toThrow(/roster does not match/);
      expect(reconcile).not.toHaveBeenCalled();
      runtime.restoreMatchRoom(restored.serializeRoom());
      expect(reconcile).toHaveBeenCalledTimes(1);
    } finally {
      reconcile.mockRestore();
    }
    expect(restored.session!.pairings).toEqual(running.session!.pairings);
  });

  it('rejects an invalid lobby selection before mutating seats or starting a Session', async () => {
    const runtime = await withPool(30);
    expect(() => runtime.createMatchRoom({ startingMasterIds: ['master.unregistered'] } as any)).toThrow(/Starting master pool/);
    const room = runtime.createMatchRoom({ startingMasterIds: runtime.extraIds.slice(0, 7) });
    const snapshot: any = room.serializeRoom();
    snapshot.startingMasterIds = ['master.unregistered'];
    expect(() => runtime.restoreMatchRoom(snapshot)).toThrow(/Starting master pool/);
    expect(room.status).toBe('lobby');
    expect(room.session).toBeUndefined();
  });

  it('preserves the established seven-master seed and accepts old lobby snapshots without a selected pool', async () => {
    const runtime = await withPool(7);
    const session = runtime.createMatchSession({ seed: 20260904 });
    checkSeven(session);
    expect(session.pairings.find(pairing => pairing.playerId === 'p4')?.master.id).toBe('master.olga-marie');
    const room = runtime.createMatchRoom({ seed: 20260904 });
    const restored = runtime.restoreMatchRoom(room.serializeRoom());
    restored.selectSeat('host', 1);
    restored.startMatch('host');
    expect(restored.session!.pairings).toEqual(session.pairings);
  });
});
