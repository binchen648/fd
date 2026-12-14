import type { AuthoringAbility } from './types';

export const SIEG_MASTER = 'master.sieg';
export const SIEG_ASCENSION = SIEG_MASTER + '.skill.ascension';
export const SIEG_DRAGON_CARD = SIEG_MASTER + '.skill.s1a';
export const SIEG_DRAGON_ABILITY = SIEG_DRAGON_CARD + '.dragon-command';
export const SIEG_GALVANISM_EFFECT = 'sieg_same_location_round_mana_spend_seal';
export const SIEG_SYNC_EFFECT = 'sieg_sync_strength';
export const SIEG_GALVANISM_ABILITY = SIEG_ASCENSION + '.galvanism';
export const SIEG_SYNC_ABILITY = SIEG_ASCENSION + '.sync';

export function acceptedSiegAscensionAbility(cardId: string, a: AuthoringAbility): boolean {
  if (cardId !== SIEG_ASCENSION || a.execution.mode !== 'automatic' || a.effects.length !== 1 ||
      a.conditions.length || a.targets.length || a.cost.length || a.creates.length || a.ruleModifiers.length ||
      Object.keys(a.lifecycle).length || Object.keys(a.limit).length || Object.keys(a.visibility).length ||
      a.responseWindow.order !== 'turn_order' || a.responseWindow.passBehavior !== 'decline_this_window' ||
      Object.keys(a.responseWindow).length !== 2 || Object.keys(a.activation).length !== 1 ||
      Object.keys(a.effects[0]!).length !== 1) return false;
  return a.id === SIEG_GALVANISM_ABILITY && a.kind === 'residual' &&
      a.activation.trigger === 'after_player_spends_mana' && a.effects[0]!.type === SIEG_GALVANISM_EFFECT ||
    a.id === SIEG_SYNC_ABILITY && a.kind === 'passive' &&
      a.activation.trigger === 'while_active' && a.effects[0]!.type === SIEG_SYNC_EFFECT;
}
