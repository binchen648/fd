import type { GameState } from '../schema/game';
import { copyOpponentCloseToOneServerAuthority } from './opponent-close-to-one-authority';
import { copyBattlefieldAttackOfferServerAuthority } from './battlefield-attack-offer-authority';
import { copyBattleCloseDrawPlayServerAuthority } from './battle-close-draw-play-authority';

/** Copy only these three authorities into a newly cloned transaction container.
 * This is not conditional inheritance for a resolved state, or checkpoint restoration. */
export function copyFreshStateAuthorities(from: GameState, to: GameState): void {
  copyOpponentCloseToOneServerAuthority(from, to);
  copyBattlefieldAttackOfferServerAuthority(from, to);
  copyBattleCloseDrawPlayServerAuthority(from, to);
}
