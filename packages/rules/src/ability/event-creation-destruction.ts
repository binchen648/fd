import { ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';
import { alicePhantom } from './alice-play-and-loss';
import { placementMatchesAttribute } from './color-token';
import { groupedAt, groupLocation } from './moon-merge';
import { moonEventEffectLocation } from './moon-event-locality';
import type { LocationId } from '../schema/location';
import type { EventPlacementState, GameState } from '../schema/game';

export const CREATION_DESTRUCTION = {
  id: 'event.alien_god.creation_destruction_cycle',
  name: '创世灭亡轮回',
  printedReward: 4,
} as const;

export function creationDestructionAttackBonus(
  state: GameState,
  playerId: string,
  instanceId: string,
  tags: readonly string[],
  placement?: Pick<EventPlacementState, 'colorTokenAttribute'>,
): number {
  const targetPlacement = placement ??
    state.eventPlacements.find(p => p && p.eventCardId === CREATION_DESTRUCTION.id && p.visibility.scope === 'public') ??
    {};
  if (placementMatchesAttribute(targetPlacement, tags, '特殊')) return 0;
  const matchingPlay = state.abilityRuntime?.attackPlayFacts?.some(fact =>
    fact.instanceId === instanceId && fact.playerId === playerId && fact.round === state.round.roundNumber && fact.regularHand === true);
  return matchingPlay ? 4 : 0;
}

export interface CreationDestructionOutcome {
  round: number;
  placementId: string;
  battlefieldId: LocationId;
  targetPlayerIds: string[];
}

const DEFEAT_COMMITTED = 'lostbelt_creation_destruction_defeat_committed';
const INDIA_CRYPTER = 'master.peperoncino';
const applicablePlacement = (state: GameState) => state.eventPlacements.find(p =>
  p && p.eventCardId === CREATION_DESTRUCTION.id && p.visibility.scope === 'public' &&
  typeof p.ruleInstanceId === 'string' && !!p.ruleInstanceId);

/** No source card identity needs to be persisted: only that the player legally used a Noble Phantasm. */
export function recordCreationDestructionNobleUse(state: GameState, playerId: string, tags: readonly string[]): void {
  const r = state.abilityRuntime;
  const source = applicablePlacement(state);
  const colorPlacement = source ??
    state.eventPlacements.find(p => p && p.eventCardId === CREATION_DESTRUCTION.id && p.visibility.scope === 'public') ??
    {};
  if (!r || !['round_start', 'preparation', 'advance', 'action'].includes(state.round.activePhase) ||
      r.creationDestructionOutcome || (!state.lostbeltEventPile && !source) ||
      !placementMatchesAttribute(colorPlacement, tags, '宝具')) return;
  const used = r.creationDestructionNobleUsers ??= [];
  if (!used.includes(playerId)) used.push(playerId);
}

export function settleCreationDestructionActionEnd(state: GameState, immune: (playerId: string, field: LocationId) => boolean): CreationDestructionOutcome | undefined {
  const r = state.abilityRuntime;
  if (!r || state.round.activePhase !== 'action' || r.creationDestructionOutcome) return;
  const source = applicablePlacement(state);
  if (!source?.ruleInstanceId) return;
  const field = groupLocation(state, moonEventEffectLocation(state, source.locationId));
  const targetPlayerIds = state.players.filter(p => p.status === 'active' &&
    !(p.masterCardId === ALIEN_GOD_MASTER && registeredAlienGod(state)) &&
    !(p.masterCardId === INDIA_CRYPTER && r.pack.characters?.[INDIA_CRYPTER]?.kind === 'master') &&
    !immune(p.id,field) &&
    !r.creationDestructionNobleUsers?.includes(p.id) &&
    (groupedAt(state,p.locationId,field) || groupedAt(state,alicePhantom(state,p.id)?.location,field)))
    .map(p => p.id);
  const outcome = r.creationDestructionOutcome = {
    round: state.round.roundNumber, placementId: source.ruleInstanceId, battlefieldId: field, targetPlayerIds,
  };
  r.events.push({type:DEFEAT_COMMITTED,roundNumber:outcome.round,battlefieldId:field,
    details:{eventId:CREATION_DESTRUCTION.id,placementId:outcome.placementId,targetPlayerIds:JSON.stringify(targetPlayerIds)}});
  return outcome;
}

export function validCreationDestructionState(state: GameState): boolean {
  const r = state.abilityRuntime;
  const users = r?.creationDestructionNobleUsers;
  const players = new Set(state.players.map(p => p.id));
  const uniquePlayers = (value: unknown): value is string[] => Array.isArray(value) &&
    value.every(id => typeof id === 'string' && players.has(id)) && new Set(value).size === value.length;
  const source = applicablePlacement(state);
  if (users !== undefined && (!uniquePlayers(users) || (!state.lostbeltEventPile && !source))) return false;
  const outcome = r?.creationDestructionOutcome;
  if (outcome === undefined) return true;
  if (!outcome || typeof outcome !== 'object' || Object.keys(outcome).length !== 4 ||
      typeof outcome.placementId !== 'string' || outcome.round !== state.round.roundNumber ||
      !uniquePlayers(outcome.targetPlayerIds) || outcome.targetPlayerIds.some(id => users?.includes(id))) return false;
  if (!state.map.locations.some(loc => loc.id === outcome.battlefieldId && loc.tags.includes('battlefield'))) return false;
  // A current source may move after settlement. The receipt must belong to the current
  // attempt, not an aborted attempt of this same round retained in public history.
  if (!r?.pack.eventCatalog?.[CREATION_DESTRUCTION.id]) return false;
  for (let index=r.events.length-1; index>=0; index--) {
    const event=r.events[index]!;
    if (event.type==='round_restarted_from_preparation') return false;
    if (event.type===DEFEAT_COMMITTED && event.roundNumber===outcome.round)
      return event.battlefieldId===outcome.battlefieldId && event.details?.eventId===CREATION_DESTRUCTION.id &&
        event.details.placementId===outcome.placementId && event.details.targetPlayerIds===JSON.stringify(outcome.targetPlayerIds);
  }
  return false;
}
