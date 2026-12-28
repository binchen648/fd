import type { AbilityCommand } from './ability/types';
import type { DraftMode, SaintQuartzPurchaseOption } from './core/saint-quartz';
import type { MatchEventPoolSummary } from './match-session';
import type { AiSeatConfig } from './ai/types';
import type { MatchRoomProjection, MatchRoomSnapshot, RoomDirectoryEntry } from './match-room';

export type ClientRoomMessage =
  | { type: 'client:select_seat'; requestId?: string; seat: number }
  | { type: 'client:leave_seat'; requestId?: string }
  | { type: 'client:dissolve_room'; requestId?: string }
  | { type: 'client:set_ready'; requestId?: string; ready: boolean }
  | { type: 'client:manage_bot'; requestId?: string; action: 'add' | 'remove' | 'fill_all'; seat?: number }
  | { type: 'client:select_event_pool'; requestId?: string; eventPoolId: string }
  | { type: 'client:set_ai_personality'; requestId?: string; seat: number; archetype: NonNullable<AiSeatConfig['archetype']> | 'auto' }
  | { type: 'client:set_ai_difficulty'; requestId?: string; difficulty: 'standard' | 'advanced' }
  | { type: 'client:set_ai_seat_config'; requestId?: string; seat: number; aiConfig: AiSeatConfig }
  | { type: 'client:start_draft'; requestId?: string; mode?: DraftMode; masterChoiceCount?: number; servantChoiceCount?: number; durationMs?: number }
  | { type: 'client:draft_pick_master'; requestId?: string; masterId: string }
  | { type: 'client:buy_saint_quartz_option'; requestId?: string; option: SaintQuartzPurchaseOption }
  | { type: 'client:draft_pick_servant'; requestId?: string; servantId: string }
  | { type: 'client:start_match'; requestId?: string }
  | { type: 'client:end_turn'; requestId?: string; expectedRevision: number }
  | { type: 'client:dispatch_command'; requestId?: string; command: AbilityCommand; expectedRevision: number }
  | { type: 'client:consume_directive'; requestId?: string; directiveId: string }
  | { type: 'client:restore_replay'; requestId?: string; checkpointId: string }
  | { type: 'client:request_projection'; requestId?: string };

export type ServerRoomMessage =
  | { type: 'server:projection'; requestId?: string; roomId: string; version: number; projection: MatchRoomProjection }
  | { type: 'server:room_event'; roomId: string; version: number; event: string }
  | { type: 'server:error'; requestId?: string; roomId?: string; code: string; message: string };

export interface CreateRoomHttpRequest {
  roomId?: string;
  roomName?: string;
  emptySeats?: boolean;
  seed?: number;
  eventPoolId?: string;
  hostClientId?: string;
  hostName?: string;
}

export interface EventPoolsHttpResponse {
  defaultEventPoolId: string;
  eventPools: MatchEventPoolSummary[];
}

export interface RoomDirectoryHttpResponse {
  rooms: RoomDirectoryEntry[];
}

export interface JoinRoomHttpRequest {
  clientId: string;
  displayName: string;
  role?: 'host' | 'player' | 'spectator';
}

export interface RoomHttpResponse {
  roomId: string;
  clientId: string;
  reconnectToken: string;
  projection: MatchRoomProjection;
}

export interface PersistedRoomHttpRequest {
  clientId: string;
  reconnectToken: string;
  snapshot: MatchRoomSnapshot;
}
