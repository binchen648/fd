import { ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';
import type { GameState } from '../schema/game';

export const ETERNAL_ICE_FLAME = {
  id: 'event.alien_god.eternal_ice_flame',
  name: '无间冰焰世纪',
  printedReward: 4,
} as const;

const printedAttributes = new Set(['力量', '敏捷', '迅捷', '魔术']);

export function eternalIceFlameAttackBonus(state: GameState, playerId: string, tags: readonly string[]): number {
  if (!tags.some(tag => printedAttributes.has(tag))) return 0;
  const player = state.players.find(entry => entry.id === playerId && entry.status === 'active');
  if (!player) return 0;
  return player.masterCardId === ALIEN_GOD_MASTER && registeredAlienGod(state) ? 4 : 2;
}
