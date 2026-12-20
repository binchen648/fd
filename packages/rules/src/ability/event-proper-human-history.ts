import { ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';
import { isLostbeltEventId } from '../core/alien-lostbelt-event-pile';
import type { EventPlacementState, GameState } from '../schema/game';
import { listEventRuleCandidates, moveEventRuleCandidate, moveEventRuleCandidates } from './event-rule';

export const PROPER_HUMAN_HISTORY = {
  id: 'event.alien_god.proper_human_history',
  name: '泛人类史',
  printedReward: 0,
} as const;

export function properHumanHistoryTotalPower(state: GameState, playerId: string): number {
  const target = state.players.find(player => player.id === playerId && player.status === 'active');
  if (target?.masterCardId === ALIEN_GOD_MASTER && registeredAlienGod(state)) return -7;
  // The original Peperoncino Master card explicitly assigns him to the Indian Lostbelt.
  if (target?.masterCardId === 'master.peperoncino' && state.abilityRuntime?.pack.characters?.['master.peperoncino']?.kind === 'master') return -7;
  return 0;
}

const historyDrawKey = (sourceId: string) => 'lostbelt.proper-human-history.draw:' + sourceId;
const historyBorrowedKey = (borrowedId: string) => 'lostbelt.proper-human-history.borrowed:' + borrowedId;

/** Current room's ordinary pile, without changing the exclusive Lostbelt pile order. */
export function revealProperHumanHistoryOrdinaryEvent(
  state: GameState, source: EventPlacementState, ordinaryPoolId: string,
): EventPlacementState | undefined {
  const runtime = state.abilityRuntime;
  if (!runtime || runtime.preventEffects || source.eventCardId !== PROPER_HUMAN_HISTORY.id ||
      source.visibility.scope !== 'public' || !source.ruleInstanceId || !state.eventPlacements.includes(source)) return;
  const round = state.round.roundNumber;
  const key = historyDrawKey(source.ruleInstanceId);
  if (runtime.abilityUsage[key] === round) return;
  const candidates = listEventRuleCandidates(state, runtime.pack, ['event_deck']);
  const candidate = candidates.find(row => {
    if (!row.eventSetIds.includes(ordinaryPoolId) || isLostbeltEventId(row.eventCardId)) return false;
    return runtime.pack.eventCatalog?.[row.eventCardId]?.applicableLocations?.some(location =>
      (location === 'deep_mountain' ? 'miyama_town' : location === 'new_capital' ? 'shinto' : location) === source.locationId);
  });
  if (!candidate) {runtime.abilityUsage[key] = round; return;}
  moveEventRuleCandidate(state, runtime.pack, candidate.token, 'event_battlefield', {
    locationId: source.locationId, visibility: 'public',
  });
  const placed = state.eventPlacements.at(-1)!;
  placed.ruleInstanceId ??= 'event-rule-' + ++runtime.sequence;
  runtime.abilityUsage[key] = round;
  runtime.abilityUsage[historyBorrowedKey(placed.ruleInstanceId)] = round;
  runtime.events.push({type:'lostbelt_proper_human_history_revealed',battlefieldId:placed.locationId,
    sourceCardId:source.ruleInstanceId,details:{eventCardId:placed.eventCardId}});
  return placed;
}

/** Identify the exact borrowed copy, never all cards sharing its printed name or definition. */
export function removeProperHumanHistoryBorrowedEvents(state: GameState): number {
  const runtime = state.abilityRuntime;
  if (!runtime || !Object.keys(runtime.abilityUsage).some(key=>key.startsWith('lostbelt.proper-human-history.borrowed:'))) return 0;
  const round = state.round.roundNumber;
  const borrowed = listEventRuleCandidates(state, runtime.pack, ['event_battlefield','event_discard']).filter(candidate =>
    candidate.ruleInstanceId && runtime.abilityUsage[historyBorrowedKey(candidate.ruleInstanceId)] === round);
  if (borrowed.length) moveEventRuleCandidates(state, runtime.pack, borrowed.map(row=>row.token), 'event_outside_game');
  return borrowed.length;
}