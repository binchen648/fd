import type {GameState} from '../schema/game';
import type {AbilityEvent} from './types';

export function trustedBattleOutcome(s: GameState, event: AbilityEvent | undefined, playerId: string, outcome: 'win' | 'lose') {
  const trigger = outcome === 'win' ? 'after_controller_wins_battle' : 'after_controller_loses_battle';
  if (event?.type !== trigger || event.playerId !== playerId || !event.resultId) return undefined;
  const result = s.abilityRuntime?.trustedBattleResultSnapshots?.[event.resultId];
  if (!result || event.id !== `${result.resultId}:${outcome}:${playerId}` || event.battleId !== result.battleId ||
      event.battlePhaseResolutionId !== result.battlePhaseResolutionId || event.battlefieldId !== result.battlefieldId ||
      !result.battleParticipantIds.includes(playerId)) return undefined;
  const won = result.winners.includes(playerId);
  return (outcome === 'win' ? won : !won && result.loserIds.includes(playerId)) ? result : undefined;
}
