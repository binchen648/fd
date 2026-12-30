import { isActiveCardSource } from '../core/card-source-state';
import type { CardInstance } from '../schema/card';
import type { GameState } from '../schema/game';

export const EMIYA = 'servant.emiya';
export const EMIYA_UBW = `${EMIYA}.skill.sc-emiya-1`;
export const EMIYA_CALADBOLG = `${EMIYA}.skill.sc-emiya-2`;
export const EMIYA_RHO_AIAS = `${EMIYA}.skill.sc-emiya-3`;

export const EMIYA_UBW_BUILD_ABILITY = 'sc-emiya-1.ubw-build-hand';
export const EMIYA_UBW_RESIDUAL_ABILITY = 'sc-emiya-1.ubw-residual';
export const EMIYA_CALADBOLG_TERRAIN_ABILITY = 'sc-emiya-2.triple-terrain';
export const EMIYA_CALADBOLG_WIN_ABILITY = 'sc-emiya-2.caladbolg-win-vp';
export const EMIYA_RHO_AIAS_ABILITY = 'sc-emiya-3.rho-aias';

export const EMIYA_UBW_BUILD_EFFECT = 'emiya_ubw_build_hand';
export const EMIYA_UBW_HAND_TARGET = 'ubw_hand_cards';
export const EMIYA_RHO_AIAS_MODIFIER_ID = 'set_engaged_opponent_agility_attack_power_zero';

/** Strict native route for Emiya S3 Rho Aias ("将同一战场所有对手的【迅捷】属性威力变为0"). */
export function isExactEmiyaRhoAiasRoute(cardId: string, abilityId: unknown): boolean {
  return cardId === EMIYA_RHO_AIAS && abilityId === EMIYA_RHO_AIAS_ABILITY;
}

/** Native source gate for Emiya S1 Unlimited Blade Works on-play hand construction. */
export function isNativeEmiyaUbwSource(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
): boolean {
  if (abilityId !== EMIYA_UBW_BUILD_ABILITY) return false;
  const source = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    source &&
    source.definitionId === EMIYA_UBW &&
    source.controllerPlayerId === controllerId &&
    ['attack_area', 'field'].includes(source.zone) &&
    isActiveCardSource(state, sourceCardId),
  );
}

/** Returns the active face-up Unlimited Blade Works residual card controlled by playerId, if any. */
export function emiyaUbwActiveSource(
  state: GameState,
  playerId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): CardInstance | undefined {
  if (state.abilityRuntime?.preventEffects) return undefined;
  return state.cards.find(c =>
    c.definitionId === EMIYA_UBW &&
    c.controllerPlayerId === playerId &&
    ['attack_area', 'field'].includes(c.zone) &&
    isActiveCardSource(state, c.instanceId) &&
    !isTextSuppressed?.(state, c.instanceId),
  );
}

export function hasActiveEmiyaUbw(
  state: GameState,
  playerId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): boolean {
  return Boolean(emiyaUbwActiveSource(state, playerId, isTextSuppressed));
}

export function isEmiyaUbwBuildPending(state: GameState, playerId: string): boolean {
  const pending = state.abilityRuntime?.pendingDecision;
  return Boolean(
    pending &&
    pending.controllerId === playerId &&
    pending.context.abilityId === EMIYA_UBW_BUILD_ABILITY &&
    pending.target.id === EMIYA_UBW_HAND_TARGET,
  );
}

/**
 * Candidate pool for Unlimited Blade Works on-play hand construction (owner ruling 2026-12-29):
 * Controller's own basic_attack cards in hand, deck, discard, or currently in attack_area
 * (excluding UBW itself and skill cards). Unselected cards remain in their original zones.
 */
export function emiyaUbwBuildCandidates(
  state: GameState,
  controllerId: string,
  sourceCardId: string,
): string[] {
  const pack = state.abilityRuntime?.pack;
  if (!pack) return [];
  return state.cards
    .filter(c => {
      if (c.instanceId === sourceCardId) return false;
      if (c.ownerPlayerId !== controllerId) return false;
      const def = pack.cards[c.definitionId];
      if (def?.cardType !== 'basic_attack') return false;
      if (c.zone === 'hand' || c.zone === 'deck' || c.zone === 'discard') return true;
      if (c.zone === 'attack_area' && c.controllerPlayerId === controllerId && !state.abilityRuntime?.cardState[c.instanceId]?.temporaryAttack) return true;
      return false;
    })
    .map(c => c.instanceId)
    .sort();
}
