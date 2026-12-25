import type { GameState } from '../schema/game';
import type { ActionTurnState, ActionTurnProgress } from './types';

export function modeState(s: GameState): Record<string, any> {
  const carrier = s as unknown as { modeState?: Record<string, any> };
  carrier.modeState ??= {};
  return carrier.modeState;
}

/** Session-owned continuation, carried by the existing authenticated state envelope. */
export function initializeActionTurns(s: GameState): void {
  modeState(s).actionTurns = { version: 1, round: s.round.roundNumber, byPlayer: {} } satisfies ActionTurnState;
}

export function actionTurnProgress(s: GameState, playerId: string): ActionTurnProgress | undefined {
  const turns = modeState(s).actionTurns as ActionTurnState | undefined;
  if (!turns) return undefined;
  return turns.round === s.round.roundNumber && turns.byPlayer[playerId]
    ? { ...turns.byPlayer[playerId]! } : { movement: 'pending', regularPlay: 'pending' };
}

export function writeActionTurn(s: GameState, playerId: string, progress: ActionTurnProgress): void {
  const turns = modeState(s).actionTurns as ActionTurnState;
  if (turns.round !== s.round.roundNumber) { turns.round = s.round.roundNumber; turns.byPlayer = {}; }
  turns.byPlayer[playerId] = progress;
}

export function extraAttackPlayAllowance(s: GameState, playerId: string): number {
  const entries = modeState(s).extraAttackPlaysThisRound;
  if (!entries || typeof entries !== 'object') return 0;
  const value = (entries as Record<string, unknown>)[playerId];
  return Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : 0;
}

export function currentRoundMovementLogs(s: GameState, requireRealMove = false): Array<{ playerId: string; to: string }> {
  let boundary = 0;
  for (let index = s.log.length - 1; index >= 0; index -= 1) {
    const entry = s.log[index]!;
    if (entry.type === 'phase_transition' && entry.message.endsWith('-> round_start')) {
      boundary = index + 1;
      break;
    }
  }
  const results: Array<{ playerId: string; to: string }> = [];
  for (const entry of s.log.slice(boundary)) {
    if (entry.type !== 'movement') continue;
    const payload = entry.payload ?? {};
    const payloadRound = typeof payload.roundNumber === 'number' ? payload.roundNumber : undefined;
    if (payloadRound !== undefined && payloadRound !== s.round.roundNumber) continue;
    if (requireRealMove && ((payloadRound === undefined && boundary === 0) ||
        (payload.movementKind !== 'normal' && payload.movementKind !== 'effect') ||
        typeof payload.from !== 'string' || !payload.from || payload.from === payload.to)) continue;
    const playerId = typeof payload.playerId === 'string' ? payload.playerId : '';
    const to = typeof payload.to === 'string' ? payload.to : '';
    if (playerId && to) results.push({ playerId, to });
  }
  return results;
}
