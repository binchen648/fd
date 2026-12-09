import type { MatchRoomSnapshot } from '@fd/rules/match-room';

const format = 'fd.local-room-replay-pack-v1';

/** Compact only byte-equivalent replay packs. The rest of the signed snapshot stays intact. */
export function encodeLocalRoomSnapshot(snapshot: MatchRoomSnapshot): string {
  const session = snapshot.session;
  const livePack = session?.state.abilityRuntime?.pack;
  if (!session || !livePack) return JSON.stringify(snapshot);
  const basePackJson = JSON.stringify(livePack);
  const matches = new Map<object, boolean>();
  const packRefs: number[] = [];
  const replaySnapshots = session.replaySnapshots.map((entry, index) => {
    const runtime = entry.state.abilityRuntime;
    if (!runtime?.pack) return entry;
    let same = matches.get(runtime.pack);
    if (same === undefined) {
      same = JSON.stringify(runtime.pack) === basePackJson;
      matches.set(runtime.pack, same);
    }
    if (!same) return entry;
    packRefs.push(index);
    return { ...entry, state: { ...entry.state, abilityRuntime: { ...runtime, pack: null } } };
  });
  if (!packRefs.length) return JSON.stringify(snapshot);
  return JSON.stringify({ format, packRefs, room: { ...snapshot, session: { ...session, replaySnapshots } } });
}

/** Reads old uncompressed saves as-is. Restore still validates every original field. */
export function decodeLocalRoomSnapshot(text: string): MatchRoomSnapshot {
  const raw = JSON.parse(text);
  if (raw?.format !== format) return raw as MatchRoomSnapshot;
  const room = raw.room as MatchRoomSnapshot | undefined;
  const rootPack = room?.session?.state?.abilityRuntime?.pack;
  const snapshots = room?.session?.replaySnapshots;
  if (!room || !rootPack || !Array.isArray(snapshots) || !Array.isArray(raw.packRefs)) throw new Error('Invalid compact local save');
  const seen = new Set<number>();
  for (const index of raw.packRefs) {
    if (!Number.isSafeInteger(index) || index < 0 || index >= snapshots.length || seen.has(index)) throw new Error('Invalid compact replay reference');
    const runtime = snapshots[index]?.state?.abilityRuntime;
    if (!runtime || runtime.pack !== null) throw new Error('Invalid compact replay pack');
    runtime.pack = rootPack;
    seen.add(index);
  }
  return room;
}
