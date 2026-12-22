import type { ClientRoomMessage, MatchRoom } from '@fd/rules';
import { applyMatchRoomLobbyCommand, type MatchRoomProjection } from '@fd/rules/match-room';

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

/** Apply only the native lobby/draft operation to a staged room. The caller owns
 * transport validation, publishing, persistence and any transition to play. */
export function applyDoMvpLobbyCommand(room: MatchRoom, clientId: string, message: ClientRoomMessage): void {
  applyMatchRoomLobbyCommand(room, clientId, message);
}
