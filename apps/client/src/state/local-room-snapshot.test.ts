
import { expect, it } from 'vitest';
import { createMatchRoom, restoreMatchRoom } from '@fd/rules/match-room';
import { decodeLocalRoomSnapshot, encodeLocalRoomSnapshot } from './local-room-snapshot';
import { afterRoomKiritsuguSetup } from '../../../../packages/rules/src/__tests__/kiritsugu-fixture-opening';

it('round-trips full replay data and still accepts previous raw local saves', () => {
  const room = createMatchRoom({ roomId: 'local-compact-test', seed: 20260905, hostClientId:'host' });
  for (let seat=1;seat<=7;seat++) {
    const client=seat===1?'host':`seat-${seat}`;
    if (seat!==1) room.joinRoom({clientId:client,displayName:client});
    room.selectSeat(client,seat);
  }
  room.startMatch('host');
  afterRoomKiritsuguSetup(room);
  const snapshot=room.serializeRoom(false);
  const raw=JSON.stringify(snapshot), compact=encodeLocalRoomSnapshot(snapshot);
  expect(compact.length).toBeLessThan(raw.length);
  expect(JSON.stringify(decodeLocalRoomSnapshot(compact))).toBe(raw);
  expect(encodeLocalRoomSnapshot(snapshot)).toBe(compact);
  expect(JSON.stringify(decodeLocalRoomSnapshot(raw))).toBe(raw);
  const restored=restoreMatchRoom(decodeLocalRoomSnapshot(compact));
  expect(restored.getProjection('host').match?.view.revision).toBe(room.getProjection('host').match?.view.revision);
  const bad=JSON.parse(compact);bad.packRefs.push(-1);
  expect(()=>decodeLocalRoomSnapshot(JSON.stringify(bad))).toThrow('Invalid compact replay reference');
});
