import { useMemo, useState } from 'react';
import {
  createMatchRoom,
  restoreMatchRoom,
  type MatchRoom,
} from '@fd/rules/match-room';
import { projectSevenAuthoringSessionFixture } from '../../state/seven-authoring-smoke-fixture';
import type { LocalAiSpeed } from '../../session/room-session';
import { useSoloPlayback } from './useSoloPlayback';
import {
  V3CardInspector,
  V3CardPower,
  V3SessionTable,
  type V3LiveRuntimeTableProps,
  type V3SandboxRuntimeAdapter,
} from './V3SessionTable';

export { V3CardInspector, V3CardPower, V3SessionTable, type V3LiveRuntimeTableProps };

const HOST_CLIENT_ID = 'host';
const WATCHER_CLIENT_ID = 'watcher-1';
const PLAYER_CLIENT_IDS = ['host', 'client-2', 'client-3', 'client-4', 'client-5', 'client-6', 'client-7'] as const;

function createLiveSevenPlayerRoom(
  seed = 20260905,
  startingServantIds?: readonly string[],
  startingMasterIds?: readonly string[],
  humanSeatNumbers?: readonly number[],
  eventPoolId?: string,
): MatchRoom {
  const room = createMatchRoom({
    seed,
    hostClientId: HOST_CLIENT_ID,
    hostName: '房主',
    ...(eventPoolId !== undefined ? { eventPoolId } : {}),
    ...(startingServantIds && startingServantIds.length === 7 ? { startingServantIds } : {}),
    ...(startingMasterIds && startingMasterIds.length === 7 ? { startingMasterIds } : {}),
    ...(startingServantIds &&
    startingServantIds.length === 7 &&
    startingMasterIds &&
    startingMasterIds.length === 7
      ? { preserveRosterOrder: true }
      : {}),
  });
  const humanSet =
    humanSeatNumbers && humanSeatNumbers.length > 0 ? new Set(humanSeatNumbers) : null;
  PLAYER_CLIENT_IDS.forEach((clientId, index) => {
    const seatNum = index + 1;
    if (humanSet && !humanSet.has(seatNum)) return;
    if (clientId !== HOST_CLIENT_ID) {
      room.joinRoom({ clientId, displayName: `玩家 ${seatNum}` });
    }
    room.selectSeat(clientId, seatNum);
  });
  room.joinRoom({ clientId: WATCHER_CLIENT_ID, displayName: '观战者', role: 'spectator' });
  room.startMatch(HOST_CLIENT_ID);
  return room;
}

/**
 * Dev/test backward-compatible wrapper around `V3SessionTable`.
 * Production `FdPeripheralApp` imports `V3SessionTable` directly so `@fd/rules`
 * runtime modules are never bundled into the online client entry.
 */
export function V3LiveRuntimeTable(props: V3LiveRuntimeTableProps = {}) {
  const {
    initialStartingServantIds,
    initialStartingMasterIds,
    initialEventPoolId,
    humanSeatNumbers,
    roomSession = null,
    remoteClient = null,
    remoteProjection = null,
    soloRoom = null,
  } = props;

  const [legacySoloRevision, setLegacySoloRevision] = useState(0);
  const [legacySoloSpeed, setLegacySoloSpeed] = useState<LocalAiSpeed>(1);

  const soloProjection = useMemo(() => {
    if (!soloRoom) return null;
    return soloRoom.getProjection(soloRoom.hostClientId);
  }, [soloRoom, legacySoloRevision]);

  const legacySoloCue = useSoloPlayback(
    soloRoom && !roomSession && !remoteClient ? soloRoom : null,
    soloProjection ?? (remoteProjection as NonNullable<typeof soloProjection>),
    legacySoloRevision,
    setLegacySoloRevision,
    legacySoloSpeed,
  );

  const sandboxAdapter = useMemo<V3SandboxRuntimeAdapter | null>(() => {
    if (roomSession || (remoteClient && remoteProjection)) return null;
    return {
      createRoom: (eventPoolId?: string) =>
        createLiveSevenPlayerRoom(
          20260905,
          initialStartingServantIds,
          initialStartingMasterIds,
          humanSeatNumbers,
          eventPoolId ?? initialEventPoolId,
        ),
      restoreRoom: (snapshot) => restoreMatchRoom(snapshot),
      projectSessionFixture: (session, viewerId) =>
        projectSevenAuthoringSessionFixture(session, viewerId),
    };
  }, [
    humanSeatNumbers,
    initialEventPoolId,
    initialStartingMasterIds,
    initialStartingServantIds,
    remoteClient,
    remoteProjection,
    roomSession,
  ]);

  return (
    <V3SessionTable
      {...props}
      sandboxAdapter={sandboxAdapter}
      externalSoloCue={soloRoom && !roomSession ? legacySoloCue ?? null : props.externalSoloCue}
      onSoloSpeedChange={soloRoom && !roomSession ? setLegacySoloSpeed : props.onSoloSpeedChange}
      onLegacyRoomRevision={
        soloRoom && !roomSession ? () => setLegacySoloRevision((v) => v + 1) : props.onLegacyRoomRevision
      }
    />
  );
}
