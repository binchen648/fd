import type { MatchRoom, MatchRoomHubSnapshot } from '@fd/rules';

type RoomContext = ReturnType<MatchRoom['getPersistenceContext']>;
export interface StoredRooms {
  version: 1;
  snapshot: MatchRoomHubSnapshot;
  contexts: Array<[string, RoomContext]>;
}

/** Signed replay state compares the original JSON, so only byte-identical packs can share a wire reference. */
export function encodeStoredRooms(stored: StoredRooms): string {
  const replayPackRefs: Array<[string, number[]]> = [];
  const rooms = stored.snapshot.rooms.map(room => {
    const session = room.session;
    const pack = session?.state.abilityRuntime?.pack;
    if (!session || !pack || !session.replaySnapshots.length) return room;
    const refs: number[] = [];
    const usesLivePack = new Map<object, boolean>();
    let packJson: string | undefined;
    const replaySnapshots = session.replaySnapshots.map((entry, index) => {
      const runtime = entry.state.abilityRuntime;
      if (!runtime?.pack) return entry;
      let matches = usesLivePack.get(runtime.pack);
      if (matches === undefined) {
        matches = runtime.pack === pack ||
          JSON.stringify(runtime.pack) === (packJson ??= JSON.stringify(pack));
        usesLivePack.set(runtime.pack, matches);
      }
      if (!matches) return entry;
      refs.push(index);
      return { ...entry, state: { ...entry.state, abilityRuntime: { ...runtime, pack: null } } };
    });
    if (!refs.length) return room;
    replayPackRefs.push([room.roomId, refs]);
    return { ...room, session: { ...session, replaySnapshots } };
  });
  if (!replayPackRefs.length) return JSON.stringify(stored);
  return JSON.stringify({
    ...stored, version: 2, snapshot: { ...stored.snapshot, rooms }, replayPackRefs,
  });
}

/** Rehydrate before normal signed replay validation. Never accept a compact reference from a room client. */
export function decodeStoredRooms(json: string): StoredRooms {
  const raw = JSON.parse(json) as Omit<StoredRooms, 'version'> & { version: unknown; replayPackRefs?: unknown };
  if (!(raw?.version === 1 || raw?.version === 2) ||
      !Array.isArray(raw.snapshot?.rooms) || !Array.isArray(raw.contexts)) {
    throw new Error('Invalid durable state payload');
  }
  if (raw.version === 1) return raw as StoredRooms;
  if (!Array.isArray(raw.replayPackRefs) || !raw.replayPackRefs.length) throw new Error('Invalid durable replay pack references');
  const rooms = new Map(raw.snapshot.rooms.map(room => [room.roomId, room]));
  if (rooms.size !== raw.snapshot.rooms.length) throw new Error('Duplicate durable room ID');
  const seenRooms = new Set<string>();
  for (const ref of raw.replayPackRefs) {
    if (!Array.isArray(ref) || ref.length !== 2 || typeof ref[0] !== 'string' ||
        seenRooms.has(ref[0]) || !Array.isArray(ref[1]) || !ref[1].length) {
      throw new Error('Invalid durable replay pack references');
    }
    seenRooms.add(ref[0]);
    const session = rooms.get(ref[0])?.session;
    const pack = session?.state?.abilityRuntime?.pack;
    const snapshots = session?.replaySnapshots;
    if (!pack || !Array.isArray(snapshots)) throw new Error('Invalid durable replay pack room');
    const seen = new Set<number>();
    for (const index of ref[1]) {
      if (!Number.isSafeInteger(index) || index < 0 || index >= snapshots.length || seen.has(index)) {
        throw new Error('Invalid durable replay pack index');
      }
      const runtime = snapshots[index]?.state?.abilityRuntime;
      if (!runtime || runtime.pack !== null) throw new Error('Invalid durable replay pack slot');
      runtime.pack = pack;
      seen.add(index);
    }
  }
  return { version: 1, snapshot: raw.snapshot, contexts: raw.contexts };
}
