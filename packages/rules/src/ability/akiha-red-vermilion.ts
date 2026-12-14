import type { GameState } from '../schema/game';

export const AKIHA_TRANSFORMED_ROUND = 'akiha.bloodlust:transformed-at';
export const AKIHA_BATTLE_VP_REMAINDER_PREFIX = 'akiha.red-battle-vp:';

export function bindAkihaBattleVpRemainder(state: GameState, playerId: string, resultId: string, remainder: 0 | 1): void {
  const runtime = state.abilityRuntime;
  if (!runtime || !isAkihaRedVermilion(state, playerId)) return;
  const flags = runtime.structuredPlayerFlagsByPlayer ??= {};
  ((flags[playerId] ??= {})[AKIHA_BATTLE_VP_REMAINDER_PREFIX + resultId]) ??= remainder;
}

export function settleAkihaBattleVpReward(state: GameState, playerId: string, amount: number, resultId: string): number {
  if (amount <= 0 || !isAkihaRedVermilion(state, playerId)) return amount;
  const ownerFlags = state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[playerId];
  const key = AKIHA_BATTLE_VP_REMAINDER_PREFIX + resultId;
  const rest = ownerFlags?.[key];
  if (!ownerFlags || (rest !== 0 && rest !== 1)) return akihaVictoryPointGain(state,playerId,amount);
  ownerFlags[key] = (rest + amount) % 2;
  return Math.floor((rest + amount) / 2);
}

export const AKIHA_BLOODLUST_STACKS = 'akiha.bloodlust';

export function isAkihaRedVermilion(state: GameState, playerId: string): boolean {
  const flags = state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[playerId];
  const round = flags?.[AKIHA_TRANSFORMED_ROUND];
  return typeof round === 'number' && Number.isSafeInteger(round) && round >= 1 && round <= state.round.roundNumber &&
    flags?.[AKIHA_BLOODLUST_STACKS] === 15 && state.players.some(p=>p.id === playerId && p.masterCardId === 'master.akiha');
}

export function akihaManaGainAmount(state: GameState, playerId: string, amount: number): number {
  return amount > 0 && isAkihaRedVermilion(state,playerId) ? amount * 2 : amount;
}

export function akihaVictoryPointGain(state: GameState, playerId: string, amount: number): number {
  return amount > 0 && isAkihaRedVermilion(state,playerId) ? Math.floor(amount / 2) : amount;
}
