import type { AbilityEvent, AuthoringAbility } from './types';

export const BATTLE_LOSS_WAIVER_TRIGGER = 'before_battle_loss_settled';
export const BATTLE_LOSS_WAIVER_EFFECT = 'waive_current_battle_loss';
export const BATTLE_LOSS_WAIVER_RECEIPT = 'battle_loss_waived';

export function battleLossWaiverEventId(round: number, field: string, playerId: string): string {
  return `battle-loss-waiver:${round}:${field}:${playerId}`;
}

export function isBattleLossWaiverAbility(a: AuthoringAbility): boolean {
  const [effect] = a.effects;
  return a.kind === 'optional_trigger' && a.activation.trigger === BATTLE_LOSS_WAIVER_TRIGGER &&
    a.activation.requiresSourceState === 'active' && Object.keys(a.activation).length === 2 &&
    a.effects.length === 1 && effect?.type === BATTLE_LOSS_WAIVER_EFFECT && Object.keys(effect).length === 1 &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.ruleModifiers.length && !a.creates.length &&
    !Object.keys(a.limit).length && a.execution.mode === 'automatic' && !a.execution.allowedOperations.length &&
    a.responseWindow.opens === BATTLE_LOSS_WAIVER_TRIGGER;
}

export function isHighestPowerBattleLoser(event: AbilityEvent | undefined, playerId: string): boolean {
  const ids = event?.battleParticipantIds, powers = event?.battleParticipantPowers;
  const result = event?.battleResult;
  if (!event || event.type !== BATTLE_LOSS_WAIVER_TRIGGER || event.playerId !== playerId ||
      !ids || ids.length < 2 || new Set(ids).size !== ids.length || !ids.includes(playerId) ||
      !powers || Object.keys(powers).length !== ids.length || !ids.every(id => Number.isFinite(powers[id])) ||
      !result?.loserIds.includes(playerId) || result.winners.includes(playerId)) return false;
  return ids.every(id => powers[playerId]! >= powers[id]!);
}
