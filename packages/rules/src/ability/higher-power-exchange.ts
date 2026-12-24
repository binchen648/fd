import type { PlayerState } from '../schema/game';
import type { LocationId } from '../schema/location';

type Seat = Pick<PlayerState, 'id' | 'status' | 'locationId'>;
export type ExchangeLeg = Readonly<{ playerId: string; from: LocationId; to: LocationId }>;
type Plan =
  | { kind: 'invalid'; reason: 'participant' | 'power' | 'location' }
  | { kind: 'unchanged'; reason: 'not_higher' | 'same_location' | 'blocked' }
  | { kind: 'exchange'; legs: readonly [ExchangeLeg, ExchangeLeg] };

/** Pure preparation only. The caller supplies current authoritative action-phase totals
 * (not projected end-of-battle totals) and move legality against the unchanged state.
 * Commit BOTH positions before dispatching either movement's reactions. */
export function planHigherPowerExchange(
  players: readonly Seat[], actorId: string, targetId: string,
  readPower: (id: string) => number | undefined,
  canMove: (leg: ExchangeLeg) => boolean,
  sameLocationDistinctPosition = false,
): Plan {
  const actor = players.find(p => p.id === actorId && p.status === 'active');
  const target = players.find(p => p.id === targetId && p.status === 'active');
  if (!actor || !target || actorId === targetId) return {kind: 'invalid', reason: 'participant'};
  const ownPower = readPower(actorId), otherPower = readPower(targetId);
  if (ownPower === undefined || otherPower === undefined ||
      !Number.isFinite(ownPower) || !Number.isFinite(otherPower)) return {kind: 'invalid', reason: 'power'};
  if (ownPower <= otherPower) return {kind: 'unchanged', reason: 'not_higher'};
  const from = actor.locationId, to = target.locationId;
  if (!from || !to) return {kind: 'invalid', reason: 'location'};
  if (from === to && !sameLocationDistinctPosition) return {kind: 'unchanged', reason: 'same_location'};
  const legs = [{playerId: actorId, from, to}, {playerId: targetId, from: to, to: from}] as const;
  if (!legs.every(canMove)) return {kind: 'unchanged', reason: 'blocked'};
  return {kind: 'exchange', legs};
}
