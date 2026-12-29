import { DRAFT_MODES, SAINT_QUARTZ_PURCHASE_OPTIONS, type DraftMode, type SaintQuartzPurchaseOption } from './core/saint-quartz';
import type { MatchRoom } from './match-room';
import type { ClientRoomMessage } from './match-room-protocol';

function assertSeat(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > 7) {
    throw new Error('Invalid seat number');
  }
}

function assertId(value: unknown, field: string): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error('Invalid ' + field);
  }
}

function assertOptionalDraftNumber(value: unknown, field: string): void {
  if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value))) {
    throw new Error('Invalid draft option: ' + field);
  }
}

/**
 * Pure lobby/draft command dispatcher shared by Cloudflare Durable Object rooms
 * and the browser local offline room runtime.
 * The caller owns transport validation, publishing, persistence, and match transitions.
 */
export function applyMatchRoomLobbyCommand(
  room: MatchRoom,
  clientId: string,
  message: ClientRoomMessage,
): void {
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    throw new Error('Invalid room command');
  }

  switch (message.type) {
    case 'client:select_seat':
      assertSeat(message.seat);
      room.selectSeat(clientId, message.seat);
      return;
    case 'client:leave_seat':
      room.leaveSeat(clientId);
      return;
    case 'client:set_ready':
      if (typeof message.ready !== 'boolean') throw new Error('Invalid ready state');
      room.setSeatReady(clientId, message.ready);
      return;
    case 'client:manage_bot':
      if (message.action !== 'add' && message.action !== 'remove' && message.action !== 'fill_all') {
        throw new Error('Invalid bot action');
      }
      if (message.action !== 'fill_all' || message.seat !== undefined) assertSeat(message.seat);
      room.manageBotSeat(clientId, message.action, message.seat);
      return;
    case 'client:select_event_pool':
      assertId(message.eventPoolId, 'event pool id');
      room.selectEventPool(clientId, message.eventPoolId);
      return;
    case 'client:set_ai_personality':
      assertSeat(message.seat);
      room.setAiPersonality(clientId,message.seat,message.archetype);
      return;
    case 'client:set_ai_difficulty':
      room.setAllAiDifficulty(clientId,message.difficulty);
      return;
    case 'client:set_ai_seat_config':
      assertSeat(message.seat);
      room.setAiSeatConfig(clientId, message.seat, message.aiConfig);
      return;
    case 'client:start_draft': {
      const { mode, masterChoiceCount, servantChoiceCount, durationMs } = message;
      if (mode !== undefined && (typeof mode !== 'string' || !DRAFT_MODES.includes(mode as DraftMode))) {
        throw new Error('Invalid draft mode');
      }
      assertOptionalDraftNumber(masterChoiceCount, 'masterChoiceCount');
      assertOptionalDraftNumber(servantChoiceCount, 'servantChoiceCount');
      assertOptionalDraftNumber(durationMs, 'durationMs');
      room.startDraft(clientId, {
        ...(mode === undefined ? {} : { mode }),
        ...(masterChoiceCount === undefined ? {} : { masterChoiceCount }),
        ...(servantChoiceCount === undefined ? {} : { servantChoiceCount }),
        ...(durationMs === undefined ? {} : { durationMs }),
      });
      return;
    }
    case 'client:draft_pick_master':
      assertId(message.masterId, 'master id');
      room.pickDraftMaster(clientId, message.masterId);
      return;
    case 'client:buy_saint_quartz_option':
      if (typeof message.option !== 'string' || !SAINT_QUARTZ_PURCHASE_OPTIONS.includes(message.option as SaintQuartzPurchaseOption)) {
        throw new Error('Invalid Saint Quartz purchase option');
      }
      room.buySaintQuartzOption(clientId, message.option);
      return;
    case 'client:draft_pick_servant':
      assertId(message.servantId, 'servant id');
      room.pickDraftServant(clientId, message.servantId);
      return;
    default:
      throw new Error('Unsupported lobby command');
  }
}
