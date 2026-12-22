import type { ClientRoomMessage } from '@fd/rules/match-room-protocol';
import type { MatchRoomProjection } from '@fd/rules/match-room';

export type RoomSessionMode = 'local' | 'remote';
export type RoomConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'closed';
export type LocalAiSpeed = 0 | 1 | 2;

export interface RoomAiCue {
  label: string;
  confirmed?: string;
  error?: boolean;
}

export type RoomSessionEvent =
  | {
      type: 'projection';
      requestId?: string;
      roomId: string;
      version: number;
      projection: MatchRoomProjection;
    }
  | {
      type: 'room_event';
      roomId: string;
      version: number;
      event: string;
    }
  | {
      type: 'error';
      requestId?: string;
      roomId?: string;
      code: string;
      message: string;
    }
  | {
      type: 'connection';
      state: RoomConnectionState;
      generation: number;
    }
  | {
      type: 'ai_cue';
      cue: RoomAiCue | null;
    };

export type RoomSessionListener = (event: RoomSessionEvent) => void;

/**
 * Unified room session contract consumed by the peripheral lobby/draft flow
 * and the V3 live match table. Implementations are strictly isolated:
 * - RemoteRoomSession: HTTP + WebSocket against Cloudflare Workers / DO
 * - LocalRoomSession: Web Worker running @fd/rules + AI with zero network I/O
 */
export interface RoomSession {
  readonly mode: RoomSessionMode;
  readonly roomId: string;
  readonly clientId: string;
  readonly connectionState: RoomConnectionState;
  readonly connectionGeneration: number;
  readonly projection: MatchRoomProjection | null;

  connect(): Promise<void>;
  dispatch(message: ClientRoomMessage): void;
  subscribe(listener: RoomSessionListener): () => void;
  setAiSpeed?(speed: LocalAiSpeed): void;
  saveCheckpoint?(): Promise<void>;
  destroy(): void;
}
