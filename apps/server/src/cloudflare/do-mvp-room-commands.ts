import type { ClientRoomMessage, MatchRoom } from '@fd/rules';
import type { MatchRoomProjection } from '@fd/rules/match-room';

// The existing client echoes directive IDs verbatim. Bind only pending, already
// projected host operations to the revision and durable sequence they describe.
export function fenceDoMvpDirectives(view: MatchRoomProjection, generation: string, sequence: number): MatchRoomProjection {
  const match=view.match;
  if (!view.viewer.isHost || !match || !match.directives.some(d=>d.status==='pending' && d.kind==='host_adjudicated')) return view;
  const prefix='do-v1:'+generation+':'+sequence+':'+match.view.revision+':';
  return {...view,match:{...match,directives:match.directives.map(d=>
    d.status==='pending' && d.kind==='host_adjudicated' ? {...d,id:prefix+d.id} : d)}};
}

export function parseDoMvpDirective(generation: string, value: unknown) {
  const m=typeof value==='string' && /^do-v1:([A-Za-z0-9_-]{1,128}):(0|[1-9]\d*):(0|[1-9]\d*):(.+)$/.exec(value);
  if (!m || m[1]!==generation || !Number.isSafeInteger(Number(m[2])) || !Number.isSafeInteger(Number(m[3]))) {
    throw new Error('Invalid or stale host directive handle');
  }
  return {expectedRevision:Number(m[3]),action:{kind:'consume_directive' as const,expectedSequence:Number(m[2]),directiveId:m[4]!}};
}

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

/** Apply only the native lobby/draft operation to a staged room. The caller owns
 * transport validation, publishing, persistence and any transition to play. */
export function applyDoMvpLobbyCommand(room: MatchRoom, clientId: string, message: ClientRoomMessage): void {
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
    case 'client:set_ai_seat_config':
      assertSeat(message.seat);
      room.setAiSeatConfig(clientId, message.seat, message.aiConfig);
      return;
    case 'client:start_draft': {
      const { masterChoiceCount, servantChoiceCount, durationMs } = message;
      assertOptionalDraftNumber(masterChoiceCount, 'masterChoiceCount');
      assertOptionalDraftNumber(servantChoiceCount, 'servantChoiceCount');
      assertOptionalDraftNumber(durationMs, 'durationMs');
      room.startDraft(clientId, {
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
    case 'client:draft_pick_servant':
      assertId(message.servantId, 'servant id');
      room.pickDraftServant(clientId, message.servantId);
      return;
    default:
      throw new Error('Unsupported lobby command');
  }
}
