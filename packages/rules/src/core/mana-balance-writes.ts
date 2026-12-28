// Dependency-free implementation of rule-overrides' balance commits. Resource
// reactions can consume this leaf without re-entering the effect/loader graph.
import type { GameState } from '../schema/game';
import { observeActualManaDecrease } from '../ability/mana-loss-round-power';

/** Commit an exact authored balance (not a gain; no cap or extra notification). */
export function commitExactManaBalance(player: GameState['players'][number], after: number): void {
  if (!Number.isSafeInteger(after) || after < 0) throw new Error('Invalid mana balance.');
  player.mana = after;
}

/** Commit an actual, already authorized payment. Does not quote again or emit a second fact. */
export function commitQuotedManaDebit(state: GameState, player: GameState['players'][number], actual: number): void {
  if (!Number.isSafeInteger(actual) || actual < 0 || actual > player.mana) throw new Error('Invalid mana payment.');
  if (actual > 0) {
    player.mana -= actual;
    observeActualManaDecrease(state,player.id,actual);
  }
}

/** Apply an already resolved loss to the stored balance, capped by the balance, never a payment. */
export function commitResolvedManaLoss(state: GameState, player: GameState['players'][number], requested: number): number {
  if (!Number.isSafeInteger(requested) || requested < 0) throw new Error('Invalid mana loss.');
  const before = player.mana;
  commitExactManaBalance(player, Math.max(0, before - requested));
  const actual=before-player.mana;
  if(actual>0) observeActualManaDecrease(state,player.id,actual);
  return actual;
}
