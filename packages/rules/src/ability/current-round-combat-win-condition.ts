import type { GameState } from '../schema/game';
import { doHasProcessedEvent } from '../do-incremental-capture';
import { getEnabledLocations } from '../core/map-engine';
import type { AbilityEvent, PlayerId, RuleNode } from './types';

const CONDITION_TYPE = 'player_flag_number_not_current_round';
const COMBAT_WIN_ROUND_KEY = 'combatWinRound';

function isDenseStringArray(actual: unknown): actual is string[] {
  if (!Array.isArray(actual)) return false;
  for (let index = 0; index < actual.length; index += 1) {
    if (!Object.prototype.hasOwnProperty.call(actual, index) || typeof actual[index] !== 'string') return false;
  }
  return true;
}


export function isAcceptedCurrentRoundCombatWinAbsenceCondition(condition: RuleNode): boolean {
  return condition.type === CONDITION_TYPE && condition.key === COMBAT_WIN_ROUND_KEY &&
    Object.keys(condition).length === 2 && Object.keys(condition).every((key) => key === 'type' || key === 'key');
}

/**
 * Record current-round winners from the exact authoritative battle-result envelope.
 * Invalid/stale envelopes fail closed before any runtime mutation.
 */
export function recordCurrentRoundCombatWinsFromBattleResult(state: GameState, event: AbilityEvent): boolean {
  if (!state.abilityRuntime || state.round.activePhase !== 'battle' ||
    !Number.isSafeInteger(state.round.roundNumber) || state.round.roundNumber < 1) return false;
  const round = state.round.roundNumber;
  const phaseId = `battle-phase:${round}`;
  if (event.type !== 'after_battle_result_determined' || event.battlePhaseResolutionId !== phaseId ||
    typeof event.battlefieldId !== 'string' || !event.battlefieldId ||
    typeof event.battleId !== 'string' || typeof event.resultId !== 'string' ||
    event.id !== event.resultId || event.resultId !== `${event.battleId}:result`) return false;

  const knownPlayerIds = new Set(state.players.map((player) => player.id));
  const participants = event.battleParticipantIds;
  const winners = event.battleResult?.winners;
  const losers = event.battleResult?.loserIds;
  if (!isDenseStringArray(participants) || participants.length === 0 || new Set(participants).size !== participants.length ||
    participants.some((playerId) => !playerId || !knownPlayerIds.has(playerId)) ||
    !isDenseStringArray(winners) || new Set(winners).size !== winners.length ||
    winners.some((playerId) => !playerId || !knownPlayerIds.has(playerId) || !participants.includes(playerId)) ||
    !isDenseStringArray(losers) || new Set(losers).size !== losers.length ||
    losers.some((playerId) => !playerId || !knownPlayerIds.has(playerId) || !participants.includes(playerId)) ||
    winners.some((playerId) => losers.includes(playerId))) return false;

  const closedLocations = new Set(
    ((state as unknown as { modeState?: { closedLocations?: unknown } }).modeState?.closedLocations instanceof Array
      ? (state as unknown as { modeState: { closedLocations: unknown[] } }).modeState.closedLocations
      : []).filter((locationId): locationId is string => typeof locationId === 'string'),
  );
  const knownBattlefieldIds = new Set<string>(getEnabledLocations(state.map, state.locationConfig)
    .filter((location) => !closedLocations.has(location.id))
    .filter((location) => location.tags.includes('battlefield') || location.rewardHooks.includes('battle_rewards'))
    .map((location) => location.id));
  if (!knownBattlefieldIds.has(event.battlefieldId)) return false;

  const battleIdPrefix = `${phaseId}:battle:${event.battlefieldId}:`;
  if (!event.battleId.startsWith(battleIdPrefix)) return false;
  const ordinal = event.battleId.slice(battleIdPrefix.length);
  if (!/^[1-9]\d*$/.test(ordinal) || !Number.isSafeInteger(Number(ordinal))) return false;

  const store = state.abilityRuntime.combatWinRoundByPlayer ??= {};
  for (const winnerId of winners) store[winnerId] = round;
  return true;
}

export function currentRoundCombatWinAbsent(
  state: GameState,
  controllerId: PlayerId,
  event: AbilityEvent | undefined,
): boolean {
  if (!state.abilityRuntime || state.round.activePhase !== 'round_end' || event?.type !== 'round_end' ||
    !state.players.some((player) => player.id === controllerId) ||
    !Number.isSafeInteger(state.round.roundNumber) || state.round.roundNumber < 1) return false;
  const recorded = state.abilityRuntime.combatWinRoundByPlayer?.[controllerId];
  if (recorded !== undefined && (!Number.isSafeInteger(recorded) || recorded < 1 || recorded > state.round.roundNumber)) return false;
  return recorded !== state.round.roundNumber;
}

/** Read prior actual wins from canonical MatchSession post-scoring roots only.
 * A one-participant winner is a winner, not a competition reward (Rules 12.4).
 * No VP deltas, current board location, current status, or last-win marker
 * can establish this historical fact. Signed MatchSession restoration carries
 * the authenticated snapshots and processed event keys unchanged.
 */
function wonResolvedPriorBattle(state: GameState, playerId: PlayerId, round: number): boolean {
  const r = state.abilityRuntime;
  if (!r || !Number.isSafeInteger(round) || round < 1 || round >= state.round.roundNumber ||
      !state.players.some(player => player.id === playerId)) return false;
  const phaseId = 'battle-phase:' + round;
  if (!doHasProcessedEvent(r.processedEvents, phaseId + ':after_battle_ended')) return false;
  const known = new Set(state.players.map(player => player.id));
  return Object.entries(r.trustedBattleResultSnapshots ?? {}).some(([id, fact]) => {
    if (!fact || fact.battlePhaseResolutionId !== phaseId || id !== fact.resultId ||
        typeof fact.battlefieldId !== 'string' || !fact.battlefieldId || typeof fact.battleId !== 'string' ||
        id !== fact.battleId + ':result' || !doHasProcessedEvent(r.processedEvents, id)) return false;
    const prefix = phaseId + ':battle:' + fact.battlefieldId + ':';
    if (!fact.battleId.startsWith(prefix)) return false;
    const ordinal = fact.battleId.slice(prefix.length);
    if (!/^[1-9]\d*$/.test(ordinal) || !Number.isSafeInteger(Number(ordinal))) return false;
    const participants = fact.battleParticipantIds, winners = fact.winners, losers = fact.loserIds;
    if (![participants, winners, losers].every(isDenseStringArray) ||
        new Set(participants).size !== participants.length || new Set(winners).size !== winners.length ||
        new Set(losers).size !== losers.length || participants.some(peer => !known.has(peer)) ||
        winners.some(peer => !participants.includes(peer) || losers.includes(peer)) ||
        losers.some(peer => !participants.includes(peer))) return false;
    return participants.includes(playerId) && winners.includes(playerId);
  });
}

export function consecutivePriorBattleWins(state: GameState, playerId: PlayerId): 0 | 1 | 2 {
  const round = state.round.roundNumber;
  if (!Number.isSafeInteger(round) || round < 2 || !wonResolvedPriorBattle(state, playerId, round - 1)) return 0;
  return wonResolvedPriorBattle(state, playerId, round - 2) ? 2 : 1;
}

export const PRIOR_BATTLE_WINS_CONDITION = 'controller_consecutive_prior_battle_wins';
export const BORN_KING_CARD = 'master.leonardo.skill.s1';
export function isAcceptedPriorBattleWinsCondition(condition: RuleNode, cardId: string, abilityId: string): boolean {
  return !!condition && typeof condition === 'object' && !Array.isArray(condition) && cardId === BORN_KING_CARD && condition.type === PRIOR_BATTLE_WINS_CONDITION &&
    Object.keys(condition).length === 2 && (condition.count === 1 && abilityId === 'leonardo.born-king.one' ||
      condition.count === 2 && abilityId === 'leonardo.born-king.two');
}


/** Keep the new history reader bound to its two exact, mutually exclusive
 * production modifier consumers; generic create_modifier remains unchanged. */
export function isAcceptedBornKingAbility(value: unknown, cardId: string): boolean {
  const a = value as RuleNode | undefined;
  if (!a || a.kind !== 'forced_trigger' || typeof a.id !== 'string' ||
      !Array.isArray(a.conditions) || a.conditions.length !== 1 ||
      !isAcceptedPriorBattleWinsCondition(a.conditions[0] as RuleNode, cardId, a.id)) return false;
  const activation = a.activation as RuleNode | undefined, execution = a.execution as RuleNode | undefined;
  if (!activation || activation.trigger !== 'round_start' || Object.keys(activation).length !== 1 ||
      execution?.mode !== 'automatic' || !['targets','cost','creates','ruleModifiers','markers'].every(key =>
        a[key] === undefined || Array.isArray(a[key]) && (a[key] as unknown[]).length === 0) ||
      !['lifecycle','limit','visibility'].every(key => a[key] === undefined || a[key] !== null &&
        typeof a[key] === 'object' && !Array.isArray(a[key]) && Object.keys(a[key] as RuleNode).length === 0) ||
      !Array.isArray(a.effects) || a.effects.length !== 1) return false;
  const effect = a.effects[0] as RuleNode | undefined, m = effect?.modifier as RuleNode | undefined;
  const scope = m?.scope as RuleNode | undefined;
  return !!effect && Object.keys(effect).length === 2 && effect.type === 'create_modifier' && !!m &&
    Object.keys(m).length === 7 && m.type === 'power_bonus' && m.id === 'leonardo.born-king' &&
    m.operation === 'add' && m.aggregate === 'total' && m.duration === 'this_round' &&
    m.amount === ((a.conditions[0] as RuleNode).count === 1 ? 3 : 5) &&
    !!scope && Object.keys(scope).length === 1 && scope.subject === 'controller';
}
