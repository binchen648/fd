import { sameColorTokenAttribute } from './color-token';
import { ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';
import type { GameState } from '../schema/game';

export const ETERNAL_ICE_FLAME = {
  id: 'event.alien_god.eternal_ice_flame',
  name: '无间冰焰世纪',
  printedReward: 4,
} as const;

export function eternalIceFlameAttackBonus(state: GameState, playerId: string, tags: readonly string[]): number {
  if (!tags.some(tag =>
    sameColorTokenAttribute(tag, '力量') ||
    sameColorTokenAttribute(tag, '迅捷') ||
    sameColorTokenAttribute(tag, '魔术'))) return 0;
  const player = state.players.find(entry => entry.id === playerId && entry.status === 'active');
  if (!player) return 0;
  return player.masterCardId === ALIEN_GOD_MASTER && registeredAlienGod(state) ? 4 : 2;
}
