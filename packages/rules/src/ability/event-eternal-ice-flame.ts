import { placementMatchesAttribute } from './color-token';
import { ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';
import type { EventPlacementState, GameState } from '../schema/game';

export const ETERNAL_ICE_FLAME = {
  id: 'event.alien_god.eternal_ice_flame',
  name: '无间冰焰世纪',
  printedReward: 4,
} as const;

export function eternalIceFlameAttackBonus(
  state: GameState,
  playerId: string,
  tags: readonly string[],
  placement?: Pick<EventPlacementState, 'colorTokenAttribute'>,
): number {
  const targetPlacement = placement ??
    state.eventPlacements.find(p => p && p.eventCardId === ETERNAL_ICE_FLAME.id && p.visibility.scope === 'public') ??
    {};
  if (
    !placementMatchesAttribute(targetPlacement, tags, '力量') &&
    !placementMatchesAttribute(targetPlacement, tags, '迅捷') &&
    !placementMatchesAttribute(targetPlacement, tags, '魔术')
  ) return 0;
  const player = state.players.find(entry => entry.id === playerId && entry.status === 'active');
  if (!player) return 0;
  return player.masterCardId === ALIEN_GOD_MASTER && registeredAlienGod(state) ? 4 : 2;
}
