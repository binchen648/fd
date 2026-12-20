import { ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';
import type { GameState } from '../schema/game';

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
