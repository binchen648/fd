import {
  createMatchRoom,
  restoreMatchRoom,
  resolveMatchRoomId,
  type MatchRoom,
  type MatchRoomConfig,
  type MatchRoomProjection,
  type MatchRoomSnapshot,
  type RoomDirectoryEntry,
} from './match-room';
import type { AbilityCommand, DispatchResult } from './ability/types';
import type { DraftMode, SaintQuartzPurchaseOption } from './core/saint-quartz';
import type { MatchSnapshotInputSource } from './match-session';
import { revokeOpponentCloseToOnePersistenceTrust } from './ability/opponent-close-to-one-authority';

export interface MatchRoomHubSnapshot {
  version: 1;
  rooms: MatchRoomSnapshot[];
}

export interface MatchRoomHubEvent {
  roomId: string;
  version: number;
  type:
    | 'room_created'
    | 'client_joined'
    | 'seat_selected'
    | 'seat_updated'
    | 'event_pool_selected'
    | 'draft_started'
    | 'draft_updated'
    | 'match_started'
    | 'command_dispatched'
    | 'client_disconnected'
    | 'client_reconnected'
    | 'directive_consumed'
    | 'replay_restored'
    | 'room_restored';
}

export class MatchRoomHub {
  private rooms = new Map<string, MatchRoom>();
  private roomVersions = new Map<string, number>();

  createRoom(config: MatchRoomConfig = {}): MatchRoomProjection {
    const requestedRoomId = resolveMatchRoomId(config);
    if (this.rooms.has(requestedRoomId)) throw new Error('Room already exists');
    const room = createMatchRoom({ ...config, roomId: requestedRoomId });
    this.rooms.set(room.roomId, room);
    this.bump(room.roomId, 'room_created');
    return room.getProjection(room.hostClientId);
  }

  getRoom(roomId: string): MatchRoom {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error(`Unknown room: ${roomId}`);
    return room;
  }

  hasRoom(roomId: string): boolean {
    return this.rooms.has(roomId);
  }

  listRooms(): RoomDirectoryEntry[] {
    return [...this.rooms.values()].map((room) => room.getDirectoryEntry());
  }

  joinRoom(roomId: string, input: Parameters<MatchRoom['joinRoom']>[0]): MatchRoomProjection {
    const room = this.getRoom(roomId);
    room.joinRoom(input);
    this.bump(roomId, 'client_joined');
    return room.getProjection(input.clientId);
  }

  selectSeat(roomId: string, clientId: string, seatNumber: number): MatchRoomProjection {
    const room = this.getRoom(roomId);
    room.selectSeat(clientId, seatNumber);
    this.bump(roomId, 'seat_selected');
    return room.getProjection(clientId);
  }

  leaveSeat(roomId: string, clientId: string): MatchRoomProjection {
    const room = this.getRoom(roomId);
    room.leaveSeat(clientId);
    this.bump(roomId, 'seat_updated');
    return room.getProjection(clientId);
  }

  setSeatReady(roomId: string, clientId: string, ready: boolean): MatchRoomProjection {
    const room = this.getRoom(roomId);
    room.setSeatReady(clientId, ready);
    this.bump(roomId, 'seat_updated');
    return room.getProjection(clientId);
  }

  manageBotSeat(roomId: string, clientId: string, action: 'add' | 'remove' | 'fill_all', seatNumber?: number): MatchRoomProjection {
    const room = this.getRoom(roomId);
    room.manageBotSeat(clientId, action, seatNumber);
    this.bump(roomId, 'seat_updated');
    return room.getProjection(clientId);
  }

  setAiPersonality(roomId:string,clientId:string,seat:number,archetype:unknown):void {
    this.getRoom(roomId).setAiPersonality(clientId,seat,archetype);
    this.bump(roomId,'seat_updated');
  }

  setAllAiDifficulty(roomId:string,clientId:string,difficulty:unknown):void {
    this.getRoom(roomId).setAllAiDifficulty(clientId,difficulty);
    this.bump(roomId,'seat_updated');
  }

  setAiSeatConfig(roomId:string,clientId:string,seat:number,aiConfig:unknown):void {
    this.getRoom(roomId).setAiSeatConfig(clientId,seat,aiConfig);
    this.bump(roomId,'seat_updated');
  }

  startDraft(
    roomId: string,
    clientId: string,
    options?: { mode?: DraftMode; masterChoiceCount?: number; servantChoiceCount?: number; durationMs?: number },
  ): MatchRoomProjection {
    const room = this.getRoom(roomId);
    room.startDraft(clientId, options);
    this.bump(roomId, room.status === 'running' ? 'match_started' : 'draft_started');
    return room.getProjection(clientId);
  }

  selectEventPool(roomId: string, clientId: string, eventPoolId: unknown): void {
    this.getRoom(roomId).selectEventPool(clientId, eventPoolId);
    this.bump(roomId, 'event_pool_selected');
  }

  pickDraftMaster(roomId: string, clientId: string, masterId: string): MatchRoomProjection {
    const room = this.getRoom(roomId);
    room.pickDraftMaster(clientId, masterId);
    this.bump(roomId, 'draft_updated');
    return room.getProjection(clientId);
  }

  buySaintQuartzOption(roomId: string, clientId: string, option: SaintQuartzPurchaseOption): MatchRoomProjection {
    const room = this.getRoom(roomId);
    room.buySaintQuartzOption(clientId, option);
    this.bump(roomId, 'draft_updated');
    return room.getProjection(clientId);
  }

  pickDraftServant(roomId: string, clientId: string, servantId: string): MatchRoomProjection {
    const room = this.getRoom(roomId);
    room.pickDraftServant(clientId, servantId);
    this.bump(roomId, room.status === 'running' ? 'match_started' : 'draft_updated');
    return room.getProjection(clientId);
  }

  sweepExpiredDrafts(now = Date.now()): string[] {
    const transitioned: string[] = [];
    for (const [roomId, room] of this.rooms) {
      if (room.autoLockExpiredDraft(now)) {
        this.bump(roomId, 'match_started');
        transitioned.push(roomId);
      }
    }
    return transitioned;
  }

  startMatch(roomId: string, clientId: string): MatchRoomProjection {
    const room = this.getRoom(roomId);
    room.startMatch(clientId);
    this.bump(roomId, 'match_started');
    return room.getProjection(clientId);
  }

  dispatchCommand(roomId: string, clientId: string, command: AbilityCommand, expectedRevision: number): { result: DispatchResult; projection: MatchRoomProjection } {
    const room = this.getRoom(roomId);
    this.assertExpectedRevision(room, clientId, expectedRevision);
    const result = room.dispatchClientCommand(clientId, command);
    if (result.ok) this.bump(roomId, 'command_dispatched');
    return { result, projection: room.getProjection(clientId) };
  }

  endTurn(roomId: string, clientId: string, expectedRevision: number): { result: DispatchResult; projection: MatchRoomProjection } {
    const room = this.getRoom(roomId);
    this.assertExpectedRevision(room, clientId, expectedRevision);
    const result = room.endClientTurn(clientId);
    if (result.ok) this.bump(roomId, 'command_dispatched');
    return { result, projection: room.getProjection(clientId) };
  }

  /** Not a client command. Only the server scheduler advances a paced room. */
  stepServerSolo(roomId: string) {
    const room = this.getRoom(roomId);
    const result = room.stepSoloAi(room.hostClientId);
    if (result.acted || result.pauseReason === 'match_complete') this.bump(roomId, 'command_dispatched');
    return result;
  }

  disconnect(roomId: string, clientId: string): MatchRoomProjection {
    const room = this.getRoom(roomId);
    room.disconnect(clientId);
    this.bump(roomId, 'client_disconnected');
    return room.getProjection(clientId);
  }

  reconnect(roomId: string, reconnectToken: string): MatchRoomProjection {
    const room = this.getRoom(roomId);
    const client = room.reconnect(reconnectToken);
    this.bump(roomId, 'client_reconnected');
    return room.getProjection(client.id);
  }

  consumeDirective(roomId: string, clientId: string, directiveId: string): MatchRoomProjection {
    const room = this.getRoom(roomId);
    room.consumeDirective(clientId, directiveId);
    this.bump(roomId, 'directive_consumed');
    return room.getProjection(clientId);
  }

  restoreReplay(roomId: string, clientId: string, checkpointId: string): MatchRoomProjection {
    const room = this.getRoom(roomId);
    if (!room.restoreToReplayCheckpoint(clientId, checkpointId)) {
      throw new Error(`Replay restore failed: ${checkpointId}`);
    }
    this.bump(roomId, 'replay_restored');
    return room.getProjection(clientId);
  }

  project(roomId: string, clientId: string): MatchRoomProjection {
    return this.getRoom(roomId).getProjection(clientId);
  }

  version(roomId: string): number {
    return this.roomVersions.get(roomId) ?? 0;
  }

  /** false borrows replay history only for immediate synchronous server encoding. */
  serialize(copyReplaySnapshots = true): MatchRoomHubSnapshot {
    return {
      version: 1,
      rooms: [...this.rooms.values()].map((room) => room.serializeRoom(copyReplaySnapshots)),
    };
  }

  restoreRoom(roomId: string, snapshot: MatchRoomSnapshot, inputSource: MatchSnapshotInputSource = 'in_process'): MatchRoomProjection {
    if (snapshot.roomId !== roomId) throw new Error(`Restore room id mismatch: expected ${roomId}, got ${snapshot.roomId}`);
    const existing = this.getRoom(roomId);
    const existingPersistence = existing.getPersistenceContext();
    const restored = restoreMatchRoom(snapshot, existingPersistence, true, inputSource);
    const projection = restored.getProjection(restored.hostClientId);
    if (!restored.session && existingPersistence.persistenceScope) {
      revokeOpponentCloseToOnePersistenceTrust(existingPersistence.persistenceScope);
    }
    this.rooms.set(roomId, restored);
    this.bump(roomId, 'room_restored');
    return projection;
  }

  restore(snapshot: MatchRoomHubSnapshot, trustedContexts?: ReadonlyMap<string, ReturnType<MatchRoom['getPersistenceContext']>>): void {
    if (snapshot.version !== 1) throw new Error(`Unsupported MatchRoomHub snapshot version: ${snapshot.version}`);
    const restoredRooms = new Map<string, MatchRoom>();
    for (const roomSnapshot of snapshot.rooms) {
      const existing = this.rooms.get(roomSnapshot.roomId);
      const room = restoreMatchRoom(roomSnapshot, trustedContexts?.get(roomSnapshot.roomId) ?? existing?.getPersistenceContext(), false);
      if (restoredRooms.has(room.roomId)) throw new Error(`Duplicate room in restore snapshot: ${room.roomId}`);
      restoredRooms.set(room.roomId, room);
    }

    // Every candidate must be fully projectable before any trust/room/version mutation.
    // This keeps bulk restore atomic with the single-room restore boundary.
    for (const room of restoredRooms.values()) room.getProjection(room.hostClientId);

    // Trust mutation is deliberately deferred until every candidate room has validated.
    const authoritativeSessionScopes = new Set<string>();
    for (const room of restoredRooms.values()) {
      const scope = room.getPersistenceContext().persistenceScope;
      if (room.session && scope) {
        authoritativeSessionScopes.add(scope);
        room.session.reconcileReplayPersistenceTrust();
      }
    }
    for (const room of this.rooms.values()) {
      const scope = room.getPersistenceContext().persistenceScope;
      if (scope && !authoritativeSessionScopes.has(scope)) {
        revokeOpponentCloseToOnePersistenceTrust(scope);
      }
    }

    this.rooms = restoredRooms;
    this.roomVersions = new Map();
    for (const [roomId, room] of this.rooms) {
      room.resumeRestoredBoundary();
      this.bump(roomId, 'room_restored');
    }
  }

  private bump(roomId: string, type: MatchRoomHubEvent['type']): MatchRoomHubEvent {
    const version = (this.roomVersions.get(roomId) ?? 0) + 1;
    this.roomVersions.set(roomId, version);
    return { roomId, version, type };
  }

  private assertExpectedRevision(room: MatchRoom, clientId: string, expectedRevision: number): void {
    if (expectedRevision === undefined) {
      throw new Error('missing_expected_revision: mutation requires expectedRevision');
    }
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) throw new Error('invalid_expected_revision: nonnegative safe integer required');
    const actualRevision = room.getClientRevision(clientId);
    if (actualRevision !== expectedRevision) {
      throw new Error(`Stale command revision: expected ${expectedRevision}, current ${actualRevision ?? 'unavailable'}`);
    }
  }
}

export function createMatchRoomHub(): MatchRoomHub {
  return new MatchRoomHub();
}
